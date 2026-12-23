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
        display_code?: string | null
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

export interface V2EventSubject {
  member_id: string
  full_name: string
  honorific: string
  lunar_year: number
  lunar_month_kind: 'regular' | 'leap'
  is_primary: boolean
  grave_location?: string
  favorite_foods?: Array<{ id: string; food_name: string; note: string }>
}

export interface V2EventSummary {
  id: string
  lunar_year: number
  solar_year: number
  event_type: 'individual' | 'joint' | 'clan_holiday'
  anniversary_kind: 'tieu_tuong' | 'dai_tuong' | 'cat_ky' | 'hiep_ky' | 'holiday'
  title: string
  lunar_day: number | null
  lunar_month: number | null
  is_lunar_leap: boolean
  eve_solar_date: string
  main_solar_date: string
  eve_time: string
  main_time: string
  location_name: string | null
  location_address: string | null
  status: 'planned' | 'preparing' | 'completed' | 'postponed' | 'cancelled'
  status_reason: string | null
  offering_trays: number
  banquet_trays: number
  estimated_budget_vnd: number
  source_event_id: string | null
  subjects: V2EventSubject[]
  task_summary: { total: number; todo: number; in_progress: number; done: number }
  rsvp_summary: {
    total_households: number
    confirmed_households: number
    confirmed_guests: number
    maybe_households: number
    declined_households: number
    pending_households: number
    tributes_count: number
  }
  menu_count: { offering: number; banquet: number }
  memory_count: number
  suggested_banquet_trays: number
}

export interface V2EventSuggestion {
  suggestion_key: string
  member_id: string | null
  member_name: string
  honorific: string
  title: string
  anniversary_kind: 'tieu_tuong' | 'dai_tuong' | 'cat_ky' | 'hiep_ky' | 'holiday'
  kind_label: string
  lunar_day: number | null
  lunar_month: number | null
  lunar_year: number
  is_lunar_leap: boolean
  lunar_month_kind: 'regular' | 'leap'
  lunar_text: string
  main_solar_date: string
  eve_solar_date: string
  main_time: string
  eve_time: string
  note: string
}

export interface V2EventMenu {
  id: string
  tray_type: 'offering' | 'banquet'
  dish_name: string
  source_food_id: string | null
  quantity_note: string | null
  estimated_cost_vnd: number
  sort_order: number
}

export interface V2EventTask {
  id: string
  title: string
  description: string | null
  category: 'altar' | 'market' | 'cooking' | 'logistics' | 'cleanup' | 'other'
  status: 'todo' | 'in_progress' | 'done'
  due_date: string | null
  assigned_to: string | null
  assigned_to_name: string | null
  assignees: Array<{ user_id: string; full_name: string }>
  completed_by: string | null
  completed_at: string | null
  sort_order: number
  created_at: string
}

export interface V2EventRsvp {
  id: string
  user_id: string | null
  household_name: string
  contact_phone: string | null
  rsvp_status: 'pending' | 'confirmed' | 'maybe' | 'declined'
  guest_count: number | null
  remote_tribute_message: string | null
  responded_via: 'in_app' | 'guest_link' | 'admin_manual'
  responded_at: string | null
  updated_at: string
}

export interface V2EventInviteLink {
  id: string
  label: string | null
  allow_rsvp: boolean
  allow_tribute: boolean
  expires_at: string
  revoked_at: string | null
  created_at: string
}

export interface V2TaskTemplate {
  id: string
  family_id: string | null
  region_dialect: string
  name: string
  items: Array<{ title: string; category?: string; offset_days_before?: number }>
}

export interface V2EventMemoryItem {
  id: string
  occasionKey: string
  occasionTitle: string
  author: string
  authorId: string
  createdAt: string
  title: string
  content: string
  media: Array<{ id: string; kind: 'image' | 'video'; name: string; url: string; mime_type?: string; size?: number }>
  likes: number
  liked: boolean
}

export interface V2EventDetailResponse {
  event: Omit<V2EventSummary, 'subjects' | 'task_summary' | 'rsvp_summary' | 'menu_count' | 'memory_count'>
  subjects: V2EventSubject[]
  menus: V2EventMenu[]
  tasks: V2EventTask[]
  rsvps: V2EventRsvp[]
  invite_links: V2EventInviteLink[]
  memories: V2EventMemoryItem[]
  assignees: Array<{ user_id: string; full_name: string; role: V2Role }>
  task_templates: V2TaskTemplate[]
  default_guests_per_tray: number
  features: Record<string, boolean>
  plan_code: string
  user_role: V2Role
  can_edit: boolean
}

