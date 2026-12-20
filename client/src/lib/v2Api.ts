const API_BASE = (import.meta.env.VITE_API_URL as string | undefined)?.replace(/\/$/, '') ?? ''
const V2_SESSION_KEY = 'huong_hoa_v2_session'

export type V2Role = 'owner' | 'admin' | 'treasurer' | 'editor' | 'member'
export type V2RegionDialect = 'north' | 'central' | 'south'

export interface V2User {
  id: string
  email: string
  full_name: string
  phone: string | null
  avatar_path?: string | null
  must_change_password: boolean
  email_verified_at: string | null
  ui_preferences: { elderlyMode?: boolean; highContrast?: boolean }
}

export interface V2Session {
  access_token: string
  refresh_token: string
  expires_at: number
  user: V2User
}

export interface V2FamilySummary {
  id: string
  slug: string
  name: string
  lineage_name: string | null
  hometown: string | null
  region_dialect: V2RegionDialect
  ancestral_house_address?: string | null
  avatar_url?: string | null
  role: V2Role
  membership_status: 'active' | 'locked' | 'removed'
  plan_code: string
  plan_name: string
  subscription_status: 'free' | 'active' | 'grace_period' | 'downgraded' | 'lifetime'
  current_period_end: string | null
  member_count: number
  active_seat_count: number
}

export interface V2PlanCatalogItem {
  code: string
  name: string
  billing_cycle: 'free' | 'monthly' | 'yearly' | 'lifetime'
  price_vnd: number
  seat_limit: number | null
  profile_limit: number | null
  storage_mb_limit: number
  features: Record<string, boolean>
  sort_order: number
}

export interface V2AddonCatalogItem {
  code: string
  name: string
  addon_type: 'seat' | 'storage'
  unit_amount: number
  yearly_price_vnd: number
}

export interface V2Entitlements {
  family_id: string
  plan_code: string
  plan_name: string
  status: 'free' | 'active' | 'grace_period' | 'downgraded' | 'lifetime'
  base_seat_limit: number | null
  effective_seat_limit: number | null
  used_active_seats: number
  effective_profile_limit: number | null
  used_profiles: number
  effective_storage_mb: number
  used_storage_mb: number
  features: Record<string, boolean>
  current_period_end: string | null
  grace_period_end: string | null
  is_downgraded: boolean
}

export interface V2MemorialPreview {
  id: string
  date: string
  title: string
  lunar: string
  place: string
  kind: string
  note: string
  time: string
  eve_date: string
  eve_lunar: string
  eve_time: string
}

export interface V2BillingOrder {
  order_code: number
  public_token: string
  family_id?: string
  order_type: 'upgrade' | 'renewal' | 'addon_seat' | 'addon_storage' | 'lifetime'
  target_plan_code: string | null
  addon_code: string | null
  target_name?: string
  quantity: number
  subtotal_vnd: number
  proration_credit_vnd: number
  total_vnd: number
  provider: 'mock' | 'payos' | 'vnpay' | 'sepay'
  status: 'pending' | 'paid' | 'failed' | 'expired' | 'late_paid_review' | 'refunded'
  qr_code: string | null
  checkout_url: string | null
  expires_at: string
  paid_at?: string | null
  created_at?: string
  family_name?: string
  family_hometown?: string | null
  buyer_name?: string
  buyer_email?: string
  billing_cycle?: string | null
  seat_limit?: number | null
  sandbox?: boolean
  share_pay_path?: string
}

export interface V2ErrorPayload {
  message?: string | string[]
  code?: string
  field?: string
  retryAfterSeconds?: number
  remainingAttempts?: number
  email?: string
}

export class V2ApiError extends Error {
  constructor(
    message: string,
    public status: number,
    public code?: string,
    public field?: string,
    public retryAfterSeconds?: number,
    public remainingAttempts?: number,
    public email?: string,
  ) {
    super(message)
  }
}

export function readV2Session(): V2Session | null {
  try {
    const raw = window.localStorage.getItem(V2_SESSION_KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw) as Partial<V2Session>
    if (!parsed.access_token || !parsed.refresh_token || !parsed.user?.id) return null
    return parsed as V2Session
  } catch {
    return null
  }
}

export function writeV2Session(session: V2Session | null) {
  try {
    // Luôn xóa key phiên v1 cũ để tránh đè token giữa 2 tài khoản khi đăng xuất/đăng nhập lại.
    window.localStorage.removeItem('huong_hoa_session')
    if (!session) window.localStorage.removeItem(V2_SESSION_KEY)
    else window.localStorage.setItem(V2_SESSION_KEY, JSON.stringify(session))
  } catch {
    // ignore storage errors
  }
}

