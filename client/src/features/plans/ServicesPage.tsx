import OnboardingShell from '../../components/OnboardingShell'
import type { PlanId } from '../../lib/api'
import PlanCard from './PlanCard'
import { usePlans } from './usePlans'

export default function ServicesPage({ onHome, onLogin, onBuy }: { onHome: () => void; onLogin: () => void; onBuy: (plan: PlanId) => void }) {
  const { plans, error, loading } = usePlans()
  return (
    <OnboardingShell wide actions={<><button type="button" className="onb-link" onClick={onHome}>← Trang chủ</button><button type="button" className="onb-btn onb-btn--ghost" onClick={onLogin}>Đăng nhập</button></>}>
      <section className="services">
        <p className="onb-eyebrow">DỊCH VỤ</p>
        <h1>Chọn gói cho gia đình bạn</h1>
        <p className="services__lead">Mỗi gói là một gia phả riêng. Người mua trở thành Admin và mời người thân vào cùng xem, cùng chuẩn bị ngày giỗ.</p>
        {error && <p className="onb-error" role="alert">{error}</p>}
        {loading && <p role="status">Đang tải bảng giá…</p>}
        <div className="services__grid">
          {plans.map((plan) => <PlanCard key={plan.id} plan={plan} action={<button type="button" className="onb-btn" onClick={() => onBuy(plan.id)}>Mua gói</button>} />)}
        </div>
      </section>
    </OnboardingShell>
  )
}
