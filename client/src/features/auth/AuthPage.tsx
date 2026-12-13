import { useEffect, useState } from 'react'
import type { HTMLInputTypeAttribute } from 'react'
import authArtwork from '../../assets/images/auth/generations-artwork.png'

function EyeIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path d="M2.4 12s3.5-6 9.6-6 9.6 6 9.6 6-3.5 6-9.6 6-9.6-6-9.6-6Z" />
      <circle cx="12" cy="12" r="2.7" />
    </svg>
  )
}

function AuthBrand() {
  return (
    <div className="auth-brand" aria-label="Hương Hỏa — Gìn giữ nếp nhà Việt">
      <span className="auth-brand__name">Hương Hỏa</span>
      <span className="auth-brand__rule" />
      <span className="auth-brand__tagline">GÌN GIỮ<br />NẾP NHÀ VIỆT</span>
    </div>
  )
}

interface AuthFieldProps {
  label: string
  type?: HTMLInputTypeAttribute
  placeholder: string
  value: string
  onChange: (value: string) => void
}

function AuthField({ label, type = 'text', placeholder, value, onChange }: AuthFieldProps) {
  const [showPassword, setShowPassword] = useState(false)
  return (
    <label className="auth-field">
      <span>{label}</span>
      <span className="auth-field__control">
        <input type={type === 'password' && showPassword ? 'text' : type} placeholder={placeholder} value={value} onChange={(event) => onChange(event.target.value)} required />
        {type === 'password' && <button type="button" onClick={() => setShowPassword(!showPassword)} aria-label={showPassword ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'}><EyeIcon /></button>}
      </span>
    </label>
  )
}

interface AuthPageProps {
  onHome: () => void
  onServices: () => void
  onSubmit: (email: string, password: string) => Promise<void>
  error: string
}

export default function AuthPage({ onHome, onServices, onSubmit, error }: AuthPageProps) {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [localError, setLocalError] = useState('')
  const [submitting, setSubmitting] = useState(false)

  useEffect(() => {
    document.documentElement.classList.add('auth-is-open')
    window.scrollTo(0, 0)
    return () => {
      document.documentElement.classList.remove('auth-is-open')
    }
  }, [])

  return (
    <div className="auth-page auth-page--login">
      <div className="auth-stage">
        <div className="auth-canvas">
        <header className="auth-header">
          <button type="button" className="auth-brand-btn" onClick={onHome} aria-label="Về trang chủ" style={{ border: 0, background: 'transparent', padding: 0, cursor: 'pointer', textAlign: 'left', color: 'inherit' }}><AuthBrand /></button>
          <button className="auth-home" type="button" onClick={onHome}><span>←</span> Về trang chủ</button>
        </header>
        <main className="auth-main">
          <div className="auth-artwork"><img src={authArtwork} alt="Những thế hệ người Việt gìn giữ nếp nhà" /></div>
          <section className="auth-panel" aria-labelledby="auth-title">
            <h1 id="auth-title">Đăng nhập</h1>
            <p className="auth-panel__intro">Chào mừng bạn trở về với nếp nhà.</p>
            <form noValidate onSubmit={async (event) => {
              event.preventDefault()
              const trimmedEmail = email.trim()
              if (!trimmedEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail)) {
                setLocalError('Vui lòng nhập địa chỉ email hợp lệ.')
                return
              }
              if (!password) {
                setLocalError('Vui lòng nhập mật khẩu.')
                return
              }
              setLocalError('')
              setSubmitting(true)
              try { await onSubmit(trimmedEmail, password) } finally { setSubmitting(false) }
            }}>
              <AuthField label="Email" type="email" placeholder="example@gmail.com" value={email} onChange={(v) => { setLocalError(''); setEmail(v) }} />
              <AuthField label="Mật khẩu" type="password" placeholder="Nhập mật khẩu" value={password} onChange={(v) => { setLocalError(''); setPassword(v) }} />
              <div className="auth-feedback" aria-live="polite">
                {(localError || error) ? (
                  <p className="auth-feedback__error" role="alert">{localError || error}</p>
                ) : null}
              </div>
              <button className="auth-submit" type="submit" disabled={submitting}>{submitting ? 'Đang xử lý…' : 'Đăng nhập'}</button>
            </form>
            <p className="auth-switch">Quên mật khẩu? Nhờ Admin gia đình cấp lại mật khẩu tạm.</p>
            <p className="auth-switch">Chưa có tài khoản? Nhờ Admin gia đình mời bạn, hoặc <button type="button" onClick={onServices}>xem gói dịch vụ</button>.</p>
          </section>
        </main>
        </div>
      </div>
    </div>
  )
}

