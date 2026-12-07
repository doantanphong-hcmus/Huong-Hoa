import { useState } from 'react'
import { authApi, type AuthSession, type Invitation } from '../../lib/api'
import '../../styles/accounts.css'
export default function ActivateAccountPage({ invitation, onComplete, onCancel }: { invitation: Invitation; onComplete: (session: AuthSession) => void; onCancel: () => void }) {
  const [password, setPassword] = useState(''), [confirm, setConfirm] = useState(''), [error, setError] = useState(''), [busy, setBusy] = useState(false)
  return <main className="accounts-activation"><form className="accounts-invite" onSubmit={async (e) => {
    e.preventDefault(); setError('')
    if (password !== confirm) { setError('Mật khẩu xác nhận không khớp.'); return }
    setBusy(true)
    try { onComplete(await authApi.activate({ ...invitation, password })) }
    catch (cause) { setError(cause instanceof Error ? cause.message : 'Không kích hoạt được tài khoản.') }
    finally { setBusy(false) }
  }}><h1>Chào mừng về với Hương Hỏa</h1><p>Đặt mật khẩu để truy cập gia phả gia đình đã mời bạn.</p>
    <label>Mật khẩu mới<input type="password" autoComplete="new-password" required minLength={8} maxLength={128} value={password} onChange={(e) => setPassword(e.target.value)} /></label>
    <label>Xác nhận mật khẩu<input type="password" autoComplete="new-password" required value={confirm} onChange={(e) => setConfirm(e.target.value)} /></label>
    {error && <p role="alert" className="accounts-error">{error}</p>}
    <button disabled={busy}>{busy ? 'Đang kích hoạt…' : 'Đặt mật khẩu và vào gia đình'}</button><button type="button" disabled={busy} onClick={onCancel}>Về đăng nhập</button>
  </form></main>
}
