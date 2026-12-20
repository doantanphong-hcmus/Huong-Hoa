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

export default function V2BillingPage({
  user,
  occasions,
  onNavigate,
  onLogout,
  onPermissionsChanged,
}: {
  user: AuthUser
  occasions?: MemorialEvent[]
  onNavigate: Navigate
  onLogout: () => void
  onPermissionsChanged: () => Promise<void>
}) {
  const familyId = user.family_owner_id ?? ''
  const [entitlements, setEntitlements] = useState<V2Entitlements | null>(null)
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
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [busy, setBusy] = useState(false)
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

  useEffect(() => {
    if (!activeOrder || activeOrder.status !== 'pending') return undefined
    const timer = window.setInterval(() => {
      void v2BillingApi
        .getOrderByToken(activeOrder.public_token)
        .then((updated) => {
          setActiveOrder(updated)
          if (updated.status === 'paid') {
            setNotice(`Đã kích hoạt ${updated.target_name} thành công!`)
            void loadBilling()
            void onPermissionsChanged()
          }
        })
        .catch(() => {})
    }, 3000)
    return () => window.clearInterval(timer)
  }, [activeOrder, loadBilling, onPermissionsChanged])

  const requestPreview = async (
    orderType: 'upgrade' | 'renewal' | 'addon_seat' | 'addon_storage' | 'lifetime',
    targetCode: string,
  ) => {
    setBusy(true)
    setError('')
    try {
      const preview = await v2BillingApi.previewUpgrade(familyId, {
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
      setError(err instanceof Error ? err.message : 'Không tính được báo giá.')
    } finally {
      setBusy(false)
    }
  }

  const confirmCreateOrder = async () => {
    if (!previewOrder || busy) return
    setBusy(true)
    setError('')
    try {
      const order = await v2BillingApi.createOrder(familyId, {
        order_type: previewOrder.order_type,
        target_plan_code: previewOrder.target_plan_code,
        addon_code: previewOrder.addon_code,
        quantity: 1,
        idempotency_key: `hh-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
      })
      setPreviewOrder(null)
      setActiveOrder(order)
      await loadBilling()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không tạo được đơn thanh toán.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="accounts-page">
      <div className="accounts-stage">
        <div className="accounts-canvas">
          <AppHeader user={user} active="billing" occasions={occasions} onNavigate={onNavigate} onLogout={onLogout} />
          <main className="accounts-content">
            <div className="accounts-heading">
              <div>
                <p>GÓI DỊCH VỤ & THANH TOÁN</p>
                <h1>Gói cước & Nâng cấp</h1>
                <p>
                  Quản lý hạn mức, nâng cấp gói hoặc nhờ con cháu thanh toán hộ cho{' '}
                  <strong>{user.family_name || 'gia phả'}</strong>.
                </p>
              </div>
              {entitlements && <span className="v2-badge v2-badge--gold">{entitlements.plan_name}</span>}
            </div>

            {error && <p className="accounts-error" role="alert">{error}</p>}
            {notice && <p className="accounts-notice notice" role="status">{notice}</p>}
            {loading && <p role="status">Đang tải thông tin gói cước…</p>}

            {activeOrder && (
              <div className="purchase-done" style={{ marginBottom: 24 }}>
                {activeOrder.sandbox && <p className="sandbox-badge">[SANDBOX / LOCAL DB PREVIEW]</p>}
                <p className="purchase-done__eyebrow">
                  {activeOrder.status === 'paid' ? 'THANH TOÁN THÀNH CÔNG' : 'CHỜ THANH TOÁN VIETQR'}
                </p>
                <h2>Đơn #{activeOrder.order_code} · {activeOrder.target_name}</h2>
                <p className="purchase-done__lead">
                  Tổng tiền: <strong>{formatV2Vnd(activeOrder.total_vnd)}</strong>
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
                              setNotice(`Đã kích hoạt ${paid.target_name} thành công!`)
                              void loadBilling()
                              void onPermissionsChanged()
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
                          const url = `${window.location.origin}/pay/${activeOrder.public_token}`
                          void navigator.clipboard.writeText(url)
                          setNotice(`Đã sao chép link thanh toán hộ gửi Zalo: ${url}`)
                        }}
                      >
                        Copy link nhờ con cháu trả hộ (/pay/…)
                      </button>
                      <a className="onb-link" href={`/pay/${activeOrder.public_token}`} target="_blank" rel="noopener noreferrer">
                        Mở trang thanh toán hộ ↗
                      </a>
                    </div>
                  </>
                )}
              </div>
            )}

            {entitlements && (
              <div className="v2-quota-grid">
                <div className="v2-quota-card">
                  <span>Tài khoản đăng nhập</span>
                  <strong>{entitlements.used_active_seats} {entitlements.effective_seat_limit ? `/ ${entitlements.effective_seat_limit}` : ''} tài khoản</strong>
                  <div className="v2-quota-bar">
                    <div
                      className="v2-quota-bar__fill"
                      style={{ width: `${entitlements.effective_seat_limit ? Math.min(100, (entitlements.used_active_seats / entitlements.effective_seat_limit) * 100) : 20}%` }}
                    />
                  </div>
                </div>
                <div className="v2-quota-card">
                  <span>Hồ sơ phả hệ & bài vị</span>
                  <strong>{entitlements.used_profiles} {entitlements.effective_profile_limit ? `/ ${entitlements.effective_profile_limit}` : ''} hồ sơ</strong>
                  <div className="v2-quota-bar">
                    <div
                      className="v2-quota-bar__fill"
                      style={{ width: `${entitlements.effective_profile_limit ? Math.min(100, (entitlements.used_profiles / entitlements.effective_profile_limit) * 100) : 20}%` }}
                    />
                  </div>
                </div>
                <div className="v2-quota-card">
                  <span>Dung lượng Ký ức</span>
                  <strong>{entitlements.used_storage_mb} / {entitlements.effective_storage_mb} MB</strong>
                  <div className="v2-quota-bar">
                    <div
                      className="v2-quota-bar__fill"
                      style={{ width: `${Math.min(100, (entitlements.used_storage_mb / entitlements.effective_storage_mb) * 100)}%` }}
                    />
                  </div>
                </div>
              </div>
            )}

            <div className="services__grid" style={{ marginBottom: 24 }}>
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
                        <button type="button" className="onb-btn onb-btn--ghost" disabled={busy} onClick={() => void requestPreview('renewal', p.code)}>
                          Gia hạn thêm 1 năm
                        </button>
                      ) : isCurrent ? (
                        <button type="button" className="onb-btn onb-btn--ghost" disabled>Đang dùng gói Vĩnh viễn</button>
                      ) : (
                        <button type="button" className="onb-btn" disabled={busy} onClick={() => void requestPreview(p.billing_cycle === 'lifetime' ? 'lifetime' : 'upgrade', p.code)}>
                          Nâng cấp gói này →
                        </button>
                      )}
                    </div>
                  </article>
                )
              })}
            </div>

            <h2 style={{ fontFamily: 'var(--font-serif)', fontWeight: 500, marginBottom: 12 }}>Mua thêm Ghế & Dung lượng</h2>
            <div className="services__grid" style={{ marginBottom: 24 }}>
              {addons.map((a) => (
                <article key={a.code} className="plan-card">
                  <h2 style={{ fontSize: 20 }}>{a.name}</h2>
                  <p className="plan-card__price">
                    <strong>{formatV2Vnd(a.yearly_price_vnd)}</strong>
                    <span>/ năm</span>
                  </p>
                  <div className="plan-card__action">
                    <button
                      type="button"
                      className="onb-btn onb-btn--ghost"
                      disabled={busy || entitlements?.plan_code === 'FREE'}
                      onClick={() => void requestPreview(a.addon_type === 'seat' ? 'addon_seat' : 'addon_storage', a.code)}
                    >
                      {entitlements?.plan_code === 'FREE' ? 'Cần nâng cấp gói Pro trước' : 'Mua bổ sung →'}
                    </button>
                  </div>
                </article>
              ))}
            </div>

            {orders.length > 0 && (
              <div className="onb-card">
                <h2 style={{ margin: '0 0 12px', fontFamily: 'var(--font-serif)', fontWeight: 500 }}>Lịch sử đơn hàng</h2>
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
          </main>
        </div>
      </div>

      {previewOrder && (
        <div className="v2-modal-backdrop" role="dialog" aria-modal="true">
          <div className="v2-modal">
            <p className="onb-eyebrow">XÁC NHẬN BÁO GIÁ</p>
            <h2 style={{ margin: '6px 0 12px', fontFamily: 'var(--font-serif)' }}>{previewOrder.target_name}</h2>
            <dl className="order-rows">
              <div><dt>Giá gốc</dt><dd>{formatV2Vnd(previewOrder.subtotal_vnd)}</dd></div>
              {previewOrder.proration_credit_vnd > 0 && (
                <div><dt>Khấu trừ ngày dư gói cũ</dt><dd>-{formatV2Vnd(previewOrder.proration_credit_vnd)}</dd></div>
              )}
              <div><dt>Thanh toán</dt><dd style={{ fontSize: 20, color: 'var(--green)', fontWeight: 700 }}>{formatV2Vnd(previewOrder.total_vnd)}</dd></div>
            </dl>
            <p className="order-note">{previewOrder.note}</p>
            <div className="v2-actions-row" style={{ justifyContent: 'flex-end', marginTop: 20 }}>
              <button type="button" className="onb-btn onb-btn--ghost" disabled={busy} onClick={() => setPreviewOrder(null)}>Hủy</button>
              <button type="button" className="onb-btn" disabled={busy} onClick={() => void confirmCreateOrder()}>
                {busy ? 'Đang tạo mã…' : `Tạo đơn ${formatV2Vnd(previewOrder.total_vnd)}`}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
