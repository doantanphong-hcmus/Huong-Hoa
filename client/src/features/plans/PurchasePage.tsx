import { useCallback, useEffect, useRef, useState } from 'react'
import OnboardingShell from '../../components/OnboardingShell'
import { formatVnd, plansApi, type CheckoutResult, type Plan, type PlanId } from '../../lib/api'
import {
  cheapestPlan,
  checkoutAmount,
  CITIES,
  emailSuggestion,
  familyTitle,
  formatDate,
  formatOrderCode,
  givenName,
  oneYearLater,
  planCost,
  PROVINCES,
  seatPhrase,
  titleCase,
} from './checkout'
import PlanCard from './PlanCard'
import Receipt from './Receipt'
import TermsOfUse from './TermsOfUse'
import { seatText, usePlans } from './usePlans'

type Step = 1 | 2 | 3
const STEPS = ['Chọn gói', 'Gia đình', 'Xác nhận'] as const

function makeIdempotencyKey() {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID()
  }
  return `hh-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`
}

function isQrImageSource(value: string) {
  return value.startsWith('http://') || value.startsWith('https://') || value.startsWith('data:image/')
}

function PendingPayment({
  result,
  onPaid,
  onReset,
}: {
  result: CheckoutResult
  onPaid: (updated: CheckoutResult) => void
  onReset: () => void
}) {
  const [status, setStatus] = useState<'pending' | 'failed' | 'expired'>(
    result.status === 'failed' || result.status === 'expired' ? result.status : 'pending',
  )
  const [checking, setChecking] = useState(false)
  const [pollError, setPollError] = useState('')
  const [copiedQr, setCopiedQr] = useState(false)
  const orderLabel = formatOrderCode(result.order_code, result.family_id)

  const checkNow = useCallback(async () => {
    if (result.order_code == null) return
    setChecking(true)
    setPollError('')
    try {
      const order = await plansApi.getOrder(result.order_code)
      if (order.status === 'paid') {
        onPaid({
          ...result,
          status: 'paid',
          family_id: order.family_id,
          amount: order.amount,
          seat_count: order.seat_count,
          sandbox: order.sandbox,
        })
        return
      }
      if (order.status === 'failed' || order.status === 'expired') {
        setStatus(order.status)
      }
    } catch (cause) {
      setPollError(cause instanceof Error ? cause.message : 'Chưa kiểm tra được trạng thái đơn.')
    } finally {
      setChecking(false)
    }
  }, [onPaid, result])

  useEffect(() => {
    if (status !== 'pending' || result.order_code == null) return undefined
    let active = true
    const timer = window.setInterval(() => {
      if (!active || result.order_code == null) return
      void plansApi.getOrder(result.order_code).then((order) => {
        if (!active) return
        if (order.status === 'paid') {
          onPaid({
            ...result,
            status: 'paid',
            family_id: order.family_id,
            amount: order.amount,
            seat_count: order.seat_count,
            sandbox: order.sandbox,
          })
        } else if (order.status === 'failed' || order.status === 'expired') {
          setStatus(order.status)
        }
      }).catch(() => {
        // Bỏ qua lỗi mạng tạm thời trong vòng polling tự động.
      })
    }, 3000)
    return () => {
      active = false
      window.clearInterval(timer)
    }
  }, [onPaid, result, status])

  return (
    <section className="purchase-done purchase-pending" aria-labelledby="pending-title">
      <p className="purchase-done__eyebrow">Chờ thanh toán VietQR</p>
      <h1 id="pending-title">Đơn {orderLabel}</h1>
      <p className="purchase-done__lead">
        Gia phả <strong>{result.family_name}</strong> · Số tiền <strong>{formatVnd(result.amount)}</strong>
      </p>

      {status === 'pending' ? (
        <>
          <div className="purchase-pending__qr">
            {result.qr_code && isQrImageSource(result.qr_code) ? (
              <img src={result.qr_code} alt={`Mã VietQR thanh toán đơn ${orderLabel}`} />
            ) : result.qr_code ? (
              <div className="purchase-pending__payload">
                <p>Mã VietQR chuyển khoản:</p>
                <code>{result.qr_code}</code>
                <button
                  type="button"
                  className="onb-btn onb-btn--ghost"
                  onClick={() => {
                    void navigator.clipboard.writeText(result.qr_code ?? '').then(() => setCopiedQr(true))
                  }}
                >
                  {copiedQr ? 'Đã sao chép mã QR ✓' : 'Sao chép chuỗi VietQR'}
                </button>
              </div>
            ) : (
              <p className="purchase-done__note">Mở trang thanh toán PayOS để quét mã VietQR trên ứng dụng ngân hàng.</p>
            )}
          </div>
          <p className="purchase-done__note" role="status">
            Hệ thống đang tự động kiểm tra trạng thái giao dịch mỗi 3 giây. Sau khi chuyển khoản thành công, biên nhận và hướng dẫn kích hoạt sẽ hiện ngay tại đây.
          </p>
          {pollError && <p className="onb-error" role="alert">{pollError}</p>}
          <div className="purchase-done__tools">
            {result.checkout_url && (
              <a className="onb-btn" href={result.checkout_url} target="_blank" rel="noopener noreferrer">
                Mở cổng thanh toán PayOS ↗
              </a>
            )}
            <button type="button" className="onb-btn onb-btn--ghost" disabled={checking} onClick={() => void checkNow()}>
              {checking ? 'Đang kiểm tra…' : 'Kiểm tra thanh toán'}
            </button>
            <button type="button" className="onb-btn onb-btn--ghost" onClick={onReset}>
              Tạo đơn khác
            </button>
          </div>
        </>
      ) : (
        <>
          <p className="onb-error" role="alert">
            {status === 'expired'
              ? 'Đơn thanh toán đã hết hạn. Vui lòng tạo đơn thanh toán mới.'
              : 'Thanh toán không thành công hoặc đã bị hủy.'}
          </p>
          <div className="purchase-done__tools">
            <button type="button" className="onb-btn" onClick={onReset}>
              Tạo đơn thanh toán mới
            </button>
          </div>
        </>
      )}
    </section>
  )
}

