import type {
  Household,
  HouseholdResponse,
  MemorialTask,
  MemoryEntry,
  MemoryMediaItem,
  PreparationAssignee,
} from '../types/app'

export type PlanId = 'small' | 'big' | 'payg'
export interface AuthUser {
  id: string
  email: string | null
  full_name: string | null
  phone?: string | null
  avatar_path?: string | null
  must_change_password: boolean
  /** Chỉ có sau khi chọn gia phả. */
  role?: 'Admin' | 'Member'
  family_owner_id?: string
  family_name?: string
  family_lineage_name?: string | null
  family_hometown?: string | null
  family_avatar_url?: string | null
  plan?: PlanId
  plan_code?: string
  member_limit?: number | null
}
export interface FamilyChoice { family_id: string; name: string; role: 'Admin' | 'Member'; is_locked: boolean; plan: PlanId; member_count: number }
export interface Plan { id: PlanId; name: string; tagline: string; price: number; price_unit: string; member_limit: number | null; highlight?: boolean; features: string[] }
export interface CheckoutResult {
  order_code?: number
  provider?: 'mock' | 'payos'
  status?: 'pending' | 'paid' | 'failed' | 'expired'
  family_id: string | null
  family_name: string
  plan: PlanId
  amount: number
  seat_count?: number
  email: string
  temp_password: string | null
  checkout_url?: string | null
  qr_code?: string | null
  expires_at?: string | null
  sandbox?: boolean
  invite_sent?: boolean
}

export interface OrderStatusResult {
  order_code: number
  provider: 'mock' | 'payos' | 'vnpay' | 'sepay'
  status: 'pending' | 'paid' | 'failed' | 'expired' | 'refunded'
  plan: PlanId
  seat_count: number
  amount: number
  family_name: string
  family_id: string | null
  sandbox: boolean
  expires_at: string
  paid_at: string | null
}

export interface AuthSession {
  access_token: string
  refresh_token: string
  expires_at: number | null
  user: AuthUser
}

