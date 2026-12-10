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

  useEffect(() => {
    document.documentElement.classList.add('home-is-open')
    window.scrollTo(0, 0)
    return () => document.documentElement.classList.remove('home-is-open')
  }, [])
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)
  const [adding, setAdding] = useState(false)
  const [draft, setDraft] = useState({ full_name: '', email: '', role: 'Member', password: '' })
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
    <div className="accounts-stage">
      <div className="accounts-canvas">
    <AppHeader user={user} active="accounts" onNavigate={onNavigate} onLogout={onLogout} />
    <main className="accounts-content">
      <div className="accounts-heading"><div><p>GÌN GIỮ NẾP NHÀ</p><h1>Quản trị tài khoản</h1><p>Cấp quyền cho người thân cùng xem và quản lý gia phả của gia đình.</p></div><button type="button" disabled={busy} onClick={() => { setError(''); setAdding(true) }}>+ Thêm tài khoản</button></div>
      {error && !adding && <p className="accounts-error" role="alert">{error}</p>}
      {notice && <p className="accounts-notice" role="status">{notice}</p>}
      {adding && (
        <div
          className="accounts-modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-labelledby="accounts-invite-title"
          onKeyDown={(event) => { if (event.key === 'Escape' && !busy) setAdding(false) }}
          onMouseDown={(event) => event.target === event.currentTarget && !busy && setAdding(false)}
        >
          <form className="accounts-invite" noValidate onSubmit={async (event) => {
            event.preventDefault()
            const fullName = draft.full_name.trim()
            const email = draft.email.trim()
            if (!fullName) { setError('Vui lòng nhập họ và tên.'); return }
            if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) { setError('Vui lòng nhập email hợp lệ.'); return }
            if (draft.password && draft.password.length < 8) { setError('Mật khẩu khởi tạo phải có ít nhất 8 ký tự.'); return }
            setBusy(true); setError(''); setNotice('')
            try {
              const result = await apiRequest<{ invited: boolean; recovered: boolean }>('/api/accounts', { method: 'POST', body: JSON.stringify({ ...draft, full_name: fullName, email, password: draft.password || undefined }) })
              await reload(); setDraft({ full_name: '', email: '', role: 'Member', password: '' }); setAdding(false)
              setNotice(result.invited ? 'Đã gửi lời mời qua email. Người nhận mở liên kết để đặt mật khẩu.' : result.recovered ? 'Đã hoàn tất cấp quyền cho tài khoản đã tạo trước đó. Mật khẩu hiện có được giữ nguyên.' : 'Đã tạo tài khoản. Người thân có thể đăng nhập bằng mật khẩu khởi tạo.')
            } catch (cause) { setError(cause instanceof Error ? cause.message : 'Không thêm được tài khoản.') }
            finally { setBusy(false) }
          }}>
            <h2 id="accounts-invite-title">Mời người thân</h2>
            <label>Họ và tên<input autoFocus maxLength={120} value={draft.full_name} onChange={(e) => { setError(''); setDraft({ ...draft, full_name: e.target.value }) }} /></label>
            <label>Email<input type="email" value={draft.email} onChange={(e) => { setError(''); setDraft({ ...draft, email: e.target.value }) }} /></label>
            <label>Vai trò<select value={draft.role} onChange={(e) => setDraft({ ...draft, role: e.target.value })}><option value="Member">Member — chỉ xem</option><option value="Admin">Admin — quản lý</option></select></label>
            <label>Mật khẩu khởi tạo (để trống để gửi lời mời email)<input type="password" autoComplete="new-password" maxLength={128} value={draft.password} onChange={(e) => { setError(''); setDraft({ ...draft, password: e.target.value }) }} /></label>
            {error && <p className="accounts-error" role="alert">{error}</p>}
            <div className="accounts-invite__actions">
              <button type="button" className="is-secondary" disabled={busy} onClick={() => setAdding(false)}>Hủy</button>
              <button type="submit" disabled={busy}>{busy ? 'Đang tạo…' : draft.password ? 'Tạo tài khoản' : 'Gửi lời mời'}</button>
            </div>
          </form>
        </div>
      )}
      {loading ? <p role="status">Đang tải danh sách…</p> : <div className="accounts-table-wrap"><table><caption>Tài khoản của gia đình</caption><thead><tr><th>Thành viên</th><th>Email</th><th>Vai trò</th><th>Trạng thái</th><th>Thao tác</th></tr></thead><tbody>
        {accounts.map((a) => <tr key={a.user_id}><td>{a.full_name || 'Chưa cập nhật'}{a.user_id === currentId && <small> (Bạn)</small>}</td><td>{a.email}</td><td><select aria-label={`Vai trò của ${a.email}`} value={a.role} disabled={busy || protectedAdmin(a)} onChange={(e) => { void change(a, { role: e.target.value }) }}><option>Admin</option><option>Member</option></select></td><td>{a.is_locked ? 'Đã khóa' : 'Đang hoạt động'}</td><td><button type="button" disabled={busy || protectedAdmin(a)} onClick={() => { void change(a, { is_locked: !a.is_locked }) }}>{a.is_locked ? 'Mở khóa' : 'Khóa'}</button>{protectedAdmin(a) && <small>Admin đang hoạt động duy nhất</small>}</td></tr>)}
      </tbody></table>{!accounts.length && <p>Chưa có tài khoản trong gia đình.</p>}</div>}
    </main>
      </div>
    </div>
  </div>
}
