import { useEffect, useState } from 'react'
import AppHeader from '../../components/AppHeader'
import { apiRequest, type AuthUser } from '../../lib/api'
import { v2FamiliesApi } from '../../lib/v2Api'
import type { MemorialEvent, Navigate } from '../../types/app'
import '../../styles/accounts.css'

interface Account {
  user_id: string
  email: string
  full_name: string
  role: 'Admin' | 'Member'
  is_locked: boolean
}

interface PendingAccountChange {
  account: Account
  body: { role?: 'Admin' | 'Member'; is_locked?: boolean }
  title: string
  message: string
  confirmLabel: string
  danger: boolean
}

export default function AccountsPage({
  user,
  occasions,
  onNavigate,
  onLogout,
  onPermissionsChanged,
}: {
  user: AuthUser
  occasions?: MemorialEvent[]
  onNavigate: Navigate
  onLogout: () => void
  onPermissionsChanged: () => Promise<void>
}) {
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
  const [pendingChange, setPendingChange] = useState<PendingAccountChange | null>(null)
  const [draft, setDraft] = useState({ full_name: '', email: '', role: 'Member' })
  const [issued, setIssued] = useState<{ email: string; password: string } | null>(null)
  const [joinCode, setJoinCode] = useState('')
  const [copied, setCopied] = useState(false)
  const currentId = user.id
  const reload = async () => setAccounts(await apiRequest<Account[]>('/api/accounts'))

  useEffect(() => {
    let active = true
    void apiRequest<Account[]>('/api/accounts')
      .then((data) => {
        if (active) setAccounts(data)
      })
      .catch((cause: unknown) => {
        if (active) setError(cause instanceof Error ? cause.message : 'Không tải được danh sách tài khoản.')
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => { active = false }
  }, [])

  const activeAdmins = accounts.filter((a) => a.role === 'Admin' && !a.is_locked).length
  const protectedAdmin = (a: Account) => a.role === 'Admin' && !a.is_locked && activeAdmins <= 1

  const requestChange = (account: Account, body: { role?: 'Admin' | 'Member'; is_locked?: boolean }) => {
    if (body.role) {
      setPendingChange({
        account,
        body,
        title: 'Xác nhận đổi vai trò',
        message: `Đổi quyền của ${account.email} thành ${body.role}?`,
        confirmLabel: `Đổi sang ${body.role}`,
        danger: false,
      })
      return
    }
    setPendingChange({
      account,
      body,
      title: body.is_locked ? 'Xác nhận khóa tài khoản' : 'Xác nhận mở khóa tài khoản',
      message: `${body.is_locked ? 'Khóa' : 'Mở khóa'} tài khoản ${account.email}?`,
      confirmLabel: body.is_locked ? 'Khóa tài khoản' : 'Mở khóa',
      danger: Boolean(body.is_locked),
    })
  }

  const confirmChange = async () => {
    if (!pendingChange) return
    const { account, body } = pendingChange
    setBusy(true)
    setError('')
    setNotice('')
    try {
      await apiRequest(`/api/accounts/${account.user_id}`, { method: 'PATCH', body: JSON.stringify(body) })
      if (account.user_id === currentId) await onPermissionsChanged()
      else await reload()
      setPendingChange(null)
      setNotice('Đã cập nhật tài khoản.')
    } catch (cause) {
      setPendingChange(null)
      setError(cause instanceof Error ? cause.message : 'Không cập nhật được tài khoản.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="accounts-page">
      <div className="accounts-stage">
        <div className="accounts-canvas">
          <AppHeader user={user} active="accounts" occasions={occasions} onNavigate={onNavigate} onLogout={onLogout} />
          <main className="accounts-content">
            <div className="accounts-heading">
              <div>
                <p>GÌN GIỮ NẾP NHÀ</p>
                <h1>Quản trị tài khoản</h1>
                <p>
                  Cấp quyền cho người thân cùng xem và quản lý gia phả{' '}
                  {user.family_name ? <strong>{user.family_name}</strong> : 'của gia đình'}.
                </p>
                {!loading && (
                  <p className="accounts-seats">
                    Đã dùng {accounts.length}
                    {user.member_limit ? ` / ${user.member_limit}` : ''} tài khoản
                    {user.member_limit ? '' : ' · không giới hạn'}
                  </p>
                )}
              </div>
              <div className="v2-actions-row">
                {user.family_owner_id && (
                  <button
                    type="button"
                    className="accounts-secondary"
                    disabled={busy}
                    onClick={() => {
                      setBusy(true); setError(''); setNotice('')
                      void v2FamiliesApi
                        .createInvitation(user.family_owner_id!, { invite_type: 'join_code', role: 'member' })
                        .then((res) => { if (res.join_code) setJoinCode(res.join_code) })
                        .catch((cause: unknown) => setError(cause instanceof Error ? cause.message : 'Không tạo được mã mời.'))
                        .finally(() => setBusy(false))
                    }}
                  >
                    Tạo mã mời Zalo
                  </button>
                )}
                {user.member_limit && accounts.length >= user.member_limit && (
                  <button type="button" className="accounts-secondary" onClick={() => onNavigate('billing')}>
                    Nâng cấp thêm ghế
                  </button>
                )}
                <button type="button" disabled={busy} onClick={() => { setError(''); setAdding(true) }}>
                  + Thêm tài khoản
                </button>
              </div>
            </div>

            {error && !adding && <p className="accounts-error" role="alert">{error}</p>}
            {notice && <p className="accounts-notice notice" role="status">{notice}</p>}

            {joinCode && (
              <section className="accounts-issued" aria-label="Mã mời Zalo">
                <h2>Mã mời tham gia gia phả qua Zalo</h2>
                <p>Gửi mã này cho người thân để tự đăng ký và nhập tại màn Chọn gia phả (có hiệu lực 7 ngày).</p>
                <code>{joinCode}</code>
                <div>
                  <button
                    type="button"
                    onClick={() => {
                      void navigator.clipboard.writeText(`Mời bạn tham gia gia phả ${user.family_name ?? ''} trên Hương Hỏa (${window.location.origin}). Mã mời: ${joinCode}`)
                      setCopied(true)
                    }}
                  >
                    {copied ? 'Đã sao chép ✓' : 'Sao chép lời mời'}
                  </button>
                  <button type="button" className="accounts-secondary" onClick={() => setJoinCode('')}>Đóng</button>
                </div>
              </section>
            )}

            {issued && (
              <section className="accounts-issued" aria-labelledby="issued-title">
                <h2 id="issued-title">Đã tạo tài khoản cho {issued.email}</h2>
                <p>Gửi thông tin dưới đây cho người thân (Zalo, tin nhắn…). Mật khẩu tạm <strong>chỉ hiện một lần</strong>.</p>
                <code>{issued.password}</code>
                <div>
                  <button
                    type="button"
                    onClick={() => {
                      void navigator.clipboard.writeText(
                        `Hương Hỏa — đăng nhập tại ${window.location.origin}\nEmail: ${issued.email}\nMật khẩu tạm: ${issued.password}\nLần đầu đăng nhập bạn sẽ đặt mật khẩu mới.`,
                      ).then(() => setCopied(true))
                    }}
                  >
                    {copied ? 'Đã sao chép ✓' : 'Sao chép lời nhắn'}
                  </button>
                  <button type="button" className="accounts-secondary" onClick={() => setIssued(null)}>
                    Tôi đã gửi xong
                  </button>
                </div>
              </section>
            )}

            {adding && (
              <div
                className="accounts-modal-backdrop"
                role="dialog"
                aria-modal="true"
                aria-labelledby="accounts-invite-title"
                onKeyDown={(event) => { if (event.key === 'Escape' && !busy) setAdding(false) }}
                onMouseDown={(event) => event.target === event.currentTarget && !busy && setAdding(false)}
              >
                <form
                  className="accounts-invite"
                  noValidate
                  onSubmit={async (event) => {
                    event.preventDefault()
                    const fullName = draft.full_name.trim()
                    const email = draft.email.trim()
                    if (!fullName) { setError('Vui lòng nhập họ và tên.'); return }
                    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) { setError('Vui lòng nhập email hợp lệ.'); return }
                    setBusy(true); setError(''); setNotice('')
                    try {
                      const result = await apiRequest<{ created: boolean; temp_password: string | null }>('/api/accounts', {
                        method: 'POST',
                        body: JSON.stringify({ ...draft, full_name: fullName, email }),
                      })
                      await reload(); setDraft({ full_name: '', email: '', role: 'Member' }); setAdding(false); setCopied(false)
                      if (result.temp_password) setIssued({ email, password: result.temp_password })
                      else setNotice(`${email} đã có tài khoản Hương Hỏa nên chỉ cần đăng nhập như thường lệ và chọn gia phả này.`)
                    } catch (cause) {
                      setError(cause instanceof Error ? cause.message : 'Không thêm được tài khoản.')
                    } finally {
                      setBusy(false)
                    }
                  }}
                >
                  <h2 id="accounts-invite-title">Mời người thân</h2>
                  <label>
                    Họ và tên
                    <input autoFocus required maxLength={120} value={draft.full_name} onChange={(e) => { setError(''); setDraft({ ...draft, full_name: e.target.value }) }} />
                  </label>
                  <label>
                    Email
                    <input type="email" required value={draft.email} onChange={(e) => { setError(''); setDraft({ ...draft, email: e.target.value }) }} />
                  </label>
                  <label>
                    Vai trò
                    <select value={draft.role} onChange={(e) => setDraft({ ...draft, role: e.target.value })}>
                      <option value="Member">Member — chỉ xem</option>
                      <option value="Admin">Admin — quản lý</option>
                    </select>
                  </label>
                  <p className="accounts-hint">Hệ thống tạo mật khẩu tạm để bạn gửi cho người thân. Lần đầu đăng nhập, họ sẽ tự đặt mật khẩu mới.</p>
                  {error && <p className="accounts-error" role="alert">{error}</p>}
                  <div className="accounts-invite__actions">
                    <button type="button" className="is-secondary" disabled={busy} onClick={() => setAdding(false)}>Hủy</button>
                    <button type="submit" disabled={busy}>{busy ? 'Đang tạo…' : 'Tạo tài khoản'}</button>
                  </div>
                </form>
              </div>
            )}

            {pendingChange && (
              <div
                className="accounts-modal-backdrop"
                role="dialog"
                aria-modal="true"
                aria-labelledby="accounts-confirm-title"
                aria-describedby="accounts-confirm-desc"
                onKeyDown={(event) => { if (event.key === 'Escape' && !busy) setPendingChange(null) }}
                onMouseDown={(event) => event.target === event.currentTarget && !busy && setPendingChange(null)}
              >
                <div className="accounts-invite accounts-confirm">
                  <h2 id="accounts-confirm-title">{pendingChange.title}</h2>
                  <p id="accounts-confirm-desc" className="accounts-confirm__message">{pendingChange.message}</p>
                  <div className="accounts-invite__actions">
                    <button type="button" className="is-secondary" autoFocus disabled={busy} onClick={() => setPendingChange(null)}>
                      Hủy
                    </button>
                    <button
                      type="button"
                      className={pendingChange.danger ? 'is-danger' : ''}
                      disabled={busy}
                      onClick={() => { void confirmChange() }}
                    >
                      {busy ? 'Đang cập nhật…' : pendingChange.confirmLabel}
                    </button>
                  </div>
                </div>
              </div>
            )}

            {loading ? (
              <p role="status">Đang tải danh sách…</p>
            ) : (
              <div className="accounts-table-wrap">
                <table>
                  <caption>Tài khoản của gia đình</caption>
                  <thead>
                    <tr>
                      <th scope="col">Thành viên</th>
                      <th scope="col">Email</th>
                      <th scope="col">Vai trò</th>
                      <th scope="col">Trạng thái</th>
                      <th scope="col">Thao tác</th>
                    </tr>
                  </thead>
                  <tbody>
                    {accounts.map((a) => (
                      <tr key={a.user_id}>
                        <td>
                          {a.full_name || 'Chưa cập nhật'}
                          {a.user_id === currentId && <small> (Bạn)</small>}
                        </td>
                        <td>{a.email}</td>
                        <td>
                          <select
                            aria-label={`Vai trò của ${a.email}`}
                            value={a.role}
                            disabled={busy || protectedAdmin(a)}
                            onChange={(e) => {
                              const nextRole = e.target.value as 'Admin' | 'Member'
                              if (nextRole !== a.role) requestChange(a, { role: nextRole })
                            }}
                          >
                            <option value="Admin">Admin</option>
                            <option value="Member">Member</option>
                          </select>
                        </td>
                        <td>{a.is_locked ? 'Đã khóa' : 'Đang hoạt động'}</td>
                        <td>
                          <div className="v2-actions-row">
                            <button
                              type="button"
                              disabled={busy || protectedAdmin(a)}
                              onClick={() => requestChange(a, { is_locked: !a.is_locked })}
                            >
                              {a.is_locked ? 'Mở khóa' : 'Khóa'}
                            </button>
                            {user.family_owner_id && a.user_id !== currentId && (
                              <button
                                type="button"
                                disabled={busy || protectedAdmin(a)}
                                onClick={() => {
                                  setBusy(true); setError('')
                                  void v2FamiliesApi
                                    .resetTempPassword(user.family_owner_id!, a.user_id)
                                    .then((res) => { setIssued({ email: res.email, password: res.temp_password }); setCopied(false) })
                                    .catch((cause: unknown) => setError(cause instanceof Error ? cause.message : 'Không cấp lại được mật khẩu.'))
                                    .finally(() => setBusy(false))
                                }}
                              >
                                Cấp lại MK tạm
                              </button>
                            )}
                          </div>
                          {protectedAdmin(a) && <small>Admin đang hoạt động duy nhất</small>}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                {!accounts.length && <p className="accounts-empty">Chưa có tài khoản trong gia đình.</p>}
              </div>
            )}
          </main>
        </div>
      </div>
    </div>
  )
}
