import { useEffect, useRef, useState } from 'react'
import OnboardingShell from '../../components/OnboardingShell'
import {
  v2FamiliesApi,
  type V2FamilySummary,
  type V2Role,
  type V2User,
} from '../../lib/v2Api'

const ROLE_LABELS: Record<V2Role, string> = {
  owner: 'Trưởng tộc (Owner)',
  admin: 'Quản trị (Admin)',
  treasurer: 'Thủ quỹ',
  editor: 'Biên tập phả hệ',
  member: 'Con cháu',
}

export default function V2FamiliesPage({
  user,
  onSelectFamily,
  onCreateFreeFamily,
  onLogout,
}: {
  user: V2User
  onSelectFamily: (family: V2FamilySummary) => void
  onCreateFreeFamily: () => void
  onLogout: () => void
}) {
  const [families, setFamilies] = useState<V2FamilySummary[] | null>(null)
  const [joinCode, setJoinCode] = useState('')
  const [joinError, setJoinError] = useState('')
  const [joining, setJoining] = useState(false)
  const [error, setError] = useState('')
  const codeRef = useRef<HTMLInputElement>(null)

  const load = async () => {
    try {
      setFamilies(await v2FamiliesApi.list())
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không tải được danh sách gia đình.')
    }
  }

  useEffect(() => {
    void load()
  }, [])

  const submitJoin = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!joinCode.trim()) {
      setJoinError('Vui lòng nhập mã mời (ví dụ: HH-A1B2C3).')
      codeRef.current?.focus()
      return
    }
    setJoining(true)
    setJoinError('')
    try {
      await v2FamiliesApi.joinByCode(joinCode.trim())
      setJoinCode('')
      await load()
    } catch (err) {
      setJoinError(err instanceof Error ? err.message : 'Không tham gia được bằng mã này.')
      codeRef.current?.focus()
    } finally {
      setJoining(false)
    }
  }

  return (
    <OnboardingShell actions={<button type="button" className="onb-link" onClick={onLogout}>Đăng xuất</button>}>
      <section className="picker" aria-labelledby="v2-picker-title">
        <p className="onb-eyebrow">XIN CHÀO, {user.full_name.toUpperCase()}</p>
        <h1 id="v2-picker-title">Chọn không gian gia phả</h1>

        {error && <p className="onb-error" role="alert">{error}</p>}
        {!families && !error && <p role="status">Đang tải danh sách gia đình…</p>}

        {families && families.length === 0 && (
          <div className="picker__empty">
            <p>Bạn chưa tham gia gia phả nào. Hãy khởi tạo gia đình miễn phí hoặc nhập mã mời từ người thân.</p>
            <button type="button" className="onb-btn" onClick={onCreateFreeFamily}>
              + Tạo gia đình miễn phí (60 giây)
            </button>
          </div>
        )}

        <ul className="picker__list">
          {families?.map((f) => (
            <li key={f.id}>
              <button
                type="button"
                className="picker__card"
                disabled={f.membership_status === 'locked'}
                onClick={() => onSelectFamily(f)}
              >
                <span className="picker__top">
                  <span className={f.role === 'owner' || f.role === 'admin' ? 'picker__role picker__role--admin' : 'picker__role'}>
                    {ROLE_LABELS[f.role]}
                  </span>
                  <span className="v2-badge v2-badge--pro">{f.plan_name}</span>
                </span>
                <strong>{f.name}</strong>
                <span className="picker__meta">
                  {f.member_count} hồ sơ phả hệ · {f.active_seat_count} tài khoản hoạt động
                </span>
                <span className="picker__cta">
                  {f.membership_status === 'locked'
                    ? 'Tài khoản đang bị khóa ở gia đình này'
                    : 'Mở không gian gia đình →'}
                </span>
              </button>
            </li>
          ))}
        </ul>

        <div className="onb-card" style={{ marginTop: 28 }}>
          <h2 style={{ margin: '0 0 8px', fontFamily: 'var(--font-serif)', fontWeight: 500 }}>
            Tham gia bằng mã mời từ Zalo / Người thân
          </h2>
          <form noValidate onSubmit={submitJoin} style={{ display: 'grid', gap: 10 }}>
            <label className="onb-field" style={{ marginBottom: 0 }}>
              Mã mời gia đình
              <input
                ref={codeRef}
                className={joinError ? 'is-invalid' : ''}
                placeholder="Ví dụ: HH-A1B2C3"
                value={joinCode}
                onChange={(e) => {
                  setJoinCode(e.target.value.toUpperCase())
                  setJoinError('')
                }}
              />
              {joinError && <span className="field-error" role="alert">{joinError}</span>}
            </label>
            <div className="v2-actions-row" style={{ justifyContent: 'space-between' }}>
              <button type="submit" className="onb-btn onb-btn--ghost" disabled={joining}>
                {joining ? 'Đang kiểm tra…' : 'Tham gia gia đình'}
              </button>
              <button type="button" className="onb-btn" onClick={onCreateFreeFamily}>
                + Tạo gia đình miễn phí mới
              </button>
            </div>
          </form>
        </div>
      </section>
    </OnboardingShell>
  )
}
