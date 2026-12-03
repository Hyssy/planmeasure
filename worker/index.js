/*
 * CycloMeasure gatekeeper (Cloudflare Worker).
 *
 * The app itself is static files (dist/). This only decides who may load them:
 *
 * - measure.cyclogroup.space: the shared Cyclo Group sign-in (Microsoft work
 *   account, run by the cyclo-auth Worker at auth.cyclogroup.space). Its
 *   `cyclo_session` cookie is valid on every *.cyclogroup.space app, so one
 *   sign-in covers them all. No session → sent to the Cyclo sign-in and back.
 * - Any other address (cyclomeasure.space, workers.dev): served as before,
 *   protected by Cloudflare Access.
 *
 * Plans and projects never reach this Worker: they stay in the browser.
 *
 * Each time a signed-in person opens the app, one line ("who, when") goes into the shared
 * Cyclo activity log (`activity_log` in cyclo-core, app `cyclo-measure`, action `app_opened`).
 *
 * Needs (set in Cloudflare, see wrangler.jsonc):
 *   CORE            D1 binding to the shared `cyclo-core` database
 *   SESSION_SECRET  the same secret as cyclo-auth (64 hex characters)
 */

const AUTH_ORIGIN = 'https://auth.cyclogroup.space'
const SIGNED_IN_HOST = 'measure.cyclogroup.space'
const SESSION_SECONDS = 30 * 24 * 60 * 60
const COOKIE_NAME = 'cyclo_session'
const SESSION_ATTRIBUTES = 'Domain=.cyclogroup.space; Path=/; Secure; HttpOnly; SameSite=Lax'
const tokenPattern = /^[A-Za-z0-9_-]{43}$/
const companyEmail = /^[a-z0-9.!#$%&'*+/=?^_`{|}~-]+@cyclogroup\.com\.au$/i
const encoder = new TextEncoder()
// How visits appear in the shared activity log
const LOG_APP = 'cyclo-measure'
const LOG_ACTION = 'app_opened'
const VISIT_GAP_MINUTES = 30

function base64url(bytes) {
  return btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}

function decodeBase64url(text) {
  if (!/^[A-Za-z0-9_-]+$/.test(text)) throw new Error('Invalid token encoding')
  return Uint8Array.from(atob(text.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0))
}

async function digest(value) {
  return base64url(new Uint8Array(await crypto.subtle.digest('SHA-256', encoder.encode(value))))
}

async function signingKey(env) {
  if (!/^[a-f0-9]{64}$/i.test(env.SESSION_SECRET ?? '')) throw new Error('SESSION_SECRET is missing or invalid')
  const bytes = Uint8Array.from(env.SESSION_SECRET.match(/../g), (pair) => parseInt(pair, 16))
  return crypto.subtle.importKey('raw', bytes, { name: 'HMAC', hash: 'SHA-256' }, false, ['sign', 'verify'])
}

function cookieValue(request, name) {
  const matches = (request.headers.get('Cookie') ?? '')
    .split(';')
    .map((part) => part.trim())
    .filter((part) => part.startsWith(name + '='))
  return matches.length === 1 ? matches[0].slice(name.length + 1) : ''
}

/** The session id, if the cookie carries a correctly signed one. */
async function readSessionId(request, env) {
  const parts = cookieValue(request, COOKIE_NAME).split('.')
  if (parts.length !== 2 || !parts.every((p) => tokenPattern.test(p))) return null
  const [id, signature] = parts
  const valid = await crypto.subtle.verify('HMAC', await signingKey(env), decodeBase64url(signature), encoder.encode(id))
  return valid ? id : null
}

async function sessionCookie(id, env) {
  const sig = await crypto.subtle.sign('HMAC', await signingKey(env), encoder.encode(id))
  return `${COOKIE_NAME}=${id}.${base64url(new Uint8Array(sig))}; ${SESSION_ATTRIBUTES}; Max-Age=${SESSION_SECONDS}`
}

/** Full check against the shared sign-in database (signed out, revoked or disabled users are refused). */
async function requireUser(request, env) {
  const id = await readSessionId(request, env)
  if (!id) return null
  const sessionHash = await digest(id)
  const now = new Date()
  const expires = new Date(now.getTime() + SESSION_SECONDS * 1000).toISOString()
  const active = await env.CORE.prepare(
    `UPDATE sessions SET expires_at = MAX(expires_at, ?), last_seen_at = MAX(last_seen_at, ?)
     WHERE id = ? AND revoked_at IS NULL AND expires_at > ?
       AND EXISTS (SELECT 1 FROM users WHERE users.id = sessions.user_id AND disabled_at IS NULL)
     RETURNING user_id`,
  )
    .bind(expires, now.toISOString(), sessionHash, now.toISOString())
    .first()
  if (!active) return null
  const user = await env.CORE.prepare('SELECT id, email, name FROM users WHERE id = ? AND disabled_at IS NULL').bind(active.user_id).first()
  if (!user || typeof user.email !== 'string' || !companyEmail.test(user.email)) return null
  return { email: user.email, name: typeof user.name === 'string' ? user.name : null, setCookie: await sessionCookie(id, env) }
}

/**
 * Notes "this person opened CycloMeasure" in the shared Cyclo activity log (the same `activity_log`
 * table the DA register and Program apps write to), so there is a record of who uses the app.
 * One entry per person per VISIT_GAP_MINUTES, so reloads and the app's own background refreshes
 * don't flood the log. Only who and when is recorded: never anything about plans or projects.
 */
async function logVisit(request, env, user) {
  const now = new Date()
  const since = new Date(now.getTime() - VISIT_GAP_MINUTES * 60 * 1000).toISOString()
  await env.CORE.prepare(
    `INSERT INTO activity_log (id, ts, app, user_email, user_name, action, details, ip, user_agent)
     SELECT ?, ?, ?, ?, ?, ?, '{}', ?, ?
     WHERE NOT EXISTS (SELECT 1 FROM activity_log WHERE app = ? AND action = ? AND user_email = ? AND ts > ?)`,
  )
    .bind(
      crypto.randomUUID(),
      now.toISOString(),
      LOG_APP,
      user.email,
      user.name,
      LOG_ACTION,
      request.headers.get('CF-Connecting-IP'),
      (request.headers.get('User-Agent') ?? '').slice(0, 300) || null,
      LOG_APP,
      LOG_ACTION,
      user.email,
      since,
    )
    .run()
}

function signInUrl(request) {
  const url = new URL('/login', AUTH_ORIGIN)
  url.searchParams.set('return_to', request.url)
  return url.href
}

const plain = (text, status) =>
  new Response(text, { status, headers: { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store' } })

/** Opening the app (a page load): the full sign-in check, and the session is kept alive. */
function isPageLoad(request, url) {
  return request.headers.get('Sec-Fetch-Mode') === 'navigate' || url.pathname === '/' || url.pathname === '/index.html'
}

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url)
    if (url.hostname !== SIGNED_IN_HOST) return env.ASSETS.fetch(request)

    try {
      if (isPageLoad(request, url)) {
        const user = await requireUser(request, env)
        if (!user) {
          if (!['GET', 'HEAD'].includes(request.method)) return plain('Sign in to Cyclo Group.', 401)
          return new Response(null, { status: 303, headers: { Location: signInUrl(request), 'Cache-Control': 'no-store' } })
        }
        // Written after the page is sent; a logging problem must never stop the app opening.
        const logged = logVisit(request, env, user).catch((error) =>
          console.error('CycloMeasure visit log failed', { name: error?.name, message: error?.message }),
        )
        if (ctx?.waitUntil) ctx.waitUntil(logged)
        else await logged
        const page = await env.ASSETS.fetch(request)
        const headers = new Headers(page.headers)
        headers.append('Set-Cookie', user.setCookie)
        headers.set('Cache-Control', 'no-store')
        return new Response(page.body, { status: page.status, statusText: page.statusText, headers })
      }
      // The app's own files (scripts, PDF engine, icons): a valid signed cookie is enough, so the
      // couple of hundred files the app loads don't each hit the database. They're app code, never plans.
      if (!(await readSessionId(request, env))) return plain('Sign in to Cyclo Group.', 401)
      return env.ASSETS.fetch(request)
    } catch (error) {
      console.error('CycloMeasure sign-in check failed', { path: url.pathname, name: error?.name, message: error?.message })
      return plain('CycloMeasure could not check your Cyclo Group sign-in. Please try again shortly.', 503)
    }
  },
}
