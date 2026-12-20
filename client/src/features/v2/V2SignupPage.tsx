import { useEffect, useRef, useState } from 'react'
import authArtwork from '../../assets/images/auth/generations-artwork.png'
import { V2ApiError, v2AuthApi, type V2FamilySummary, type V2Session } from '../../lib/v2Api'
import {
  EMAIL_REGEX,
  evaluatePasswordStrength,
  focusField,
  useCapsLockWarning,
} from './formUx'

interface V2SignupPageProps {
  initialVerifyEmail?: string
  onHome: () => void
  onLogin: () => void
  onVerified: (session: V2Session, families: V2FamilySummary[]) => Promise<void> | void
}

export default function V2SignupPage({
  initialVerifyEmail = '',
  onHome,
  onLogin,
  onVerified,
}: V2SignupPageProps) {
  const [step, setStep] = useState<'form' | 'otp'>(initialVerifyEmail ? 'otp' : 'form')
  const [fullName, setFullName] = useState('')
  const [email, setEmail] = useState(initialVerifyEmail)
  const [password, setPassword] = useState('')
  const [confirm, setConfirm] = useState('')
  const [showPwd, setShowPwd] = useState(false)
  const [otp, setOtp] = useState('')
  const [devOtp, setDevOtp] = useState('')
  const [cooldown, setCooldown] = useState(0)
  const [fieldErrors, setFieldErrors] = useState<Record<string, string | undefined>>({})
  const [formError, setFormError] = useState('')
  const [busy, setBusy] = useState(false)

  const nameRef = useRef<HTMLInputElement>(null)
  const emailRef = useRef<HTMLInputElement>(null)
  const pwdRef = useRef<HTMLInputElement>(null)
  const confirmRef = useRef<HTMLInputElement>(null)
  const otpRef = useRef<HTMLInputElement>(null)
  const { capsLockOn, checkCaps } = useCapsLockWarning()
  const strength = evaluatePasswordStrength(password)

  useEffect(() => {
    document.documentElement.classList.add('auth-is-open')
    window.scrollTo(0, 0)
    return () => document.documentElement.classList.remove('auth-is-open')
  }, [])

  useEffect(() => {
    if (cooldown <= 0) return undefined
    const t = window.setInterval(() => setCooldown((c) => (c <= 1 ? 0 : c - 1)), 1000)
    return () => window.clearInterval(t)
  }, [cooldown])

  const submitForm = async (event: React.FormEvent) => {
    event.preventDefault()
    if (busy) return
    const next: Record<string, string> = {}
    if (fullName.trim().length < 2) next.full_name = 'Vui lòng nhập họ và tên từ 2 ký tự trở lên.'
    if (!email.trim() || !EMAIL_REGEX.test(email.trim())) next.email = 'Địa chỉ email chưa đúng định dạng.'
    if (password.length < 8 || !/[A-Za-zÀ-ỹ]/.test(password) || !/[0-9]/.test(password)) {
      next.password = 'Mật khẩu cần tối thiểu 8 ký tự, gồm cả chữ cái và chữ số.'
    }
    if (password !== confirm) next.confirm_password = 'Mật khẩu nhập lại chưa khớp.'

    const firstKey = ['full_name', 'email', 'password', 'confirm_password'].find((k) => next[k])
    if (firstKey) {
      setFieldErrors(next)
      setFormError('')
      focusField(
        { full_name: nameRef, email: emailRef, password: pwdRef, confirm_password: confirmRef },
        firstKey,
      )
      return
    }

    setBusy(true)
    setFieldErrors({})
    setFormError('')
    try {
      const res = await v2AuthApi.signup({
        full_name: fullName.trim(),
        email: email.trim(),
        password,
        confirm_password: confirm,
      })
      setEmail(res.email)
      setDevOtp(res.dev_otp_preview ?? '')
      setCooldown(60)
      setStep('otp')
      window.setTimeout(() => otpRef.current?.focus(), 60)
    } catch (err) {
      if (err instanceof V2ApiError && err.field) {
        setFieldErrors({ [err.field]: err.message })
        focusField(
          { full_name: nameRef, email: emailRef, password: pwdRef, confirm_password: confirmRef },
          err.field,
        )
      } else {
        setFormError(err instanceof Error ? err.message : 'Chưa tạo được tài khoản.')
      }
    } finally {
      setBusy(false)
    }
  }

  const submitOtp = async (event: React.FormEvent) => {
    event.preventDefault()
    if (busy) return
    if (!/^\d{6}$/.test(otp.trim())) {
      setFieldErrors({ otp: 'Mã OTP gồm đúng 6 chữ số.' })
      otpRef.current?.focus()
      return
    }
    setBusy(true)
    setFieldErrors({})
    setFormError('')
    try {
      const res = await v2AuthApi.verifyOtp(email.trim(), otp.trim())
      await onVerified(res.session, res.families)
    } catch (err) {
      if (err instanceof V2ApiError) {
        setFieldErrors({ otp: err.message })
        otpRef.current?.focus()
      } else {
        setFormError(err instanceof Error ? err.message : 'Xác thực OTP thất bại.')
      }
    } finally {
      setBusy(false)
    }
  }

  const resend = async () => {
    if (cooldown > 0 || busy) return
    setBusy(true)
    setFormError('')
    try {
      const res = await v2AuthApi.resendOtp(email.trim(), 'signup')
      if (res.dev_otp_preview) setDevOtp(res.dev_otp_preview)
      setCooldown(60)
    } catch (err) {
      if (err instanceof V2ApiError && err.retryAfterSeconds) {
        setCooldown(err.retryAfterSeconds)
      }
      setFormError(err instanceof Error ? err.message : 'Chưa gửi lại được mã.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="auth-page auth-page--register">
      <div className="auth-stage">
        <div className="auth-canvas">
          <header className="auth-header">
            <button
              type="button"
              onClick={onHome}
              aria-label="Về trang chủ"
              style={{ border: 0, background: 'transparent', padding: 0, cursor: 'pointer', textAlign: 'left', color: 'inherit' }}
            >
              <div className="auth-brand">
                <span className="auth-brand__name">Hương Hỏa</span>
                <span className="auth-brand__rule" />
                <span className="auth-brand__tagline">GÌN GIỮ<br />NẾP NHÀ VIỆT</span>
              </div>
            </button>
            <button className="auth-home" type="button" onClick={onHome}><span>←</span> Về trang chủ</button>
          </header>

          <main className="auth-main">
            <div className="auth-artwork">
              <img src={authArtwork} alt="Những thế hệ người Việt gìn giữ nếp nhà" />
            </div>
            <section className="auth-panel" aria-labelledby="v2-signup-title">
              {step === 'form' ? (
                <>
                  <h1 id="v2-signup-title">Tạo tài khoản</h1>
                  <p className="auth-panel__intro">
                    Bắt đầu miễn phí cho gia đình (tối đa 20 hồ sơ & 3 tài khoản).
                  </p>
                  <form noValidate onSubmit={submitForm}>
                    <label className="auth-field">
                      <span>Họ và tên</span>
                      <span className="auth-field__control">
                        <input
                          ref={nameRef}
                          autoFocus
                          className={fieldErrors.full_name ? 'is-invalid' : ''}
                          aria-invalid={Boolean(fieldErrors.full_name)}
                          placeholder="Ví dụ: Nguyễn Minh Tâm"
                          value={fullName}
                          onChange={(e) => {
                            setFullName(e.target.value)
                            setFieldErrors((p) => ({ ...p, full_name: undefined }))
                          }}
                        />
                      </span>
                      {fieldErrors.full_name && <span className="field-error" role="alert">{fieldErrors.full_name}</span>}
                    </label>

                    <label className="auth-field">
                      <span>Email</span>
                      <span className="auth-field__control">
                        <input
                          ref={emailRef}
                          type="email"
                          className={fieldErrors.email ? 'is-invalid' : ''}
                          aria-invalid={Boolean(fieldErrors.email)}
                          placeholder="example@gmail.com"
                          value={email}
                          onChange={(e) => {
                            setEmail(e.target.value)
                            setFieldErrors((p) => ({ ...p, email: undefined }))
                          }}
                        />
                      </span>
                      {fieldErrors.email && <span className="field-error" role="alert">{fieldErrors.email}</span>}
                    </label>

                    <label className="auth-field">
                      <span>Mật khẩu</span>
                      <span className="auth-field__control">
                        <input
                          ref={pwdRef}
                          type={showPwd ? 'text' : 'password'}
                          className={fieldErrors.password ? 'is-invalid' : ''}
                          aria-invalid={Boolean(fieldErrors.password)}
                          placeholder="Tối thiểu 8 ký tự (chữ & số)"
                          value={password}
                          onKeyDown={checkCaps}
                          onKeyUp={checkCaps}
                          onChange={(e) => {
                            setPassword(e.target.value)
                            setFieldErrors((p) => ({ ...p, password: undefined }))
                          }}
                        />
                        <button type="button" onClick={() => setShowPwd((v) => !v)} aria-label={showPwd ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'}>
                          <span style={{ fontSize: 12, fontFamily: 'var(--font-sans)' }}>{showPwd ? 'Ẩn' : 'Hiện'}</span>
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
                      <span>Nhập lại mật khẩu</span>
                      <span className="auth-field__control">
                        <input
                          ref={confirmRef}
                          type={showPwd ? 'text' : 'password'}
                          className={fieldErrors.confirm_password ? 'is-invalid' : ''}
                          aria-invalid={Boolean(fieldErrors.confirm_password)}
                          placeholder="Nhập lại mật khẩu"
                          value={confirm}
                          onChange={(e) => {
                            setConfirm(e.target.value)
                            setFieldErrors((p) => ({ ...p, confirm_password: undefined }))
                          }}
                        />
                      </span>
                      {fieldErrors.confirm_password && <span className="field-error" role="alert">{fieldErrors.confirm_password}</span>}
                    </label>

                    {formError && (
                      <div className="auth-feedback"><p className="auth-feedback__error" role="alert">{formError}</p></div>
                    )}

                    <button className="auth-submit" type="submit" disabled={busy}>
                      {busy ? 'Đang tạo tài khoản…' : 'Đăng ký miễn phí'}
                    </button>
                  </form>
                  <p className="auth-switch">
                    Đã có tài khoản? <button type="button" onClick={onLogin}>Đăng nhập</button>
                  </p>
                </>
              ) : (
                <>
                  <h1 id="v2-signup-title">Xác thực Email</h1>
                  <p className="auth-panel__intro">
                    Nhập mã OTP 6 chữ số vừa được gửi tới <strong>{email}</strong>.
                  </p>
                  {devOtp && (
                    <div className="dev-otp-box">
                      <span>Mã OTP Preview (Local DB): <code>{devOtp}</code></span>
                      <button type="button" className="onb-link" onClick={() => setOtp(devOtp)}>
                        Điền mã này
                      </button>
                    </div>
                  )}
                  <form noValidate onSubmit={submitOtp}>
                    <label className="auth-field">
                      <span>Mã xác thực (6 chữ số)</span>
                      <span className="auth-field__control">
                        <input
                          ref={otpRef}
                          autoFocus
                          inputMode="numeric"
                          maxLength={6}
                          className={fieldErrors.otp ? 'is-invalid' : ''}
                          aria-invalid={Boolean(fieldErrors.otp)}
                          placeholder="123456"
                          value={otp}
                          onChange={(e) => {
                            setOtp(e.target.value.replace(/\D/g, '').slice(0, 6))
                            setFieldErrors((p) => ({ ...p, otp: undefined }))
                          }}
                        />
                      </span>
                      {fieldErrors.otp && <span className="field-error" role="alert">{fieldErrors.otp}</span>}
                    </label>
                    {formError && (
                      <div className="auth-feedback"><p className="auth-feedback__error" role="alert">{formError}</p></div>
                    )}
                    <button className="auth-submit" type="submit" disabled={busy}>
                      {busy ? 'Đang xác thực…' : 'Xác nhận & Tiếp tục'}
                    </button>
                  </form>
                  <p className="auth-switch">
                    Chưa nhận được mã?{' '}
                    <button type="button" disabled={cooldown > 0 || busy} onClick={resend}>
                      {cooldown > 0 ? `Gửi lại sau ${cooldown}s` : 'Gửi lại mã mới'}
                    </button>
                    {' · '}
                    <button type="button" onClick={() => setStep('form')}>Đổi email</button>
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
