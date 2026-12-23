import { useEffect, useRef, useState } from 'react'
import authArtwork from '../../assets/images/auth/generations-artwork.png'
import PublicHeader, { type PublicHeaderProps } from '../../components/PublicHeader'
import { V2ApiError, v2AuthApi, type V2FamilySummary, type V2Session } from '../../lib/v2Api'
import { EMAIL_REGEX, evaluatePasswordStrength, focusField, useCapsLockWarning } from './formUx'

function EyeIcon({ visible }: { visible: boolean }) {
  if (visible) {
    return (
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <path d="M3 3l18 18" />
        <path d="M10.6 10.6a2.5 2.5 0 0 0 3.5 3.5" />
        <path d="M9.4 5.5A10.4 10.4 0 0 1 12 5c6.1 0 9.6 7 9.6 7a16.8 16.8 0 0 1-3.3 4.3" />
        <path d="M6.2 6.8A16.5 16.5 0 0 0 2.4 12s3.5 7 9.6 7a10 10 0 0 0 4.5-1.1" />
      </svg>
    )
  }
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path d="M2.4 12s3.5-6 9.6-6 9.6 6 9.6 6-3.5 6-9.6 6-9.6-6-9.6-6Z" />
      <circle cx="12" cy="12" r="2.7" />
    </svg>
  )
}

