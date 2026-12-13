import { useEffect, useState } from 'react'
import AppHeader from '../../components/AppHeader'
import { apiRequest, type AuthUser } from '../../lib/api'
import type { Navigate } from '../../types/app'
import '../../styles/accounts.css'
interface Account { user_id: string; email: string; full_name: string; role: 'Admin' | 'Member'; is_locked: boolean }
export default function AccountsPage({ user, onNavigate, onLogout, onPermissionsChanged }: { user: AuthUser; onNavigate: Navigate; onLogout: () => void; onPermissionsChanged: () => Promise<void> }) {
  const [accounts, setAccounts] = useState<Account[]>([])
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)
  const [adding, setAdding] = useState(false)
  const [draft, setDraft] = useState({ full_name: '', email: '', role: 'Member' })
  const [issued, setIssued] = useState<{ email: string; password: string } | null>(null)
  const [copied, setCopied] = useState(false)
  const currentId = user.id
  const reload = async () => setAccounts(await apiRequest<Account[]>('/api/accounts'))
  useEffect(() => {
    let active = true
    void apiRequest<Account[]>('/api/accounts').then((data) => { if (active) setAccounts(data) }).catch((cause: unknown) => { if (active) setError(cause instanceof Error ? cause.message : 'Không tải được danh sách tài khoản.') }).finally(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [])
  const activeAdmins = accounts.filter((a) => a.role === 'Admin' && !a.is_locked).length
  const protectedAdmin = (a: Account) => a.role === 'Admin' && !a.is_locked && activeAdmins <= 1
  const change = async (account: Account, body: { role?: string; is_locked?: boolean }) => {
    if (!window.confirm(body.role ? `Đổi quyền của ${account.email} thành ${body.role}?` : `${body.is_locked ? 'Khóa' : 'Mở khóa'} tài khoản ${account.email}?`)) return
    setBusy(true); setError(''); setNotice('')
    try {
      await apiRequest(`/api/accounts/${account.user_id}`, { method: 'PATCH', body: JSON.stringify(body) })
      if (account.user_id === currentId) await onPermissionsChanged()
      else await reload()
      setNotice('Đã cập nhật tài khoản.')
    } catch (cause) { setError(cause instanceof Error ? cause.message : 'Không cập nhật được tài khoản.') }
    finally { setBusy(false) }
  }
  return <div className="accounts-page">
    <AppHeader user={user} active="accounts" onNavigate={onNavigate} onLogout={onLogout} />
    <main className="accounts-content">
      <div className="accounts-heading"><div><p>GÌN GIỮ NẾP NHÀ</p><h1>Quản trị tài khoản</h1><p>Cấp quyền cho người thân cùng xem và quản lý gia phả {user.family_name ? <strong>{user.family_name}</strong> : 'của gia đình'}.</p>{!loading && <p className="accounts-seats">Đã dùng {accounts.length}{user.member_limit ? ` / ${user.member_limit}` : ''} tài khoản{user.member_limit ? '' : ' · không giới hạn'}</p>}</div><button type="button" disabled={busy} onClick={() => setAdding(!adding)}>{adding ? 'Đóng form' : '+ Thêm tài khoản'}</button></div>
      {error && <p className="accounts-error" role="alert">{error}</p>}
      {notice && <p role="status">{notice}</p>}
      {issued && <section className="accounts-issued" aria-labelledby="issued-title">
        <h2 id="issued-title">Đã tạo tài khoản cho {issued.email}</h2>
        <p>Gửi thông tin dưới đây cho người thân (Zalo, tin nhắn…). Mật khẩu tạm <strong>chỉ hiện một lần</strong>.</p>
        <code>{issued.password}</code>
        <div>
          <button type="button" onClick={() => { void navigator.clipboard.writeText(`Hương Hỏa — đăng nhập tại ${window.location.origin}
Email: ${issued.email}
Mật khẩu tạm: ${issued.password}
Lần đầu đăng nhập bạn sẽ đặt mật khẩu mới.`).then(() => setCopied(true)) }}>{copied ? 'Đã sao chép ✓' : 'Sao chép lời nhắn'}</button>
          <button type="button" className="accounts-secondary" onClick={() => setIssued(null)}>Tôi đã gửi xong</button>
        </div>
      </section>}
      {adding && <form className="accounts-invite" onSubmit={async (event) => {
        event.preventDefault(); setBusy(true); setError(''); setNotice('')
        try {
          const result = await apiRequest<{ created: boolean; temp_password: string | null }>('/api/accounts', { method: 'POST', body: JSON.stringify(draft) })
          await reload(); setDraft({ full_name: '', email: '', role: 'Member' }); setAdding(false); setCopied(false)
          if (result.temp_password) setIssued({ email: draft.email.trim(), password: result.temp_password })
          else setNotice(`${draft.email.trim()} đã có tài khoản Hương Hỏa nên chỉ cần đăng nhập như thường lệ và chọn gia phả này.`)
        } catch (cause) { setError(cause instanceof Error ? cause.message : 'Không thêm được tài khoản.') }
        finally { setBusy(false) }
      }}>
        <h2>Mời người thân</h2>
        <label>Họ và tên<input autoFocus required maxLength={120} value={draft.full_name} onChange={(e) => setDraft({ ...draft, full_name: e.target.value })} /></label>
        <label>Email<input type="email" required value={draft.email} onChange={(e) => setDraft({ ...draft, email: e.target.value })} /></label>
        <label>Vai trò<select value={draft.role} onChange={(e) => setDraft({ ...draft, role: e.target.value })}><option value="Member">Member — chỉ xem</option><option value="Admin">Admin — quản lý</option></select></label>
        <p className="accounts-hint">Hệ thống tạo mật khẩu tạm để bạn gửi cho người thân. Lần đầu đăng nhập, họ sẽ tự đặt mật khẩu mới.</p>
        <button disabled={busy}>{busy ? 'Đang tạo…' : 'Tạo tài khoản'}</button>
      </form>}
      {loading ? <p role="status">Đang tải danh sách…</p> : <div className="accounts-table-wrap"><table><caption>Tài khoản của gia đình</caption><thead><tr><th>Thành viên</th><th>Email</th><th>Vai trò</th><th>Trạng thái</th><th>Thao tác</th></tr></thead><tbody>
        {accounts.map((a) => <tr key={a.user_id}><td>{a.full_name || 'Chưa cập nhật'}{a.user_id === currentId && <small> (Bạn)</small>}</td><td>{a.email}</td><td><select aria-label={`Vai trò của ${a.email}`} value={a.role} disabled={busy || protectedAdmin(a)} onChange={(e) => { void change(a, { role: e.target.value }) }}><option>Admin</option><option>Member</option></select></td><td>{a.is_locked ? 'Đã khóa' : 'Đang hoạt động'}</td><td><button type="button" disabled={busy || protectedAdmin(a)} onClick={() => { void change(a, { is_locked: !a.is_locked }) }}>{a.is_locked ? 'Mở khóa' : 'Khóa'}</button>{protectedAdmin(a) && <small>Admin đang hoạt động duy nhất</small>}</td></tr>)}
      </tbody></table>{!accounts.length && <p>Chưa có tài khoản trong gia đình.</p>}</div>}
    </main>
  </div>
}