export interface V2PublicRsvpResponse {
  family_name: string
  family_hometown: string | null
  event: {
    title: string
    event_type: string
    anniversary_kind: string
    lunar_day: number | null
    lunar_month: number | null
    lunar_year: number
    is_lunar_leap: boolean
    eve_solar_date: string
    main_solar_date: string
    eve_time: string
    main_time: string
    location_name: string | null
    location_address: string | null
    status: string
  }
  subjects: string[]
  allow_rsvp: boolean
  allow_tribute: boolean
  tributes: Array<{
    id: string
    household_name: string
    remote_tribute_message: string
    responded_at: string | null
  }>
}

export const v2EventsApi = {
  list: (familyId: string, year?: number) =>
    v2Request<{
      year: number
      events: V2EventSummary[]
      suggestions: V2EventSuggestion[]
      past_events: Array<{ id: string; title: string; solar_year: number; main_solar_date: string }>
      warnings: string[]
      default_guests_per_tray: number
      region_dialect: V2RegionDialect
      plan_code: string
      features: Record<string, boolean>
      user_role: V2Role
      can_edit: boolean
    }>(`/api/v2/families/${encodeURIComponent(familyId)}/events${year ? `?year=${year}` : ''}`),

  getDetail: (familyId: string, eventId: string) =>
    v2Request<V2EventDetailResponse>(
      `/api/v2/families/${encodeURIComponent(familyId)}/events/${encodeURIComponent(eventId)}`,
    ),

  create: (
    familyId: string,
    body: {
      event_type?: 'individual' | 'joint' | 'clan_holiday'
      anniversary_kind?: 'tieu_tuong' | 'dai_tuong' | 'cat_ky' | 'hiep_ky' | 'holiday'
      title: string
      lunar_day?: number | null
      lunar_month?: number | null
      lunar_year?: number
      is_lunar_leap?: boolean
      main_solar_date: string
      eve_time?: string
      main_time?: string
      location_name?: string | null
      location_address?: string | null
      offering_trays?: number
      banquet_trays?: number
      estimated_budget_vnd?: number
      subjects?: Array<{
        member_id: string
        lunar_year?: number
        lunar_month_kind?: 'regular' | 'leap'
        is_primary?: boolean
      }>
      task_template_id?: string | null
      source_event_id?: string | null
      include_favorite_foods?: boolean
    },
  ) =>
    v2Request<V2EventDetailResponse>(
      `/api/v2/families/${encodeURIComponent(familyId)}/events`,
      { method: 'POST', body: JSON.stringify(body) },
    ),

  update: (
    familyId: string,
    eventId: string,
    body: {
      title?: string
      status?: 'planned' | 'preparing' | 'completed' | 'postponed' | 'cancelled'
      status_reason?: string | null
      eve_time?: string
      main_time?: string
      location_name?: string | null
      location_address?: string | null
      offering_trays?: number
      banquet_trays?: number
      estimated_budget_vnd?: number
    },
  ) =>
    v2Request<V2EventDetailResponse>(
      `/api/v2/families/${encodeURIComponent(familyId)}/events/${encodeURIComponent(eventId)}`,
      { method: 'PATCH', body: JSON.stringify(body) },
    ),

  delete: (familyId: string, eventId: string) =>
    v2Request<{ deleted: boolean; id: string }>(
      `/api/v2/families/${encodeURIComponent(familyId)}/events/${encodeURIComponent(eventId)}`,
      { method: 'DELETE' },
    ),

  // Menus
  addMenu: (
    familyId: string,
    eventId: string,
    body: {
      tray_type: 'offering' | 'banquet'
      dish_name: string
      quantity_note?: string
      estimated_cost_vnd?: number
    },
  ) =>
    v2Request<{ menu: V2EventMenu }>(
      `/api/v2/families/${encodeURIComponent(familyId)}/events/${encodeURIComponent(eventId)}/menus`,
      { method: 'POST', body: JSON.stringify(body) },
    ),

  updateMenu: (
    familyId: string,
    eventId: string,
    menuId: string,
    body: {
      tray_type?: 'offering' | 'banquet'
      dish_name?: string
      quantity_note?: string
      estimated_cost_vnd?: number
    },
  ) =>
    v2Request<{ menu: V2EventMenu }>(
      `/api/v2/families/${encodeURIComponent(familyId)}/events/${encodeURIComponent(eventId)}/menus/${encodeURIComponent(menuId)}`,
      { method: 'PATCH', body: JSON.stringify(body) },
    ),

  addMenusFromFavorites: (familyId: string, eventId: string) =>
    v2Request<{ added_count: number; added: Array<{ id: string; dish_name: string }> }>(
      `/api/v2/families/${encodeURIComponent(familyId)}/events/${encodeURIComponent(eventId)}/menus/from-favorites`,
      { method: 'POST' },
    ),

  deleteMenu: (familyId: string, eventId: string, menuId: string) =>
    v2Request<{ deleted: boolean }>(
      `/api/v2/families/${encodeURIComponent(familyId)}/events/${encodeURIComponent(eventId)}/menus/${encodeURIComponent(menuId)}`,
      { method: 'DELETE' },
    ),

  // Tasks & Templates
  listTaskTemplates: (familyId: string) =>
    v2Request<{ templates: V2TaskTemplate[] }>(
      `/api/v2/families/${encodeURIComponent(familyId)}/task-templates`,
    ),

  applyTaskTemplate: (familyId: string, eventId: string, templateId: string) =>
    v2Request<{ applied_template: string; added_count: number }>(
      `/api/v2/families/${encodeURIComponent(familyId)}/events/${encodeURIComponent(eventId)}/tasks/apply-template`,
      { method: 'POST', body: JSON.stringify({ template_id: templateId }) },
    ),

  createTask: (
    familyId: string,
    eventId: string,
    body: {
      title: string
      description?: string
      category?: string
      due_date?: string | null
      assigned_to?: string | null
      assignee_ids?: string[]
    },
  ) =>
    v2Request<{ task: V2EventTask }>(
      `/api/v2/families/${encodeURIComponent(familyId)}/events/${encodeURIComponent(eventId)}/tasks`,
      { method: 'POST', body: JSON.stringify(body) },
    ),

  updateTask: (
    familyId: string,
    eventId: string,
    taskId: string,
    body: {
      title?: string
      description?: string
      category?: string
      status?: 'todo' | 'in_progress' | 'done'
      due_date?: string | null
      assigned_to?: string | null
      assignee_ids?: string[]
      claim?: boolean
      unclaim?: boolean
    },
  ) =>
    v2Request<{ task: V2EventTask }>(
      `/api/v2/families/${encodeURIComponent(familyId)}/events/${encodeURIComponent(eventId)}/tasks/${encodeURIComponent(taskId)}`,
      { method: 'PATCH', body: JSON.stringify(body) },
    ),

  deleteTask: (familyId: string, eventId: string, taskId: string) =>
    v2Request<{ deleted: boolean }>(
      `/api/v2/families/${encodeURIComponent(familyId)}/events/${encodeURIComponent(eventId)}/tasks/${encodeURIComponent(taskId)}`,
      { method: 'DELETE' },
    ),

  // RSVPs & Invite links
  createRsvp: (
    familyId: string,
    eventId: string,
    body: {
      household_name?: string
      contact_phone?: string | null
      rsvp_status?: 'pending' | 'confirmed' | 'maybe' | 'declined'
      guest_count?: number | null
      remote_tribute_message?: string | null
      is_self?: boolean
    },
  ) =>
    v2Request<{ rsvp: V2EventRsvp }>(
      `/api/v2/families/${encodeURIComponent(familyId)}/events/${encodeURIComponent(eventId)}/rsvps`,
      { method: 'POST', body: JSON.stringify(body) },
    ),

  updateRsvp: (
    familyId: string,
    eventId: string,
    rsvpId: string,
    body: {
      household_name?: string
      contact_phone?: string | null
      rsvp_status?: 'pending' | 'confirmed' | 'maybe' | 'declined'
      guest_count?: number | null
      remote_tribute_message?: string | null
    },
  ) =>
    v2Request<{ rsvp: V2EventRsvp }>(
      `/api/v2/families/${encodeURIComponent(familyId)}/events/${encodeURIComponent(eventId)}/rsvps/${encodeURIComponent(rsvpId)}`,
      { method: 'PATCH', body: JSON.stringify(body) },
    ),

  deleteRsvp: (familyId: string, eventId: string, rsvpId: string) =>
    v2Request<{ deleted: boolean }>(
      `/api/v2/families/${encodeURIComponent(familyId)}/events/${encodeURIComponent(eventId)}/rsvps/${encodeURIComponent(rsvpId)}`,
      { method: 'DELETE' },
    ),

  createInviteLink: (
    familyId: string,
    eventId: string,
    body: { label?: string; allow_rsvp?: boolean; allow_tribute?: boolean } = {},
  ) =>
    v2Request<{
      link: {
        id: string
        token: string
        share_path: string
        label: string
        allow_rsvp: boolean
        allow_tribute: boolean
        expires_at: string
      }
    }>(
      `/api/v2/families/${encodeURIComponent(familyId)}/events/${encodeURIComponent(eventId)}/invite-links`,
      { method: 'POST', body: JSON.stringify(body) },
    ),

  revokeInviteLink: (familyId: string, eventId: string, linkId: string) =>
    v2Request<{ revoked: boolean }>(
      `/api/v2/families/${encodeURIComponent(familyId)}/events/${encodeURIComponent(eventId)}/invite-links/${encodeURIComponent(linkId)}`,
      { method: 'DELETE' },
    ),

  // Public RSVP (no auth)
  getPublicRsvp: (token: string) =>
    v2Request<V2PublicRsvpResponse>(`/api/v2/rsvp/${encodeURIComponent(token)}`, {}, false),

  submitPublicRsvp: (
    token: string,
    body: {
      household_name: string
      contact_phone?: string | null
      rsvp_status: 'confirmed' | 'maybe' | 'declined'
      guest_count?: number | null
      remote_tribute_message?: string | null
    },
  ) =>
    v2Request<{ saved: boolean; id: string; message: string }>(
      `/api/v2/rsvp/${encodeURIComponent(token)}`,
      { method: 'POST', body: JSON.stringify(body) },
      false,
    ),

  downloadIcs: async (familyId: string, year: number) => {
    const session = readV2Session()
    const headers: Record<string, string> = {}
    if (session?.access_token) headers.Authorization = `Bearer ${session.access_token}`
    const res = await fetch(
      `${API_BASE}/api/v2/families/${encodeURIComponent(familyId)}/events.ics?year=${year}`,
      { headers },
    )
    if (!res.ok) throw new Error('Không xuất được lịch .ics.')
    const blob = await res.blob()
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `lich-gio-huong-hoa-${year}.ics`
    document.body.appendChild(a)
    a.click()
    a.remove()
    URL.revokeObjectURL(url)
  },
}

