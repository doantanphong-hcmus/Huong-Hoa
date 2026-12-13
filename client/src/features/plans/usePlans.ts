import { useEffect, useState } from 'react'
import { plansApi, type Plan } from '../../lib/api'

export function usePlans() {
  const [plans, setPlans] = useState<Plan[]>([])
  const [error, setError] = useState('')
  useEffect(() => {
    let active = true
    void plansApi.list().then((data) => { if (active) setPlans(data) }).catch((cause: unknown) => { if (active) setError(cause instanceof Error ? cause.message : 'Không tải được bảng giá.') })
    return () => { active = false }
  }, [])
  return { plans, error, loading: !plans.length && !error }
}

export const seatText = (plan: Plan) => plan.member_limit ? `Tối đa ${plan.member_limit} tài khoản` : 'Không giới hạn tài khoản'
