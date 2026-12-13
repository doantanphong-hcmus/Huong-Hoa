import { useState } from 'react'
import OnboardingShell from '../../components/OnboardingShell'
import { authApi, type AuthSession, type AuthUser } from '../../lib/api'

export default function ChangePasswordPage({ user, onDone, onCancel, onLogout }: { user: AuthUser; onDone: (session: AuthSession | null) => void; onCancel?: () => void; onLogout: () => void }) {
  const [password, setPassword] = useState('')
  const [confirm, setConfirm] = useState('')
  const [show, setShow] = useState(false)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const checks = [
    { ok: password.length >= 8, text: 'Ít nhất 8 ký tự' },
    { ok: password.length > 0 && password === confirm, text: 'Hai lần nhập giống nhau' },
  ]
  const name = user.full_name?.trim() || user.email || 'bạn'
  const forced = user.must_change_password
  return (
    <OnboardingShell actions={
      <>
        {!forced && onCancel && <button type="button" className="onb-link" onClick={onCancel}>Quay lại</button>}
        <button type="button" className="onb-link" onClick={onLogout}>Đăng xuất</button>
      </>
    }>
      <form className="onb-card" onSubmit={async (event) => {
        event.preventDefault(); setError('')
        if (!checks.every((c) => c.ok)) { setError('Mật khẩu chưa đạt yêu cầu bên dưới.'); return }
        setBusy(true)
        try { onDone(await authApi.changePassword(password)) }
        catch (cause) { setError(cause instanceof Error ? cause.message : 'Chưa đổi được mật khẩu.') }
        finally { setBusy(false) }
      }}>
        <p className="onb-eyebrow">{forced ? 'BƯỚC CUỐI' : 'BẢO MẬT TÀI KHOẢN'}</p>
        <h1>{forced ? `Chào ${name}, đặt mật khẩu của riêng bạn` : 'Đổi mật khẩu tài khoản'}</h1>
        <p>{forced ? 'Bạn đang dùng mật khẩu tạm. Hãy đổi sang mật khẩu dễ nhớ với bạn nhưng khó đoán với người khác.' : 'Đặt mật khẩu mới cho tài khoản Hương Hỏa của bạn.'}</p>
        <label className="onb-field">Mật khẩu mới<input type={show ? 'text' : 'password'} autoComplete="new-password" autoFocus required maxLength={128} value={password} onChange={(e) => setPassword(e.target.value)} /></label>
        <label className="onb-field">Nhập lại mật khẩu mới<input type={show ? 'text' : 'password'} autoComplete="new-password" required maxLength={128} value={confirm} onChange={(e) => setConfirm(e.target.value)} /></label>
        <label className="onb-check"><input type="checkbox" checked={show} onChange={(e) => setShow(e.target.checked)} /> Hiện mật khẩu</label>
        <ul className="onb-rules" aria-live="polite">
          {checks.map((c) => <li key={c.text} className={c.ok ? 'is-ok' : ''}>{c.ok ? '✓' : '○'} {c.text}</li>)}
        </ul>
        {error && <p className="onb-error" role="alert">{error}</p>}
        <button className="onb-btn onb-btn--block" disabled={busy}>{busy ? 'Đang lưu…' : 'Lưu mật khẩu và tiếp tục'}</button>
      </form>
    </OnboardingShell>
  )
}