function Success({ result, plan, start, buyer, onLogin }: { result: CheckoutResult; plan?: Plan; start: Date; buyer: string; onLogin: () => void }) {
  const [copied, setCopied] = useState(false)
  const orderLabel = formatOrderCode(result.order_code, result.family_id)
  const needsEmailActivation = !result.temp_password && (result.invite_sent || result.provider === 'payos')

  return (
    <section className="purchase-done" aria-labelledby="done-title">
      <span className="purchase-done__icon" aria-hidden="true">✓</span>
      {result.sandbox && (
        <p className="sandbox-badge" role="note">[SANDBOX / MOCK PAYMENT]</p>
      )}
      <p className="purchase-done__eyebrow">Gia phả đã sẵn sàng</p>
      <h1 id="done-title">{result.family_name}</h1>
      <p className="purchase-done__lead">Bạn là Admin của gia phả này. Cảm ơn bạn đã tin dùng Hương Hỏa.</p>
      <dl className="purchase-done__creds">
        <dt>Mã đơn hàng</dt><dd>{orderLabel}</dd>
        <dt>Gói</dt><dd>{plan?.name ?? result.plan}{result.plan === 'payg' && result.seat_count ? ` (${result.seat_count} tài khoản)` : ''} · {formatVnd(result.amount)}</dd>
        <dt>Thời hạn</dt><dd>{formatDate(start)} → {formatDate(oneYearLater(start))}</dd>
        <dt>Email đăng nhập</dt><dd>{result.email}</dd>
        {result.temp_password && <><dt>Mật khẩu tạm</dt><dd><code>{result.temp_password}</code></dd></>}
      </dl>
      {result.temp_password ? (
        <p className="purchase-done__warn">Hãy lưu lại mật khẩu tạm — nó chỉ hiện một lần. Lần đầu đăng nhập bạn sẽ đặt mật khẩu của riêng mình.</p>
      ) : needsEmailActivation ? (
        <p className="purchase-done__note">Vui lòng kiểm tra hộp thư <strong>{result.email}</strong> để bấm liên kết kích hoạt tài khoản và đặt mật khẩu (hoặc đăng nhập ngay nếu bạn đã có tài khoản Hương Hỏa).</p>
      ) : (
        <p className="purchase-done__note">Email này đã có tài khoản, nên gia phả mới được thêm vào tài khoản đó. Hãy đăng nhập bằng mật khẩu hiện tại.</p>
      )}
      <div className="purchase-done__next">
        <h2>Bước tiếp theo</h2>
        <ol>
          {needsEmailActivation ? (
            <li>Mở email kích hoạt từ Hương Hỏa (nếu là tài khoản mới) và đặt mật khẩu</li>
          ) : (
            <li>Đăng nhập bằng email{result.temp_password ? ' và mật khẩu tạm' : ''}</li>
          )}
          {result.temp_password && <li>Đặt mật khẩu mới</li>}
          <li>Chọn “{result.family_name}” và mời người thân</li>
        </ol>
      </div>
      <div className="purchase-done__tools">
        <button type="button" className="onb-btn" onClick={onLogin}>Đăng nhập ngay</button>
        {result.temp_password && <button type="button" className="onb-btn onb-btn--ghost" onClick={() => { void navigator.clipboard.writeText(`Email: ${result.email}\nMật khẩu tạm: ${result.temp_password}`).then(() => setCopied(true)) }}>{copied ? 'Đã sao chép ✓' : 'Sao chép thông tin'}</button>}
        <button type="button" className="onb-btn onb-btn--ghost" onClick={() => window.print()}>In biên nhận</button>
      </div>
      <Receipt result={result} plan={plan} start={start} buyer={buyer} />
    </section>
  )
}

