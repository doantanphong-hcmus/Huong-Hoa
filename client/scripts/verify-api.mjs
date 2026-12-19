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
  const { apiRequest, authApi, plansApi, calendarApi, preparationsApi, memoriesApi } = await server.ssrLoadModule('/src/lib/api.ts')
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
  globalThis.window = { localStorage: { getItem: key => storage.get(key) ?? null, setItem: (key, value) => storage.set(key, value), removeItem: key => storage.delete(key) } }
  const session = { access_token: 'token', refresh_token: 'refresh', user: { id: 'user-1' } }
  storage.set('huong_hoa_session', JSON.stringify(session))
  let sentFamily
  globalThis.fetch = async (_url, init) => { sentFamily = new Headers(init?.headers).get('x-family-id'); return Response.json({ user: { id: 'user-1', role: 'Admin', family_owner_id: 'fam-1' } }) }
  assert.equal((await authApi.selectFamily('fam-1')).user.role, 'Admin')
  assert.equal(sentFamily, 'fam-1')
  assert.equal(authApi.activeFamily(), 'fam-1')
  globalThis.fetch = async () => Response.json({ message: 'Máy chủ bận' }, { status: 503 })
  await assert.rejects(authApi.selectFamily('fam-2'), /Máy chủ bận/)
  assert.equal(authApi.activeFamily(), null, 'a failed pick must not leave a half-selected family')
  assert.equal(authApi.lastFamily(), 'fam-2')
  assert.equal(JSON.parse(storage.get('huong_hoa_session')).user.id, 'user-1')
  storage.set('huong_hoa_family', 'fam-1')
  globalThis.fetch = async () => Response.json({ session: { ...session, user: { id: 'user-2' } } })
  await authApi.login('a@b.vn', 'secret')
  assert.equal(authApi.activeFamily(), null, 'every login goes through the family picker')
  storage.set('huong_hoa_family', 'fam-1')
  let capturedRequest
  globalThis.fetch = async (url, init) => {
    capturedRequest = {
      url: String(url),
      method: init?.method ?? 'GET',
      headers: new Headers(init?.headers),
      body: init?.body,
    }
    return Response.json({ ok: true, tasks: [], households: [], memories: [], total: 0, page: 1, limit: 4 })
  }
  await preparationsApi.list('mem-1:2026:regular')
  assert.equal(capturedRequest.url, '/api/preparations?occasion_key=mem-1%3A2026%3Aregular')
  assert.equal(capturedRequest.headers.get('x-family-id'), 'fam-1')

  await preparationsApi.listAssignees()
  assert.equal(capturedRequest.url, '/api/preparations/assignees')
  assert.equal(capturedRequest.headers.get('x-family-id'), 'fam-1')

  await preparationsApi.updateTaskStatus('task-1', true)
  assert.equal(capturedRequest.url, '/api/preparations/tasks/task-1/status')
  assert.equal(capturedRequest.method, 'PATCH')
  assert.equal(capturedRequest.body, JSON.stringify({ done: true }))

  await memoriesApi.list({ occasionKey: 'Giỗ Cụ', page: 2, limit: 4 })
  assert.equal(capturedRequest.url, '/api/memories?occasion_key=Gi%E1%BB%97+C%E1%BB%A5&page=2&limit=4')

  const sampleFile = new File(['abc'], 'photo.png', { type: 'image/png' })
  await memoriesApi.uploadMedia(sampleFile)
  assert.equal(capturedRequest.url, '/api/memories/media')
  assert.equal(capturedRequest.method, 'POST')
  assert.equal(capturedRequest.body instanceof FormData, true)
  assert.equal(capturedRequest.headers.has('Content-Type'), false)

  await memoriesApi.getSignedMediaUrl('fam-1/user-1/photo.png')
  assert.equal(capturedRequest.url, '/api/memories/media/signed-url?path=fam-1%2Fuser-1%2Fphoto.png')

  await memoriesApi.toggleLike('mem-uuid')
  assert.equal(capturedRequest.url, '/api/memories/mem-uuid/like')
  assert.equal(capturedRequest.method, 'POST')

  await plansApi.checkout({
    plan_id: 'payg',
    family_name: 'Họ Nguyễn',
    email: 'a@b.vn',
    full_name: 'Nguyễn A',
    idempotency_key: 'idem-client-1',
    seat_count: 5,
  })
  assert.equal(capturedRequest.url, '/api/plans/checkout')
  assert.equal(capturedRequest.method, 'POST')
  assert.equal(JSON.parse(capturedRequest.body).idempotency_key, 'idem-client-1')
  assert.equal(JSON.parse(capturedRequest.body).seat_count, 5)

  await plansApi.getOrder(100001)
  assert.equal(capturedRequest.url, '/api/plans/orders/100001')
  assert.equal(capturedRequest.method, 'GET')

  globalThis.fetch = async (url, init) => {
    capturedRequest = {
      url: String(url),
      method: init?.method ?? 'GET',
      headers: new Headers(init?.headers),
      body: init?.body,
    }
    return new Response('BEGIN:VCALENDAR\r\nEND:VCALENDAR\r\n', {
      status: 200,
      headers: {
        'Content-Type': 'text/calendar; charset=utf-8',
        'Content-Disposition': 'attachment; filename="huong-hoa-lich-gio-2026.ics"',
      },
    })
  }
  const icsYear = await calendarApi.downloadIcs(2026)
  assert.equal(capturedRequest.url, '/api/family/memorials.ics?year=2026')
  assert.equal(capturedRequest.headers.get('x-family-id'), 'fam-1')
  assert.equal(icsYear.filename, 'huong-hoa-lich-gio-2026.ics')

  await calendarApi.downloadIcs(2026, 'm1:2026:regular')
  assert.equal(capturedRequest.url, '/api/family/memorials.ics?year=2026&occasion_key=m1%3A2026%3Aregular')

  console.log('API response check passed: HTML, JSON, malformed JSON, login errors, family selection, preparations and memories contracts')
} finally {
  globalThis.fetch = originalFetch
  globalThis.window = originalWindow
  await server.close()
}
