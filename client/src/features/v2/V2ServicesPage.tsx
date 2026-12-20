import { useEffect, useState } from 'react'
import OnboardingShell from '../../components/OnboardingShell'
import { formatV2Vnd, v2BillingApi, type V2PlanCatalogItem } from '../../lib/v2Api'

export default function V2ServicesPage({
  isLoggedIn,
  onHome,
  onLogin,
  onStartFree,
}: {
  isLoggedIn: boolean
  onHome: () => void
  onLogin: () => void
  onStartFree: () => void
}) {
  const [plans, setPlans] = useState<V2PlanCatalogItem[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  useEffect(() => {
    void v2BillingApi
      .catalog()
      .then((res) => setPlans(res.plans))
      .catch((err: unknown) => setError(err instanceof Error ? err.message : 'Không tải được bảng giá.'))
      .finally(() => setLoading(false))
  }, [])

  const featureBullets = (p: V2PlanCatalogItem) => {
    const list = [
      p.seat_limit ? `Tối đa ${p.seat_limit} tài khoản con cháu` : 'Không giới hạn tài khoản',
      p.profile_limit ? `Tối đa ${p.profile_limit} hồ sơ gia phả & bài vị` : 'Không giới hạn hồ sơ gia phả',
      `Dung lượng ký ức ${p.storage_mb_limit >= 1024 ? `${Math.round(p.storage_mb_limit / 1024)} GB` : `${p.storage_mb_limit} MB`}`,
    ]
    if (p.features?.joint_memorials) list.push('Giỗ ghép (Hiệp kỵ) & Lễ chung họ')
    if (p.features?.rsvp_links) list.push('Link mời RSVP Zalo (không cần tài khoản)')
    if (p.features?.finance) list.push('Sổ Thu–Chi quỹ giỗ minh bạch')
    if (p.features?.prayer_book) list.push('Kho văn khấn động theo vùng miền')
    if (p.features?.audit_logs) list.push('Nhật ký kiểm toán & Phân quyền Thủ quỹ')
    return list
  }

  return (
    <OnboardingShell
      wide
      actions={
        <>
          <button type="button" className="onb-link" onClick={onHome}>← Trang chủ</button>
          <button type="button" className="onb-btn onb-btn--ghost" onClick={onLogin}>
            {isLoggedIn ? 'Vào gia phả' : 'Đăng nhập'}
          </button>
        </>
      }
    >
      <section className="services">
        <p className="onb-eyebrow">MÔ HÌNH FREEMIUM & NÂNG CẤP TỰ NHIÊN</p>
        <h1>Bắt đầu miễn phí, nâng cấp khi dòng họ đông vui</h1>
        <p className="services__lead">
          Trải nghiệm miễn phí trước khi trả tiền. Dữ liệu gia phả tổ tiên luôn được bảo toàn ngay cả khi gói trả phí hết hạn.
        </p>

        {error && <p className="onb-error" role="alert">{error}</p>}
        {loading && <p role="status">Đang tải bảng giá từ Local DB…</p>}

        <div className="services__grid">
          {plans.map((plan) => (
            <article
              key={plan.code}
              className={plan.code === 'FAMILY_PRO' ? 'plan-card plan-card--highlight' : 'plan-card'}
            >
              {plan.code === 'FAMILY_PRO' && <span className="plan-card__badge">Phổ biến nhất</span>}
              <h2>{plan.name}</h2>
              <p className="plan-card__tagline">
                {plan.billing_cycle === 'free'
                  ? 'Dùng thử trọn vẹn lịch âm-dương cho hộ gia đình nhỏ.'
                  : plan.billing_cycle === 'lifetime'
                    ? 'Đóng góp 1 lần, dùng vĩnh viễn cho nhà thờ tổ.'
                    : 'Đầy đủ công cụ điều phối giỗ cho cả chi họ.'}
              </p>
              <p className="plan-card__price">
                <strong>{plan.price_vnd === 0 ? '0đ' : formatV2Vnd(plan.price_vnd)}</strong>
                <span>
                  {plan.billing_cycle === 'free'
                    ? '/ mãi mãi'
                    : plan.billing_cycle === 'lifetime'
                      ? '/ trọn đời'
                      : '/ năm'}
                </span>
              </p>
              <ul>
                {featureBullets(plan).map((b) => (
                  <li key={b}>{b}</li>
                ))}
              </ul>
              <div className="plan-card__action">
                <button type="button" className="onb-btn" onClick={onStartFree}>
                  {plan.code === 'FREE' ? 'Bắt đầu miễn phí →' : 'Dùng thử miễn phí rồi nâng cấp'}
                </button>
              </div>
            </article>
          ))}
        </div>
      </section>
    </OnboardingShell>
  )
}
