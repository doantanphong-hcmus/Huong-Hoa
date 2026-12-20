import { useCallback, useEffect, useRef, useState } from 'react'
import {
  formatV2Vnd,
  V2ApiError,
  v2BillingApi,
  v2FamiliesApi,
  type V2AddonCatalogItem,
  type V2BillingOrder,
  type V2Entitlements,
  type V2FamilySummary,
  type V2MemorialPreview,
  type V2PlanCatalogItem,
  type V2Role,
  type V2User,
} from '../../lib/v2Api'
import { EMAIL_REGEX, focusField } from './formUx'

type Tab = 'overview' | 'members' | 'billing'

const ROLE_LABELS: Record<V2Role, string> = {
  owner: 'Trưởng tộc (Owner)',
  admin: 'Quản trị (Admin)',
  treasurer: 'Thủ quỹ',
  editor: 'Biên tập phả hệ',
  member: 'Con cháu',
}

function QuotaCard({
  title,
  used,
  limit,
  unit,
}: {
  title: string
  used: number
  limit: number | null
  unit: string
}) {
  const pct = limit ? Math.min(100, Math.round((used / limit) * 100)) : 20
  const fillClass =
    limit && used >= limit
      ? 'v2-quota-bar__fill is-full'
      : limit && pct >= 80
        ? 'v2-quota-bar__fill is-warn'
        : 'v2-quota-bar__fill'
  return (
    <div className="v2-quota-card">
      <span style={{ fontSize: 13, color: '#5b6650', fontWeight: 600 }}>{title}</span>
      <strong style={{ fontSize: 22, color: 'var(--green)' }}>
        {used} {limit ? `/ ${limit}` : ''} {unit}
      </strong>
      <div className="v2-quota-bar">
        <div className={fillClass} style={{ width: `${limit ? pct : 15}%` }} />
      </div>
      <span style={{ fontSize: 12.5, color: '#5b6650' }}>
        {limit ? (used >= limit ? 'Đã chạm giới hạn gói' : `Còn trống ${limit - used} ${unit}`) : 'Không giới hạn'}
      </span>
    </div>
  )
}

