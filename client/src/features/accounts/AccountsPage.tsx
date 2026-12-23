import { useCallback, useEffect, useState } from 'react'
import AppHeader from '../../components/AppHeader'
import { apiRequest, type AuthUser } from '../../lib/api'
import { v2FamiliesApi, type V2Entitlements, type V2Role } from '../../lib/v2Api'
import type { MemorialEvent, Navigate } from '../../types/app'
import '../../styles/accounts.css'

type AssignableV2Role = Exclude<V2Role, 'owner'>

interface AccountRow {
  user_id: string
  email: string
  full_name: string
  role: V2Role
  is_locked: boolean
}

interface LegacyAccount {
  user_id: string
  email: string
  full_name: string
  role: 'Admin' | 'Member'
  is_locked: boolean
}

interface InvitationRow {
  id: string
  invite_type: string
  email: string | null
  target_role: V2Role | string
  display_code?: string | null
  max_uses: number
  used_count: number
  expires_at: string
}

interface PendingAccountChange {
  account: AccountRow
  body: { role?: AssignableV2Role; status?: 'active' | 'locked' }
  title: string
  message: string
  confirmLabel: string
  danger: boolean
}

const ROLE_LABELS: Record<string, string> = {
  owner: 'Trưởng tộc',
  admin: 'Quản trị (Phó ban)',
  treasurer: 'Thủ quỹ',
  editor: 'Biên tập',
  member: 'Thành viên',
}

const ASSIGNABLE_ROLE_OPTIONS: ReadonlyArray<{ value: AssignableV2Role; label: string }> = [
  { value: 'member', label: 'Thành viên' },
  { value: 'editor', label: 'Biên tập' },
  { value: 'treasurer', label: 'Thủ quỹ' },
  { value: 'admin', label: 'Quản trị (Phó ban)' },
]

