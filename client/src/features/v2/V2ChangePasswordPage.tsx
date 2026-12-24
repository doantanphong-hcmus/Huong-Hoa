import { useRef, useState } from 'react'
import OnboardingShell from '../../components/OnboardingShell'
import type { PublicHeaderProps } from '../../components/PublicHeader'
import {
  V2ApiError,
  v2AuthApi,
  type V2FamilySummary,
  type V2Session,
  type V2User,
} from '../../lib/v2Api'
import { evaluatePasswordStrength, focusField, useCapsLockWarning } from './formUx'

function EyeIcon({ visible }: { visible: boolean }) {
  if (visible) {
    return (
      <svg viewBox="0 0 24 24" className="h-5 w-5 fill-none stroke-[#344527]" strokeWidth="1.6" aria-hidden="true">
        <path d="M3 3l18 18" />
        <path d="M10.6 10.6a2.5 2.5 0 0 0 3.5 3.5" />
        <path d="M9.4 5.5A10.4 10.4 0 0 1 12 5c6.1 0 9.6 7 9.6 7a16.8 16.8 0 0 1-3.3 4.3" />
        <path d="M6.2 6.8A16.5 16.5 0 0 0 2.4 12s3.5 7 9.6 7a10 10 0 0 0 4.5-1.1" />
      </svg>
    )
  }
  return (
    <svg viewBox="0 0 24 24" className="h-5 w-5 fill-none stroke-[#344527]" strokeWidth="1.6" aria-hidden="true">
      <path d="M2.4 12s3.5-6 9.6-6 9.6 6 9.6 6-3.5 6-9.6 6-9.6-6-9.6-6Z" />
      <circle cx="12" cy="12" r="2.7" />
    </svg>
  )
}

export default function V2ChangePasswordPage({
  user,
  header,
  onDone,
}: {
  user: V2User
  header: PublicHeaderProps
  onDone: (session: V2Session, families: V2FamilySummary[]) => void
}) {
  const [password, setPassword] = useState('')
  const [confirm, setConfirm] = useState('')
  const [showPwd, setShowPwd] = useState(false)
  const [showConfirm, setShowConfirm] = useState(false)
  const [fieldErrors, setFieldErrors] = useState<Record<string, string | undefined>>({})
  const [formError, setFormError] = useState('')
  const [busy, setBusy] = useState(false)

  const pwdRef = useRef<HTMLInputElement>(null)
  const confirmRef = useRef<HTMLInputElement>(null)
  const { capsLockOn, checkCaps } = useCapsLockWarning()
  const strength = evaluatePasswordStrength(password)

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (busy) return
    const next: Record<string, string> = {}
    if (password.length < 8 || !/[A-Za-zÀ-ỹ]/.test(password) || !/[0-9]/.test(password)) {
      next.password = 'Mật khẩu mới cần tối thiểu 8 ký tự, gồm cả chữ cái và chữ số.'
    }
    if (password !== confirm) next.confirm_password = 'Hai lần nhập mật khẩu chưa khớp.'

    const firstKey = ['password', 'confirm_password'].find((k) => next[k])
    if (firstKey) {
      setFieldErrors(next)
      focusField({ password: pwdRef, confirm_password: confirmRef }, firstKey)
      return
    }

    setBusy(true)
    setFieldErrors({})
    setFormError('')
    try {
      const res = await v2AuthApi.changePassword({ password, confirm_password: confirm })
      onDone(res.session, res.families)
    } catch (err) {
      if (err instanceof V2ApiError && err.field) {
        setFieldErrors({ [err.field]: err.message })
        focusField({ password: pwdRef, confirm_password: confirmRef }, err.field)
      } else {
        setFormError(err instanceof Error ? err.message : 'Chưa đổi được mật khẩu.')
      }
    } finally {
      setBusy(false)
    }
  }

  return (
    <OnboardingShell header={header}>
      <form className="onb-card" noValidate onSubmit={submit}>
        <p className="onb-eyebrow">BẢO MẬT TÀI KHOẢN</p>
        <h1>Chào {user.full_name}, đặt mật khẩu mới</h1>
        <p className="onb-hint">
          Hãy chọn mật khẩu mạnh (ít nhất 8 ký tự, gồm chữ cái và chữ số) để bảo vệ thông tin gia phả.
        </p>

        <label className="onb-field mt-4">
          <span>Mật khẩu mới</span>
          <div className="relative flex items-center">
            <input
              ref={pwdRef}
              type={showPwd ? 'text' : 'password'}
              autoFocus
              className={`w-full pr-11 ${fieldErrors.password ? 'is-invalid' : ''}`}
              value={password}
              onKeyDown={checkCaps}
              onKeyUp={checkCaps}
              onChange={(e) => { setPassword(e.target.value); setFieldErrors((p) => ({ ...p, password: undefined })) }}
            />
            <button
              type="button"
              onClick={() => setShowPwd((v) => !v)}
              aria-label={showPwd ? 'Ẩn mật khẩu mới' : 'Hiện mật khẩu mới'}
              className="absolute right-3 p-1 rounded hover:bg-black/5 cursor-pointer bg-transparent border-0"
            >
              <EyeIcon visible={showPwd} />
            </button>
          </div>
          {capsLockOn && <span className="capslock-badge">⚠ Phím Caps Lock đang bật</span>}
          {password && (
            <div className="password-meter">
              <div className="password-meter__bar">
                <div className={`password-meter__fill password-meter__fill--${Math.max(1, strength.score)}`} />
              </div>
              <span className="password-meter__label">Độ mạnh: <strong>{strength.label}</strong></span>
            </div>
          )}
          {fieldErrors.password && <span className="field-error" role="alert">{fieldErrors.password}</span>}
        </label>

        <label className="onb-field">
          <span>Nhập lại mật khẩu mới</span>
          <div className="relative flex items-center">
            <input
              ref={confirmRef}
              type={showConfirm ? 'text' : 'password'}
              className={`w-full pr-11 ${fieldErrors.confirm_password ? 'is-invalid' : ''}`}
              value={confirm}
              onChange={(e) => { setConfirm(e.target.value); setFieldErrors((p) => ({ ...p, confirm_password: undefined })) }}
            />
            <button
              type="button"
              onClick={() => setShowConfirm((v) => !v)}
              aria-label={showConfirm ? 'Ẩn mật khẩu nhập lại' : 'Hiện mật khẩu nhập lại'}
              className="absolute right-3 p-1 rounded hover:bg-black/5 cursor-pointer bg-transparent border-0"
            >
              <EyeIcon visible={showConfirm} />
            </button>
          </div>
          {fieldErrors.confirm_password && <span className="field-error" role="alert">{fieldErrors.confirm_password}</span>}
        </label>

        {formError && <p className="onb-error" role="alert">{formError}</p>}
        <button className="onb-btn onb-btn--block mt-2" disabled={busy}>
          {busy ? 'Đang lưu…' : 'Lưu mật khẩu & Tiếp tục'}
        </button>
      </form>
    </OnboardingShell>
  )
}
