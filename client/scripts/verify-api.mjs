import assert from 'node:assert/strict'
import { fileURLToPath } from 'node:url'
import { createServer } from 'vite'

const server = await createServer({
  root: fileURLToPath(new URL('..', import.meta.url)),
  server: { middlewareMode: true },
  appType: 'custom'
})
const originalFetch = globalThis.fetch
const originalWindow = globalThis.window
try {
  const { apiRequest, authApi } = await server.ssrLoadModule('/src/lib/api.ts')
  const request = () => apiRequest('/api/auth/login', {}, false)
  globalThis.fetch = async () => new Response('<!doctype html><html></html>', { headers: { 'Content-Type': 'text/html' } })
  await assert.rejects(request(), /Không kết nối đúng máy chủ dữ liệu/)
  globalThis.fetch = async () => Response.json({ session: { user: { role: 'Member' } } })
  assert.equal((await request()).session.user.role, 'Member')
  globalThis.fetch = async () => new Response('{invalid', { headers: { 'Content-Type': 'application/json' } })
  await assert.rejects(request(), /Máy chủ trả về dữ liệu không hợp lệ/)
  globalThis.fetch = async () => Response.json({ message: 'Sai thông tin đăng nhập.' }, { status: 401 })
  await assert.rejects(request(), /Sai thông tin đăng nhập/)
  const storage = new Map()
  globalThis.window = { localStorage: { getItem: key => storage.get(key), setItem: (key, value) => storage.set(key, value), removeItem: key => storage.delete(key) } }
  const oldSession = { access_token: 'old', refresh_token: 'old-refresh', user: { id: 'old-user' } }
  storage.set('huong_hoa_session', JSON.stringify(oldSession))
  const invitationSession = { access_token: 'invited', refresh_token: 'invited-refresh', user: { id: 'invited-user' } }
  globalThis.fetch = async () => Response.json({ session: invitationSession })
  const invitation = await authApi.openInvitation({ token_hash: 'once' })
  assert.equal(JSON.parse(storage.get('huong_hoa_session')).user.id, 'old-user')
  globalThis.fetch = async () => Response.json({ message: 'Weak password' }, { status: 400 })
  await assert.rejects(authApi.activate({ ...invitation, password: 'weak-password' }), /Weak password/)
  assert.equal(JSON.parse(storage.get('huong_hoa_session')).user.id, 'old-user')
  globalThis.fetch = async () => Response.json({ session: invitationSession })
  await authApi.activate({ access_token: invitation.access_token, refresh_token: invitation.refresh_token, password: 'strong-password' })
  assert.equal(JSON.parse(storage.get('huong_hoa_session')).user.id, 'invited-user')
  authApi.clearSession()
  assert.equal(storage.has('huong_hoa_session'), false)
  console.log('API response check passed: HTML, JSON, malformed JSON and login errors')
} finally {
  globalThis.fetch = originalFetch
  globalThis.window = originalWindow
  await server.close()
}