export default function V2WorkspacePage({
  user,
  family,
  initialTab,
  initialOrderToken,
  onTabChange,
  onOrderTokenChange,
  onSwitchFamily,
  onLogout,
}: {
  user: V2User
  family: V2FamilySummary
  initialTab: Tab
  initialOrderToken?: string
  onTabChange: (tab: Tab) => void
  onOrderTokenChange: (token: string | null) => void
  onSwitchFamily: () => void
  onLogout: () => void
}) {
  const [tab, setTab] = useState<Tab>(initialTab)
  const [entitlements, setEntitlements] = useState<V2Entitlements | null>(null)
  const [memorials, setMemorials] = useState<V2MemorialPreview[]>([])
  const [membersCount, setMembersCount] = useState(0)
  const [role, setRole] = useState<V2Role>(family.role)
  const [loading, setLoading] = useState(true)
  const [bannerError, setBannerError] = useState('')
  const [bannerNotice, setBannerNotice] = useState('')

  // Add Member Modal
  const [addingMember, setAddingMember] = useState(false)
  const [memForm, setMemForm] = useState({
    full_name: '',
    honorific: '',
    gender: 'male' as 'male' | 'female',
    generation: '4',
    birth_year: '',
    death_year: '',
    is_deceased: false,
    death_lunar_day: '15',
    death_lunar_month: '7',
    grave_location: '',
  })
  const [memErrors, setMemErrors] = useState<Record<string, string | undefined>>({})
  const memNameRef = useRef<HTMLInputElement>(null)
  const memDayRef = useRef<HTMLInputElement>(null)
  const memMonthRef = useRef<HTMLInputElement>(null)

  // Memberships Tab State
  const [memberships, setMemberships] = useState<
    Array<{ id: string; user_id: string; email: string; full_name: string; role: V2Role; status: string }>
  >([])
  const [inviteType, setInviteType] = useState<'join_code' | 'temp_password'>('join_code')
  const [inviteEmail, setInviteEmail] = useState('')
  const [inviteName, setInviteName] = useState('')
  const [inviteRole, setInviteRole] = useState<'admin' | 'treasurer' | 'editor' | 'member'>('member')
  const [inviteErrors, setInviteErrors] = useState<Record<string, string | undefined>>({})
  const [issuedCode, setIssuedCode] = useState<{ code?: string; email?: string; tempPassword?: string | null } | null>(null)
  const inviteEmailRef = useRef<HTMLInputElement>(null)
  const inviteNameRef = useRef<HTMLInputElement>(null)

  // Transfer ownership modal
  const [transferTarget, setTransferTarget] = useState<{ user_id: string; full_name: string } | null>(null)
  const [transferPwd, setTransferPwd] = useState('')
  const [transferErr, setTransferErr] = useState('')
  const transferPwdRef = useRef<HTMLInputElement>(null)

  // Billing Tab State
  const [plans, setPlans] = useState<V2PlanCatalogItem[]>([])
  const [addons, setAddons] = useState<V2AddonCatalogItem[]>([])
  const [orders, setOrders] = useState<V2BillingOrder[]>([])
  const [previewOrder, setPreviewOrder] = useState<{
    order_type: 'upgrade' | 'renewal' | 'addon_seat' | 'addon_storage' | 'lifetime'
    target_plan_code?: string
    addon_code?: string
    target_name: string
    subtotal_vnd: number
    proration_credit_vnd: number
    total_vnd: number
    note: string
  } | null>(null)
  const [activeOrder, setActiveOrder] = useState<V2BillingOrder | null>(null)
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    setTab(initialTab)
  }, [initialTab])

  const switchTab = (next: Tab) => {
    setTab(next)
    setBannerError('')
    setBannerNotice('')
    onTabChange(next)
  }

  const loadOverview = useCallback(async () => {
    setLoading(true)
    try {
      const data = await v2FamiliesApi.overview(family.id)
      setEntitlements(data.entitlements)
      setMemorials(data.upcoming_memorials)
      setMembersCount(data.members.length)
      setRole(data.role)
    } catch (err) {
      setBannerError(err instanceof Error ? err.message : 'Không tải được dữ liệu gia đình.')
    } finally {
      setLoading(false)
    }
  }, [family.id])

  const loadMemberships = useCallback(async () => {
    if (!['owner', 'admin'].includes(role)) return
    try {
      const data = await v2FamiliesApi.memberships(family.id)
      setMemberships(data.memberships)
      setEntitlements(data.entitlements)
    } catch (err) {
      setBannerError(err instanceof Error ? err.message : 'Không tải được danh sách tài khoản.')
    }
  }, [family.id, role])

  const loadBilling = useCallback(async () => {
    try {
      const [cat, bill] = await Promise.all([
        v2BillingApi.catalog(),
        ['owner', 'admin'].includes(role)
          ? v2BillingApi.familyBilling(family.id)
          : Promise.resolve(null),
      ])
      setPlans(cat.plans)
      setAddons(cat.addons)
      if (bill) {
        setEntitlements(bill.entitlements)
        setOrders(bill.orders)
      }
    } catch (err) {
      setBannerError(err instanceof Error ? err.message : 'Không tải được thông tin gói cước.')
    }
  }, [family.id, role])

  useEffect(() => {
    void loadOverview()
  }, [loadOverview])

  useEffect(() => {
    if (tab === 'members') void loadMemberships()
    if (tab === 'billing') void loadBilling()
  }, [tab, loadMemberships, loadBilling])

  // Restore pending order if URL had ?order=...
  useEffect(() => {
    if (!initialOrderToken) return
    void v2BillingApi.getOrderByToken(initialOrderToken).then(setActiveOrder).catch(() => {})
  }, [initialOrderToken])

  // Poll pending active order
  useEffect(() => {
    if (!activeOrder || activeOrder.status !== 'pending') return undefined
    const timer = window.setInterval(() => {
      void v2BillingApi.getOrderByToken(activeOrder.public_token).then((updated) => {
        setActiveOrder(updated)
        if (updated.status === 'paid') {
          setBannerNotice(`Đã nâng cấp thành công! ${updated.target_name} đã được kích hoạt.`)
          void loadOverview()
          void loadBilling()
        }
      }).catch(() => {})
    }, 3000)
    return () => window.clearInterval(timer)
  }, [activeOrder, loadOverview, loadBilling])

  const isAdmin = role === 'owner' || role === 'admin'
  const canEditTree = isAdmin || role === 'editor'

  const submitAddMember = async (e: React.FormEvent) => {
    e.preventDefault()
    if (busy) return
    const next: Record<string, string> = {}
    if (memForm.full_name.trim().length < 2 || /\d/.test(memForm.full_name)) {
      next.full_name = 'Họ tên cần từ 2 chữ cái và không chứa chữ số (QD-01).'
    }
    if (memForm.is_deceased) {
      const d = Number(memForm.death_lunar_day)
      const m = Number(memForm.death_lunar_month)
      if (!Number.isInteger(d) || d < 1 || d > 30) next.death_lunar_day = 'Ngày âm từ 1–30.'
      if (!Number.isInteger(m) || m < 1 || m > 12) next.death_lunar_month = 'Tháng âm từ 1–12.'
    }
    const firstKey = ['full_name', 'death_lunar_day', 'death_lunar_month'].find((k) => next[k])
    if (firstKey) {
      setMemErrors(next)
      focusField({ full_name: memNameRef, death_lunar_day: memDayRef, death_lunar_month: memMonthRef }, firstKey)
      return
    }
    setBusy(true)
    setMemErrors({})
    try {
      await v2FamiliesApi.addMember(family.id, {
        full_name: memForm.full_name.trim(),
        honorific: memForm.honorific.trim() || undefined,
        gender: memForm.gender,
        generation: Number(memForm.generation || 1),
        birth_year: memForm.birth_year ? Number(memForm.birth_year) : null,
        death_year: memForm.death_year ? Number(memForm.death_year) : null,
        is_deceased: memForm.is_deceased,
        death_lunar_day: memForm.is_deceased ? Number(memForm.death_lunar_day) : null,
        death_lunar_month: memForm.is_deceased ? Number(memForm.death_lunar_month) : null,
        grave_location: memForm.grave_location.trim() || undefined,
      })
      setAddingMember(false)
      setMemForm({
        full_name: '',
        honorific: '',
        gender: 'male',
        generation: '4',
        birth_year: '',
        death_year: '',
        is_deceased: false,
        death_lunar_day: '15',
        death_lunar_month: '7',
        grave_location: '',
      })
      setBannerNotice('Đã thêm hồ sơ thành viên mới vào phả hệ.')
      await loadOverview()
    } catch (err) {
      if (err instanceof V2ApiError && err.code === 'PROFILE_LIMIT_REACHED') {
        setAddingMember(false)
        setBannerError(err.message)
      } else if (err instanceof V2ApiError && err.field) {
        setMemErrors({ [err.field]: err.message })
        focusField({ full_name: memNameRef, death_lunar_day: memDayRef, death_lunar_month: memMonthRef }, err.field)
      } else {
        setMemErrors({ full_name: err instanceof Error ? err.message : 'Chưa lưu được hồ sơ.' })
      }
    } finally {
      setBusy(false)
    }
  }

  const submitInvitation = async (e: React.FormEvent) => {
    e.preventDefault()
    if (busy) return
    if (inviteType === 'temp_password') {
      const next: Record<string, string> = {}
      if (inviteName.trim().length < 2) next.full_name = 'Vui lòng nhập họ tên người thân.'
      if (!inviteEmail.trim() || !EMAIL_REGEX.test(inviteEmail.trim())) {
        next.email = 'Vui lòng nhập email hợp lệ.'
      }
      const firstKey = ['full_name', 'email'].find((k) => next[k])
      if (firstKey) {
        setInviteErrors(next)
        focusField({ full_name: inviteNameRef, email: inviteEmailRef }, firstKey)
        return
      }
    }

    setBusy(true)
    setInviteErrors({})
    setBannerError('')
    try {
      const res = await v2FamiliesApi.createInvitation(family.id, {
        invite_type: inviteType,
        role: inviteRole,
        ...(inviteType === 'temp_password'
          ? { email: inviteEmail.trim(), full_name: inviteName.trim() }
          : {}),
      })
      setIssuedCode({
        code: res.join_code,
        email: res.email,
        tempPassword: res.temp_password,
      })
      setInviteEmail('')
      setInviteName('')
      await loadMemberships()
    } catch (err) {
      if (err instanceof V2ApiError && err.field) {
        setInviteErrors({ [err.field]: err.message })
        focusField({ full_name: inviteNameRef, email: inviteEmailRef }, err.field)
      } else {
        setBannerError(err instanceof Error ? err.message : 'Không tạo được lời mời.')
      }
    } finally {
      setBusy(false)
    }
  }

  const requestUpgradePreview = async (
    orderType: 'upgrade' | 'renewal' | 'addon_seat' | 'addon_storage' | 'lifetime',
    targetCode: string,
  ) => {
    setBusy(true)
    setBannerError('')
    try {
      const preview = await v2BillingApi.previewUpgrade(family.id, {
        order_type: orderType,
        ...(orderType === 'addon_seat' || orderType === 'addon_storage'
          ? { addon_code: targetCode, quantity: 1 }
          : { target_plan_code: targetCode }),
      })
      setPreviewOrder({
        ...preview,
        ...(orderType === 'addon_seat' || orderType === 'addon_storage'
          ? { addon_code: targetCode }
          : { target_plan_code: targetCode }),
      })
    } catch (err) {
      setBannerError(err instanceof Error ? err.message : 'Không tính được báo giá.')
    } finally {
      setBusy(false)
    }
  }

  const confirmCreateOrder = async () => {
    if (!previewOrder || busy) return
    setBusy(true)
    setBannerError('')
    try {
      const order = await v2BillingApi.createOrder(family.id, {
        order_type: previewOrder.order_type,
        target_plan_code: previewOrder.target_plan_code,
        addon_code: previewOrder.addon_code,
        quantity: 1,
        idempotency_key: `hh-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
      })
      setPreviewOrder(null)
      setActiveOrder(order)
      onOrderTokenChange(order.public_token)
      await loadBilling()
    } catch (err) {
      setBannerError(err instanceof Error ? err.message : 'Không tạo được đơn thanh toán.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="v2-ws">
      <header className="v2-ws__header">
        <div className="v2-actions-row">
          <strong style={{ fontFamily: 'var(--font-serif)', fontSize: 22, color: 'var(--green)' }}>
            Hương Hỏa
          </strong>
          <span className="v2-badge v2-badge--pro">{family.name}</span>
          {entitlements && <span className="v2-badge v2-badge--gold">{entitlements.plan_name}</span>}
        </div>

        <nav className="v2-ws__nav" aria-label="Điều hướng không gian gia đình">
          <button
            type="button"
            className={tab === 'overview' ? 'v2-ws__tab is-active' : 'v2-ws__tab'}
            onClick={() => switchTab('overview')}
          >
            Tổng quan & Lịch giỗ
          </button>
          {isAdmin && (
            <>
              <button
                type="button"
                className={tab === 'members' ? 'v2-ws__tab is-active' : 'v2-ws__tab'}
                onClick={() => switchTab('members')}
              >
                Thành viên & Mời họ
              </button>
              <button
                type="button"
                className={tab === 'billing' ? 'v2-ws__tab is-active' : 'v2-ws__tab'}
                onClick={() => switchTab('billing')}
              >
                Gói cước & Nâng cấp
              </button>
            </>
          )}
        </nav>

        <div className="v2-actions-row">
          <span style={{ fontSize: 13.5, color: '#5b6650' }}>
            {user.full_name} ({ROLE_LABELS[role]})
          </span>
          <button type="button" className="onb-link" onClick={onSwitchFamily}>Đổi gia phả</button>
          <button type="button" className="onb-link" onClick={onLogout}>Đăng xuất</button>
        </div>
      </header>

      <main className="v2-ws__main">
        {bannerError && (
          <div className="onb-error" style={{ marginBottom: 18, display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12 }} role="alert">
            <span>{bannerError}</span>
            {isAdmin && tab !== 'billing' && (
              <button type="button" className="onb-btn" onClick={() => switchTab('billing')}>
                Nâng cấp ngay →
              </button>
            )}
          </div>
        )}
        {bannerNotice && (
          <p className="notice" style={{ marginBottom: 18, padding: '10px 14px', borderRadius: 8, background: '#eef3e6', color: '#2f5b34' }} role="status">
            {bannerNotice}
          </p>
        )}

        {tab === 'overview' && (
          <section>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', flexWrap: 'wrap', gap: 16 }}>
              <div>
                <p className="onb-eyebrow">KHÔNG GIAN GIA ĐÌNH V2 · LOCAL DB PREVIEW</p>
                <h1 style={{ margin: '4px 0 0', fontFamily: 'var(--font-serif)', fontWeight: 500 }}>
                  {family.name}
                </h1>
              </div>
              <div className="v2-actions-row">
                {canEditTree && (
                  <button type="button" className="onb-btn" onClick={() => setAddingMember(true)}>
                    + Thêm thành viên / Cụ mới
                  </button>
                )}
                {isAdmin && entitlements?.plan_code === 'FREE' && (
                  <button type="button" className="onb-btn onb-btn--ghost" onClick={() => switchTab('billing')}>
                    Nâng cấp Gia Tộc →
                  </button>
                )}
              </div>
            </div>

            {entitlements && (
              <div className="v2-quota-grid">
                <QuotaCard title="Tài khoản đăng nhập (Seats)" used={entitlements.used_active_seats} limit={entitlements.effective_seat_limit} unit="tài khoản" />
                <QuotaCard title="Hồ sơ phả hệ & bài vị" used={entitlements.used_profiles} limit={entitlements.effective_profile_limit} unit="hồ sơ" />
                <QuotaCard title="Dung lượng lưu trữ Ký ức" used={entitlements.used_storage_mb} limit={entitlements.effective_storage_mb} unit="MB" />
              </div>
            )}

            <div className="onb-card">
              <h2 style={{ margin: '0 0 12px', fontFamily: 'var(--font-serif)', fontWeight: 500 }}>
                Lịch giỗ Âm–Dương gợi ý tự động ({membersCount} thành viên trong phả hệ)
              </h2>
              {loading ? (
                <p role="status">Đang tính lịch giỗ…</p>
              ) : memorials.length === 0 ? (
                <p className="onb-hint">Chưa có hồ sơ người mất. Hãy bấm “+ Thêm thành viên / Cụ mới” để bắt đầu.</p>
              ) : (
                <ul className="v2-list">
                  {memorials.slice(0, 8).map((m) => (
                    <li key={m.id} className="v2-row-card">
                      <div>
                        <div className="v2-actions-row">
                          <strong>{m.title}</strong>
                          <span className="v2-badge">{m.kind}</span>
                        </div>
                        <p className="onb-hint">
                          Tiên thường: <strong>{m.eve_date}</strong> ({m.eve_lunar}) lúc {m.eve_time} · Chính giỗ:{' '}
                          <strong>{m.date}</strong> ({m.lunar}) lúc {m.time}
                        </p>
                        {m.note && <p className="onb-hint" style={{ color: '#7a5209' }}>{m.note}</p>}
                      </div>
                      <span className="v2-badge v2-badge--pro">{m.place}</span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </section>
        )}

        {tab === 'members' && isAdmin && (
          <section className="v2-grid-2">
            <div className="onb-card">
              <h2 style={{ margin: '0 0 14px', fontFamily: 'var(--font-serif)', fontWeight: 500 }}>
                Danh sách tài khoản ({memberships.length})
              </h2>
              <ul className="v2-list">
                {memberships.map((m) => (
                  <li key={m.id} className="v2-row-card">
                    <div>
                      <strong>{m.full_name}</strong>
                      <div style={{ fontSize: 13.5, color: '#5b6650' }}>{m.email}</div>
                      <div className="v2-actions-row" style={{ marginTop: 6 }}>
                        <span className="v2-badge v2-badge--pro">{ROLE_LABELS[m.role]}</span>
                        {m.status === 'locked' && <span className="v2-badge v2-badge--danger">Đang khóa</span>}
                      </div>
                    </div>
                    {m.role !== 'owner' && (
                      <div className="v2-actions-row">
                        <select
                          aria-label={`Đổi vai trò của ${m.full_name}`}
                          value={m.role}
                          onChange={(e) => {
                            void v2FamiliesApi
                              .updateMembership(family.id, m.user_id, { role: e.target.value as V2Role })
                              .then(() => loadMemberships())
                              .catch((err) => setBannerError(err instanceof Error ? err.message : 'Lỗi đổi quyền.'))
                          }}
                        >
                          <option value="member">Con cháu</option>
                          <option value="editor">Biên tập phả hệ</option>
                          <option value="treasurer">Thủ quỹ</option>
                          <option value="admin">Quản trị (Admin)</option>
                        </select>
                        <button
                          type="button"
                          className="onb-link"
                          onClick={() => {
                            void v2FamiliesApi
                              .resetTempPassword(family.id, m.user_id)
                              .then((res) => setIssuedCode({ email: res.email, tempPassword: res.temp_password }))
                              .catch((err) => setBannerError(err instanceof Error ? err.message : 'Lỗi cấp mật khẩu.'))
                          }}
                        >
                          Cấp lại MK tạm
                        </button>
                        <button
                          type="button"
                          className="onb-link"
                          onClick={() => {
                            void v2FamiliesApi
                              .updateMembership(family.id, m.user_id, { status: m.status === 'locked' ? 'active' : 'locked' })
                              .then(() => loadMemberships())
                          }}
                        >
                          {m.status === 'locked' ? 'Mở khóa' : 'Khóa'}
                        </button>
                        <button
                          type="button"
                          className="onb-link"
                          style={{ color: '#9d2920' }}
                          onClick={() => {
                            void v2FamiliesApi
                              .updateMembership(family.id, m.user_id, { status: 'removed' })
                              .then(() => { setBannerNotice('Đã gỡ tài khoản và giải phóng 1 ghế.'); return loadMemberships() })
                          }}
                        >
                          Gỡ (trả ghế)
                        </button>
                        {role === 'owner' && m.status === 'active' && (
                          <button
                            type="button"
                            className="onb-link"
                            onClick={() => { setTransferTarget(m); setTransferPwd(''); setTransferErr('') }}
                          >
                            Bàn giao Owner
                          </button>
                        )}
                      </div>
                    )}
                  </li>
                ))}
              </ul>
            </div>

            <div className="onb-card">
              <h2 style={{ margin: '0 0 12px', fontFamily: 'var(--font-serif)', fontWeight: 500 }}>
                Mời người thân vào gia phả
              </h2>
              {issuedCode && (
                <div className="dev-otp-box" role="status">
                  {issuedCode.code ? (
                    <div>
                      <strong>Mã mời Zalo: </strong><code>{issuedCode.code}</code>
                      <p style={{ margin: '4px 0 0', fontSize: 13 }}>Gửi mã này cho người thân để nhập tại trang Chọn gia phả.</p>
                    </div>
                  ) : (
                    <div>
                      <strong>Mật khẩu tạm của {issuedCode.email}: </strong>
                      <code>{issuedCode.tempPassword ?? '(User đã có TK, dùng MK cũ)'}</code>
                    </div>
                  )}
                  <button type="button" className="onb-link" onClick={() => setIssuedCode(null)}>Đóng</button>
                </div>
              )}

              <form noValidate onSubmit={submitInvitation}>
                <label className="onb-field">
                  Hình thức mời
                  <select value={inviteType} onChange={(e) => setInviteType(e.target.value as 'join_code' | 'temp_password')}>
                    <option value="join_code">Tạo mã mời gửi qua Zalo (Con cháu tự tham gia)</option>
                    <option value="temp_password">Tạo hộ tài khoản + Mật khẩu tạm (Cho người lớn tuổi)</option>
                  </select>
                </label>

                {inviteType === 'temp_password' && (
                  <>
                    <label className="onb-field">
                      Họ và tên người thân *
                      <input
                        ref={inviteNameRef}
                        className={inviteErrors.full_name ? 'is-invalid' : ''}
                        value={inviteName}
                        onChange={(e) => { setInviteName(e.target.value); setInviteErrors((p) => ({ ...p, full_name: undefined })) }}
                      />
                      {inviteErrors.full_name && <span className="field-error" role="alert">{inviteErrors.full_name}</span>}
                    </label>
                    <label className="onb-field">
                      Email *
                      <input
                        ref={inviteEmailRef}
                        type="email"
                        className={inviteErrors.email ? 'is-invalid' : ''}
                        value={inviteEmail}
                        onChange={(e) => { setInviteEmail(e.target.value); setInviteErrors((p) => ({ ...p, email: undefined })) }}
                      />
                      {inviteErrors.email && <span className="field-error" role="alert">{inviteErrors.email}</span>}
                    </label>
                  </>
                )}

                <label className="onb-field">
                  Vai trò được cấp
                  <select value={inviteRole} onChange={(e) => setInviteRole(e.target.value as 'admin' | 'treasurer' | 'editor' | 'member')}>
                    <option value="member">Con cháu (xem & tham gia)</option>
                    <option value="editor">Biên tập phả hệ</option>
                    <option value="treasurer">Thủ quỹ (quản lý thu chi)</option>
                    <option value="admin">Quản trị (Admin)</option>
                  </select>
                </label>

                <button type="submit" className="onb-btn onb-btn--block" disabled={busy}>
                  {busy ? 'Đang tạo…' : inviteType === 'join_code' ? 'Sinh mã mời Zalo' : 'Tạo tài khoản ngay'}
                </button>
              </form>
            </div>
          </section>
        )}

        {tab === 'billing' && isAdmin && (
          <section>
            {activeOrder && (
              <div className="purchase-done" style={{ marginBottom: 24 }}>
                {activeOrder.sandbox && <p className="sandbox-badge">[SANDBOX / LOCAL DB PREVIEW]</p>}
                <p className="purchase-done__eyebrow">
                  {activeOrder.status === 'paid' ? 'THANH TOÁN THÀNH CÔNG' : 'ĐANG CHỜ THANH TOÁN VIETQR'}
                </p>
                <h2>Đơn #{activeOrder.order_code} · {activeOrder.target_name}</h2>
                <p className="purchase-done__lead">
                  Tổng thanh toán: <strong>{formatV2Vnd(activeOrder.total_vnd)}</strong>
                  {activeOrder.proration_credit_vnd > 0 && ` (Đã khấu trừ ${formatV2Vnd(activeOrder.proration_credit_vnd)})`}
                </p>
                {activeOrder.status === 'pending' && (
                  <>
                    {activeOrder.qr_code && (
                      <div className="purchase-pending__qr">
                        <img src={activeOrder.qr_code} alt={`VietQR đơn #${activeOrder.order_code}`} />
                      </div>
                    )}
                    <div className="purchase-done__tools">
                      <button
                        type="button"
                        className="onb-btn"
                        disabled={busy}
                        onClick={() => {
                          setBusy(true)
                          void v2BillingApi
                            .sandboxConfirm(activeOrder.public_token)
                            .then((paid) => {
                              setActiveOrder(paid)
                              setBannerNotice(`Đã kích hoạt ${paid.target_name} thành công!`)
                              void loadOverview()
                              void loadBilling()
                            })
                            .finally(() => setBusy(false))
                        }}
                      >
                        Xác nhận thanh toán thử (Sandbox)
                      </button>
                      <button
                        type="button"
                        className="onb-btn onb-btn--ghost"
                        onClick={() => {
                          const shareUrl = `${window.location.origin}/pay/${activeOrder.public_token}`
                          void navigator.clipboard.writeText(shareUrl)
                          setBannerNotice(`Đã sao chép link thanh toán hộ: ${shareUrl}`)
                        }}
                      >
                        Copy link nhờ con cháu trả hộ (/pay/…)
                      </button>
                      <a
                        className="onb-link"
                        href={`/pay/${activeOrder.public_token}`}
                        target="_blank"
                        rel="noopener noreferrer"
                      >
                        Mở trang thanh toán hộ ↗
                      </a>
                    </div>
                  </>
                )}
              </div>
            )}

            {entitlements && (
              <div className="v2-quota-grid">
                <QuotaCard title="Ghế tài khoản" used={entitlements.used_active_seats} limit={entitlements.effective_seat_limit} unit="tài khoản" />
                <QuotaCard title="Hồ sơ phả hệ" used={entitlements.used_profiles} limit={entitlements.effective_profile_limit} unit="hồ sơ" />
                <QuotaCard title="Dung lượng lưu trữ" used={entitlements.used_storage_mb} limit={entitlements.effective_storage_mb} unit="MB" />
              </div>
            )}

            <h2 style={{ fontFamily: 'var(--font-serif)', fontWeight: 500 }}>Nâng cấp gói dịch vụ</h2>
            <div className="services__grid" style={{ marginBottom: 28 }}>
              {plans.filter((p) => p.code !== 'FREE').map((p) => {
                const isCurrent = entitlements?.plan_code === p.code
                return (
                  <article key={p.code} className={isCurrent ? 'plan-card plan-card--highlight' : 'plan-card'}>
                    {isCurrent && <span className="plan-card__badge">Đang sử dụng</span>}
                    <h2>{p.name}</h2>
                    <p className="plan-card__price">
                      <strong>{formatV2Vnd(p.price_vnd)}</strong>
                      <span>/ {p.billing_cycle === 'lifetime' ? 'trọn đời' : 'năm'}</span>
                    </p>
                    <p className="plan-card__seats">
                      {p.seat_limit ? `${p.seat_limit} tài khoản` : 'Không giới hạn TK'} ·{' '}
                      {p.profile_limit ? `${p.profile_limit} hồ sơ` : 'Không giới hạn hồ sơ'}
                    </p>
                    <div className="plan-card__action">
                      {isCurrent && p.billing_cycle !== 'lifetime' ? (
                        <button type="button" className="onb-btn onb-btn--ghost" disabled={busy} onClick={() => void requestUpgradePreview('renewal', p.code)}>
                          Gia hạn thêm 1 năm
                        </button>
                      ) : isCurrent ? (
                        <button type="button" className="onb-btn onb-btn--ghost" disabled>Đang ở gói Vĩnh viễn</button>
                      ) : (
                        <button
                          type="button"
                          className="onb-btn"
                          disabled={busy}
                          onClick={() => void requestUpgradePreview(p.billing_cycle === 'lifetime' ? 'lifetime' : 'upgrade', p.code)}
                        >
                          Xem giá nâng cấp →
                        </button>
                      )}
                    </div>
                  </article>
                )
              })}
            </div>

            <h2 style={{ fontFamily: 'var(--font-serif)', fontWeight: 500 }}>Mua thêm Ghế & Dung lượng (Add-ons)</h2>
            <div className="services__grid" style={{ marginBottom: 28 }}>
              {addons.map((a) => (
                <article key={a.code} className="plan-card">
                  <h2 style={{ fontSize: 20 }}>{a.name}</h2>
                  <p className="plan-card__price">
                    <strong>{formatV2Vnd(a.yearly_price_vnd)}</strong>
                    <span>/ năm (tính tỷ lệ ngày còn lại)</span>
                  </p>
                  <div className="plan-card__action">
                    <button
                      type="button"
                      className="onb-btn onb-btn--ghost"
                      disabled={busy || entitlements?.plan_code === 'FREE'}
                      onClick={() => void requestUpgradePreview(a.addon_type === 'seat' ? 'addon_seat' : 'addon_storage', a.code)}
                    >
                      {entitlements?.plan_code === 'FREE' ? 'Cần gói Pro để mua thêm' : 'Mua bổ sung →'}
                    </button>
                  </div>
                </article>
              ))}
            </div>

            {orders.length > 0 && (
              <div className="onb-card">
                <h2 style={{ margin: '0 0 12px', fontFamily: 'var(--font-serif)', fontWeight: 500 }}>Lịch sử đơn thanh toán</h2>
                <ul className="v2-list">
                  {orders.map((o) => (
                    <li key={o.order_code} className="v2-row-card">
                      <div>
                        <strong>Đơn #{o.order_code}</strong> · {o.target_plan_code ?? o.addon_code} · {formatV2Vnd(o.total_vnd)}
                      </div>
                      <span className={o.status === 'paid' ? 'v2-badge v2-badge--pro' : 'v2-badge v2-badge--gold'}>
                        {o.status === 'paid' ? 'Đã thanh toán' : o.status}
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </section>
        )}
      </main>

      {addingMember && (
        <div className="v2-modal-backdrop" role="dialog" aria-modal="true" aria-labelledby="add-mem-title">
          <form className="v2-modal" noValidate onSubmit={submitAddMember}>
            <h2 id="add-mem-title" style={{ margin: '0 0 14px', fontFamily: 'var(--font-serif)' }}>Thêm thành viên phả hệ</h2>
            <label className="onb-field">
              Họ và tên *
              <input
                ref={memNameRef}
                autoFocus
                className={memErrors.full_name ? 'is-invalid' : ''}
                value={memForm.full_name}
                onChange={(e) => { setMemForm({ ...memForm, full_name: e.target.value }); setMemErrors((p) => ({ ...p, full_name: undefined })) }}
              />
              {memErrors.full_name && <span className="field-error" role="alert">{memErrors.full_name}</span>}
            </label>
            <div className="purchase__row">
              <label className="onb-field">
                Giới tính *
                <select value={memForm.gender} onChange={(e) => setMemForm({ ...memForm, gender: e.target.value as 'male' | 'female' })}>
                  <option value="male">Nam</option>
                  <option value="female">Nữ</option>
                </select>
              </label>
              <label className="onb-field">
                Đời thứ (1–20)
                <input type="number" min={1} max={20} value={memForm.generation} onChange={(e) => setMemForm({ ...memForm, generation: e.target.value })} />
              </label>
            </div>
            <label className="onb-check">
              <input type="checkbox" checked={memForm.is_deceased} onChange={(e) => setMemForm({ ...memForm, is_deceased: e.target.checked })} />
              <span>Là người đã khuất (lập bài vị & tính ngày giỗ âm lịch)</span>
            </label>
            {memForm.is_deceased && (
              <div className="purchase__row">
                <label className="onb-field">
                  Ngày giỗ Âm (1–30)
                  <input ref={memDayRef} type="number" min={1} max={30} className={memErrors.death_lunar_day ? 'is-invalid' : ''} value={memForm.death_lunar_day} onChange={(e) => setMemForm({ ...memForm, death_lunar_day: e.target.value })} />
                  {memErrors.death_lunar_day && <span className="field-error">{memErrors.death_lunar_day}</span>}
                </label>
                <label className="onb-field">
                  Tháng giỗ Âm (1–12)
                  <input ref={memMonthRef} type="number" min={1} max={12} className={memErrors.death_lunar_month ? 'is-invalid' : ''} value={memForm.death_lunar_month} onChange={(e) => setMemForm({ ...memForm, death_lunar_month: e.target.value })} />
                  {memErrors.death_lunar_month && <span className="field-error">{memErrors.death_lunar_month}</span>}
                </label>
              </div>
            )}
            <div className="v2-actions-row" style={{ justifyContent: 'flex-end', marginTop: 16 }}>
              <button type="button" className="onb-btn onb-btn--ghost" onClick={() => setAddingMember(false)}>Hủy</button>
              <button type="submit" className="onb-btn" disabled={busy}>{busy ? 'Đang lưu…' : 'Lưu hồ sơ'}</button>
            </div>
          </form>
        </div>
      )}

      {previewOrder && (
        <div className="v2-modal-backdrop" role="dialog" aria-modal="true" aria-labelledby="preview-order-title">
          <div className="v2-modal">
            <p className="onb-eyebrow">XÁC NHẬN BÁO GIÁ NÂNG CẤP</p>
            <h2 id="preview-order-title" style={{ margin: '6px 0 12px', fontFamily: 'var(--font-serif)' }}>{previewOrder.target_name}</h2>
            <dl className="order-rows">
              <div><dt>Giá gốc</dt><dd>{formatV2Vnd(previewOrder.subtotal_vnd)}</dd></div>
              {previewOrder.proration_credit_vnd > 0 && (
                <div><dt>Khấu trừ ngày dư gói cũ</dt><dd>-{formatV2Vnd(previewOrder.proration_credit_vnd)}</dd></div>
              )}
              <div><dt>Số tiền thanh toán</dt><dd style={{ fontSize: 20, color: 'var(--green)', fontWeight: 700 }}>{formatV2Vnd(previewOrder.total_vnd)}</dd></div>
            </dl>
            <p className="order-note">{previewOrder.note}</p>
            <div className="v2-actions-row" style={{ justifyContent: 'flex-end', marginTop: 20 }}>
              <button type="button" className="onb-btn onb-btn--ghost" disabled={busy} onClick={() => setPreviewOrder(null)}>Hủy</button>
              <button type="button" className="onb-btn" disabled={busy} onClick={() => void confirmCreateOrder()}>
                {busy ? 'Đang tạo mã VietQR…' : `Tạo đơn ${formatV2Vnd(previewOrder.total_vnd)}`}
              </button>
            </div>
          </div>
        </div>
      )}

      {transferTarget && (
        <div className="v2-modal-backdrop" role="dialog" aria-modal="true">
          <form
            className="v2-modal"
            noValidate
            onSubmit={async (e) => {
              e.preventDefault()
              if (!transferPwd) {
                setTransferErr('Vui lòng nhập mật khẩu của bạn để xác nhận bàn giao.')
                transferPwdRef.current?.focus()
                return
              }
              setBusy(true)
              try {
                await v2FamiliesApi.transferOwnership(family.id, transferTarget.user_id, transferPwd)
                setTransferTarget(null)
                setBannerNotice(`Đã chuyển giao quyền Trưởng tộc cho ${transferTarget.full_name}.`)
                await loadOverview()
                await loadMemberships()
              } catch (err) {
                setTransferErr(err instanceof Error ? err.message : 'Chưa bàn giao được.')
                transferPwdRef.current?.focus()
              } finally {
                setBusy(false)
              }
            }}
          >
            <h2 style={{ margin: '0 0 8px', fontFamily: 'var(--font-serif)' }}>Chuyển giao quyền Trưởng tộc</h2>
            <p className="onb-hint">Bạn sẽ chuyển quyền Owner cho <strong>{transferTarget.full_name}</strong> và trở thành Admin.</p>
            <label className="onb-field" style={{ marginTop: 14 }}>
              Mật khẩu hiện tại của bạn
              <input
                ref={transferPwdRef}
                type="password"
                autoFocus
                className={transferErr ? 'is-invalid' : ''}
                value={transferPwd}
                onChange={(e) => { setTransferPwd(e.target.value); setTransferErr('') }}
              />
              {transferErr && <span className="field-error" role="alert">{transferErr}</span>}
            </label>
            <div className="v2-actions-row" style={{ justifyContent: 'flex-end', marginTop: 16 }}>
              <button type="button" className="onb-btn onb-btn--ghost" onClick={() => setTransferTarget(null)}>Hủy</button>
              <button type="submit" className="onb-btn" disabled={busy}>Xác nhận bàn giao</button>
            </div>
          </form>
        </div>
      )}
    </div>
  )
}
