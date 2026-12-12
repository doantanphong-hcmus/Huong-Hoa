import { useEffect, useState } from 'react'
import OnboardingShell from '../../components/OnboardingShell'
import { ApiError, authApi, type AuthUser, type FamilyChoice } from '../../lib/api'

const PLAN_LABEL = { small: 'Gia đình nhỏ', big: 'Đại gia đình', payg: 'Pay as you go' } as const

export default function FamilyPicker({ user, onPick, onPasswordRequired, onServices, onLogout }: {
  user: AuthUser
  onPick: (familyId: string) => Promise<void>
  onPasswordRequired: () => void
  onServices: () => void
  onLogout: () => void
}) {
  const [families, setFamilies] = useState<FamilyChoice[] | null>(null)
  const [error, setError] = useState('')
  const [opening, setOpening] = useState('')
  const last = authApi.lastFamily()
  useEffect(() => {
    let active = true
    void authApi.families().then((data) => { if (active) setFamilies(data) }).catch((cause: unknown) => {
      if (!active) return
      if (cause instanceof ApiError && cause.code === 'PASSWORD_CHANGE_REQUIRED') onPasswordRequired()
      else setError(cause instanceof Error ? cause.message : 'Không tải được danh sách gia phả.')
    })
    return () => { active = false }
  }, [onPasswordRequired])
  const open = async (id: string) => {
    setOpening(id); setError('')
    try { await onPick(id) } catch (cause) { setError(cause instanceof Error ? cause.message : 'Chưa mở được gia phả.') } finally { setOpening('') }
  }
  const name = user.full_name?.trim() || user.email || ''
  return (
    <OnboardingShell actions={<button type="button" className="onb-link" onClick={onLogout}>Đăng xuất</button>}>
      <section className="picker" aria-labelledby="picker-title">
        <p className="onb-eyebrow">XIN CHÀO{name ? `, ${name.toUpperCase()}` : ''}</p>
        <h1 id="picker-title">Hôm nay bạn mở gia phả nào?</h1>
        {error && <p className="onb-error" role="alert">{error}</p>}
        {!families && !error && <p role="status">Đang tải gia phả của bạn…</p>}
        {families?.length === 0 && <div className="picker__empty">
          <p>Tài khoản của bạn chưa thuộc gia phả nào. Hãy nhờ Admin gia đình mời bạn, hoặc tạo gia phả riêng.</p>
          <button type="button" className="onb-btn" onClick={onServices}>Xem gói dịch vụ</button>
        </div>}
        <ul className="picker__list">
          {families?.map((f) => (
            <li key={f.family_id}>
              <button type="button" className="picker__card" disabled={f.is_locked || Boolean(opening)} autoFocus={f.family_id === last && !f.is_locked} onClick={() => { void open(f.family_id) }}>
                <span className="picker__top">
                  <span className={f.role === 'Admin' ? 'picker__role picker__role--admin' : 'picker__role'}>{f.role === 'Admin' ? 'Admin · Quản lý' : 'Thành viên · Xem'}</span>
                  {f.family_id === last && !f.is_locked && <span className="picker__last">Mở lần trước</span>}
                </span>
                <strong>{f.name}</strong>
                <span className="picker__meta">{f.member_count} người trong gia phả · {PLAN_LABEL[f.plan]}</span>
                <span className="picker__cta">{f.is_locked ? 'Tài khoản đã bị khóa ở gia phả này — liên hệ Admin' : opening === f.family_id ? 'Đang mở…' : 'Mở gia phả →'}</span>
              </button>
            </li>
          ))}
        </ul>
      </section>
    </OnboardingShell>
  )
}
