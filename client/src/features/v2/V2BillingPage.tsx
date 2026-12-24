import { useCallback, useEffect, useState } from 'react'
import AppHeader from '../../components/AppHeader'
import type { AuthUser } from '../../lib/api'
import {
  formatV2Vnd,
  v2BillingApi,
  type V2AddonCatalogItem,
  type V2BillingOrder,
  type V2Entitlements,
  type V2PlanCatalogItem,
} from '../../lib/v2Api'
import type { MemorialEvent, Navigate } from '../../types/app'
import '../../styles/accounts.css'
import type { CheckoutIntent } from './V2CheckoutPage'

type BillingTab = 'plans' | 'addons' | 'orders'

const STATUS_BADGE: Record<string, { label: string; cls: string }> = {
  free: { label: 'Miễn phí', cls: 'v2-badge' },
  active: { label: 'Đang hoạt động', cls: 'v2-badge v2-badge--pro' },
  grace_period: { label: 'Ân hạn 14 ngày', cls: 'v2-badge v2-badge--gold' },
  downgraded: { label: 'Hết hạn · Chỉ đọc phần vượt', cls: 'v2-badge v2-badge--danger' },
  lifetime: { label: 'Sử dụng trọn đời', cls: 'v2-badge v2-badge--gold' },
}

const ORDER_STATUS_LABELS: Record<string, { label: string; cls: string }> = {
  paid: { label: 'Đã thanh toán', cls: 'v2-badge v2-badge--pro' },
  pending: { label: 'Chờ thanh toán', cls: 'v2-badge v2-badge--gold' },
  expired: { label: 'Đã hết hạn', cls: 'v2-badge' },
  failed: { label: 'Thất bại', cls: 'v2-badge v2-badge--danger' },
  late_paid_review: { label: 'Đang đối soát', cls: 'v2-badge v2-badge--gold' },
  refunded: { label: 'Đã hoàn tiền', cls: 'v2-badge' },
}

function planFeatures(p: V2PlanCatalogItem): string[] {
  const list = [
    p.seat_limit ? `Tối đa ${p.seat_limit} tài khoản con cháu` : 'Không giới hạn tài khoản',
    p.profile_limit ? `Tối đa ${p.profile_limit} hồ sơ gia phả & bài vị` : 'Không giới hạn hồ sơ gia phả',
    `Lưu trữ Ký ức: ${p.storage_mb_limit >= 1024 ? `${Math.round(p.storage_mb_limit / 1024)} GB` : `${p.storage_mb_limit} MB`}`,
  ]
  if (p.features?.ics_export) list.push('Xuất lịch giỗ .ics & Nhắc hẹn Tiên thường')
  if (p.features?.joint_memorials) list.push('Giỗ ghép (Hiệp kỵ) & Lễ chung họ')
  if (p.features?.rsvp_links) list.push('Thiệp mời xác nhận tham dự qua Zalo')
  if (p.features?.finance) list.push('Sổ Thu–Chi quỹ giỗ minh bạch')
  if (p.features?.prayer_book) list.push('Kho văn khấn động theo vùng miền')
  if (p.features?.audit_logs) list.push('Nhật ký hoạt động & Phân quyền Thủ quỹ')
  return list
}

