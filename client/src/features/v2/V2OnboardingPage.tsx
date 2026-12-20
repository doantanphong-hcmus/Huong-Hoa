import { useEffect, useRef, useState } from 'react'
import OnboardingShell from '../../components/OnboardingShell'
import type { PublicHeaderProps } from '../../components/PublicHeader'
import type { AuthUser } from '../../lib/api'
import {
  formatV2Vnd,
  V2ApiError,
  v2BillingApi,
  v2FamiliesApi,
  type V2BillingOrder,
  type V2FamilySummary,
  type V2PlanCatalogItem,
  type V2RegionDialect,
} from '../../lib/v2Api'
import { CITIES, formatDate, oneYearLater, PROVINCES } from '../plans/checkout'
import TermsOfUse from '../plans/TermsOfUse'
import { focusField } from './formUx'
import V2Receipt from './V2Receipt'

type CreateStep = 'info' | 'confirm' | 'paying' | 'done'

function formatCountdown(expiresAt: string, nowMs: number): string {
  const diff = Math.max(0, Math.floor((new Date(expiresAt).getTime() - nowMs) / 1000))
  const m = Math.floor(diff / 60)
  const s = diff % 60
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`
}

function planShortSeats(plan: V2PlanCatalogItem): string {
  const seats = plan.seat_limit ? `${plan.seat_limit} tài khoản` : 'Không giới hạn tài khoản'
  const profiles = plan.profile_limit ? `${plan.profile_limit} hồ sơ` : 'Không giới hạn hồ sơ'
  return `${seats} · ${profiles}`
}

function planPerks(plan: V2PlanCatalogItem): string[] {
  const list = [
    plan.seat_limit ? `Tối đa ${plan.seat_limit} tài khoản con cháu` : 'Không giới hạn tài khoản con cháu',
    plan.profile_limit ? `Tối đa ${plan.profile_limit} hồ sơ cây gia phả & bài vị` : 'Không giới hạn hồ sơ phả hệ',
    `Dung lượng lưu trữ Ký ức: ${plan.storage_mb_limit >= 1024 ? `${Math.round(plan.storage_mb_limit / 1024)} GB` : `${plan.storage_mb_limit} MB`}`,
    'Tự quy đổi Âm–Dương (tháng thiếu 30→29, năm nhuận)',
  ]
  if (plan.features?.ics_export) list.push('Xuất lịch giỗ .ics & Nhắc hẹn Tiên thường')
  if (plan.features?.finance) list.push('Sổ Thu–Chi quỹ giỗ minh bạch')
  if (plan.features?.prayer_book) list.push('Kho văn khấn động theo vùng miền')
  return list
}

const DIALECT_LABELS: Record<V2RegionDialect, string> = {
  south: 'Miền Nam / Tây Nam Bộ',
  central: 'Miền Trung',
  north: 'Miền Bắc',
}

export default function V2OnboardingPage({
  user,
  header,
  onBack,
  onCreated,
}: {
  user: AuthUser
  header: PublicHeaderProps
  onBack: () => void
  onCreated: (familyId: string) => void
}) {
  const [step, setStep] = useState<CreateStep>('info')
  const [name, setName] = useState('')
  const [lineage, setLineage] = useState('')
  const [hometown, setHometown] = useState('')
  const [dialect] = useState<V2RegionDialect>('south')
  const [address] = useState('')

  const [plans, setPlans] = useState<V2PlanCatalogItem[]>([])
  const [selectedPlanCode, setSelectedPlanCode] = useState('FREE')
  const [alreadyOwnsFree, setAlreadyOwnsFree] = useState(false)
  const [loadingCatalog, setLoadingCatalog] = useState(true)

  const [agreed, setAgreed] = useState(false)
  const [order, setOrder] = useState<V2BillingOrder | null>(null)
  const [createdFamilyId, setCreatedFamilyId] = useState<string>('')
  const [copiedLink, setCopiedLink] = useState(false)
  const [nowMs, setNowMs] = useState(() => Date.now())
  const [idempotencyKey, setIdempotencyKey] = useState(
    () => `hh-newfam-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
  )

  const [fieldErrors, setFieldErrors] = useState<Record<string, string | undefined>>({})
  const [formError, setFormError] = useState('')
  const [busy, setBusy] = useState(false)

  const nameRef = useRef<HTMLInputElement>(null)
  const termsRef = useRef<HTMLDialogElement>(null)
  const start = new Date()

  useEffect(() => {
    let active = true
    void Promise.all([
      v2BillingApi.catalog(),
      v2FamiliesApi.list().catch(() => [] as V2FamilySummary[]),
    ])
      .then(([cat, myFamilies]) => {
        if (!active) return
        setPlans(cat.plans)
        const hasFreeOwned = myFamilies.some((f) => f.role === 'owner' && f.plan_code === 'FREE')
        setAlreadyOwnsFree(hasFreeOwned)
        if (hasFreeOwned) {
          const defaultPaid = cat.plans.find((p) => p.code === 'FAMILY_PRO') ?? cat.plans.find((p) => p.price_vnd > 0)
          if (defaultPaid) setSelectedPlanCode(defaultPaid.code)
        }
      })
      .catch(() => {
        if (active) setFormError('Không tải được danh sách gói dịch vụ. Vui lòng thử lại.')
      })
      .finally(() => {
        if (active) setLoadingCatalog(false)
      })
    return () => { active = false }
  }, [])

  // Tự động kiểm tra trạng thái đơn hàng mỗi 3 giây khi đang chờ quét VietQR
  useEffect(() => {
    if (step !== 'paying' || !order || order.status !== 'pending') return undefined
    const clock = window.setInterval(() => setNowMs(Date.now()), 1000)
    const poller = window.setInterval(() => {
      void v2BillingApi
        .getOrderByToken(order.public_token)
        .then((updated) => {
          setOrder(updated)
          if (updated.status === 'paid') {
            if (updated.family_id) setCreatedFamilyId(updated.family_id)
            setStep('done')
          }
        })
        .catch(() => {})
    }, 3000)
    return () => {
      window.clearInterval(clock)
      window.clearInterval(poller)
    }
  }, [step, order])

  const selectedPlan = plans.find((p) => p.code === selectedPlanCode) ?? plans[0] ?? null
  const isPaidPlan = Boolean(selectedPlan && selectedPlan.price_vnd > 0)

  const handleStep1Submit = async (event: React.FormEvent) => {
    event.preventDefault()
    if (busy) return
    const next: Record<string, string> = {}
    if (name.trim().length < 2) {
      next.name = 'Vui lòng nhập tên gia đình / chi họ (từ 2 ký tự trở lên).'
    }
    if (selectedPlanCode === 'FREE' && alreadyOwnsFree) {
      next.initial_plan_code = 'Bạn đã sử dụng 1 gia phả miễn phí. Vui lòng chọn gói trả phí để mở thêm không gian.'
    }
    if (next.name) {
      setFieldErrors(next)
      focusField({ name: nameRef }, 'name')
      return
    }
    if (next.initial_plan_code) {
      setFieldErrors(next)
      return
    }

    setFieldErrors({})
    setFormError('')

    // Nếu chọn gói trả phí -> chuyển sang Bước 2 (Xác nhận & Thanh toán), CHƯA tạo gia phả trong DB!
    if (isPaidPlan) {
      setAgreed(false)
      setIdempotencyKey(`hh-newfam-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`)
      setStep('confirm')
      window.scrollTo(0, 0)
      return
    }

    // Nếu chọn gói Miễn phí -> tạo ngay và hoàn tất
    setBusy(true)
    try {
      const res = await v2FamiliesApi.create({
        name: name.trim(),
        lineage_name: lineage.trim() || undefined,
        hometown: hometown || undefined,
        region_dialect: dialect,
        ancestral_house_address: address.trim() || undefined,
        initial_plan_code: 'FREE',
      })
      setCreatedFamilyId(res.family.id)
      setStep('done')
      window.scrollTo(0, 0)
    } catch (err) {
      if (err instanceof V2ApiError && err.field) {
        setFieldErrors({ [err.field]: err.message })
        focusField({ name: nameRef }, err.field)
      } else {
        setFormError(err instanceof Error ? err.message : 'Chưa tạo được gia phả.')
      }
    } finally {
      setBusy(false)
    }
  }

  const handleCreatePaidOrder = async (event: React.FormEvent) => {
    event.preventDefault()
    if (busy || !agreed || !selectedPlan) return
    setBusy(true)
    setFormError('')
    try {
      const created = await v2BillingApi.checkoutNewFamily({
        name: name.trim(),
        lineage_name: lineage.trim() || undefined,
        hometown: hometown || undefined,
        region_dialect: dialect,
        ancestral_house_address: address.trim() || undefined,
        target_plan_code: selectedPlan.code,
        idempotency_key: idempotencyKey,
      })
      setOrder(created)
      if (created.family_id) setCreatedFamilyId(created.family_id)
      setStep(created.status === 'paid' ? 'done' : 'paying')
      window.scrollTo(0, 0)
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Chưa khởi tạo được đơn thanh toán.')
    } finally {
      setBusy(false)
    }
  }

  const handleConfirmSandbox = async () => {
    if (!order || busy) return
    setBusy(true)
    setFormError('')
    try {
      const paid = await v2BillingApi.sandboxConfirm(order.public_token)
      setOrder(paid)
      if (paid.family_id) setCreatedFamilyId(paid.family_id)
      setStep('done')
      window.scrollTo(0, 0)
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Chưa xác nhận được thanh toán.')
    } finally {
      setBusy(false)
    }
  }

  const stepper = (
    <ol className="stepper" aria-label="Tiến trình tạo gia phả">
      <li className={step === 'info' ? 'is-current' : 'is-done'}>
        <span className="stepper__item"><span>{step === 'info' ? '1' : '✓'}</span>Thông tin & Chọn gói</span>
      </li>
      <li className={step === 'confirm' || step === 'paying' ? 'is-current' : step === 'done' ? 'is-done' : ''}>
        <span className="stepper__item"><span>{step === 'done' ? '✓' : '2'}</span>Thanh toán VietQR</span>
      </li>
      <li className={step === 'done' ? 'is-current' : ''}>
        <span className="stepper__item"><span>3</span>Kích hoạt gia phả</span>
      </li>
    </ol>
  )

  // BƯỚC 3: HOÀN TẤT (cả Miễn phí lẫn Đã thanh toán + Biên nhận A4)
  if (step === 'done') {
    const finalFamilyId = createdFamilyId || order?.family_id || ''
    return (
      <OnboardingShell header={header}>
        <section className="purchase-done" aria-labelledby="v2-created-title">
          <span className="purchase-done__icon" aria-hidden="true">✓</span>
          {order?.sandbox && <p className="sandbox-badge">[MÔ PHỎNG THANH TOÁN NỘI BỘ]</p>}
          <p className="purchase-done__eyebrow">
            {order ? 'THANH TOÁN & KÍCH HOẠT THÀNH CÔNG' : 'KHỞI TẠO GIA PHẢ THÀNH CÔNG'}
          </p>
          <h1 id="v2-created-title">{name.trim()}</h1>
          <p className="purchase-done__lead">
            Không gian gia phả với gói <strong>{order?.target_name ?? selectedPlan?.name ?? 'Gói Gia Đình'}</strong> đã sẵn sàng sử dụng.
          </p>
          <dl className="purchase-done__creds">
            <dt>Vai trò của bạn</dt><dd>Trưởng tộc</dd>
            <dt>Gói dịch vụ</dt><dd>{order?.target_name ?? selectedPlan?.name ?? 'Gói Gia Đình'}</dd>
            {order && (
              <>
                <dt>Mã đơn hàng</dt><dd>HH-{order.order_code}</dd>
                <dt>Số tiền đã thanh toán</dt><dd>{formatV2Vnd(order.total_vnd)}</dd>
              </>
            )}
          </dl>
          <div className="purchase-done__tools">
            <button
              type="button"
              className="onb-btn"
              disabled={!finalFamilyId}
              onClick={() => onCreated(finalFamilyId)}
            >
              Vào không gian gia phả →
            </button>
            {order && (
              <button type="button" className="onb-btn onb-btn--ghost" onClick={() => window.print()}>
                In Biên nhận A4
              </button>
            )}
            <button type="button" className="onb-btn onb-btn--ghost" onClick={onBack}>
              Về danh sách gia phả
            </button>
          </div>
          {order && (
            <V2Receipt
              order={order}
              buyerName={user.full_name ?? ''}
              buyerEmail={user.email ?? ''}
              familyName={name.trim()}
            />
          )}
        </section>
      </OnboardingShell>
    )
  }

  // BƯỚC 2B: CHỜ QUÉT MÃ VIETQR
  if (step === 'paying' && order) {
    const shareUrl = `${window.location.origin}/pay/${order.public_token}`
    return (
      <OnboardingShell wide header={header}>
        {stepper}
        <section className="purchase-done purchase-pending" aria-labelledby="v2-newfam-qr-title">
          {order.sandbox && <p className="sandbox-badge">[MÔ PHỎNG THANH TOÁN NỘI BỘ]</p>}
          <p className="purchase-done__eyebrow">CHỜ THANH TOÁN VIETQR · CÒN {formatCountdown(order.expires_at, nowMs)}</p>
          <h1 id="v2-newfam-qr-title">Đơn thanh toán #HH-{order.order_code}</h1>
          <p className="purchase-done__lead">
            Khởi tạo gia phả <strong>{name.trim()}</strong> · <strong>{order.target_name}</strong> ·{' '}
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
            Gia phả sẽ được kích hoạt ngay lập tức sau khi hệ thống nhận thanh toán. Bạn cũng có thể sao chép liên kết gửi qua Zalo để người thân thanh toán hộ.
          </p>

          {formError && <p className="onb-error" style={{ marginTop: 12 }} role="alert">{formError}</p>}

          <div className="purchase-done__tools">
            {order.sandbox && (
              <button type="button" className="onb-btn" disabled={busy} onClick={() => void handleConfirmSandbox()}>
                {busy ? 'Đang kích hoạt…' : 'Xác nhận thanh toán thử (Sandbox)'}
              </button>
            )}
            <button
              type="button"
              className="onb-btn onb-btn--ghost"
              onClick={() => {
                void navigator.clipboard.writeText(shareUrl).then(() => setCopiedLink(true))
              }}
            >
              {copiedLink ? 'Đã sao chép link thanh toán hộ ✓' : 'Sao chép link nhờ trả hộ'}
            </button>
            <button type="button" className="onb-link" onClick={onBack}>
              Hủy và về danh sách gia phả
            </button>
          </div>
        </section>
      </OnboardingShell>
    )
  }

  // BƯỚC 2A: XÁC NHẬN ĐƠN HÀNG TRƯỚC KHI TẠO MÃ QR
  if (step === 'confirm' && selectedPlan) {
    return (
      <OnboardingShell wide header={header}>
        {stepper}
        <form className="purchase" onSubmit={handleCreatePaidOrder}>
          <section className="purchase__section" aria-labelledby="v2-confirm-newfam-title">
            <button type="button" className="v2-back-link" onClick={() => setStep('info')}>
              ← Quay lại chỉnh sửa thông tin
            </button>
            <p className="onb-eyebrow">BƯỚC 2 · XÁC NHẬN THANH TOÁN</p>
            <h1 id="v2-confirm-newfam-title">Xác nhận khởi tạo & thanh toán</h1>

            <p className="purchase__group">Thông tin gia phả sẽ khởi tạo</p>
            <dl className="order-rows review-rows">
              <div><dt>Tên gia phả</dt><dd><strong>{name.trim()}</strong></dd></div>
              {lineage.trim() && <div><dt>Dòng họ</dt><dd>{lineage.trim()}</dd></div>}
              {hometown && <div><dt>Quê quán</dt><dd>{hometown}</dd></div>}
              <div><dt>Phong tục vùng miền</dt><dd>{DIALECT_LABELS[dialect]}</dd></div>
              <div><dt>Người lập gia phả</dt><dd>{user.full_name || user.email}</dd></div>
              <div><dt>Gói dịch vụ</dt><dd><strong>{selectedPlan.name}</strong></dd></div>
            </dl>

            <p className="purchase__group">Phương thức thanh toán</p>
            <div className="plan-option is-selected">
              <label>
                <input type="radio" checked readOnly />
                <span className="plan-option__name">Chuyển khoản VietQR · PayOS <em>Khuyên dùng</em></span>
                <span className="plan-option__seats">Quét mã qua mọi ứng dụng ngân hàng hoặc gửi link nhờ người thân trả hộ</span>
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

            {formError && <p className="onb-error" style={{ marginTop: 12 }} role="alert">{formError}</p>}

            <div className="purchase__nav">
              <button type="button" className="onb-btn onb-btn--ghost" disabled={busy} onClick={() => setStep('info')}>
                ← Đổi gói khác
              </button>
              <button type="submit" className="onb-btn order-pay" disabled={busy || !agreed}>
                {busy ? 'Đang tạo mã VietQR…' : `Tạo mã thanh toán ${formatV2Vnd(selectedPlan.price_vnd)}`}
              </button>
            </div>
          </section>

          <aside className="purchase__summary" aria-label="Tóm tắt đơn hàng">
            <div className="plaque">
              <span className="plaque__name">{name.trim()}</span>
              <span className="plaque__place">{hometown || 'Hương Hỏa Việt Nam'}</span>
            </div>
            <div className="order-plan">
              <p className="order-plan__name">{selectedPlan.name}</p>
              <span className="order-plan__tag">
                {selectedPlan.billing_cycle === 'lifetime' ? 'Trả 1 lần trọn đời' : 'Thanh toán theo năm'}
              </span>
            </div>
            <dl className="order-rows">
              <div><dt>Ngày hiệu lực</dt><dd>{formatDate(start)}</dd></div>
              {selectedPlan.billing_cycle !== 'lifetime' && (
                <div><dt>Dự kiến đến</dt><dd>{formatDate(oneYearLater(start))}</dd></div>
              )}
            </dl>
            <div className="order-total">
              <span>Tổng thanh toán</span>
              <p><strong>{formatV2Vnd(selectedPlan.price_vnd)}</strong></p>
            </div>
            {selectedPlan.billing_cycle !== 'lifetime' && (
              <p className="order-perday">≈ {formatV2Vnd(Math.round(selectedPlan.price_vnd / 365))} mỗi ngày cho cả dòng họ</p>
            )}
            <ul className="order-perks">
              {planPerks(selectedPlan).map((perk) => <li key={perk}>{perk}</li>)}
            </ul>
          </aside>
        </form>

        <dialog ref={termsRef} className="plan-dialog terms-dialog" aria-labelledby="v2-newfam-terms-title">
          <div className="onb-card terms">
            <h2 id="v2-newfam-terms-title">Điều khoản sử dụng Hương Hỏa</h2>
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

  // BƯỚC 1: NHẬP THÔNG TIN GIA PHẢ & CHỌN GÓI
  return (
    <OnboardingShell wide header={header}>
      {stepper}
      <div className="purchase">
        <form className="purchase__section" noValidate onSubmit={handleStep1Submit}>
          <button type="button" className="v2-back-link" onClick={onBack}>
            ← Trở về danh sách gia phả
          </button>
          <p className="onb-eyebrow">BƯỚC 1 · KHỞI TẠO KHÔNG GIAN MỚI</p>
          <h1>Tạo gia phả mới</h1>

          <p className="purchase__group">1. Thông tin gia phả</p>
          <label className="onb-field">
            Tên gia đình / Chi họ *
            <input
              ref={nameRef}
              autoFocus
              className={fieldErrors.name ? 'is-invalid' : ''}
              placeholder="Ví dụ: Chi 2 Họ Nguyễn · Bến Tre"
              value={name}
              onChange={(e) => {
                setName(e.target.value)
                setFieldErrors((p) => ({ ...p, name: undefined }))
              }}
            />
            {fieldErrors.name && <span className="field-error" role="alert">{fieldErrors.name}</span>}
          </label>

          <div className="purchase__row">
            <label className="onb-field">
              Dòng họ
              <input placeholder="Ví dụ: Nguyễn" value={lineage} onChange={(e) => setLineage(e.target.value)} />
            </label>
            <label className="onb-field">
              Quê quán
              <select className="province-select" value={hometown} onChange={(e) => setHometown(e.target.value)}>
                <option value="">Chọn tỉnh / thành phố</option>
                <optgroup label="Thành phố">{CITIES.map((c) => <option key={c}>{c}</option>)}</optgroup>
                <optgroup label="Tỉnh">{PROVINCES.map((p) => <option key={p}>{p}</option>)}</optgroup>
              </select>
            </label>
          </div>

          <p className="purchase__group">2. Chọn gói dịch vụ cho gia phả</p>
          {loadingCatalog ? (
            <p className="onb-hint">Đang tải danh sách gói dịch vụ…</p>
          ) : (
            <div className="purchase__plans" role="radiogroup" aria-label="Chọn gói dịch vụ">
              {plans.map((p) => {
                const disabled = p.code === 'FREE' && alreadyOwnsFree
                const checked = selectedPlanCode === p.code
                return (
                  <div
                    key={p.code}
                    className={`plan-option${checked ? ' is-selected' : ''}`}
                    style={disabled ? { opacity: 0.6 } : undefined}
                  >
                    <label>
                      <input
                        type="radio"
                        name="initial_plan_code"
                        value={p.code}
                        disabled={disabled}
                        checked={checked}
                        onChange={() => {
                          setSelectedPlanCode(p.code)
                          setFieldErrors((prev) => ({ ...prev, initial_plan_code: undefined }))
                        }}
                      />
                      <span className="plan-option__name">
                        {p.name}
                        {p.code === 'FAMILY_PRO' && <em>Phổ biến</em>}
                        {p.code === 'CLAN_LIFETIME' && <em>Trọn đời</em>}
                      </span>
                      <span className="plan-option__seats">
                        {disabled
                          ? 'Bạn đã dùng 1 gia phả miễn phí — hãy chọn gói trả phí'
                          : planShortSeats(p)}
                      </span>
                      <span className="plan-option__price">
                        {p.price_vnd === 0 ? 'Miễn phí' : formatV2Vnd(p.price_vnd)}
                        <small>
                          {p.billing_cycle === 'free'
                            ? 'không thời hạn'
                            : p.billing_cycle === 'lifetime'
                              ? 'một lần'
                              : '/ năm'}
                        </small>
                      </span>
                    </label>
                  </div>
                )
              })}
            </div>
          )}
          {fieldErrors.initial_plan_code && (
            <span className="field-error" role="alert">{fieldErrors.initial_plan_code}</span>
          )}

          {formError && <p className="onb-error" style={{ marginTop: 14 }} role="alert">{formError}</p>}
          <div className="purchase__nav">
            <button type="submit" className="onb-btn" disabled={busy || loadingCatalog}>
              {busy
                ? 'Đang khởi tạo…'
                : isPaidPlan && selectedPlan
                  ? `Tiếp tục thanh toán (${formatV2Vnd(selectedPlan.price_vnd)}) →`
                  : 'Tạo gia phả miễn phí →'}
            </button>
          </div>
        </form>

        <aside className="purchase__summary">
          <div className={name.trim() ? 'plaque' : 'plaque is-empty'}>
            <span className="plaque__name">{name.trim() || 'Gia phả của bạn'}</span>
            <span className="plaque__place">{hometown || 'Hương Hỏa Việt Nam'}</span>
          </div>
          {selectedPlan && (
            <>
              <div className="order-plan">
                <p className="order-plan__name">{selectedPlan.name}</p>
                <span className="order-plan__tag">
                  {selectedPlan.price_vnd === 0
                    ? '0đ · Miễn phí không thời hạn'
                    : `${formatV2Vnd(selectedPlan.price_vnd)} · ${selectedPlan.billing_cycle === 'lifetime' ? 'Trả 1 lần trọn đời' : 'Thanh toán theo năm'}`}
                </span>
              </div>
              <ul className="order-perks">
                {planPerks(selectedPlan).map((perk) => <li key={perk}>{perk}</li>)}
              </ul>
              {isPaidPlan && (
                <p className="order-note">
                  Gia phả chỉ được kích hoạt sau khi bạn hoàn tất thanh toán VietQR ở bước tiếp theo.
                </p>
              )}
            </>
          )}
        </aside>
      </div>
    </OnboardingShell>
  )
}
