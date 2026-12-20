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
  const [draft, setDraft] = useState({ email: '', role: 'Member' as 'Admin' | 'Member' })
  const [issuedInvite, setIssuedInvite] = useState<{ email: string; code: string } | null>(null)
  const [joinCode, setJoinCode] = useState('')
  const [copiedMode, setCopiedMode] = useState<'code' | 'invite' | null>(null)
  const [invitations, setInvitations] = useState<Array<{
    id: string
    invite_type: string
    email: string | null
    target_role: string
    max_uses: number
    used_count: number
    expires_at: string
  }>>([])
  const currentId = user.id
  const reload = async () => {
    const list = await apiRequest<Account[]>('/api/accounts')
    setAccounts(list)
    if (user.family_owner_id) {
      const m = await v2FamiliesApi.memberships(user.family_owner_id).catch(() => null)
      if (m) setInvitations(m.invitations)
    }
  }

  useEffect(() => {
    let active = true
    void Promise.all([
      apiRequest<Account[]>('/api/accounts'),
      user.family_owner_id ? v2FamiliesApi.memberships(user.family_owner_id).catch(() => null) : Promise.resolve(null),
    ])
      .then(([data, m]) => {
        if (!active) return
        setAccounts(data)
        if (m) setInvitations(m.invitations)
      })
      .catch((cause: unknown) => {
        if (active) setError(cause instanceof Error ? cause.message : 'Không tải được danh sách tài khoản.')
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => { active = false }
  }, [user.family_owner_id])

  const activeAdmins = accounts.filter((a) => a.role === 'Admin' && !a.is_locked).length
  const protectedAdmin = (a: Account) => a.role === 'Admin' && !a.is_locked && activeAdmins <= 1

  const roleLabel = (role: 'Admin' | 'Member') => (role === 'Admin' ? 'Quản trị' : 'Thành viên')

  const requestChange = (account: Account, body: { role?: 'Admin' | 'Member'; is_locked?: boolean }) => {
    if (body.role) {
      setPendingChange({
        account,
        body,
        title: 'Xác nhận đổi vai trò',
        message: `Đổi quyền của ${account.email} thành ${roleLabel(body.role)}?`,
        confirmLabel: `Đổi sang ${roleLabel(body.role)}`,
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
                <h2>Mã mời tham gia gia phả</h2>
                <p>Gửi mã này cho người thân để nhập tại màn Không gian gia phả (có hiệu lực 7 ngày).</p>
                <code>{joinCode}</code>
                <div>
                  <button
                    type="button"
                    onClick={() => {
                      void navigator.clipboard.writeText(joinCode).then(() => setCopiedMode('code'))
                    }}
                  >
                    {copiedMode === 'code' ? 'Đã sao chép mã ✓' : 'Sao chép mã'}
                  </button>
                  <button
                    type="button"
                    className="accounts-secondary"
                    onClick={() => {
                      void navigator.clipboard
                        .writeText(`Mời bạn tham gia gia phả ${user.family_name ?? ''} trên Hương Hỏa (${window.location.origin}). Mã mời: ${joinCode}`)
                        .then(() => setCopiedMode('invite'))
                    }}
                  >
                    {copiedMode === 'invite' ? 'Đã sao chép lời mời ✓' : 'Sao chép lời mời Zalo'}
                  </button>
                  <button type="button" className="accounts-secondary" onClick={() => { setJoinCode(''); setCopiedMode(null) }}>Đóng</button>
                </div>
              </section>
            )}

            {issuedInvite && (
              <section className="accounts-issued" aria-labelledby="issued-title">
                <h2 id="issued-title">Đã tạo liên kết mời cho {issuedInvite.email}</h2>
                <p>
                  Dịch vụ gửi email chưa bật khóa API, bạn hãy gửi liên kết mời dưới đây để người thân nhấn{' '}
                  <strong>Đồng ý tham gia gia phả</strong> (hiệu lực 7 ngày).
                </p>
                <code>{`${window.location.origin}/invite?code=${issuedInvite.code}`}</code>
                <div>
                  <button
                    type="button"
                    onClick={() => {
                      void navigator.clipboard
                        .writeText(`${window.location.origin}/invite?code=${issuedInvite.code}`)
                        .then(() => setCopiedMode('invite'))
                    }}
                  >
                    {copiedMode === 'invite' ? 'Đã sao chép liên kết ✓' : 'Sao chép liên kết mời'}
                  </button>
                  <button
                    type="button"
                    className="accounts-secondary"
                    onClick={() => {
                      void navigator.clipboard.writeText(issuedInvite.code).then(() => setCopiedMode('code'))
                    }}
                  >
                    {copiedMode === 'code' ? 'Đã sao chép mã ✓' : 'Sao chép mã'}
                  </button>
                  <button type="button" className="accounts-secondary" onClick={() => { setIssuedInvite(null); setCopiedMode(null) }}>
                    Đóng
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
                    const email = draft.email.trim()
                    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) { setError('Vui lòng nhập email hợp lệ.'); return }
                    setBusy(true); setError(''); setNotice('')
                    try {
                      const result = await apiRequest<{
                        ok: boolean
                        email_sent?: boolean
                        invite_code?: string | null
                      }>('/api/accounts', {
                        method: 'POST',
                        body: JSON.stringify({ email, role: draft.role }),
                      })
                      await reload(); setDraft({ email: '', role: 'Member' }); setAdding(false); setCopiedMode(null)
                      if (result.email_sent) {
                        setNotice(`Đã gửi email lời mời tới ${email}. Khi người thân bấm đồng ý trong email và đăng nhập, họ sẽ vào gia phả.`)
                      } else if (result.invite_code) {
                        setIssuedInvite({ email, code: result.invite_code })
                      } else {
                        setNotice(`${email} đã được thêm vào gia phả.`)
                      }
                    } catch (cause) {
                      setError(cause instanceof Error ? cause.message : 'Không mời được tài khoản.')
                    } finally {
                      setBusy(false)
                    }
                  }}
                >
                  <h2 id="accounts-invite-title">Mời người thân qua Email</h2>
                  <label>
                    Email người thân
                    <input type="email" autoFocus required placeholder="example@gmail.com" value={draft.email} onChange={(e) => { setError(''); setDraft({ ...draft, email: e.target.value }) }} />
                  </label>
                  <label>
                    Vai trò
                    <select value={draft.role} onChange={(e) => setDraft({ ...draft, role: e.target.value as 'Admin' | 'Member' })}>
                      <option value="Member">Thành viên gia đình</option>
                      <option value="Admin">Quản trị gia phả</option>
                    </select>
                  </label>
                  <p className="accounts-hint">Hệ thống sẽ gửi email kèm nút đồng ý tham gia gia phả tới người thân của bạn.</p>
                  {error && <p className="accounts-error" role="alert">{error}</p>}
                  <div className="accounts-invite__actions">
                    <button type="button" className="is-secondary" disabled={busy} onClick={() => setAdding(false)}>Hủy</button>
                    <button type="submit" disabled={busy}>{busy ? 'Đang gửi…' : 'Gửi lời mời'}</button>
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
                            <option value="Admin">Quản trị</option>
                            <option value="Member">Thành viên</option>
                          </select>
                        </td>
                        <td>{a.is_locked ? 'Đã khóa' : 'Đang hoạt động'}</td>
                        <td>
                          <button
                            type="button"
                            disabled={busy || protectedAdmin(a)}
                            onClick={() => requestChange(a, { is_locked: !a.is_locked })}
                          >
                            {a.is_locked ? 'Mở khóa' : 'Khóa'}
                          </button>
                          {protectedAdmin(a) && <small>Quản trị viên duy nhất</small>}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                {!accounts.length && <p className="accounts-empty">Chưa có tài khoản trong gia đình.</p>}
              </div>
            )}

            {invitations.length > 0 && (
              <div className="accounts-table-wrap mt-6">
                <table>
                  <caption>Mã mời đang còn hiệu lực ({invitations.length})</caption>
                  <thead>
                    <tr>
                      <th scope="col">Hình thức</th>
                      <th scope="col">Vai trò</th>
                      <th scope="col">Lượt dùng</th>
                      <th scope="col">Hết hạn</th>
                    </tr>
                  </thead>
                  <tbody>
                    {invitations.map((inv) => (
                      <tr key={inv.id}>
                        <td>{inv.email ? `Email: ${inv.email}` : 'Mã mời Zalo'}</td>
                        <td>{inv.target_role === 'admin' ? 'Quản trị' : 'Thành viên'}</td>
                        <td>{inv.used_count} / {inv.max_uses}</td>
                        <td>{new Date(inv.expires_at).toLocaleDateString('vi-VN')}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </main>
        </div>
      </div>
    </div>
  )
}
