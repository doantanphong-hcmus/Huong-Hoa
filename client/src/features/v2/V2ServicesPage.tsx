import type { ReactNode } from 'react'
import { useEffect, useState } from 'react'
import OnboardingShell from '../../components/OnboardingShell'
import type { PublicHeaderProps } from '../../components/PublicHeader'
import { formatV2Vnd, v2BillingApi, type V2PlanCatalogItem } from '../../lib/v2Api'

export default function V2ServicesPage({
  header,
  footer,
  onStartFree,
}: {
  header: PublicHeaderProps
  footer?: ReactNode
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
    if (p.features?.rsvp_links) list.push('Thiệp mời RSVP qua Zalo')
    if (p.features?.finance) list.push('Sổ Thu–Chi quỹ giỗ minh bạch')
    if (p.features?.prayer_book) list.push('Kho văn khấn động theo vùng miền')
    if (p.features?.audit_logs) list.push('Nhật ký hoạt động & Phân quyền Thủ quỹ')
    return list
  }

  return (
    <OnboardingShell wide header={header} footer={footer}>
      <section className="services">
        <p className="onb-eyebrow">BẢNG GIÁ DỊCH VỤ</p>
        <h1>Bắt đầu miễn phí, nâng cấp khi dòng họ đông vui</h1>
        <p className="services__lead">
          Trải nghiệm miễn phí trước khi trả phí. Dữ liệu gia phả tổ tiên luôn được bảo toàn an toàn theo thời gian.
        </p>

        {error && <p className="onb-error" role="alert">{error}</p>}
        {loading && <p role="status">Đang tải bảng giá…</p>}

        <div className="services__grid">
          {plans.map((plan) => (
            <article
              key={plan.code}
              className={plan.code === 'FAMILY_PRO' ? 'plan-card plan-card--highlight' : 'plan-card'}
            >
              {plan.code === 'FAMILY_PRO' && <span className="plan-card__badge">Phổ biến nhất</span>}
              <h2>{plan.name}</h2>
              <p className="plan-card__tagline">
                {plan.code === 'FREE'
                  ? 'Dùng thử trọn vẹn lịch âm-dương cho hộ gia đình nhỏ.'
                  : plan.code === 'FAMILY_PRO'
                    ? 'Đầy đủ công cụ điều phối giỗ, RSVP & sổ thu chi cho cả gia đình.'
                    : plan.code === 'CLAN_PRO'
                      ? 'Mở rộng tới 100 tài khoản, nhật ký kiểm toán & quản trị cho đại gia tộc / nhà thờ tổ.'
                      : 'Đóng góp 1 lần, sử dụng trọn đời cho nhà thờ tổ và các thế hệ sau.'}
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
                  {plan.code === 'FREE' ? 'Bắt đầu miễn phí →' : 'Chọn gói này →'}
                </button>
              </div>
            </article>
          ))}
        </div>
      </section>
    </OnboardingShell>
  )
}
