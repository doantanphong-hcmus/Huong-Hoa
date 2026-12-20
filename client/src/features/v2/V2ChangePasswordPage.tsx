import { useRef, useState } from 'react'
import OnboardingShell from '../../components/OnboardingShell'
import {
  V2ApiError,
  v2AuthApi,
  type V2FamilySummary,
  type V2Session,
  type V2User,
} from '../../lib/v2Api'
import { evaluatePasswordStrength, focusField, useCapsLockWarning } from './formUx'

export default function V2ChangePasswordPage({
  user,
  onDone,
  onLogout,
}: {
  user: V2User
  onDone: (session: V2Session, families: V2FamilySummary[]) => void
  onLogout: () => void
}) {
  const [password, setPassword] = useState('')
  const [confirm, setConfirm] = useState('')
  const [show, setShow] = useState(false)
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
    <OnboardingShell actions={<button type="button" className="onb-link" onClick={onLogout}>Đăng xuất</button>}>
      <form className="onb-card" noValidate onSubmit={submit}>
        <p className="onb-eyebrow">BẢO MẬT TÀI KHOẢN</p>
        <h1>Chào {user.full_name}, hãy đặt mật khẩu riêng</h1>
        <p className="onb-hint">
          Bạn vừa đăng nhập bằng mật khẩu tạm do Trưởng họ cấp. Hãy đặt mật khẩu mới để bảo vệ gia phả.
        </p>

        <label className="onb-field" style={{ marginTop: 18 }}>
          Mật khẩu mới
          <input
            ref={pwdRef}
            type={show ? 'text' : 'password'}
            autoFocus
            className={fieldErrors.password ? 'is-invalid' : ''}
            value={password}
            onKeyDown={checkCaps}
            onKeyUp={checkCaps}
            onChange={(e) => { setPassword(e.target.value); setFieldErrors((p) => ({ ...p, password: undefined })) }}
          />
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
          Nhập lại mật khẩu mới
          <input
            ref={confirmRef}
            type={show ? 'text' : 'password'}
            className={fieldErrors.confirm_password ? 'is-invalid' : ''}
            value={confirm}
            onChange={(e) => { setConfirm(e.target.value); setFieldErrors((p) => ({ ...p, confirm_password: undefined })) }}
          />
          {fieldErrors.confirm_password && <span className="field-error" role="alert">{fieldErrors.confirm_password}</span>}
        </label>

        <label className="onb-check">
          <input type="checkbox" checked={show} onChange={(e) => setShow(e.target.checked)} /> Hiện mật khẩu
        </label>

        {formError && <p className="onb-error" role="alert">{formError}</p>}
        <button className="onb-btn onb-btn--block" disabled={busy}>
          {busy ? 'Đang lưu…' : 'Lưu mật khẩu & Tiếp tục'}
        </button>
      </form>
    </OnboardingShell>
  )
}
