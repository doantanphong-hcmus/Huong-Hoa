import type { ReactNode } from 'react'
import { formatVnd, type Plan } from '../../lib/api'
import { seatText } from './usePlans'

/** Thẻ gói đầy đủ: dùng ở trang Dịch vụ và trong hộp "Xem chi tiết" của trang mua. */
export default function PlanCard({ plan, action }: { plan: Plan; action?: ReactNode }) {
  return (
    <article className={plan.highlight ? 'plan-card plan-card--highlight' : 'plan-card'} aria-labelledby={`plan-${plan.id}`}>
      {plan.highlight && <span className="plan-card__badge">Được chọn nhiều nhất</span>}
      <h2 id={`plan-${plan.id}`}>{plan.name}</h2>
      <p className="plan-card__tagline">{plan.tagline}</p>
      <p className="plan-card__price"><strong>{formatVnd(plan.price)}</strong><span>/ {plan.price_unit}</span></p>
      <p className="plan-card__seats">{seatText(plan)}</p>
      <ul>{plan.features.map((feature) => <li key={feature}>{feature}</li>)}</ul>
      {action && <div className="plan-card__action">{action}</div>}
    </article>
  )
}
