import { describe, expect, it } from 'vitest'
import worker from './index.js'

const SECRET = 'ab'.repeat(32)
const enc = new TextEncoder()
const b64u = (bytes) => btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')

async function signedCookie(id, secret = SECRET) {
  const key = await crypto.subtle.importKey('raw', Uint8Array.from(secret.match(/../g), (p) => parseInt(p, 16)), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign'])
  const sig = new Uint8Array(await crypto.subtle.sign('HMAC', key, enc.encode(id)))
  return `cyclo_session=${id}.${b64u(sig)}`
}

function makeEnv({ sessionActive = true, email = 'someone@cyclogroup.com.au', logFails = false } = {}) {
  const calls = { db: 0, assets: [], log: [] }
  return {
    calls,
    SESSION_SECRET: SECRET,
    ASSETS: { fetch: async (req) => (calls.assets.push(new URL(req.url).pathname), new Response('file', { headers: { 'Cache-Control': 'public' } })) },
    CORE: {
      prepare: (sql) => ({
        bind: (...values) => ({
          first: async () => {
            calls.db++
            if (sql.startsWith('UPDATE')) return sessionActive ? { user_id: 'u1' } : null
            return { id: 'u1', email, name: 'Some One' }
          },
          // the visit log is the only write that uses run()
          run: async () => {
            if (logFails) throw new Error('database is busy')
            calls.log.push({ sql, values })
            return { success: true }
          },
        }),
      }),
    },
  }
}

const ID = 'A'.repeat(43)
const req = (path, { host = 'measure.cyclogroup.space', cookie, navigate = false } = {}) =>
  new Request(`https://${host}${path}`, { headers: { ...(cookie ? { Cookie: cookie } : {}), ...(navigate ? { 'Sec-Fetch-Mode': 'navigate' } : {}) } })

describe('CycloMeasure gatekeeper', () => {
  it('old address and workers.dev are served as before (Cloudflare Access protects them)', async () => {
    const env = makeEnv()
    const res = await worker.fetch(req('/', { host: 'cyclomeasure.space' }), env)
    expect(res.status).toBe(200)
    expect(env.calls.db).toBe(0)
  })
  it('opening the app signed out goes to the Cyclo Microsoft sign-in and back', async () => {
    const res = await worker.fetch(req('/', { navigate: true }), makeEnv())
    expect(res.status).toBe(303)
    const to = new URL(res.headers.get('Location'))
    expect(to.origin).toBe('https://auth.cyclogroup.space')
    expect(to.pathname).toBe('/login')
    expect(to.searchParams.get('return_to')).toBe('https://measure.cyclogroup.space/')
  })
  it('signed in: the app loads and the session is kept alive', async () => {
    const env = makeEnv()
    const res = await worker.fetch(req('/', { navigate: true, cookie: await signedCookie(ID) }), env)
    expect(res.status).toBe(200)
    expect(res.headers.get('Set-Cookie')).toMatch(/^cyclo_session=.+Domain=\.cyclogroup\.space/)
    expect(res.headers.get('Cache-Control')).toBe('no-store')
    expect(env.calls.db).toBe(2)
  })
  it('a signed-out, revoked or non-Cyclo session is refused', async () => {
    for (const env of [makeEnv({ sessionActive: false }), makeEnv({ email: 'x@gmail.com' })]) {
      const res = await worker.fetch(req('/', { navigate: true, cookie: await signedCookie(ID) }), env)
      expect(res.status).toBe(303)
      expect(env.calls.assets).toEqual([])
    }
  })
  it('a forged cookie is refused', async () => {
    const res = await worker.fetch(req('/', { navigate: true, cookie: await signedCookie(ID, 'cd'.repeat(32)) }), makeEnv())
    expect(res.status).toBe(303)
  })
  it('app files need a signed cookie but no database lookup, and keep their caching', async () => {
    const env = makeEnv()
    expect((await worker.fetch(req('/assets/app.js'), env)).status).toBe(401)
    const res = await worker.fetch(req('/assets/app.js', { cookie: await signedCookie(ID) }), env)
    expect(res.status).toBe(200)
    expect(res.headers.get('Cache-Control')).toBe('public')
    expect(env.calls.db).toBe(0)
  })
  it('opening the app signed in notes who and when in the shared activity log', async () => {
    const env = makeEnv()
    const request = new Request('https://measure.cyclogroup.space/', {
      headers: { Cookie: await signedCookie(ID), 'Sec-Fetch-Mode': 'navigate', 'CF-Connecting-IP': '203.0.113.7', 'User-Agent': 'TestBrowser/1.0' },
    })
    const background = []
    const res = await worker.fetch(request, env, { waitUntil: (p) => background.push(p) })
    await Promise.all(background)
    expect(res.status).toBe(200)
    expect(background).toHaveLength(1)
    expect(env.calls.log).toHaveLength(1)
    const { sql, values } = env.calls.log[0]
    expect(sql).toMatch(/^INSERT INTO activity_log/)
    // one entry per person per half hour: the insert is skipped if a recent one exists
    expect(sql).toMatch(/WHERE NOT EXISTS/)
    const [id, ts, app, userEmail, userName, action, ip, userAgent, , , , since] = values
    expect(id).toMatch(/^[0-9a-f-]{36}$/)
    expect(app).toBe('cyclo-measure')
    expect(action).toBe('app_opened')
    expect(userEmail).toBe('someone@cyclogroup.com.au')
    expect(userName).toBe('Some One')
    expect(ip).toBe('203.0.113.7')
    expect(userAgent).toBe('TestBrowser/1.0')
    expect(new Date(ts).getTime() - new Date(since).getTime()).toBe(30 * 60 * 1000)
  })
  it('nothing is logged for signed-out visits, app files or the old address', async () => {
    const env = makeEnv()
    await worker.fetch(req('/', { navigate: true }), env)
    await worker.fetch(req('/assets/app.js', { cookie: await signedCookie(ID) }), env)
    await worker.fetch(req('/', { host: 'cyclomeasure.space', cookie: await signedCookie(ID) }), env)
    const refused = makeEnv({ sessionActive: false })
    await worker.fetch(req('/', { navigate: true, cookie: await signedCookie(ID) }), refused)
    expect(env.calls.log).toEqual([])
    expect(refused.calls.log).toEqual([])
  })
  it('the app still opens if the activity log cannot be written', async () => {
    const env = makeEnv({ logFails: true })
    const res = await worker.fetch(req('/', { navigate: true, cookie: await signedCookie(ID) }), env)
    expect(res.status).toBe(200)
    expect(env.calls.assets).toEqual(['/'])
  })
  it('a missing secret fails closed', async () => {
    const env = { ...makeEnv(), SESSION_SECRET: undefined }
    const res = await worker.fetch(req('/', { navigate: true, cookie: await signedCookie(ID) }), env)
    expect(res.status).toBe(503)
  })
})