function expireV2Session(message: string) {
  writeV2Session(null)
  window.dispatchEvent(new CustomEvent('huong-hoa-v2-session-ended', { detail: message }))
}

let refreshPromise: Promise<V2Session | null> | null = null

async function refreshV2(refreshToken: string): Promise<V2Session | null> {
  const res = await fetch(`${API_BASE}/api/v2/auth/refresh`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ refresh_token: refreshToken }),
  })
  if (!res.ok) {
    const payload = (await res.json().catch(() => ({}))) as V2ErrorPayload
    const msg = Array.isArray(payload.message)
      ? payload.message.join(', ')
      : payload.message || 'Phiên đăng nhập đã hết hạn.'
    if (res.status === 401) expireV2Session(msg)
    throw new V2ApiError(msg, res.status, payload.code, payload.field)
  }
  const data = (await res.json()) as { session: V2Session }
  writeV2Session(data.session)
  return data.session
}

export async function v2Request<T>(
  path: string,
  init: RequestInit = {},
  authRequired = true,
): Promise<T> {
  const send = (token?: string) => {
    const headers = new Headers(init.headers)
    if (init.body && !headers.has('Content-Type')) {
      headers.set('Content-Type', 'application/json')
    }
    if (token) headers.set('Authorization', `Bearer ${token}`)
    return fetch(`${API_BASE}${path}`, { ...init, headers })
  }

  const session = authRequired ? readV2Session() : null
  if (authRequired && !session) {
    throw new V2ApiError('Vui lòng đăng nhập để tiếp tục.', 401, 'MISSING_TOKEN')
  }

  let res: Response
  try {
    res = await send(session?.access_token)
  } catch (err) {
    if (err instanceof TypeError) {
      throw new V2ApiError(
        'Không kết nối được tới máy chủ backend. Hãy kiểm tra server đang chạy ở cổng 3000.',
        0,
        'NETWORK_ERROR',
      )
    }
    throw err
  }

  if (res.status === 401 && authRequired && session?.refresh_token) {
    refreshPromise ??= refreshV2(session.refresh_token).finally(() => {
      refreshPromise = null
    })
    const refreshed = await refreshPromise
    if (refreshed) {
      res = await send(refreshed.access_token)
    }
  }

  if (!res.ok) {
    const payload = (await res.json().catch(() => ({}))) as V2ErrorPayload
    const message = Array.isArray(payload.message)
      ? payload.message.join(', ')
      : payload.message?.trim() || `Yêu cầu thất bại (${res.status}).`
    if (authRequired && res.status === 401) {
      expireV2Session(message)
    }
    throw new V2ApiError(
      message,
      res.status,
      payload.code,
      payload.field,
      payload.retryAfterSeconds,
      payload.remainingAttempts,
      payload.email,
    )
  }

  return (await res.json()) as T
}

