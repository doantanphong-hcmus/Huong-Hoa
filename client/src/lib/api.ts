export interface AuthUser {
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

async function refreshStoredSession(refreshToken: string): Promise<AuthSession | null> {
  const response = await fetch(`${API_BASE}/api/auth/refresh`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ refresh_token: refreshToken }),
  })
  if (!response.ok) {
    writeStoredSession(null)
    return null
  }
  const data = (await response.json()) as { session: AuthSession }
  writeStoredSession(data.session)
  return data.session
}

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
    const refreshed = await refreshStoredSession(session.refresh_token)
    if (refreshed) {
      response = await send(refreshed.access_token)
    }
  }

  if (!response.ok) {
    if (response.status === 401 && authRequired) writeStoredSession(null)
    throw new Error(await parseErrorMessage(response))
  }

  return (await response.json()) as T
}

export function getStoredUser(): AuthUser | null {
  return readStoredSession()?.user ?? null
}

export const authApi = {
  async restoreSession(): Promise<AuthSession | null> {
    const stored = readStoredSession()
    if (!stored) return null
    try {
      const { user } = await apiRequest<{ user: AuthUser }>('/api/auth/session')
      const updated = { ...readStoredSession()!, user }
      writeStoredSession(updated)
      return updated
    } catch {
      writeStoredSession(null)
      return null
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