export interface V2NotificationItem {
  id: string
  family_id: string | null
  event_id: string | null
  reminder_stage: number | null
  type: string
  title: string
  body: string
  link_path: string | null
  is_read: boolean
  email_sent: boolean
  created_at: string
}

export interface V2NotificationsResponse {
  notifications: V2NotificationItem[]
  unread_count: number
  email_reminders_enabled: boolean
  email_reminders_entitled: boolean
}

export interface V2ReminderSweepSummary {
  reference_date: string
  scanned: number
  created: number
  skipped_duplicates: number
  emails_sent: number
  console_fallbacks: number
}

export const v2NotificationsApi = {
  list: (familyId?: string, limit = 20) => {
    const qs = new URLSearchParams()
    if (familyId) qs.set('family_id', familyId)
    qs.set('limit', String(limit))
    return v2Request<V2NotificationsResponse>(`/api/v2/notifications?${qs.toString()}`)
  },
  markRead: (id: string) =>
    v2Request<{ ok: boolean; id: string }>(
      `/api/v2/notifications/${encodeURIComponent(id)}/read`,
      { method: 'PATCH' },
    ),
  markAllRead: (familyId?: string) =>
    v2Request<{ ok: boolean; updated_count: number }>(
      '/api/v2/notifications/read-all',
      { method: 'POST', body: JSON.stringify(familyId ? { family_id: familyId } : {}) },
    ),
  updatePreferences: (email_reminders_enabled: boolean) =>
    v2Request<{ ok: boolean; email_reminders_enabled: boolean }>(
      '/api/v2/notifications/preferences',
      { method: 'PATCH', body: JSON.stringify({ email_reminders_enabled }) },
    ),
  triggerFamilyReminders: (familyId: string) =>
    v2Request<V2ReminderSweepSummary>(
      `/api/v2/families/${encodeURIComponent(familyId)}/reminders/trigger`,
      { method: 'POST' },
    ),
}

export const formatV2Vnd = (amount: number) => amount.toLocaleString('vi-VN') + 'đ'