export const v2AuthApi = {
  storedSession: readV2Session,
  signup: (body: { full_name: string; email: string; password: string; confirm_password: string }) =>
    v2Request<{
      ok: boolean
      requires_verification: boolean
      email: string
      expires_in_seconds: number
      dev_otp_preview?: string
    }>('/api/v2/auth/signup', { method: 'POST', body: JSON.stringify(body) }, false),

  verifyOtp: async (email: string, otp: string) => {
    const res = await v2Request<{ session: V2Session; families: V2FamilySummary[] }>(
      '/api/v2/auth/verify-otp',
      { method: 'POST', body: JSON.stringify({ email, otp }) },
      false,
    )
    writeV2Session(res.session)
    return res
  },

  resendOtp: (email: string, purpose: 'signup' | 'reset_password' = 'signup') =>
    v2Request<{ ok: boolean; email: string; dev_otp_preview?: string }>(
      '/api/v2/auth/resend-otp',
      { method: 'POST', body: JSON.stringify({ email, purpose }) },
      false,
    ),

  login: async (email: string, password: string) => {
    const res = await v2Request<{ session: V2Session; families: V2FamilySummary[] }>(
      '/api/v2/auth/login',
      { method: 'POST', body: JSON.stringify({ email, password }) },
      false,
    )
    writeV2Session(res.session)
    return res
  },

  forgotPassword: (email: string) =>
    v2Request<{ ok: boolean; email: string; dev_otp_preview?: string }>(
      '/api/v2/auth/forgot-password',
      { method: 'POST', body: JSON.stringify({ email }) },
      false,
    ),

  resetPassword: async (body: {
    email: string
    otp: string
    password: string
    confirm_password: string
  }) => {
    const res = await v2Request<{ session: V2Session; families: V2FamilySummary[] }>(
      '/api/v2/auth/reset-password',
      { method: 'POST', body: JSON.stringify(body) },
      false,
    )
    writeV2Session(res.session)
    return res
  },

  changePassword: async (body: {
    current_password?: string
    password: string
    confirm_password: string
  }) => {
    const res = await v2Request<{ session: V2Session; families: V2FamilySummary[] }>(
      '/api/v2/auth/change-password',
      { method: 'POST', body: JSON.stringify(body) },
    )
    writeV2Session(res.session)
    return res
  },

  me: () => v2Request<{ user: V2User; families: V2FamilySummary[] }>('/api/v2/auth/me'),

  updateProfile: async (body: {
    full_name?: string
    phone?: string | null
    avatar_path?: string | null
  }) => {
    const res = await v2Request<{ user: V2User }>('/api/v2/auth/profile', {
      method: 'PATCH',
      body: JSON.stringify(body),
    })
    const current = readV2Session()
    if (current) {
      writeV2Session({ ...current, user: res.user })
    }
    return res
  },

  logout: async () => {
    try {
      if (readV2Session()) {
        await v2Request<{ ok: boolean }>('/api/v2/auth/logout', { method: 'POST' })
      }
    } finally {
      writeV2Session(null)
    }
  },
}

export const v2FamiliesApi = {
  list: () => v2Request<V2FamilySummary[]>('/api/v2/families'),
  create: (body: {
    name: string
    lineage_name?: string
    hometown?: string
    region_dialect: V2RegionDialect
    ancestral_house_address?: string
    initial_plan_code?: string
    first_ancestor?: {
      full_name: string
      honorific?: string
      gender: 'male' | 'female'
      death_lunar_day: number
      death_lunar_month: number
      death_lunar_year?: number
    }
  }) =>
    v2Request<{ family: V2FamilySummary & { id: string; slug: string }; first_memorial_preview: V2MemorialPreview | null }>(
      '/api/v2/families',
      { method: 'POST', body: JSON.stringify(body) },
    ),
  update: (
    familyId: string,
    body: {
      name?: string
      lineage_name?: string | null
      hometown?: string | null
      region_dialect?: V2RegionDialect
      ancestral_house_address?: string | null
      avatar_url?: string | null
    },
  ) =>
    v2Request<{ family: V2FamilySummary }>(`/api/v2/families/${encodeURIComponent(familyId)}`, {
      method: 'PATCH',
      body: JSON.stringify(body),
    }),
  joinByCode: (code: string) =>
    v2Request<{ joined?: boolean; already_member?: boolean; family: { id: string; slug: string; name: string } }>(
      '/api/v2/families/join',
      { method: 'POST', body: JSON.stringify({ code }) },
    ),
  overview: (familyId: string, year?: number) =>
    v2Request<{
      family: V2FamilySummary & { ancestral_house_name?: string | null; ancestral_house_address?: string | null }
      role: V2Role
      entitlements: V2Entitlements
      members: Array<{
        id: string
        name: string
        role: string
        generation: number
        death_year: number | null
        honorific: string | null
        lunar_day: number | null
        lunar_month: number | null
        favorite_foods: string[]
      }>
      upcoming_memorials: V2MemorialPreview[]
      warnings: string[]
    }>(`/api/v2/families/${encodeURIComponent(familyId)}/overview${year ? `?year=${year}` : ''}`),

  addMember: (
    familyId: string,
    body: {
      full_name: string
      honorific?: string
      gender: 'male' | 'female'
      generation: number
      birth_year?: number | null
      death_year?: number | null
      is_deceased?: boolean
      death_lunar_day?: number | null
      death_lunar_month?: number | null
      death_lunar_year?: number | null
      favorite_foods?: string[]
      grave_location?: string
    },
  ) =>
    v2Request<{ id: string }>(
      `/api/v2/families/${encodeURIComponent(familyId)}/members`,
      { method: 'POST', body: JSON.stringify(body) },
    ),

  memberships: (familyId: string) =>
    v2Request<{
      memberships: Array<{
        id: string
        user_id: string
        email: string
        full_name: string
        role: V2Role
        status: 'active' | 'locked' | 'removed'
        joined_at: string
      }>
      invitations: Array<{
        id: string
        invite_type: string
        email: string | null
        target_role: V2Role
        max_uses: number
        used_count: number
        expires_at: string
      }>
      entitlements: V2Entitlements
    }>(`/api/v2/families/${encodeURIComponent(familyId)}/memberships`),

  createInvitation: (
    familyId: string,
    body: {
      invite_type: 'join_code' | 'email_link'
      email?: string
      role: 'admin' | 'treasurer' | 'editor' | 'member'
    },
  ) =>
    v2Request<{
      invite_type: string
      join_code?: string
      invite_url?: string
      email?: string
      email_sent?: boolean
      joined_directly?: boolean
    }>(`/api/v2/families/${encodeURIComponent(familyId)}/invitations`, {
      method: 'POST',
      body: JSON.stringify(body),
    }),

  previewInvitation: (code: string) =>
    v2Request<{
      code: string
      family_name: string
      hometown: string | null
      role_label: string
      expires_at: string
    }>(`/api/v2/families/invitations/preview?code=${encodeURIComponent(code)}`, {}, false),

  updateMembership: (
    familyId: string,
    userId: string,
    body: { role?: V2Role; status?: 'active' | 'locked' | 'removed' },
  ) =>
    v2Request<{ ok: true }>(
      `/api/v2/families/${encodeURIComponent(familyId)}/memberships/${encodeURIComponent(userId)}`,
      { method: 'PATCH', body: JSON.stringify(body) },
    ),

  transferOwnership: (familyId: string, newOwnerId: string, password: string) =>
    v2Request<{ ok: true }>(
      `/api/v2/families/${encodeURIComponent(familyId)}/transfer-ownership`,
      { method: 'POST', body: JSON.stringify({ new_owner_id: newOwnerId, password }) },
    ),
}

