import { useEffect, useRef, useState } from 'react'
import { authApi, type AuthSession, type Invitation } from '../../lib/api'
import '../../styles/accounts.css'
export default function ActivateAccountPage({ invitation, onComplete, onCancel }: { invitation: Invitation; onComplete: (session: AuthSession) => void; onCancel: () => void }) {
  const [password, setPassword] = useState(''), [confirm, setConfirm] = useState(''), [error, setError] = useState(''), [busy, setBusy] = useState(false)
  const [activation, setActivation] = useState<AuthSession | null>(null)
  const exchange = useRef<Promise<AuthSession> | null>(null)
  useEffect(() => {
    let active = true
    // React StrictMode may repeat the effect; never consume an invite token twice.
    exchange.current ??= authApi.openInvitation(invitation)
    void exchange.current.then((session) => { if (active) setActivation(session) }).catch((cause: unknown) => { if (active) setError(cause instanceof Error ? cause.message : 'Không xác thực được lời mời.') })
    return () => { active = false }
  }, [invitation])
  return <main className="accounts-activation"><form className="accounts-invite" onSubmit={async (e) => {
    e.preventDefault(); setError('')
    if (password !== confirm) { setError('Mật khẩu xác nhận không khớp.'); return }
    if (!activation) return
    setBusy(true)
    try { onComplete(await authApi.activate({ access_token: activation.access_token, refresh_token: activation.refresh_token, password })) }
    catch (cause) { setError(cause instanceof Error ? cause.message : 'Không kích hoạt được tài khoản.') }
    finally { setBusy(false) }
  }}><h1>Chào mừng về với Hương Hỏa</h1><p>Đặt mật khẩu để truy cập gia phả gia đình đã mời bạn.</p>
    <label>Mật khẩu mới<input type="password" autoComplete="new-password" required minLength={8} maxLength={128} value={password} onChange={(e) => setPassword(e.target.value)} /></label>
    <label>Xác nhận mật khẩu<input type="password" autoComplete="new-password" required value={confirm} onChange={(e) => setConfirm(e.target.value)} /></label>
    {error && <p role="alert" className="accounts-error">{error}</p>}
    {!activation && !error && <p role="status">Đang xác thực lời mời…</p>}
    <button disabled={busy || !activation}>{busy ? 'Đang kích hoạt…' : 'Đặt mật khẩu và vào gia đình'}</button><button type="button" disabled={busy} onClick={onCancel}>Về đăng nhập</button>
  </form></main>
}