const SESSION_STORAGE_KEY = 'huong_hoa_session'
const V2_SESSION_STORAGE_KEY = 'huong_hoa_v2_session'
// Gia phả đang mở (gửi kèm mọi request) và gia phả mở lần trước (chỉ để chọn sẵn).
const FAMILY_STORAGE_KEY = 'huong_hoa_family'
const LAST_FAMILY_STORAGE_KEY = 'huong_hoa_last_family'
function readStorage(key: string) { try { return window.localStorage.getItem(key) } catch { return null } }
function writeStorage(key: string, value: string | null) {
  try { if (value) window.localStorage.setItem(key, value); else window.localStorage.removeItem(key) } catch { /* privacy mode */ }
}
function isV2SessionActive(): boolean {
  return Boolean(readStorage(V2_SESSION_STORAGE_KEY))
}
function resolveWorkspacePath(path: string): string {
  if (!isV2SessionActive()) return path
  if (path === '/api/auth/session') return '/api/v2/workspace/auth/session'
  if (
    path.startsWith('/api/family') ||
    path.startsWith('/api/preparations') ||
    path.startsWith('/api/memories') ||
    path.startsWith('/api/accounts')
  ) {
    return path.replace(/^\/api\//, '/api/v2/workspace/')
  }
  return path
}
function familyHeader(): Record<string, string> {
  const family = readStorage(FAMILY_STORAGE_KEY)
  return family ? { 'x-family-id': family } : {}
}
const API_BASE = (import.meta.env.VITE_API_URL as string | undefined)?.replace(/\/$/, '') ?? ''

function readStoredSession(): AuthSession | null {
  try {
    // Ưu tiên phiên v2 nếu đang đăng nhập v2 để không bao giờ đọc nhầm token v1 cũ.
    const rawV2 = window.localStorage.getItem(V2_SESSION_STORAGE_KEY)
    if (rawV2) {
      const parsedV2 = JSON.parse(rawV2) as Partial<AuthSession>
      if (parsedV2.access_token && parsedV2.refresh_token && parsedV2.user?.id) {
        return parsedV2 as AuthSession
      }
    }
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
  const refreshUrl = isV2SessionActive() ? `${API_BASE}/api/v2/auth/refresh` : `${API_BASE}/api/auth/refresh`
  const response = await fetch(refreshUrl, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...familyHeader() },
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
  if (isV2SessionActive()) writeStorage(V2_SESSION_STORAGE_KEY, JSON.stringify(data.session))
  else writeStoredSession(data.session)
  return data.session
}

export class ApiError extends Error { constructor(message: string, public status: number, public code?: string) { super(message) } }
function expireSession(message: string) {
  writeStoredSession(null)
  writeStorage(V2_SESSION_STORAGE_KEY, null)
  window.dispatchEvent(new CustomEvent('huong-hoa-session-ended', { detail: message }))
}
let refreshInFlight: Promise<AuthSession | null> | null = null
async function sendWithAuthRetry(
  path: string,
  init: RequestInit = {},
  authRequired = true,
): Promise<Response> {
  const targetPath = resolveWorkspacePath(path)
  const send = (token?: string) => {
    const headers = new Headers(init.headers)
    const isFormData = typeof FormData !== 'undefined' && init.body instanceof FormData
    if (init.body && !isFormData && !headers.has('Content-Type')) {
      headers.set('Content-Type', 'application/json')
    }
    if (token) {
      headers.set('Authorization', `Bearer ${token}`)
      for (const [name, value] of Object.entries(familyHeader())) headers.set(name, value)
    }
    return fetch(`${API_BASE}${targetPath}`, { ...init, headers })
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
    if (authRequired && response.status === 401) {
      expireSession(message)
    } else if (authRequired && payload.code === 'ACCESS_REVOKED') {
      writeStorage(FAMILY_STORAGE_KEY, null)
      if (!isV2SessionActive()) expireSession(message)
    }
    throw new ApiError(message, response.status, payload.code)
  }

  return response
}

export async function apiRequest<T>(path: string, init: RequestInit = {}, authRequired = true): Promise<T> {
  const response = await sendWithAuthRetry(path, init, authRequired)
  return readApiJson<T>(response)
}

export async function apiBlob(
  path: string,
  init: RequestInit = {},
  authRequired = true,
): Promise<{ blob: Blob; filename: string | null }> {
  const response = await sendWithAuthRetry(path, init, authRequired)
  const disposition = response.headers.get('content-disposition') ?? ''
  const match = disposition.match(/filename\*?=(?:UTF-8''|")?([^";\r\n"]+)/i)
  const filename = match?.[1] ? decodeURIComponent(match[1].replace(/"$/g, '')) : null
  return { blob: await response.blob(), filename }
}

export function triggerBlobDownload(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob)
  const anchor = document.createElement('a')
  anchor.href = url
  anchor.download = filename
  document.body.appendChild(anchor)
  anchor.click()
  anchor.remove()
  window.setTimeout(() => URL.revokeObjectURL(url), 1000)
}

export const authApi = {
  storedSession: readStoredSession,
  activeFamily: () => readStorage(FAMILY_STORAGE_KEY),
  lastFamily: () => readStorage(LAST_FAMILY_STORAGE_KEY),
  async families(): Promise<FamilyChoice[]> {
    return apiRequest<FamilyChoice[]>('/api/auth/families')
  },
  /** Mở một gia phả: lưu lựa chọn rồi hỏi lại quyền của mình trong gia đình đó. */
  async selectFamily(familyId: string): Promise<AuthSession | null> {
    writeStorage(FAMILY_STORAGE_KEY, familyId)
    writeStorage(LAST_FAMILY_STORAGE_KEY, familyId)
    try { return await authApi.restoreSession() } catch (error) { writeStorage(FAMILY_STORAGE_KEY, null); throw error }
  },
  async changePassword(password: string): Promise<AuthSession | null> {
    // Đổi mật khẩu làm phiên cũ hết hạn; server trả phiên mới đăng nhập bằng mật khẩu mới.
    const { session } = await apiRequest<{ session: AuthSession }>('/api/auth/password', { method: 'POST', body: JSON.stringify({ password }) })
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
      // Không ghi đè huong_hoa_session khi đang ở phiên v2 (tránh lưu sót token khi đổi tài khoản).
      if (!isV2SessionActive()) writeStoredSession(updated)
      return updated
    } catch (error) {
      if (error instanceof ApiError && error.status === 401) {
        writeStoredSession(null)
        writeStorage(V2_SESSION_STORAGE_KEY, null)
      }
      throw error
    }
  },

  async login(email: string, password: string): Promise<AuthSession> {
    const { session } = await apiRequest<{ session: AuthSession }>(
      '/api/auth/login',
      { method: 'POST', body: JSON.stringify({ email, password }) },
      false,
    )
    writeStorage(FAMILY_STORAGE_KEY, null)
    writeStoredSession(session)
    return session
  },

  async logout(): Promise<void> {
    const stored = readStoredSession()
    try {
      if (stored) {
        await apiRequest<{ ok: boolean }>('/api/auth/logout', { method: 'POST' })
      }
    } finally {
      writeStorage(FAMILY_STORAGE_KEY, null)
      writeStoredSession(null)
    }
  },
}

export const plansApi = {
  list: () => apiRequest<Plan[]>('/api/plans', {}, false),
  checkout: (body: { plan_id: PlanId; family_name: string; email: string; full_name: string; idempotency_key: string; seat_count?: number }) =>
    apiRequest<CheckoutResult>('/api/plans/checkout', { method: 'POST', body: JSON.stringify(body) }, false),
  getOrder: (orderCode: number | string) =>
    apiRequest<OrderStatusResult>(`/api/plans/orders/${encodeURIComponent(String(orderCode))}`, {}, false),
}

export const calendarApi = {
  downloadIcs: (year: number, occasionKey?: string) => {
    const search = new URLSearchParams({ year: String(year) })
    if (occasionKey) search.set('occasion_key', occasionKey)
    return apiBlob(`/api/family/memorials.ics?${search.toString()}`)
  },
}

export interface PreparationsListResponse {
  tasks: MemorialTask[]
  households: Household[]
}

export interface CreateMemorialTaskBody {
  occasion_key: string
  title: string
  due?: string
  done?: boolean
  assigned_to?: string | null
}

export interface UpdateMemorialTaskBody {
  title?: string
  due?: string
  done?: boolean
  assigned_to?: string | null
}

export interface CreateMemorialHouseholdBody {
  occasion_key: string
  name: string
  invited?: boolean
  response?: HouseholdResponse
  people?: number | '' | null
}

export interface UpdateMemorialHouseholdBody {
  name?: string
  invited?: boolean
  response?: HouseholdResponse
  people?: number | '' | null
}

export const preparationsApi = {
  list: (occasionKey?: string) => {
    const query = occasionKey ? `?occasion_key=${encodeURIComponent(occasionKey)}` : ''
    return apiRequest<PreparationsListResponse>(`/api/preparations${query}`)
  },
  listAssignees: () =>
    apiRequest<PreparationAssignee[]>('/api/preparations/assignees'),
  createTask: (body: CreateMemorialTaskBody) =>
    apiRequest<MemorialTask>('/api/preparations/tasks', {
      method: 'POST',
      body: JSON.stringify(body),
    }),
  updateTask: (id: string, body: UpdateMemorialTaskBody) =>
    apiRequest<MemorialTask>(`/api/preparations/tasks/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: JSON.stringify(body),
    }),
  updateTaskStatus: (id: string, done: boolean) =>
    apiRequest<MemorialTask>(`/api/preparations/tasks/${encodeURIComponent(id)}/status`, {
      method: 'PATCH',
      body: JSON.stringify({ done }),
    }),
  deleteTask: (id: string) =>
    apiRequest<{ ok: true; id: string }>(`/api/preparations/tasks/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    }),
  createHousehold: (body: CreateMemorialHouseholdBody) =>
    apiRequest<Household>('/api/preparations/households', {
      method: 'POST',
      body: JSON.stringify(body),
    }),
  updateHousehold: (id: string, body: UpdateMemorialHouseholdBody) =>
    apiRequest<Household>(`/api/preparations/households/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: JSON.stringify(body),
    }),
  deleteHousehold: (id: string) =>
    apiRequest<{ ok: true; id: string }>(`/api/preparations/households/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    }),
}

export interface MemoriesListResponse {
  memories: MemoryEntry[]
  total: number
  page: number
  limit: number
}

export interface SaveMemoryBody {
  occasionKey: string
  occasionTitle?: string
  title: string
  content: string
  media?: MemoryMediaItem[]
}

export interface UpdateMemoryBody {
  occasionKey?: string
  occasionTitle?: string
  title?: string
  content?: string
  media?: MemoryMediaItem[]
}

export const memoriesApi = {
  list: (params?: { occasionKey?: string; page?: number; limit?: number }) => {
    const search = new URLSearchParams()
    if (params?.occasionKey && params.occasionKey !== 'all') {
      search.set('occasion_key', params.occasionKey)
    }
    if (params?.page !== undefined) search.set('page', String(params.page))
    if (params?.limit !== undefined) search.set('limit', String(params.limit))
    const qs = search.toString()
    return apiRequest<MemoriesListResponse>(`/api/memories${qs ? `?${qs}` : ''}`)
  },
  uploadMedia: (file: File) => {
    const formData = new FormData()
    formData.append('file', file)
    return apiRequest<MemoryMediaItem>('/api/memories/media', {
      method: 'POST',
      body: formData,
    })
  },
  getSignedMediaUrl: (path: string) =>
    apiRequest<{ path: string; url: string }>(
      `/api/memories/media/signed-url?path=${encodeURIComponent(path)}`,
    ),
  create: (body: SaveMemoryBody) =>
    apiRequest<MemoryEntry>('/api/memories', {
      method: 'POST',
      body: JSON.stringify(body),
    }),
  update: (id: string, body: UpdateMemoryBody) =>
    apiRequest<MemoryEntry>(`/api/memories/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: JSON.stringify(body),
    }),
  remove: (id: string) =>
    apiRequest<{ ok: true; id: string }>(`/api/memories/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    }),
  toggleLike: (id: string) =>
    apiRequest<{ id: string; liked: boolean; likes: number }>(
      `/api/memories/${encodeURIComponent(id)}/like`,
      { method: 'POST' },
    ),
}

export const formatVnd = (amount: number) => amount.toLocaleString('vi-VN') + 'đ'