export const v2BillingApi = {
  catalog: () =>
    v2Request<{ plans: V2PlanCatalogItem[]; addons: V2AddonCatalogItem[] }>(
      '/api/v2/billing/catalog',
      {},
      false,
    ),
  checkoutNewFamily: (body: {
    name: string
    lineage_name?: string
    hometown?: string
    region_dialect: V2RegionDialect
    ancestral_house_address?: string
    target_plan_code: string
    idempotency_key: string
  }) =>
    v2Request<V2BillingOrder>('/api/v2/billing/checkout-new-family', {
      method: 'POST',
      body: JSON.stringify(body),
    }),
  familyBilling: (familyId: string) =>
    v2Request<{
      entitlements: V2Entitlements
      orders: V2BillingOrder[]
    }>(`/api/v2/billing/families/${encodeURIComponent(familyId)}`),
  previewUpgrade: (
    familyId: string,
    body: {
      order_type: 'upgrade' | 'renewal' | 'addon_seat' | 'addon_storage' | 'lifetime'
      target_plan_code?: string
      addon_code?: string
      quantity?: number
    },
  ) =>
    v2Request<{
      order_type: 'upgrade' | 'renewal' | 'addon_seat' | 'addon_storage' | 'lifetime'
      target_name: string
      subtotal_vnd: number
      proration_credit_vnd: number
      total_vnd: number
      note: string
    }>(`/api/v2/billing/families/${encodeURIComponent(familyId)}/preview-upgrade`, {
      method: 'POST',
      body: JSON.stringify(body),
    }),
  createOrder: (
    familyId: string,
    body: {
      order_type: 'upgrade' | 'renewal' | 'addon_seat' | 'addon_storage' | 'lifetime'
      target_plan_code?: string
      addon_code?: string
      quantity?: number
      idempotency_key: string
    },
  ) =>
    v2Request<V2BillingOrder>(
      `/api/v2/billing/families/${encodeURIComponent(familyId)}/orders`,
      { method: 'POST', body: JSON.stringify(body) },
    ),
  getOrderByToken: (publicToken: string) =>
    v2Request<V2BillingOrder>(
      `/api/v2/billing/orders/by-token/${encodeURIComponent(publicToken)}`,
      {},
      false,
    ),
  sandboxConfirm: (publicToken: string) =>
    v2Request<V2BillingOrder>(
      `/api/v2/billing/orders/by-token/${encodeURIComponent(publicToken)}/sandbox-confirm`,
      { method: 'POST' },
      false,
    ),
}

export const formatV2Vnd = (amount: number) => amount.toLocaleString('vi-VN') + 'đ'