export default function PurchasePage({ initialPlan, lockedEmail, onHome, onServices, onLogin }: { initialPlan: PlanId | null; lockedEmail?: string | null; onHome: () => void; onServices: () => void; onLogin: () => void }) {
  const { plans, error: plansError, loading } = usePlans()
  const [step, setStep] = useState<Step>(initialPlan ? 2 : 1)
  const [planId, setPlanId] = useState<PlanId>(initialPlan ?? 'big')
  const [people, setPeople] = useState('')
  const [paygSeats, setPaygSeats] = useState(1)
  const [form, setForm] = useState({ lineage: '', hometown: '', full_name: '', email: lockedEmail ?? '' })
  const [agreed, setAgreed] = useState(false)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [idempotencyKey, setIdempotencyKey] = useState(() => makeIdempotencyKey())
  const [result, setResult] = useState<CheckoutResult | null>(null)
  const [detail, setDetail] = useState<Plan | null>(null)
  const [start] = useState(() => new Date())
  const dialog = useRef<HTMLDialogElement>(null)
  const terms = useRef<HTMLDialogElement>(null)
  const plan = plans.find((p) => p.id === planId)
  const headcount = Math.floor(Number(people))
  const estimate = headcount >= 1 && headcount <= 100000 ? headcount : 0
  const best = estimate ? cheapestPlan(plans, estimate) : undefined
  const title = familyTitle(form.lineage, form.hometown)
  const greeting = givenName(form.full_name)
  const suggestion = lockedEmail ? null : emailSuggestion(form.email)
  const effectiveSeats = plan?.id === 'payg' ? Math.max(1, Math.min(10000, Math.floor(paygSeats || 1))) : 1
  const totalAmount = plan ? checkoutAmount(plan, effectiveSeats) : 0

  const selectPlan = (nextPlan: PlanId) => {
    setPlanId(nextPlan)
    setIdempotencyKey(makeIdempotencyKey())
  }

  const field = (key: keyof typeof form) => ({
    value: form[key],
    onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => {
      setForm({ ...form, [key]: e.target.value })
      setIdempotencyKey(makeIdempotencyKey())
    },
  })

  const actions = <><button type="button" className="onb-link" onClick={onHome}>← Trang chủ</button>{!lockedEmail && <button type="button" className="onb-btn onb-btn--ghost" onClick={onLogin}>Đăng nhập</button>}</>

  if (result) {
    if (result.status === 'pending') {
      return (
        <OnboardingShell actions={actions}>
          <PendingPayment
            result={result}
            onPaid={(paidResult) => setResult(paidResult)}
            onReset={() => {
              setResult(null)
              setIdempotencyKey(makeIdempotencyKey())
            }}
          />
        </OnboardingShell>
      )
    }
    return <OnboardingShell actions={actions}><Success result={result} plan={plan} start={start} buyer={titleCase(form.full_name)} onLogin={onLogin} /></OnboardingShell>
  }

  const submit = async (event: React.FormEvent) => {
    event.preventDefault(); setError('')
    if (step < 3) { setStep((step + 1) as Step); window.scrollTo({ top: 0 }); return }
    if (busy) return
    setBusy(true)
    try {
      const response = await plansApi.checkout({
        plan_id: planId,
        family_name: title,
        full_name: titleCase(form.full_name),
        email: form.email.trim(),
        idempotency_key: idempotencyKey,
        ...(planId === 'payg' ? { seat_count: effectiveSeats } : {}),
      })
      setResult(response)
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Chưa thanh toán được. Vui lòng thử lại.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <OnboardingShell wide actions={actions}>
      <ol className="stepper" aria-label="Các bước mua tài khoản">
        {STEPS.map((label, index) => {
          const n = (index + 1) as Step
          return (
            <li key={label} className={n === step ? 'is-current' : n < step ? 'is-done' : ''} aria-current={n === step ? 'step' : undefined}>
              {n < step ? <button type="button" onClick={() => setStep(n)}><span>✓</span>{label}</button> : <span className="stepper__item"><span>{n}</span>{label}</span>}
            </li>
          )
        })}
      </ol>
      <form className="purchase" onSubmit={submit}>
        <div className="purchase__steps">
          {step === 1 && <section className="purchase__section" aria-labelledby="step-plan">
            <h1 id="step-plan">Chọn gói cho gia đình</h1>
            <label className="onb-field estimate">Gia đình bạn có khoảng bao nhiêu người sẽ dùng?
              <input type="number" inputMode="numeric" min={1} max={100000} placeholder="Ví dụ: 40" value={people} onChange={(e) => {
                setPeople(e.target.value)
                const parsed = Math.floor(Number(e.target.value))
                if (parsed >= 1 && parsed <= 10000) {
                  setPaygSeats(parsed)
                  setIdempotencyKey(makeIdempotencyKey())
                }
              }} />
            </label>
            {best && <p className="estimate__tip" role="status">Với {estimate} người, <strong>{best.name}</strong> tiết kiệm nhất.</p>}
            {plansError && <p className="onb-error" role="alert">{plansError}</p>}
            {loading && <p role="status">Đang tải gói…</p>}
            <div className="purchase__plans">
              {plans.map((p) => {
                const cost = estimate ? planCost(p, estimate) : undefined
                return (
                  <div key={p.id} className={p.id === planId ? 'plan-option is-selected' : 'plan-option'}>
                    <label>
                      <input type="radio" name="plan" value={p.id} checked={p.id === planId} onChange={() => selectPlan(p.id)} />
                      <span className="plan-option__name">{p.name}{p.id === best?.id && <em>Tiết kiệm nhất</em>}</span>
                      <span className="plan-option__seats">{seatText(p)}{cost === null ? ' · không đủ chỗ' : cost !== undefined ? ` · ${estimate} người: ${formatVnd(cost)}/năm` : ''}</span>
                      <span className="plan-option__price">{formatVnd(p.price)}<small>/ {p.price_unit}</small></span>
                    </label>
                    <button type="button" className="onb-link" onClick={() => { setDetail(p); dialog.current?.showModal() }}>Xem chi tiết</button>
                  </div>
                )
              })}
            </div>
            {planId === 'payg' && (
              <label className="onb-field estimate">
                Số tài khoản khởi tạo (Pay as you go)
                <input
                  type="number"
                  inputMode="numeric"
                  min={1}
                  max={10000}
                  value={paygSeats}
                  onChange={(e) => {
                    const next = Math.max(1, Math.min(10000, Math.floor(Number(e.target.value) || 1)))
                    setPaygSeats(next)
                    setIdempotencyKey(makeIdempotencyKey())
                  }}
                />
              </label>
            )}
            <div className="purchase__nav">
              <button type="button" className="onb-link" onClick={onServices}>So sánh tất cả các gói</button>
              <button className="onb-btn" disabled={!plan}>Tiếp tục →</button>
            </div>
          </section>}

          {step === 2 && <section className="purchase__section" aria-labelledby="step-family">
            <h1 id="step-family">{greeting ? `Chào ${greeting},` : 'Thông tin gia đình'}</h1>
            <h2 className="purchase__group">Gia phả</h2>
            <div className="purchase__row">
              <label className="onb-field">Dòng họ<input required maxLength={40} placeholder="Ví dụ: Nguyễn" autoFocus {...field('lineage')} /></label>
              <label className="onb-field"><span>Quê quán <small>(không bắt buộc)</small></span><select className="province-select" {...field('hometown')}>
                <option value="">Chọn tỉnh / thành phố</option>
                <optgroup label="Thành phố">{CITIES.map((name) => <option key={name}>{name}</option>)}</optgroup>
                <optgroup label="Tỉnh">{PROVINCES.map((name) => <option key={name}>{name}</option>)}</optgroup>
              </select></label>
            </div>
            <h2 className="purchase__group">Người quản lý</h2>
            <label className="onb-field">Họ tên của bạn<input required maxLength={120} autoComplete="name" placeholder="Ví dụ: Nguyễn Thị Lan" {...field('full_name')} /></label>
            <label className="onb-field">Email đăng nhập
              <input type="email" required autoComplete="email" placeholder="example@gmail.com" readOnly={!!lockedEmail} aria-describedby="email-hint" {...field('email')} />
            </label>
            {(lockedEmail || suggestion) && <p id="email-hint" className="onb-hint">
              {lockedEmail ? '🔒 Bạn đang đăng nhập — gia phả mới sẽ được thêm vào tài khoản này.'
                : <>Có phải ý bạn là <button type="button" className="onb-link" onClick={() => { setForm({ ...form, email: suggestion! }); setIdempotencyKey(makeIdempotencyKey()) }}>{suggestion}</button>?</>}
            </p>}
            <div className="purchase__locked"><span>Vai trò</span><strong>Admin (bạn)</strong><span aria-hidden="true">🔒</span></div>
            <div className="purchase__nav">
              <button type="button" className="onb-btn onb-btn--ghost" onClick={() => setStep(1)}>← Quay lại</button>
              <button className="onb-btn">Tiếp tục →</button>
            </div>
          </section>}

          {step === 3 && plan && <section className="purchase__section" aria-labelledby="step-review">
            <h1 id="step-review">Xem lại trước khi thanh toán</h1>
            <div className="review-email"><span>Bạn sẽ đăng nhập bằng email</span><strong>{form.email.trim()}</strong></div>
            <dl className="order-rows review-rows">
              <div><dt>Gia phả</dt><dd>{title}</dd></div>
              <div><dt>Người quản lý</dt><dd>{titleCase(form.full_name)}</dd></div>
              <div><dt>Gói</dt><dd>{plan.name} · {plan.id === 'payg' ? `${effectiveSeats} tài khoản khởi tạo` : seatPhrase(plan)}</dd></div>
              <div><dt>Thời hạn</dt><dd>{formatDate(start)} → {formatDate(oneYearLater(start))}</dd></div>
            </dl>
            <button type="button" className="onb-link" onClick={() => setStep(2)}>Sửa thông tin</button>
            <label className="onb-check review-agree"><input type="checkbox" required checked={agreed} onChange={(e) => setAgreed(e.target.checked)} /><span>Tôi đã kiểm tra thông tin và đồng ý với <button type="button" className="terms-link" onClick={() => terms.current?.showModal()}>điều khoản sử dụng</button> của Hương Hỏa.</span></label>
            {error && <p className="onb-error" role="alert">{error}</p>}
            <div className="purchase__nav">
              <button type="button" className="onb-btn onb-btn--ghost" onClick={() => setStep(2)}>← Quay lại</button>
              <button className="onb-btn order-pay" disabled={busy || !agreed} title={agreed ? undefined : 'Vui lòng đồng ý với điều khoản sử dụng'}>{busy ? 'Đang khởi tạo đơn…' : `Thanh toán ${formatVnd(totalAmount)}`}</button>
            </div>
          </section>}
        </div>

        <aside className="purchase__summary" aria-label="Tóm tắt đơn hàng">
          <div className={title ? 'plaque' : 'plaque is-empty'} aria-label="Xem trước tên gia phả">
            <span className="plaque__name">{title ? title.split(' · ')[0] : 'Họ …'}</span>
            <span className="plaque__place">{title.split(' · ')[1] ?? 'Gia phả của bạn'}</span>
          </div>
          {plan ? <>
            <div className="order-plan">
              <p className="order-plan__name">{plan.name}</p>
              {step > 1 && <button type="button" className="onb-link" onClick={() => setStep(1)}>Đổi</button>}
              <span className="order-plan__tag">{plan.id === 'payg' ? `${effectiveSeats} tài khoản khởi tạo` : seatPhrase(plan)}</span>
            </div>
            <dl className="order-rows">
              <div><dt>Bắt đầu</dt><dd>{formatDate(start)}</dd></div>
              <div><dt>Hết hạn</dt><dd>{formatDate(oneYearLater(start))}</dd></div>
            </dl>
            {plan.member_limit === null && <p className="order-note">Đơn khởi tạo gồm {effectiveSeats} tài khoản ({formatVnd(plan.price)}/tài khoản/năm). Có thể mời thêm bất kỳ lúc nào.</p>}
            <div className="order-total">
              <span>Tổng cộng</span>
              <p><strong>{formatVnd(totalAmount)}</strong><small>/ năm</small></p>
            </div>
            {plan.member_limit !== null && <p className="order-perday">≈ {formatVnd(Math.round(totalAmount / 365))} mỗi ngày · ≈ {formatVnd(Math.round(totalAmount / plan.member_limit))} mỗi người/năm</p>}
          </> : <p>Chọn một gói để xem giá.</p>}
          <ul className="order-perks">
            <li>Thanh toán VietQR hoặc Sandbox tức thì</li>
            <li>Kích hoạt tài khoản Admin an toàn sau xác nhận</li>
          </ul>
        </aside>
      </form>
      <dialog ref={dialog} className="plan-dialog" onClose={() => setDetail(null)} aria-label={detail ? `Chi tiết ${detail.name}` : 'Chi tiết gói'}>
        {detail && <PlanCard plan={detail} action={<div className="plan-dialog__actions">
          <button type="button" className="onb-btn" onClick={() => { selectPlan(detail.id); dialog.current?.close() }}>Chọn gói này</button>
          <button type="button" className="onb-btn onb-btn--ghost" onClick={() => dialog.current?.close()}>Đóng</button>
        </div>} />}
      </dialog>
      <dialog ref={terms} className="plan-dialog terms-dialog" aria-labelledby="terms-title">
        <div className="onb-card terms">
          <h2 id="terms-title">Điều khoản sử dụng Hương Hỏa</h2>
          <div className="terms__body" tabIndex={0}><TermsOfUse /></div>
          <div className="plan-dialog__actions">
            <button type="button" className="onb-btn" onClick={() => { setAgreed(true); terms.current?.close() }}>Tôi đồng ý</button>
            <button type="button" className="onb-btn onb-btn--ghost" onClick={() => terms.current?.close()}>Đóng</button>
          </div>
        </div>
      </dialog>
    </OnboardingShell>
  )
}
