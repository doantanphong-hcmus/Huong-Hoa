import { useEffect, useRef, useState } from 'react'
import authArtwork from '../../assets/images/auth/generations-artwork.png'
import { V2ApiError, v2AuthApi, type V2FamilySummary, type V2Session } from '../../lib/v2Api'
import { EMAIL_REGEX, focusField, useCapsLockWarning } from './formUx'

function EyeIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path d="M2.4 12s3.5-6 9.6-6 9.6 6 9.6 6-3.5 6-9.6 6-9.6-6-9.6-6Z" />
      <circle cx="12" cy="12" r="2.7" />
    </svg>
  )
}

interface V2LoginPageProps {
  onHome: () => void
  onSignup: () => void
  onForgotPassword: () => void
  onServices: () => void
  onNeedVerifyEmail: (email: string) => void
  onSuccess: (session: V2Session, families: V2FamilySummary[]) => Promise<void> | void
  initialNotice?: string
}

export default function V2LoginPage({
  onHome,
  onSignup,
  onForgotPassword,
  onServices,
  onNeedVerifyEmail,
  onSuccess,
  initialNotice = '',
}: V2LoginPageProps) {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [fieldErrors, setFieldErrors] = useState<{ email?: string; password?: string }>({})
  const [formError, setFormError] = useState('')
  const [banSeconds, setBanSeconds] = useState(0)
  const [submitting, setSubmitting] = useState(false)
  const [unverifiedEmail, setUnverifiedEmail] = useState('')

  const emailRef = useRef<HTMLInputElement>(null)
  const passwordRef = useRef<HTMLInputElement>(null)
  const { capsLockOn, checkCaps } = useCapsLockWarning()

  useEffect(() => {
    document.documentElement.classList.add('auth-is-open')
    window.scrollTo(0, 0)
    return () => document.documentElement.classList.remove('auth-is-open')
  }, [])

  useEffect(() => {
    if (banSeconds <= 0) return undefined
    const timer = window.setInterval(() => {
      setBanSeconds((s) => (s <= 1 ? 0 : s - 1))
    }, 1000)
    return () => window.clearInterval(timer)
  }, [banSeconds])

  const submit = async (event: React.FormEvent) => {
    event.preventDefault()
    if (banSeconds > 0 || submitting) return

    const trimmedEmail = email.trim()
    const nextErrors: { email?: string; password?: string } = {}
    if (!trimmedEmail || !EMAIL_REGEX.test(trimmedEmail)) {
      nextErrors.email = 'Vui lòng nhập địa chỉ email hợp lệ (ví dụ: tenban@gmail.com).'
    }
    if (!password) {
      nextErrors.password = 'Vui lòng nhập mật khẩu của bạn.'
    }

    if (nextErrors.email || nextErrors.password) {
      setFieldErrors(nextErrors)
      setFormError('')
      focusField({ email: emailRef, password: passwordRef }, nextErrors.email ? 'email' : 'password')
      return
    }

    setFieldErrors({})
    setFormError('')
    setUnverifiedEmail('')
    setSubmitting(true)
    try {
      const res = await v2AuthApi.login(trimmedEmail, password)
      await onSuccess(res.session, res.families)
    } catch (err) {
      if (err instanceof V2ApiError) {
        if (err.code === 'LOGIN_TEMP_BANNED' && err.retryAfterSeconds) {
          setBanSeconds(err.retryAfterSeconds)
        }
        if (err.code === 'EMAIL_NOT_VERIFIED' && err.email) {
          setUnverifiedEmail(err.email)
        }
        if (err.field === 'email' || err.field === 'password') {
          setFieldErrors({ [err.field]: err.message })
          focusField({ email: emailRef, password: passwordRef }, err.field)
        } else {
          setFormError(err.message)
          focusField({ email: emailRef, password: passwordRef }, 'email')
        }
      } else {
        setFormError(err instanceof Error ? err.message : 'Đăng nhập thất bại. Vui lòng thử lại.')
      }
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className="auth-page auth-page--login">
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
            <section className="auth-panel" aria-labelledby="v2-login-title">
              <h1 id="v2-login-title">Đăng nhập</h1>
              <p className="auth-panel__intro">Chào mừng bạn trở về với nếp nhà.</p>

              {initialNotice && (
                <div className="auth-feedback" role="status">
                  <p className="auth-feedback__notice">{initialNotice}</p>
                </div>
              )}

              <form noValidate onSubmit={submit}>
                <label className="auth-field">
                  <span>Email</span>
                  <span className="auth-field__control">
                    <input
                      ref={emailRef}
                      type="email"
                      autoComplete="email"
                      className={fieldErrors.email ? 'is-invalid' : ''}
                      aria-invalid={Boolean(fieldErrors.email)}
                      placeholder="example@gmail.com"
                      value={email}
                      onChange={(e) => {
                        setEmail(e.target.value)
                        setFieldErrors((p) => ({ ...p, email: undefined }))
                        setFormError('')
                      }}
                    />
                  </span>
                  {fieldErrors.email && <span className="field-error" role="alert">{fieldErrors.email}</span>}
                </label>

                <label className="auth-field">
                  <span>Mật khẩu</span>
                  <span className="auth-field__control">
                    <input
                      ref={passwordRef}
                      type={showPassword ? 'text' : 'password'}
                      autoComplete="current-password"
                      className={fieldErrors.password ? 'is-invalid' : ''}
                      aria-invalid={Boolean(fieldErrors.password)}
                      placeholder="Nhập mật khẩu"
                      value={password}
                      onKeyDown={checkCaps}
                      onKeyUp={checkCaps}
                      onChange={(e) => {
                        setPassword(e.target.value)
                        setFieldErrors((p) => ({ ...p, password: undefined }))
                        setFormError('')
                      }}
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((v) => !v)}
                      aria-label={showPassword ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'}
                    >
                      <EyeIcon />
                    </button>
                  </span>
                  {capsLockOn && (
                    <span className="capslock-badge" role="status">
                      ⚠ Phím Caps Lock đang bật — lưu ý chữ hoa/thường
                    </span>
                  )}
                  {fieldErrors.password && <span className="field-error" role="alert">{fieldErrors.password}</span>}
                </label>

                <button type="button" className="auth-forgot" onClick={onForgotPassword}>
                  Quên mật khẩu?
                </button>

                {banSeconds > 0 && (
                  <div className="countdown-banner" role="alert">
                    Tạm khóa đăng nhập do nhập sai nhiều lần. Vui lòng thử lại sau <strong>{banSeconds} giây</strong>.
                  </div>
                )}

                {formError && !banSeconds && (
                  <div className="auth-feedback" aria-live="polite">
                    <p className="auth-feedback__error" role="alert">{formError}</p>
                  </div>
                )}

                {unverifiedEmail && (
                  <p className="auth-switch">
                    <button type="button" onClick={() => onNeedVerifyEmail(unverifiedEmail)}>
                      Nhập mã OTP xác thực cho {unverifiedEmail} →
                    </button>
                  </p>
                )}

                <button className="auth-submit" type="submit" disabled={submitting || banSeconds > 0}>
                  {banSeconds > 0
                    ? `Vui lòng đợi (${banSeconds}s)`
                    : submitting
                      ? 'Đang xử lý…'
                      : 'Đăng nhập'}
                </button>
              </form>

              <p className="auth-switch">
                Chưa có tài khoản? <button type="button" onClick={onSignup}>Đăng ký miễn phí ngay</button> · <button type="button" onClick={onServices}>Xem bảng giá</button>
              </p>

              <div className="demo-hint-box">
                <span>Tài khoản mẫu (Local DB): <strong>truongho@huonghoa.local</strong> / <code>HuongHoa@2026</code></span>
                <button
                  type="button"
                  className="onb-link"
                  onClick={() => {
                    setEmail('truongho@huonghoa.local')
                    setPassword('HuongHoa@2026')
                    setFieldErrors({})
                    setFormError('')
                  }}
                >
                  Điền nhanh
                </button>
              </div>
            </section>
          </main>
        </div>
      </div>
    </div>
  )
}
