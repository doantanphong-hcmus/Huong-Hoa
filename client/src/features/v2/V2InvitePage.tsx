import { useEffect, useState } from 'react'
import OnboardingShell from '../../components/OnboardingShell'
import type { PublicHeaderProps } from '../../components/PublicHeader'
import { v2FamiliesApi } from '../../lib/v2Api'

export default function V2InvitePage({
  code,
  isLoggedIn,
  header,
  onLoginToAccept,
  onSignupToAccept,
  onJoined,
  onHome,
}: {
  code: string
  isLoggedIn: boolean
  header: PublicHeaderProps
  onLoginToAccept: () => void
  onSignupToAccept: () => void
  onJoined: (familyId: string) => void
  onHome: () => void
}) {
  const [preview, setPreview] = useState<{
    code: string
    family_name: string
    hometown: string | null
    role_label: string
  } | null>(null)
  const [loading, setLoading] = useState(true)
  const [joining, setJoining] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    if (!code) {
      setError('Liên kết lời mời không có mã gia phả hợp lệ.')
      setLoading(false)
      return
    }
    let active = true
    void v2FamiliesApi
      .previewInvitation(code)
      .then((res) => {
        if (active) setPreview(res)
      })
      .catch((err: unknown) => {
        if (active) setError(err instanceof Error ? err.message : 'Lời mời không hợp lệ hoặc đã hết hạn.')
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => { active = false }
  }, [code])

  const acceptInvite = async () => {
    if (joining) return
    setJoining(true)
    setError('')
    try {
      const res = await v2FamiliesApi.joinByCode(code)
      onJoined(res.family.id)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không thể tham gia gia phả lúc này.')
    } finally {
      setJoining(false)
    }
  }

  return (
    <OnboardingShell header={header}>
      <section className="onb-card text-center">
        <p className="onb-eyebrow">LỜI MỜI KẾT NỐI GIA PHẢ</p>
        {loading && <p className="mt-4 text-green-forest" role="status">Đang kiểm tra thông tin lời mời…</p>}

        {error && !preview && (
          <div className="mt-4 space-y-4">
            <h1>Lời mời không khả dụng</h1>
            <p className="onb-error" role="alert">{error}</p>
            <button type="button" className="onb-btn" onClick={onHome}>
              Về trang chủ
            </button>
          </div>
        )}

        {preview && (
          <>
            <h1>Tham gia gia phả {preview.family_name}</h1>
            <p className="onb-hint mt-2">
              {preview.hometown ? `${preview.hometown} · ` : ''}Vai trò được mời: <strong>{preview.role_label}</strong>
            </p>
            <div className="my-6 rounded-xl border border-gold-border bg-cream-surface p-4 text-sm text-green-forest">
              Nhấn đồng ý bên dưới để kết nối tài khoản của bạn vào không gian lịch giỗ và cây gia phả chung.
            </div>

            {error && <p className="onb-error mb-4" role="alert">{error}</p>}

            {isLoggedIn ? (
              <div className="flex flex-wrap justify-center gap-3">
                <button type="button" className="onb-btn" disabled={joining} onClick={() => void acceptInvite()}>
                  {joining ? 'Đang tham gia…' : 'Đồng ý & Tham gia gia phả →'}
                </button>
                <button type="button" className="onb-btn onb-btn--ghost" onClick={onHome}>
                  Để sau
                </button>
              </div>
            ) : (
              <div className="space-y-3">
                <button type="button" className="onb-btn onb-btn--block" onClick={onLoginToAccept}>
                  Đăng nhập để đồng ý tham gia
                </button>
                <button type="button" className="onb-btn onb-btn--ghost onb-btn--block" onClick={onSignupToAccept}>
                  Chưa có tài khoản? Đăng ký nhanh
                </button>
              </div>
            )}
          </>
        )}
      </section>
    </OnboardingShell>
  )
}
