import { useRef, useState } from 'react'
import OnboardingShell from '../../components/OnboardingShell'
import { formatVnd, plansApi, type CheckoutResult, type Plan, type PlanId } from '../../lib/api'
import { cheapestPlan, emailSuggestion, familyTitle, formatDate, givenName, oneYearLater, planCost, CITIES, PROVINCES, seatPhrase, titleCase } from './checkout'
import PlanCard from './PlanCard'
import Receipt from './Receipt'
import TermsOfUse from './TermsOfUse'
import { seatText, usePlans } from './usePlans'

type Step = 1 | 2 | 3
const STEPS = ['Chọn gói', 'Gia đình', 'Xác nhận'] as const

function Success({ result, plan, start, buyer, onLogin }: { result: CheckoutResult; plan?: Plan; start: Date; buyer: string; onLogin: () => void }) {
  const [copied, setCopied] = useState(false)
  return (
    <section className="purchase-done" aria-labelledby="done-title">
      <span className="purchase-done__icon" aria-hidden="true">✓</span>
      <p className="purchase-done__eyebrow">Gia phả đã sẵn sàng</p>
      <h1 id="done-title">{result.family_name}</h1>
      <p className="purchase-done__lead">Bạn là Admin của gia phả này. Cảm ơn bạn đã tin dùng Hương Hỏa.</p>
      <dl className="purchase-done__creds">
        <dt>Mã đơn hàng</dt><dd>HH-{result.family_id.slice(0, 8).toUpperCase()}</dd>
        <dt>Gói</dt><dd>{plan?.name ?? result.plan} · {formatVnd(result.amount)}</dd>
        <dt>Thời hạn</dt><dd>{formatDate(start)} → {formatDate(oneYearLater(start))}</dd>
        <dt>Email đăng nhập</dt><dd>{result.email}</dd>
        {result.temp_password && <><dt>Mật khẩu tạm</dt><dd><code>{result.temp_password}</code></dd></>}
      </dl>
      {result.temp_password
        ? <p className="purchase-done__warn">Hãy lưu lại mật khẩu tạm — nó chỉ hiện một lần. Lần đầu đăng nhập bạn sẽ đặt mật khẩu của riêng mình.</p>
        : <p className="purchase-done__note">Email này đã có tài khoản, nên gia phả mới được thêm vào tài khoản đó. Hãy đăng nhập bằng mật khẩu hiện tại.</p>}
      <div className="purchase-done__next">
        <h2>Bước tiếp theo</h2>
        <ol>
          <li>Đăng nhập bằng email{result.temp_password ? ' và mật khẩu tạm' : ''}</li>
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
  const [form, setForm] = useState({ lineage: '', hometown: '', full_name: '', email: lockedEmail ?? '' })
  const [agreed, setAgreed] = useState(false)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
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
  const field = (key: keyof typeof form) => ({ value: form[key], onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => setForm({ ...form, [key]: e.target.value }) })
  const actions = <><button type="button" className="onb-link" onClick={onHome}>← Trang chủ</button>{!lockedEmail && <button type="button" className="onb-btn onb-btn--ghost" onClick={onLogin}>Đăng nhập</button>}</>

  if (result) return <OnboardingShell actions={actions}><Success result={result} plan={plan} start={start} buyer={titleCase(form.full_name)} onLogin={onLogin} /></OnboardingShell>

  const submit = async (event: React.FormEvent) => {
    event.preventDefault(); setError('')
    if (step < 3) { setStep((step + 1) as Step); window.scrollTo({ top: 0 }); return }
    setBusy(true)
    try { setResult(await plansApi.checkout({ plan_id: planId, family_name: title, full_name: titleCase(form.full_name), email: form.email.trim() })) }
    catch (cause) { setError(cause instanceof Error ? cause.message : 'Chưa thanh toán được. Vui lòng thử lại.') }
    finally { setBusy(false) }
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
              <input type="number" inputMode="numeric" min={1} max={100000} placeholder="Ví dụ: 40" value={people} onChange={(e) => setPeople(e.target.value)} />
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
                      <input type="radio" name="plan" value={p.id} checked={p.id === planId} onChange={() => setPlanId(p.id)} />
                      <span className="plan-option__name">{p.name}{p.id === best?.id && <em>Tiết kiệm nhất</em>}</span>
                      <span className="plan-option__seats">{seatText(p)}{cost === null ? ' · không đủ chỗ' : cost !== undefined ? ` · ${estimate} người: ${formatVnd(cost)}/năm` : ''}</span>
                      <span className="plan-option__price">{formatVnd(p.price)}<small>/ {p.price_unit}</small></span>
                    </label>
                    <button type="button" className="onb-link" onClick={() => { setDetail(p); dialog.current?.showModal() }}>Xem chi tiết</button>
                  </div>
                )
              })}
            </div>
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
                : <>Có phải ý bạn là <button type="button" className="onb-link" onClick={() => setForm({ ...form, email: suggestion! })}>{suggestion}</button>?</>}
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
              <div><dt>Gói</dt><dd>{plan.name} · {seatPhrase(plan)}</dd></div>
              <div><dt>Thời hạn</dt><dd>{formatDate(start)} → {formatDate(oneYearLater(start))}</dd></div>
            </dl>
            <button type="button" className="onb-link" onClick={() => setStep(2)}>Sửa thông tin</button>
            <label className="onb-check review-agree"><input type="checkbox" required checked={agreed} onChange={(e) => setAgreed(e.target.checked)} /><span>Tôi đã kiểm tra thông tin và đồng ý với <button type="button" className="terms-link" onClick={() => terms.current?.showModal()}>điều khoản sử dụng</button> của Hương Hỏa.</span></label>
            {error && <p className="onb-error" role="alert">{error}</p>}
            <div className="purchase__nav">
              <button type="button" className="onb-btn onb-btn--ghost" onClick={() => setStep(2)}>← Quay lại</button>
              <button className="onb-btn order-pay" disabled={busy || !agreed} title={agreed ? undefined : 'Vui lòng đồng ý với điều khoản sử dụng'}>{busy ? 'Đang tạo tài khoản…' : `Thanh toán ${formatVnd(plan.price)}`}</button>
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
              <span className="order-plan__tag">{seatPhrase(plan)}</span>
            </div>
            <dl className="order-rows">
              <div><dt>Bắt đầu</dt><dd>{formatDate(start)}</dd></div>
              <div><dt>Hết hạn</dt><dd>{formatDate(oneYearLater(start))}</dd></div>
            </dl>
            {plan.member_limit === null && <p className="order-note">Hôm nay chỉ tính tài khoản Admin của bạn. Mỗi người thân mời thêm: <strong>{formatVnd(plan.price)}/năm</strong>.</p>}
            <div className="order-total">
              <span>Tổng cộng</span>
              <p><strong>{formatVnd(plan.price)}</strong><small>/ năm</small></p>
            </div>
            {plan.member_limit !== null && <p className="order-perday">≈ {formatVnd(Math.round(plan.price / 365))} mỗi ngày · ≈ {formatVnd(Math.round(plan.price / plan.member_limit))} mỗi người/năm</p>}
          </> : <p>Chọn một gói để xem giá.</p>}
          <ul className="order-perks">
            <li>Tài khoản được tạo ngay sau khi thanh toán</li>
            <li>Mật khẩu tạm hiện ngay trên màn hình</li>
          </ul>
        </aside>
      </form>
      <dialog ref={dialog} className="plan-dialog" onClose={() => setDetail(null)} aria-label={detail ? `Chi tiết ${detail.name}` : 'Chi tiết gói'}>
        {detail && <PlanCard plan={detail} action={<div className="plan-dialog__actions">
          <button type="button" className="onb-btn" onClick={() => { setPlanId(detail.id); dialog.current?.close() }}>Chọn gói này</button>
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
