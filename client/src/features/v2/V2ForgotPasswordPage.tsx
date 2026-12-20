import { useRef, useState } from 'react'
import OnboardingShell from '../../components/OnboardingShell'
import { V2ApiError, v2AuthApi, type V2FamilySummary, type V2Session } from '../../lib/v2Api'
import { EMAIL_REGEX, evaluatePasswordStrength, focusField, useCapsLockWarning } from './formUx'

export default function V2ForgotPasswordPage({
  onBackToLogin,
  onSuccess,
}: {
  onBackToLogin: () => void
  onSuccess: (session: V2Session, families: V2FamilySummary[]) => Promise<void> | void
}) {
  const [step, setStep] = useState<'email' | 'reset'>('email')
  const [email, setEmail] = useState('')
  const [otp, setOtp] = useState('')
  const [password, setPassword] = useState('')
  const [confirm, setConfirm] = useState('')
  const [devOtp, setDevOtp] = useState('')
  const [fieldErrors, setFieldErrors] = useState<Record<string, string | undefined>>({})
  const [formError, setFormError] = useState('')
  const [busy, setBusy] = useState(false)

  const emailRef = useRef<HTMLInputElement>(null)
  const otpRef = useRef<HTMLInputElement>(null)
  const pwdRef = useRef<HTMLInputElement>(null)
  const confirmRef = useRef<HTMLInputElement>(null)
  const { capsLockOn, checkCaps } = useCapsLockWarning()
  const strength = evaluatePasswordStrength(password)

  const requestCode = async (event: React.FormEvent) => {
    event.preventDefault()
    if (busy) return
    if (!email.trim() || !EMAIL_REGEX.test(email.trim())) {
      setFieldErrors({ email: 'Vui lòng nhập địa chỉ email hợp lệ.' })
      emailRef.current?.focus()
      return
    }
    setBusy(true)
    setFieldErrors({})
    setFormError('')
    try {
      const res = await v2AuthApi.forgotPassword(email.trim())
      setDevOtp(res.dev_otp_preview ?? '')
      setStep('reset')
      window.setTimeout(() => otpRef.current?.focus(), 60)
    } catch (err) {
      if (err instanceof V2ApiError && err.field === 'email') {
        setFieldErrors({ email: err.message })
        emailRef.current?.focus()
      } else {
        setFormError(err instanceof Error ? err.message : 'Chưa gửi được yêu cầu.')
      }
    } finally {
      setBusy(false)
    }
  }

  const submitReset = async (event: React.FormEvent) => {
    event.preventDefault()
    if (busy) return
    const next: Record<string, string> = {}
    if (!/^\d{6}$/.test(otp.trim())) next.otp = 'Mã OTP gồm 6 chữ số.'
    if (password.length < 8 || !/[A-Za-zÀ-ỹ]/.test(password) || !/[0-9]/.test(password)) {
      next.password = 'Mật khẩu mới cần tối thiểu 8 ký tự, gồm cả chữ và số.'
    }
    if (password !== confirm) next.confirm_password = 'Mật khẩu xác nhận không khớp.'

    const firstKey = ['otp', 'password', 'confirm_password'].find((k) => next[k])
    if (firstKey) {
      setFieldErrors(next)
      focusField({ otp: otpRef, password: pwdRef, confirm_password: confirmRef }, firstKey)
      return
    }

    setBusy(true)
    setFieldErrors({})
    setFormError('')
    try {
      const res = await v2AuthApi.resetPassword({
        email: email.trim(),
        otp: otp.trim(),
        password,
        confirm_password: confirm,
      })
      await onSuccess(res.session, res.families)
    } catch (err) {
      if (err instanceof V2ApiError && err.field) {
        setFieldErrors({ [err.field]: err.message })
        focusField({ otp: otpRef, password: pwdRef, confirm_password: confirmRef }, err.field)
      } else {
        setFormError(err instanceof Error ? err.message : 'Chưa đặt lại được mật khẩu.')
      }
    } finally {
      setBusy(false)
    }
  }

  return (
    <OnboardingShell
      actions={<button type="button" className="onb-link" onClick={onBackToLogin}>← Quay lại đăng nhập</button>}
    >
      <div className="onb-card">
        <p className="onb-eyebrow">KHÔI PHỤC TÀI KHOẢN</p>
        {step === 'email' ? (
          <form noValidate onSubmit={requestCode}>
            <h1>Quên mật khẩu?</h1>
            <p className="onb-hint">Nhập email bạn đã dùng đăng ký Hương Hỏa. Hệ thống sẽ cấp mã OTP 6 số để đặt lại mật khẩu mới.</p>
            <label className="onb-field" style={{ marginTop: 18 }}>
              Email tài khoản
              <input
                ref={emailRef}
                type="email"
                autoFocus
                className={fieldErrors.email ? 'is-invalid' : ''}
                placeholder="example@gmail.com"
                value={email}
                onChange={(e) => {
                  setEmail(e.target.value)
                  setFieldErrors({})
                }}
              />
              {fieldErrors.email && <span className="field-error" role="alert">{fieldErrors.email}</span>}
            </label>
            {formError && <p className="onb-error" role="alert">{formError}</p>}
            <button className="onb-btn onb-btn--block" disabled={busy}>
              {busy ? 'Đang gửi mã…' : 'Nhận mã xác thực'}
            </button>
          </form>
        ) : (
          <form noValidate onSubmit={submitReset}>
            <h1>Đặt lại mật khẩu mới</h1>
            <p className="onb-hint">Mã xác thực đã gửi tới <strong>{email}</strong>.</p>
            {devOtp && (
              <div className="dev-otp-box">
                <span>Mã OTP Preview (Local DB): <code>{devOtp}</code></span>
                <button type="button" className="onb-link" onClick={() => setOtp(devOtp)}>Điền mã này</button>
              </div>
            )}
            <label className="onb-field">
              Mã OTP (6 chữ số)
              <input
                ref={otpRef}
                inputMode="numeric"
                maxLength={6}
                className={fieldErrors.otp ? 'is-invalid' : ''}
                value={otp}
                onChange={(e) => {
                  setOtp(e.target.value.replace(/\D/g, '').slice(0, 6))
                  setFieldErrors((p) => ({ ...p, otp: undefined }))
                }}
              />
              {fieldErrors.otp && <span className="field-error" role="alert">{fieldErrors.otp}</span>}
            </label>
            <label className="onb-field">
              Mật khẩu mới
              <input
                ref={pwdRef}
                type="password"
                className={fieldErrors.password ? 'is-invalid' : ''}
                value={password}
                onKeyDown={checkCaps}
                onKeyUp={checkCaps}
                onChange={(e) => {
                  setPassword(e.target.value)
                  setFieldErrors((p) => ({ ...p, password: undefined }))
                }}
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
                type="password"
                className={fieldErrors.confirm_password ? 'is-invalid' : ''}
                value={confirm}
                onChange={(e) => {
                  setConfirm(e.target.value)
                  setFieldErrors((p) => ({ ...p, confirm_password: undefined }))
                }}
              />
              {fieldErrors.confirm_password && <span className="field-error" role="alert">{fieldErrors.confirm_password}</span>}
            </label>
            {formError && <p className="onb-error" role="alert">{formError}</p>}
            <button className="onb-btn onb-btn--block" disabled={busy}>
              {busy ? 'Đang cập nhật…' : 'Lưu mật khẩu & Đăng nhập'}
            </button>
          </form>
        )}
      </div>
    </OnboardingShell>
  )
}