function roleLabel(role: string): string {
  return ROLE_LABELS[role] ?? 'Thành viên'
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
  const familyId = user.family_owner_id ?? ''
  const [accounts, setAccounts] = useState<AccountRow[]>([])
  const [entitlements, setEntitlements] = useState<V2Entitlements | null>(null)
  const [invitations, setInvitations] = useState<InvitationRow[]>([])
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)
  const [adding, setAdding] = useState(false)
  const [pendingChange, setPendingChange] = useState<PendingAccountChange | null>(null)
  const [draft, setDraft] = useState<{ email: string; role: AssignableV2Role }>({ email: '', role: 'member' })
  const [issuedInvite, setIssuedInvite] = useState<{ email: string; code: string } | null>(null)
  const [joinCode, setJoinCode] = useState('')
  const [copiedMode, setCopiedMode] = useState<string | null>(null)
  const currentId = user.id

  useEffect(() => {
    document.documentElement.classList.add('home-is-open')
    window.scrollTo(0, 0)
    return () => document.documentElement.classList.remove('home-is-open')
  }, [])

  const fetchData = useCallback(async () => {
    if (familyId) {
      const m = await v2FamiliesApi.memberships(familyId)
      const rows: AccountRow[] = m.memberships.map((item) => ({
        user_id: item.user_id,
        email: item.email,
        full_name: item.full_name,
        role: item.role,
        is_locked: item.status === 'locked',
      }))
      return { accounts: rows, invitations: m.invitations, entitlements: m.entitlements }
    }
    const list = await apiRequest<LegacyAccount[]>('/api/accounts')
    return {
      accounts: list.map((item) => ({
        user_id: item.user_id,
        email: item.email,
        full_name: item.full_name,
        role: (item.role === 'Admin' ? 'admin' : 'member') as V2Role,
        is_locked: item.is_locked,
      })),
      invitations: [] as InvitationRow[],
      entitlements: null,
    }
  }, [familyId])

  const reload = useCallback(async () => {
    const data = await fetchData()
    setAccounts(data.accounts)
    setInvitations(data.invitations)
    setEntitlements(data.entitlements)
  }, [fetchData])

  useEffect(() => {
    let active = true
    void fetchData()
      .then((data) => {
        if (!active) return
        setAccounts(data.accounts)
        setInvitations(data.invitations)
        setEntitlements(data.entitlements)
      })
      .catch((cause: unknown) => {
        if (active) setError(cause instanceof Error ? cause.message : 'Không tải được danh sách tài khoản.')
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => { active = false }
  }, [fetchData])

  const activeAdmins = accounts.filter(
    (a) => (a.role === 'owner' || a.role === 'admin') && !a.is_locked,
  ).length
  const protectedAdmin = (a: AccountRow) =>
    (a.role === 'owner' || a.role === 'admin') && !a.is_locked && activeAdmins <= 1

  const usedSeats = entitlements ? entitlements.used_active_seats : accounts.filter((a) => !a.is_locked).length
  const seatLimit = entitlements ? entitlements.effective_seat_limit : (user.member_limit ?? null)

  const requestChange = (account: AccountRow, body: { role?: AssignableV2Role; status?: 'active' | 'locked' }) => {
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
    const locking = body.status === 'locked'
    setPendingChange({
      account,
      body,
      title: locking ? 'Xác nhận khóa tài khoản' : 'Xác nhận mở khóa tài khoản',
      message: `${locking ? 'Khóa' : 'Mở khóa'} tài khoản ${account.email}?`,
      confirmLabel: locking ? 'Khóa tài khoản' : 'Mở khóa',
      danger: locking,
    })
  }

  const confirmChange = async () => {
    if (!pendingChange) return
    const { account, body } = pendingChange
    setBusy(true)
    setError('')
    setNotice('')
    try {
      if (familyId) {
        await v2FamiliesApi.updateMembership(familyId, account.user_id, body)
      } else {
        const legacyBody: { role?: 'Admin' | 'Member'; is_locked?: boolean } = {}
        if (body.role) legacyBody.role = body.role === 'admin' ? 'Admin' : 'Member'
        if (body.status) legacyBody.is_locked = body.status === 'locked'
        await apiRequest(`/api/accounts/${account.user_id}`, {
          method: 'PATCH',
          body: JSON.stringify(legacyBody),
        })
      }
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

  const copyText = (text: string, key: string) => {
    void navigator.clipboard.writeText(text).then(() => setCopiedMode(key))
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
                    Đã dùng {usedSeats}
                    {seatLimit ? ` / ${seatLimit}` : ''} tài khoản
                    {seatLimit ? '' : ' · không giới hạn'}
                  </p>
                )}
              </div>
              <div className="v2-actions-row">
                {familyId && (
                  <button
                    type="button"
                    className="accounts-secondary"
                    disabled={busy}
                    onClick={() => {
                      setBusy(true); setError(''); setNotice('')
                      void v2FamiliesApi
                        .createInvitation(familyId, { invite_type: 'join_code', role: 'member' })
                        .then(async (res) => {
                          if (res.join_code) setJoinCode(res.join_code)
                          await reload()
                        })
                        .catch((cause: unknown) => setError(cause instanceof Error ? cause.message : 'Không tạo được mã mời.'))
                        .finally(() => setBusy(false))
                    }}
                  >
                    Tạo mã mời Zalo
                  </button>
                )}
                {seatLimit && usedSeats >= seatLimit && (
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
                  <button type="button" onClick={() => copyText(joinCode, 'join-code')}>
                    {copiedMode === 'join-code' ? 'Đã sao chép mã ✓' : 'Sao chép mã'}
                  </button>
                  <button
                    type="button"
                    className="accounts-secondary"
                    onClick={() => copyText(
                      `Mời bạn tham gia gia phả ${user.family_name ?? ''} trên Hương Hỏa (${window.location.origin}). Mã mời: ${joinCode}`,
                      'join-invite',
                    )}
                  >
                    {copiedMode === 'join-invite' ? 'Đã sao chép lời mời ✓' : 'Sao chép lời mời Zalo'}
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
                    onClick={() => copyText(`${window.location.origin}/invite?code=${issuedInvite.code}`, 'email-invite')}
                  >
                    {copiedMode === 'email-invite' ? 'Đã sao chép liên kết ✓' : 'Sao chép liên kết mời'}
                  </button>
                  <button
                    type="button"
                    className="accounts-secondary"
                    onClick={() => copyText(issuedInvite.code, 'email-code')}
                  >
                    {copiedMode === 'email-code' ? 'Đã sao chép mã ✓' : 'Sao chép mã'}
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
                      if (familyId) {
                        const result = await v2FamiliesApi.createInvitation(familyId, {
                          invite_type: 'email_link',
                          email,
                          role: draft.role,
                        })
                        await reload(); setDraft({ email: '', role: 'member' }); setAdding(false); setCopiedMode(null)
                        if (result.email_sent) {
                          setNotice(`Đã gửi email lời mời tới ${email}. Khi người thân bấm đồng ý trong email và đăng nhập, họ sẽ vào gia phả.`)
                        } else if (result.join_code) {
                          setIssuedInvite({ email, code: result.join_code })
                        } else {
                          setNotice(`${email} đã được thêm vào gia phả.`)
                        }
                      } else {
                        const result = await apiRequest<{
                          ok: boolean
                          email_sent?: boolean
                          invite_code?: string | null
                        }>('/api/accounts', {
                          method: 'POST',
                          body: JSON.stringify({ email, role: draft.role === 'admin' ? 'Admin' : 'Member' }),
                        })
                        await reload(); setDraft({ email: '', role: 'member' }); setAdding(false); setCopiedMode(null)
                        if (result.email_sent) {
                          setNotice(`Đã gửi email lời mời tới ${email}.`)
                        } else if (result.invite_code) {
                          setIssuedInvite({ email, code: result.invite_code })
                        } else {
                          setNotice(`${email} đã được thêm vào gia phả.`)
                        }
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
                    <select value={draft.role} onChange={(e) => setDraft({ ...draft, role: e.target.value as AssignableV2Role })}>
                      {ASSIGNABLE_ROLE_OPTIONS.map((opt) => (
                        <option key={opt.value} value={opt.value}>{opt.label}</option>
                      ))}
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
                    {accounts.map((a) => {
                      const isSelf = a.user_id === currentId
                      const isOwner = a.role === 'owner'
                      const lockDisabled = busy || isSelf || isOwner || protectedAdmin(a)
                      return (
                        <tr key={a.user_id}>
                          <td>
                            {a.full_name || 'Chưa cập nhật'}
                            {isSelf && <small> (Bạn)</small>}
                          </td>
                          <td>{a.email}</td>
                          <td>
                            {isOwner ? (
                              <span className="v2-badge v2-badge--gold">{roleLabel(a.role)}</span>
                            ) : (
                              <select
                                aria-label={`Vai trò của ${a.email}`}
                                value={a.role}
                                disabled={busy || protectedAdmin(a)}
                                onChange={(e) => {
                                  const nextRole = e.target.value as AssignableV2Role
                                  if (nextRole !== a.role) requestChange(a, { role: nextRole })
                                }}
                              >
                                {ASSIGNABLE_ROLE_OPTIONS.map((opt) => (
                                  <option key={opt.value} value={opt.value}>{opt.label}</option>
                                ))}
                              </select>
                            )}
                          </td>
                          <td>{a.is_locked ? 'Đã khóa' : 'Đang hoạt động'}</td>
                          <td>
                            <button
                              type="button"
                              disabled={lockDisabled}
                              onClick={() => requestChange(a, { status: a.is_locked ? 'active' : 'locked' })}
                            >
                              {a.is_locked ? 'Mở khóa' : 'Khóa'}
                            </button>
                            {isOwner && <small>Trưởng tộc</small>}
                            {!isOwner && isSelf && <small>Tài khoản của bạn</small>}
                            {!isOwner && !isSelf && protectedAdmin(a) && <small>Quản trị viên duy nhất</small>}
                          </td>
                        </tr>
                      )
                    })}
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
                      <th scope="col">Mã mời</th>
                      <th scope="col">Vai trò</th>
                      <th scope="col">Lượt dùng</th>
                      <th scope="col">Hết hạn</th>
                    </tr>
                  </thead>
                  <tbody>
                    {invitations.map((inv) => (
                      <tr key={inv.id}>
                        <td>{inv.email ? `Email: ${inv.email}` : 'Mã mời Zalo'}</td>
                        <td>
                          {inv.display_code ? (
                            <div className="v2-actions-row">
                              <code>{inv.display_code}</code>
                              <button
                                type="button"
                                className="accounts-secondary"
                                style={{ padding: '4px 10px', fontSize: 13 }}
                                onClick={() => copyText(inv.display_code!, `inv-${inv.id}`)}
                              >
                                {copiedMode === `inv-${inv.id}` ? 'Đã chép ✓' : 'Sao chép'}
                              </button>
                            </div>
                          ) : (
                            <span>—</span>
                          )}
                        </td>
                        <td>{roleLabel(inv.target_role)}</td>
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
