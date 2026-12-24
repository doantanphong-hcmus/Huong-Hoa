import { useCallback, useEffect, useRef, useState } from 'react'
import OnboardingShell from '../../components/OnboardingShell'
import type { PublicHeaderProps } from '../../components/PublicHeader'
import type { AuthUser } from '../../lib/api'
import { formatV2Vnd, v2BillingApi, type V2BillingOrder } from '../../lib/v2Api'
import { formatDate, oneYearLater } from '../plans/checkout'
import TermsOfUse from '../plans/TermsOfUse'
import V2Receipt from './V2Receipt'

export interface CheckoutIntent {
  order_type: 'upgrade' | 'renewal' | 'addon_seat' | 'addon_storage' | 'lifetime'
  target_plan_code?: string
  addon_code?: string
  existingOrderToken?: string
}

function formatCountdown(expiresAt: string, nowMs: number): string {
  const diff = Math.max(0, Math.floor((new Date(expiresAt).getTime() - nowMs) / 1000))
  const m = Math.floor(diff / 60)
  const s = diff % 60
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`
}

export default function V2CheckoutPage({
  user,
  header,
  intent,
  onBackToBilling,
  onBackToApp,
  onOrderPaid,
}: {
  user: AuthUser
  header?: PublicHeaderProps
  intent: CheckoutIntent
  onBackToBilling: () => void
  onBackToApp: () => void
  onOrderPaid: () => Promise<void>
}) {
  const familyId = user.family_owner_id ?? ''
  const familyName = user.family_name ?? 'Gia phả Hương Hỏa'
  const [quantity, setQuantity] = useState(1)
  const [preview, setPreview] = useState<{
    order_type: string
    target_name: string
    subtotal_vnd: number
    proration_credit_vnd: number
    total_vnd: number
    note: string
  } | null>(null)
  const [order, setOrder] = useState<V2BillingOrder | null>(null)
  const [agreed, setAgreed] = useState(false)
  const [busy, setBusy] = useState(false)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [copiedLink, setCopiedLink] = useState(false)
  const [nowMs, setNowMs] = useState(() => Date.now())
  const [idempotencyKey, setIdempotencyKey] = useState(() => `hh-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`)
  const termsRef = useRef<HTMLDialogElement>(null)
  const start = new Date()
  const isAddon = intent.order_type === 'addon_seat' || intent.order_type === 'addon_storage'

  const loadInitial = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      if (intent.existingOrderToken) {
        const existing = await v2BillingApi.getOrderByToken(intent.existingOrderToken)
        setOrder(existing)
      } else {
        const p = await v2BillingApi.previewUpgrade(familyId, {
          order_type: intent.order_type,
          target_plan_code: intent.target_plan_code,
          addon_code: intent.addon_code,
          quantity,
        })
        setPreview(p)
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không tải được thông tin thanh toán.')
    } finally {
      setLoading(false)
    }
  }, [familyId, intent, quantity])

  useEffect(() => {
    void loadInitial()
  }, [loadInitial])

  useEffect(() => {
    if (!order || order.status !== 'pending') return undefined
    const clock = window.setInterval(() => setNowMs(Date.now()), 1000)
    const poller = window.setInterval(() => {
      void v2BillingApi
        .getOrderByToken(order.public_token)
        .then((updated) => {
          setOrder(updated)
          if (updated.status === 'paid') {
            void onOrderPaid()
          }
        })
        .catch(() => {})
    }, 3000)
    return () => {
      window.clearInterval(clock)
      window.clearInterval(poller)
    }
  }, [order, onOrderPaid])

  const createOrder = async (e: React.FormEvent) => {
    e.preventDefault()
    if (busy || !agreed) return
    setBusy(true)
    setError('')
    try {
      const created = await v2BillingApi.createOrder(familyId, {
        order_type: intent.order_type,
        target_plan_code: intent.target_plan_code,
        addon_code: intent.addon_code,
        quantity,
        idempotency_key: idempotencyKey,
      })
      setOrder(created)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Chưa tạo được đơn thanh toán.')
    } finally {
      setBusy(false)
    }
  }

  const confirmSandbox = async () => {
    if (!order || busy) return
    setBusy(true)
    setError('')
    try {
      const paid = await v2BillingApi.sandboxConfirm(order.public_token)
      setOrder(paid)
      await onOrderPaid()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Chưa xác nhận được thanh toán.')
    } finally {
      setBusy(false)
    }
  }

  const actions = (
    <>
      <button type="button" className="onb-link" onClick={onBackToBilling}>← Quay lại Gói & Nâng cấp</button>
      <button type="button" className="onb-btn onb-btn--ghost" onClick={onBackToApp}>Về gia phả</button>
    </>
  )

  if (order) {
    if (order.status === 'paid') {
      return (
        <OnboardingShell header={header} actions={actions}>
          <section className="purchase-done" aria-labelledby="v2-paid-title">
            <span className="purchase-done__icon" aria-hidden="true">✓</span>
            {order.sandbox && <p className="sandbox-badge">[MÔ PHỎNG THANH TOÁN NỘI BỘ]</p>}
            <p className="purchase-done__eyebrow">NÂNG CẤP THÀNH CÔNG</p>
            <h1 id="v2-paid-title">{familyName}</h1>
            <p className="purchase-done__lead">
              Gói <strong>{order.target_name}</strong> đã được kích hoạt cho toàn bộ thành viên trong gia phả.
            </p>
            <dl className="purchase-done__creds">
              <dt>Mã đơn hàng</dt><dd>HH-{order.order_code}</dd>
              <dt>Gói áp dụng</dt><dd>{order.target_name}</dd>
              <dt>Số tiền thanh toán</dt><dd>{formatV2Vnd(order.total_vnd)}</dd>
              <dt>Người thực hiện</dt><dd>{user.full_name || user.email}</dd>
            </dl>
            <div className="purchase-done__tools">
              <button type="button" className="onb-btn" onClick={onBackToApp}>Vào không gian gia phả →</button>
              <button type="button" className="onb-btn onb-btn--ghost" onClick={() => window.print()}>In Biên nhận A4</button>
              <button type="button" className="onb-btn onb-btn--ghost" onClick={onBackToBilling}>Xem quản lý gói</button>
            </div>
            <V2Receipt
              order={order}
              buyerName={user.full_name ?? ''}
              buyerEmail={user.email ?? ''}
              familyName={familyName}
            />
          </section>
        </OnboardingShell>
      )
    }

    const shareUrl = `${window.location.origin}/pay/${order.public_token}`
    return (
      <OnboardingShell header={header} actions={actions}>
        <section className="purchase-done purchase-pending" aria-labelledby="v2-pending-title">
          {order.sandbox && <p className="sandbox-badge">[MÔ PHỎNG THANH TOÁN NỘI BỘ]</p>}
          <p className="purchase-done__eyebrow">CHỜ THANH TOÁN VIETQR · CÒN {formatCountdown(order.expires_at, nowMs)}</p>
          <h1 id="v2-pending-title">Đơn thanh toán #HH-{order.order_code}</h1>
          <p className="purchase-done__lead">
            Gia phả <strong>{familyName}</strong> · <strong>{order.target_name}</strong> ·{' '}
            <strong style={{ color: 'var(--green)' }}>{formatV2Vnd(order.total_vnd)}</strong>
          </p>

          <div className="purchase-pending__qr">
            {order.qr_code ? (
              <img src={order.qr_code} alt={`Mã VietQR thanh toán đơn #HH-${order.order_code}`} />
            ) : (
              <p>Đang tạo mã VietQR…</p>
            )}
          </div>

          <dl className="purchase-done__creds" style={{ marginTop: 12 }}>
            <dt>Số tiền chính xác</dt><dd>{formatV2Vnd(order.total_vnd)}</dd>
            <dt>Nội dung chuyển khoản</dt><dd><code>HH{order.order_code}</code></dd>
            <dt>Trạng thái</dt><dd>Đang tự động kiểm tra mỗi 3 giây…</dd>
          </dl>

          <p className="purchase-done__note">
            Bạn có thể tự quét mã bằng app ngân hàng hoặc sao chép liên kết bên dưới gửi qua Zalo để con cháu thanh toán hộ (không cần đăng nhập).
          </p>

          {error && <p className="onb-error" style={{ marginTop: 12 }} role="alert">{error}</p>}

          <div className="purchase-done__tools">
            {order.sandbox && (
              <button type="button" className="onb-btn" disabled={busy} onClick={() => void confirmSandbox()}>
                {busy ? 'Đang xử lý…' : 'Xác nhận thanh toán thử (Sandbox)'}
              </button>
            )}
            <button
              type="button"
              className="onb-btn onb-btn--ghost"
              onClick={() => {
                void navigator.clipboard.writeText(shareUrl).then(() => setCopiedLink(true))
              }}
            >
              {copiedLink ? 'Đã sao chép link thanh toán hộ ✓' : 'Copy link nhờ con cháu trả hộ'}
            </button>
            <a className="onb-link" href={shareUrl} target="_blank" rel="noopener noreferrer">
              Mở trang trả hộ ↗
            </a>
          </div>
        </section>
      </OnboardingShell>
    )
  }

  return (
    <OnboardingShell wide header={header} actions={actions}>
      <ol className="stepper" aria-label="Tiến trình nâng cấp">
        <li className="is-done"><span className="stepper__item"><span>✓</span>Chọn gói</span></li>
        <li className="is-current" aria-current="step"><span className="stepper__item"><span>2</span>Xác nhận & Thanh toán</span></li>
        <li><span className="stepper__item"><span>3</span>Kích hoạt gia phả</span></li>
      </ol>

      {loading && <p role="status">Đang tính báo giá từ máy chủ…</p>}
      {error && !preview && <p className="onb-error" role="alert">{error}</p>}

      {preview && (
        <form className="purchase" onSubmit={createOrder}>
          <div className="purchase__steps">
            <section className="purchase__section" aria-labelledby="v2-checkout-title">
              <p className="onb-eyebrow">THANH TOÁN THEO GIA PHẢ</p>
              <h1 id="v2-checkout-title">Xác nhận đơn nâng cấp</h1>

              <h2 className="purchase__group">Chi tiết gói & Khấu trừ</h2>
              <dl className="order-rows review-rows">
                <div><dt>Gia phả áp dụng</dt><dd><strong>{familyName}</strong></dd></div>
                <div><dt>Người tạo đơn</dt><dd>{user.full_name} ({user.email})</dd></div>
                <div><dt>Dịch vụ</dt><dd>{preview.target_name}</dd></div>
                {isAddon && (
                  <div>
                    <dt>Số lượng gói bổ sung</dt>
                    <dd>
                      <input
                        type="number"
                        min={1}
                        max={20}
                        value={quantity}
                        onChange={(e) => {
                          setQuantity(Math.max(1, Math.min(20, Math.floor(Number(e.target.value) || 1))))
                          setIdempotencyKey(`hh-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`)
                        }}
                        style={{ width: 84, padding: '6px 10px', borderRadius: 8, border: '1px solid #baab8b', textAlign: 'right' }}
                      />
                    </dd>
                  </div>
                )}
                <div><dt>Giá niêm yết</dt><dd>{formatV2Vnd(preview.subtotal_vnd)}</dd></div>
                {preview.proration_credit_vnd > 0 && (
                  <div>
                    <dt>Khấu trừ thời gian dư gói cũ</dt>
                    <dd style={{ color: '#2f6b2a' }}>-{formatV2Vnd(preview.proration_credit_vnd)}</dd>
                  </div>
                )}
              </dl>
              <p className="order-note">{preview.note}</p>

              <h2 className="purchase__group">Phương thức thanh toán</h2>
              <div className="plan-option is-selected">
                <label>
                  <input type="radio" checked readOnly />
                  <span className="plan-option__name">Chuyển khoản VietQR · PayOS <em>Khuyên dùng</em></span>
                  <span className="plan-option__seats">Quét mã qua mọi ứng dụng ngân hàng hoặc gửi link nhờ con cháu thanh toán hộ</span>
                  <span className="plan-option__price">0đ phí</span>
                </label>
              </div>

              <label className="onb-check review-agree">
                <input type="checkbox" checked={agreed} onChange={(e) => setAgreed(e.target.checked)} />
                <span>
                  Tôi đã kiểm tra thông tin gia phả và đồng ý với{' '}
                  <button type="button" className="terms-link" onClick={() => termsRef.current?.showModal()}>
                    điều khoản sử dụng
                  </button>{' '}
                  của Hương Hỏa.
                </span>
              </label>

              {error && <p className="onb-error" style={{ marginTop: 12 }} role="alert">{error}</p>}

              <div className="purchase__nav">
                <button type="button" className="onb-btn onb-btn--ghost" onClick={onBackToBilling}>← Đổi gói khác</button>
                <button type="submit" className="onb-btn order-pay" disabled={busy || !agreed}>
                  {busy ? 'Đang khởi tạo mã VietQR…' : `Tạo mã thanh toán ${formatV2Vnd(preview.total_vnd)}`}
                </button>
              </div>
            </section>
          </div>

          <aside className="purchase__summary" aria-label="Tóm tắt đơn hàng">
            <div className="plaque">
              <span className="plaque__name">{familyName}</span>
              <span className="plaque__place">Áp dụng cho cả gia phả</span>
            </div>
            <div className="order-plan">
              <p className="order-plan__name">{preview.target_name}</p>
              <span className="order-plan__tag">
                {intent.order_type === 'lifetime' ? 'Sử dụng trọn đời' : 'Gia hạn theo năm'}
              </span>
            </div>
            <dl className="order-rows">
              <div><dt>Ngày hiệu lực</dt><dd>{formatDate(start)}</dd></div>
              {intent.order_type !== 'lifetime' && (
                <div><dt>Dự kiến đến</dt><dd>{formatDate(oneYearLater(start))}</dd></div>
              )}
            </dl>
            <div className="order-total">
              <span>Tổng thanh toán</span>
              <p><strong>{formatV2Vnd(preview.total_vnd)}</strong></p>
            </div>
            {intent.order_type !== 'lifetime' && (
              <p className="order-perday">≈ {formatV2Vnd(Math.round(preview.total_vnd / 365))} mỗi ngày cho cả dòng họ</p>
            )}
            <ul className="order-perks">
              <li>Toàn bộ thành viên trong gia phả tự động hưởng quyền lợi</li>
              <li>Hỗ trợ link Zalo nhờ con cháu thanh toán hộ</li>
              <li>Không bao giờ xóa dữ liệu tổ tiên nếu hết hạn</li>
            </ul>
          </aside>
        </form>
      )}

      <dialog ref={termsRef} className="plan-dialog terms-dialog" aria-labelledby="v2-terms-title">
        <div className="onb-card terms">
          <h2 id="v2-terms-title">Điều khoản sử dụng Hương Hỏa</h2>
          <div className="terms__body" tabIndex={0}><TermsOfUse /></div>
          <div className="plan-dialog__actions">
            <button type="button" className="onb-btn" onClick={() => { setAgreed(true); termsRef.current?.close() }}>Tôi đồng ý</button>
            <button type="button" className="onb-btn onb-btn--ghost" onClick={() => termsRef.current?.close()}>Đóng</button>
          </div>
        </div>
      </dialog>
    </OnboardingShell>
  )
}
