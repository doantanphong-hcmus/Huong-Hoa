export interface Invitation { token_hash?: string; access_token?: string; refresh_token?: string }
export function readInvitation(): Invitation | null {
  const query = new URLSearchParams(window.location.search)
  const hash = new URLSearchParams(window.location.hash.slice(1))
  if (query.get('token_hash') && query.get('type') === 'invite') return { token_hash: query.get('token_hash')! }
  if (hash.get('type') === 'invite' && hash.get('access_token')) return { access_token: hash.get('access_token')!, refresh_token: hash.get('refresh_token') ?? '' }
  return null
}

export interface AuthUser {
  role: 'Admin' | 'Member'
  family_owner_id: string
  id: string
  email: string | null
  full_name: string | null
}

export interface AuthSession {
  access_token: string
  refresh_token: string
  expires_at: number | null
  user: AuthUser
}

const SESSION_STORAGE_KEY = 'huong_hoa_session'
const API_BASE = (import.meta.env.VITE_API_URL as string | undefined)?.replace(/\/$/, '') ?? ''

function readStoredSession(): AuthSession | null {
  try {
    const raw = window.localStorage.getItem(SESSION_STORAGE_KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw) as Partial<AuthSession>
    if (!parsed.access_token || !parsed.refresh_token || !parsed.user?.id) return null
    return parsed as AuthSession
  } catch {
    return null
  }
}

function writeStoredSession(session: AuthSession | null) {
  try {
    if (!session) window.localStorage.removeItem(SESSION_STORAGE_KEY)
    else window.localStorage.setItem(SESSION_STORAGE_KEY, JSON.stringify(session))
  } catch {
    // Ignore storage quota / privacy mode errors.
  }
}

async function parseErrorMessage(response: Response): Promise<string> {
  try {
    const payload = (await response.json()) as { message?: string | string[] }
    if (Array.isArray(payload.message)) return payload.message.join(', ')
    if (typeof payload.message === 'string' && payload.message.trim()) return payload.message
  } catch {
    // Fall back to status text when body is not JSON.
  }
  return `Yêu cầu thất bại (${response.status}).`
}

async function readApiJson<T>(response: Response): Promise<T> {
  if (!response.headers.get('content-type')?.includes('application/json')) {
    throw new Error('Không kết nối đúng máy chủ dữ liệu. Vui lòng tải lại trang và thử lại.')
  }
  try { return await response.json() as T }
  catch { throw new Error('Máy chủ trả về dữ liệu không hợp lệ. Vui lòng thử lại.') }
}

async function refreshStoredSession(refreshToken: string): Promise<AuthSession | null> {
  const response = await fetch(`${API_BASE}/api/auth/refresh`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ refresh_token: refreshToken }),
  })
  if (!response.ok) {
    const payload = await response.clone().json().catch(() => ({})) as { code?: string }
    const message = await parseErrorMessage(response)
    if (response.status === 401 || payload.code === 'ACCESS_REVOKED') expireSession(message)
    throw new ApiError(message, response.status, payload.code)
  }
  const data = await readApiJson<{ session: AuthSession }>(response)
  if (readStoredSession()?.refresh_token !== refreshToken) return readStoredSession()
  writeStoredSession(data.session)
  return data.session
}

export class ApiError extends Error { constructor(message: string, public status: number, public code?: string) { super(message) } }
function expireSession(message: string) {
  writeStoredSession(null)
  window.dispatchEvent(new CustomEvent('huong-hoa-session-ended', { detail: message }))
}
let refreshInFlight: Promise<AuthSession | null> | null = null
export async function apiRequest<T>(path: string, init: RequestInit = {}, authRequired = true): Promise<T> {
  const send = (token?: string) => {
    const headers = new Headers(init.headers)
    const isFormData = typeof FormData !== 'undefined' && init.body instanceof FormData
    if (init.body && !isFormData && !headers.has('Content-Type')) {
      headers.set('Content-Type', 'application/json')
    }
    if (token) headers.set('Authorization', `Bearer ${token}`)
    return fetch(`${API_BASE}${path}`, { ...init, headers })
  }

  const session = authRequired ? readStoredSession() : null
  if (authRequired && !session) throw new Error('Phiên đăng nhập không tồn tại.')

  let response: Response
  try {
    response = await send(session?.access_token)
  } catch (error) {
    if (error instanceof TypeError) {
      throw new Error('Không kết nối được tới máy chủ backend. Hãy kiểm tra server đang chạy ở cổng 3000.')
    }
    throw error
  }

  if (response.status === 401 && authRequired && session?.refresh_token) {
    refreshInFlight ??= refreshStoredSession(session.refresh_token).finally(() => { refreshInFlight = null })
    const refreshed = await refreshInFlight
    if (refreshed) {
      response = await send(refreshed.access_token)
    }
  }

  if (!response.ok) {
    const payload = await response.clone().json().catch(() => ({})) as { code?: string }
    const message = await parseErrorMessage(response)
    if (authRequired && (response.status === 401 || payload.code === 'ACCESS_REVOKED')) expireSession(message)
    throw new ApiError(message, response.status, payload.code)
  }

  return readApiJson<T>(response)
}

export function getStoredUser(): AuthUser | null {
  return readStoredSession()?.user ?? null
}

export const authApi = {
  async activate(body: { token_hash?: string; access_token?: string; refresh_token?: string; password: string }): Promise<AuthSession> {
    const { session } = await apiRequest<{ session: AuthSession }>('/api/auth/activate', { method: 'POST', body: JSON.stringify(body) }, false)
    writeStoredSession(session)
    return session
  },
  async restoreSession(): Promise<AuthSession | null> {
    const stored = readStoredSession()
    if (!stored) return null
    try {
      const { user } = await apiRequest<{ user: AuthUser }>('/api/auth/session')
      const current = readStoredSession()
      if (!current || current.user.id !== stored.user.id) return current
      const updated = { ...current, user }
      writeStoredSession(updated)
      return updated
    } catch (error) {
      if (error instanceof ApiError && (error.status === 401 || error.code === 'ACCESS_REVOKED')) writeStoredSession(null)
      throw error
    }
  },

  async login(email: string, password: string): Promise<AuthSession> {
    const { session } = await apiRequest<{ session: AuthSession }>(
      '/api/auth/login',
      { method: 'POST', body: JSON.stringify({ email, password }) },
      false,
    )
    writeStoredSession(session)
    return session
  },

  async register(email: string, password: string, name: string): Promise<{ session: AuthSession | null }> {
    const data = await apiRequest<{ session: AuthSession | null }>(
      '/api/auth/register',
      { method: 'POST', body: JSON.stringify({ email, password, name }) },
      false,
    )
    if (data.session) writeStoredSession(data.session)
    return { session: data.session }
  },

  async logout(): Promise<void> {
    const stored = readStoredSession()
    try {
      if (stored) {
        await apiRequest<{ ok: boolean }>('/api/auth/logout', { method: 'POST' })
      }
    } finally {
      writeStoredSession(null)
    }
  },
}

