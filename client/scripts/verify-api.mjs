import assert from 'node:assert/strict'
import { fileURLToPath } from 'node:url'
import { createServer } from 'vite'

const server = await createServer({
  root: fileURLToPath(new URL('..', import.meta.url)),
  server: { middlewareMode: true },
  appType: 'custom'
})
const originalFetch = globalThis.fetch
try {
  const { apiRequest } = await server.ssrLoadModule('/src/lib/api.ts')
  const request = () => apiRequest('/api/auth/login', {}, false)
  globalThis.fetch = async () => new Response('<!doctype html><html></html>', { headers: { 'Content-Type': 'text/html' } })
  await assert.rejects(request(), /Không kết nối đúng máy chủ dữ liệu/)
  globalThis.fetch = async () => Response.json({ session: { user: { role: 'Member' } } })
  assert.equal((await request()).session.user.role, 'Member')
  globalThis.fetch = async () => new Response('{invalid', { headers: { 'Content-Type': 'application/json' } })
  await assert.rejects(request(), /Máy chủ trả về dữ liệu không hợp lệ/)
  globalThis.fetch = async () => Response.json({ message: 'Sai thông tin đăng nhập.' }, { status: 401 })
  await assert.rejects(request(), /Sai thông tin đăng nhập/)
  console.log('API response check passed: HTML, JSON, malformed JSON and login errors')
} finally {
  globalThis.fetch = originalFetch
  await server.close()
}