export default function V2BillingPage({
  user,
  occasions,
  onNavigate,
  onLogout,
  onStartCheckout,
}: {
  user: AuthUser
  occasions?: MemorialEvent[]
  onNavigate: Navigate
  onLogout: () => void
  onStartCheckout: (intent: CheckoutIntent) => void
}) {
  const familyId = user.family_owner_id ?? ''
  const [tab, setTab] = useState<BillingTab>('plans')
  const [entitlements, setEntitlements] = useState<V2Entitlements | null>(null)
  const [plans, setPlans] = useState<V2PlanCatalogItem[]>([])
  const [addons, setAddons] = useState<V2AddonCatalogItem[]>([])
  const [orders, setOrders] = useState<V2BillingOrder[]>([])
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    document.documentElement.classList.add('home-is-open')
    window.scrollTo(0, 0)
    return () => document.documentElement.classList.remove('home-is-open')
  }, [])

  const loadBilling = useCallback(async () => {
    if (!familyId) return
    try {
      const [cat, bill] = await Promise.all([
        v2BillingApi.catalog(),
        v2BillingApi.familyBilling(familyId),
      ])
      setPlans(cat.plans)
      setAddons(cat.addons)
      setEntitlements(bill.entitlements)
      setOrders(bill.orders)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không tải được thông tin gói cước.')
    } finally {
      setLoading(false)
    }
  }, [familyId])

  useEffect(() => {
    void loadBilling()
  }, [loadBilling])

  const badge = entitlements ? (STATUS_BADGE[entitlements.status] ?? STATUS_BADGE.free) : null
  const currentSort = plans.find((p) => p.code === entitlements?.plan_code)?.sort_order ?? 1

  return (
    <div className="accounts-page">
      <div className="accounts-stage">
        <div className="accounts-canvas">
          <AppHeader user={user} active="billing" occasions={occasions} onNavigate={onNavigate} onLogout={onLogout} />
          <main className="accounts-content">
            <div className="accounts-heading">
              <div>
                <p>GÓI DỊCH VỤ GIA PHẢ</p>
                <h1>Gói cước & Nâng cấp</h1>
                <p>
                  Áp dụng chung cho toàn bộ thành viên thuộc <strong>{user.family_name || 'gia phả hiện tại'}</strong>.
                </p>
              </div>
              {entitlements && badge && (
                <div className="v2-actions-row">
                  <span className="v2-badge v2-badge--pro" style={{ fontSize: 13 }}>{entitlements.plan_name}</span>
                  <span className={badge.cls}>{badge.label}</span>
                </div>
              )}
            </div>

            {error && <p className="accounts-error" role="alert">{error}</p>}
            {loading && <p role="status">Đang tải thông tin gói cước…</p>}

            {entitlements && (
              <div className="v2-quota-grid">
                <div className="v2-quota-card">
                  <span>Tài khoản đăng nhập</span>
                  <strong>
                    {entitlements.used_active_seats}
                    {entitlements.effective_seat_limit ? ` / ${entitlements.effective_seat_limit}` : ''} tài khoản
                  </strong>
                  <div className="v2-quota-bar">
                    <div
                      className={`v2-quota-bar__fill${entitlements.effective_seat_limit && entitlements.used_active_seats >= entitlements.effective_seat_limit ? ' is-full' : ''}`}
                      style={{
                        width: `${entitlements.effective_seat_limit ? Math.min(100, (entitlements.used_active_seats / entitlements.effective_seat_limit) * 100) : 20}%`,
                      }}
                    />
                  </div>
                  <small style={{ color: '#5b6650' }}>
                    {entitlements.effective_seat_limit
                      ? `Còn trống ${Math.max(0, entitlements.effective_seat_limit - entitlements.used_active_seats)} suất`
                      : 'Không giới hạn tài khoản'}
                  </small>
                </div>

                <div className="v2-quota-card">
                  <span>Hồ sơ phả hệ & bài vị</span>
                  <strong>
                    {entitlements.used_profiles}
                    {entitlements.effective_profile_limit ? ` / ${entitlements.effective_profile_limit}` : ''} hồ sơ
                  </strong>
                  <div className="v2-quota-bar">
                    <div
                      className={`v2-quota-bar__fill${entitlements.effective_profile_limit && entitlements.used_profiles >= entitlements.effective_profile_limit ? ' is-full' : ''}`}
                      style={{
                        width: `${entitlements.effective_profile_limit ? Math.min(100, (entitlements.used_profiles / entitlements.effective_profile_limit) * 100) : 20}%`,
                      }}
                    />
                  </div>
                  <small style={{ color: '#5b6650' }}>
                    {entitlements.effective_profile_limit
                      ? `Còn trống ${Math.max(0, entitlements.effective_profile_limit - entitlements.used_profiles)} hồ sơ`
                      : 'Không giới hạn hồ sơ'}
                  </small>
                </div>

                <div className="v2-quota-card">
                  <span>Dung lượng Ký ức & Thời hạn</span>
                  <strong>{entitlements.used_storage_mb} / {entitlements.effective_storage_mb} MB</strong>
                  <div className="v2-quota-bar">
                    <div
                      className="v2-quota-bar__fill"
                      style={{ width: `${Math.min(100, (entitlements.used_storage_mb / entitlements.effective_storage_mb) * 100)}%` }}
                    />
                  </div>
                  <small style={{ color: '#5b6650' }}>
                    {entitlements.status === 'lifetime'
                      ? 'Sử dụng trọn đời'
                      : entitlements.current_period_end
                        ? `Hết hạn: ${new Date(entitlements.current_period_end).toLocaleDateString('vi-VN')}`
                        : 'Miễn phí không thời hạn'}
                  </small>
                </div>
              </div>
            )}

            <div className="v2-tabs" role="tablist" aria-label="Danh mục quản lý gói cước">
              <button
                type="button"
                role="tab"
                aria-selected={tab === 'plans'}
                className={`v2-tab${tab === 'plans' ? ' is-active' : ''}`}
                onClick={() => setTab('plans')}
              >
                Gói dịch vụ
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={tab === 'addons'}
                className={`v2-tab${tab === 'addons' ? ' is-active' : ''}`}
                onClick={() => setTab('addons')}
              >
                Mua thêm hạn mức
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={tab === 'orders'}
                className={`v2-tab${tab === 'orders' ? ' is-active' : ''}`}
                onClick={() => setTab('orders')}
              >
                Lịch sử đơn hàng
                {orders.length > 0 && <span className="v2-tab__count">{orders.length}</span>}
              </button>
            </div>

            {tab === 'plans' && (
              <div className="services__grid">
                {plans.map((p) => {
                  const isCurrent = entitlements?.plan_code === p.code
                  const canUpgrade = p.sort_order > currentSort
                  return (
                    <article key={p.code} className={isCurrent || p.code === 'FAMILY_PRO' ? 'plan-card plan-card--highlight' : 'plan-card'}>
                      {isCurrent && <span className="plan-card__badge">Gói hiện tại</span>}
                      {!isCurrent && p.code === 'FAMILY_PRO' && <span className="plan-card__badge">Phổ biến nhất</span>}
                      <h2>{p.name}</h2>
                      <p className="plan-card__price">
                        <strong>{p.price_vnd === 0 ? '0đ' : formatV2Vnd(p.price_vnd)}</strong>
                        <span>
                          / {p.billing_cycle === 'free' ? 'mãi mãi' : p.billing_cycle === 'lifetime' ? 'trọn đời' : 'năm'}
                        </span>
                      </p>
                      <ul>
                        {planFeatures(p).map((f) => <li key={f}>{f}</li>)}
                      </ul>
                      <div className="plan-card__action">
                        {isCurrent && p.billing_cycle === 'yearly' ? (
                          <button
                            type="button"
                            className="onb-btn onb-btn--ghost"
                            onClick={() => onStartCheckout({ order_type: 'renewal', target_plan_code: p.code })}
                          >
                            Gia hạn thêm 1 năm →
                          </button>
                        ) : isCurrent ? (
                          <button type="button" className="onb-btn onb-btn--ghost" disabled>Đang sử dụng</button>
                        ) : canUpgrade ? (
                          <button
                            type="button"
                            className="onb-btn"
                            onClick={() =>
                              onStartCheckout({
                                order_type: p.billing_cycle === 'lifetime' ? 'lifetime' : 'upgrade',
                                target_plan_code: p.code,
                              })
                            }
                          >
                            {entitlements?.status === 'active' ? 'Nâng cấp (khấu trừ ngày dư) →' : 'Chọn gói này →'}
                          </button>
                        ) : (
                          <button type="button" className="onb-btn onb-btn--ghost" disabled>Đã vượt gói này</button>
                        )}
                      </div>
                    </article>
                  )
                })}
              </div>
            )}

            {tab === 'addons' && (
              <div className="services__grid">
                {addons.map((a) => (
                  <article key={a.code} className="plan-card">
                    <h2 style={{ fontSize: 20 }}>{a.name}</h2>
                    <p className="plan-card__tagline">
                      {a.addon_type === 'seat'
                        ? 'Cộng thêm số tài khoản con cháu được phép tham gia gia phả.'
                        : 'Tăng dung lượng lưu trữ ảnh, video, ghi âm kỷ niệm gia đình.'}
                    </p>
                    <p className="plan-card__price">
                      <strong>{formatV2Vnd(a.yearly_price_vnd)}</strong>
                      <span>/ năm (tính tỷ lệ ngày còn lại)</span>
                    </p>
                    <div className="plan-card__action">
                      <button
                        type="button"
                        className="onb-btn onb-btn--ghost"
                        disabled={entitlements?.plan_code === 'FREE'}
                        onClick={() =>
                          onStartCheckout({
                            order_type: a.addon_type === 'seat' ? 'addon_seat' : 'addon_storage',
                            addon_code: a.code,
                          })
                        }
                      >
                        {entitlements?.plan_code === 'FREE' ? 'Cần nâng cấp gói trả phí trước' : 'Mua bổ sung →'}
                      </button>
                    </div>
                  </article>
                ))}
              </div>
            )}

            {tab === 'orders' && (
              orders.length === 0 ? (
                <div className="v2-empty-box">
                  <h2>Chưa có đơn hàng nào</h2>
                  <p>Khi bạn nâng cấp gói hoặc mua thêm hạn mức cho gia phả này, hóa đơn và biên nhận A4 sẽ hiển thị tại đây.</p>
                </div>
              ) : (
                <ul className="v2-list">
                  {orders.map((o) => {
                    const st = ORDER_STATUS_LABELS[o.status] ?? { label: o.status, cls: 'v2-badge' }
                    const planName = plans.find((p) => p.code === o.target_plan_code)?.name
                      ?? addons.find((a) => a.code === o.addon_code)?.name
                      ?? o.target_plan_code
                      ?? o.addon_code
                      ?? 'Gói dịch vụ'
                    return (
                      <li key={o.order_code} className="v2-row-card">
                        <div>
                          <strong>Đơn #HH-{o.order_code}</strong> · {planName} ·{' '}
                          <strong>{formatV2Vnd(o.total_vnd)}</strong>
                          <div style={{ fontSize: 13, color: '#5b6650', marginTop: 2 }}>
                            Ngày tạo: {o.created_at ? new Date(o.created_at).toLocaleString('vi-VN') : '—'}
                          </div>
                        </div>
                        <div className="v2-actions-row">
                          <span className={st.cls}>{st.label}</span>
                          <button
                            type="button"
                            className="onb-link"
                            onClick={() => onStartCheckout({ order_type: o.order_type, existingOrderToken: o.public_token })}
                          >
                            {o.status === 'paid' ? 'Xem biên nhận / In A4' : 'Thanh toán tiếp →'}
                          </button>
                        </div>
                      </li>
                    )
                  })}
                </ul>
              )
            )}
          </main>
        </div>
      </div>
    </div>
  )
}