export default function V2ForgotPasswordPage({
  header,
  onBackToLogin,
  onSuccess,
}: {
  header: PublicHeaderProps
  onBackToLogin: () => void
  onSuccess: (session: V2Session, families: V2FamilySummary[]) => Promise<void> | void
}) {
  const [step, setStep] = useState<'email' | 'reset'>('email')
  const [email, setEmail] = useState('')
  const [otp, setOtp] = useState('')
  const [password, setPassword] = useState('')
  const [confirm, setConfirm] = useState('')
  const [showPwd, setShowPwd] = useState(false)
  const [showConfirm, setShowConfirm] = useState(false)
  const [cooldown, setCooldown] = useState(0)
  const [notice, setNotice] = useState('')
  const [fieldErrors, setFieldErrors] = useState<Record<string, string | undefined>>({})
  const [formError, setFormError] = useState('')
  const [busy, setBusy] = useState(false)

  const emailRef = useRef<HTMLInputElement>(null)
  const otpRef = useRef<HTMLInputElement>(null)
  const pwdRef = useRef<HTMLInputElement>(null)
  const confirmRef = useRef<HTMLInputElement>(null)
  const { capsLockOn, checkCaps } = useCapsLockWarning()
  const strength = evaluatePasswordStrength(password)

  useEffect(() => {
    document.documentElement.classList.add('auth-is-open')
    window.scrollTo(0, 0)
    return () => document.documentElement.classList.remove('auth-is-open')
  }, [])

  useEffect(() => {
    if (cooldown <= 0) return undefined
    const timer = window.setInterval(() => setCooldown((c) => (c <= 1 ? 0 : c - 1)), 1000)
    return () => window.clearInterval(timer)
  }, [cooldown])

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
    setNotice('')
    try {
      await v2AuthApi.forgotPassword(email.trim())
      setCooldown(60)
      setStep('reset')
      window.setTimeout(() => otpRef.current?.focus(), 60)
    } catch (err) {
      if (err instanceof V2ApiError && err.field === 'email') {
        setFieldErrors({ email: err.message })
        emailRef.current?.focus()
      } else {
        setFormError(err instanceof Error ? err.message : 'Chưa gửi được yêu cầu khôi phục.')
      }
    } finally {
      setBusy(false)
    }
  }

  const resendOtp = async () => {
    if (cooldown > 0 || busy) return
    setBusy(true)
    setFormError('')
    setNotice('')
    try {
      await v2AuthApi.resendOtp(email.trim(), 'reset_password')
      setCooldown(60)
      setNotice('Đã gửi lại mã OTP mới tới email của bạn.')
    } catch (err) {
      if (err instanceof V2ApiError && err.retryAfterSeconds) {
        setCooldown(err.retryAfterSeconds)
      }
      setFormError(err instanceof Error ? err.message : 'Chưa gửi lại được mã.')
    } finally {
      setBusy(false)
    }
  }

  const submitReset = async (event: React.FormEvent) => {
    event.preventDefault()
    if (busy) return
    const next: Record<string, string> = {}
    if (!/^\d{6}$/.test(otp.trim())) next.otp = 'Mã xác thực gồm đúng 6 chữ số.'
    if (password.length < 8 || !/[A-Za-zÀ-ỹ]/.test(password) || !/[0-9]/.test(password)) {
      next.password = 'Mật khẩu mới cần tối thiểu 8 ký tự, gồm cả chữ và số.'
    }
    if (password !== confirm) next.confirm_password = 'Mật khẩu xác nhận chưa khớp.'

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
    <div className="auth-page auth-page--register">
      <PublicHeader {...header} />
      <div className="auth-stage">
        <div className="auth-canvas">

          <main className="auth-main">
            <div className="auth-artwork">
              <img src={authArtwork} alt="Những thế hệ người Việt gìn giữ nếp nhà" />
            </div>

            <section className="auth-panel" aria-labelledby="v2-forgot-title">
              <div className="mb-3 flex items-center gap-2 font-sans text-xs font-semibold tracking-wider text-gold uppercase">
                <span className={step === 'email' ? 'text-green' : 'text-green/60'}>1. Nhập email</span>
                <span>·</span>
                <span className={step === 'reset' ? 'text-green' : 'text-green/40'}>2. Xác thực & Mật khẩu mới</span>
              </div>

              {step === 'email' ? (
                <>
                  <h1 id="v2-forgot-title">Quên mật khẩu?</h1>
                  <p className="auth-panel__intro">
                    Nhập email đã đăng ký, chúng tôi sẽ gửi mã OTP 6 số để khôi phục tài khoản.
                  </p>
                  <form noValidate onSubmit={requestCode}>
                    <label className="auth-field">
                      <span>Email tài khoản</span>
                      <span className="auth-field__control">
                        <input
                          ref={emailRef}
                          type="email"
                          autoFocus
                          autoComplete="email"
                          className={fieldErrors.email ? 'is-invalid' : ''}
                          placeholder="example@gmail.com"
                          value={email}
                          onChange={(e) => {
                            setEmail(e.target.value)
                            setFieldErrors({})
                            setFormError('')
                          }}
                        />
                      </span>
                      {fieldErrors.email && <span className="field-error" role="alert">{fieldErrors.email}</span>}
                    </label>

                    {formError && (
                      <div className="auth-feedback">
                        <p className="auth-feedback__error" role="alert">{formError}</p>
                      </div>
                    )}

                    <button className="auth-submit" type="submit" disabled={busy}>
                      {busy ? 'Đang gửi mã…' : 'Gửi mã xác thực'}
                    </button>
                  </form>
                </>
              ) : (
                <>
                  <h1 id="v2-forgot-title">Đặt mật khẩu mới</h1>
                  <p className="auth-panel__intro">
                    Mã xác thực 6 chữ số đã được gửi tới <strong>{email}</strong>.
                  </p>

                  {notice && (
                    <div className="auth-feedback" role="status">
                      <p className="auth-feedback__notice">{notice}</p>
                    </div>
                  )}

                  <form noValidate onSubmit={submitReset}>
                    <label className="auth-field">
                      <span>Mã OTP (6 chữ số)</span>
                      <span className="auth-field__control">
                        <input
                          ref={otpRef}
                          inputMode="numeric"
                          maxLength={6}
                          placeholder="000000"
                          className={`text-center tracking-[0.35em] font-semibold ${fieldErrors.otp ? 'is-invalid' : ''}`}
                          value={otp}
                          onChange={(e) => {
                            setOtp(e.target.value.replace(/\D/g, '').slice(0, 6))
                            setFieldErrors((p) => ({ ...p, otp: undefined }))
                          }}
                        />
                      </span>
                      {fieldErrors.otp && <span className="field-error" role="alert">{fieldErrors.otp}</span>}
                    </label>

                    <label className="auth-field">
                      <span>Mật khẩu mới</span>
                      <span className="auth-field__control">
                        <input
                          ref={pwdRef}
                          type={showPwd ? 'text' : 'password'}
                          autoComplete="new-password"
                          placeholder="Tối thiểu 8 ký tự (chữ & số)"
                          className={fieldErrors.password ? 'is-invalid' : ''}
                          value={password}
                          onKeyDown={checkCaps}
                          onKeyUp={checkCaps}
                          onChange={(e) => {
                            setPassword(e.target.value)
                            setFieldErrors((p) => ({ ...p, password: undefined }))
                          }}
                        />
                        <button
                          type="button"
                          onClick={() => setShowPwd((v) => !v)}
                          aria-label={showPwd ? 'Ẩn mật khẩu mới' : 'Hiện mật khẩu mới'}
                        >
                          <EyeIcon visible={showPwd} />
                        </button>
                      </span>
                      {capsLockOn && <span className="capslock-badge" role="status">⚠ Phím Caps Lock đang bật</span>}
                      {password && (
                        <div className="password-meter">
                          <div className="password-meter__bar">
                            <div className={`password-meter__fill password-meter__fill--${Math.max(1, strength.score)}`} />
                          </div>
                          <span className="password-meter__label">
                            Độ mạnh: <strong>{strength.label}</strong> · {strength.rules.map((r) => `${r.ok ? '✓' : '○'} ${r.text}`).join(' · ')}
                          </span>
                        </div>
                      )}
                      {fieldErrors.password && <span className="field-error" role="alert">{fieldErrors.password}</span>}
                    </label>

                    <label className="auth-field">
                      <span>Nhập lại mật khẩu mới</span>
                      <span className="auth-field__control">
                        <input
                          ref={confirmRef}
                          type={showConfirm ? 'text' : 'password'}
                          autoComplete="new-password"
                          placeholder="Nhập lại mật khẩu mới"
                          className={fieldErrors.confirm_password ? 'is-invalid' : ''}
                          value={confirm}
                          onChange={(e) => {
                            setConfirm(e.target.value)
                            setFieldErrors((p) => ({ ...p, confirm_password: undefined }))
                          }}
                        />
                        <button
                          type="button"
                          onClick={() => setShowConfirm((v) => !v)}
                          aria-label={showConfirm ? 'Ẩn mật khẩu nhập lại' : 'Hiện mật khẩu nhập lại'}
                        >
                          <EyeIcon visible={showConfirm} />
                        </button>
                      </span>
                      {fieldErrors.confirm_password && <span className="field-error" role="alert">{fieldErrors.confirm_password}</span>}
                    </label>

                    {formError && (
                      <div className="auth-feedback">
                        <p className="auth-feedback__error" role="alert">{formError}</p>
                      </div>
                    )}

                    <button className="auth-submit" type="submit" disabled={busy}>
                      {busy ? 'Đang cập nhật…' : 'Lưu mật khẩu & Đăng nhập'}
                    </button>
                  </form>

                  <p className="auth-switch">
                    Chưa nhận được mã?{' '}
                    <button type="button" disabled={cooldown > 0 || busy} onClick={resendOtp}>
                      {cooldown > 0 ? `Gửi lại sau ${cooldown}s` : 'Gửi lại mã mới'}
                    </button>
                    {' · '}
                    <button type="button" onClick={() => setStep('email')}>Đổi email</button>
                    {' · '}
                    <button type="button" onClick={onBackToLogin}>Quay lại đăng nhập</button>
                  </p>
                </>
              )}
            </section>
          </main>
        </div>
      </div>
    </div>
  )
}
