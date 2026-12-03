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

function makeEnv({ sessionActive = true, email = 'someone@cyclogroup.com.au' } = {}) {
  const calls = { db: 0, assets: [] }
  return {
    calls,
    SESSION_SECRET: SECRET,
    ASSETS: { fetch: async (req) => (calls.assets.push(new URL(req.url).pathname), new Response('file', { headers: { 'Cache-Control': 'public' } })) },
    CORE: {
      prepare: (sql) => ({
        bind: () => ({
          first: async () => {
            calls.db++
            if (sql.startsWith('UPDATE')) return sessionActive ? { user_id: 'u1' } : null
            return { id: 'u1', email }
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
  it('a missing secret fails closed', async () => {
    const env = { ...makeEnv(), SESSION_SECRET: undefined }
    const res = await worker.fetch(req('/', { navigate: true, cookie: await signedCookie(ID) }), env)
    expect(res.status).toBe(503)
  })
})
