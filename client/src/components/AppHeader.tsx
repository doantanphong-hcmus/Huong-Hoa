import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import bellIcon from '../assets/images/home/icons/bell.svg'
import avatarIcon from '../assets/images/home/icons/avatar-default.svg'
import chevronDownIcon from '../assets/images/home/icons/chevron-down.svg'
import { countdownLabel, formatFullDate, getUpcomingOccasions } from '../data/calendar'
import type { AuthUser } from '../lib/api'
import {
  readV2Session,
  v2FamiliesApi,
  v2NotificationsApi,
  type V2NotificationItem,
} from '../lib/v2Api'
import { CITIES, PROVINCES } from '../features/plans/checkout'
import type { AppSection, MemorialEvent, Navigate } from '../types/app'
import ProfileModal from './ProfileModal'

function HomeBrand({ onLanding }: { onLanding: () => void }) {
  return (
    <button
      type="button"
      className="home-brand"
      aria-label="Hương Hỏa — Về trang giới thiệu"
      onClick={onLanding}
      style={{ border: 0, background: 'transparent', padding: 0, cursor: 'pointer', textAlign: 'left', color: 'inherit' }}
    >
      <span className="home-brand__name">Hương Hỏa</span>
      <span className="home-brand__rule" />
      <span className="home-brand__tagline">GÌN GIỮ<br />NẾP NHÀ VIỆT</span>
    </button>
  )
}

const appNavigation = [
  ['home', 'Trang chủ'],
  ['calendar', 'Lịch giỗ'],
  ['preparation', 'Chuẩn bị'],
  ['family', 'Gia đình'],
  ['memories', 'Ký ức'],
] as const satisfies ReadonlyArray<readonly [AppSection, string]>

const PLAN_LABELS: Record<string, string> = {
  small: 'Gói gia đình nhỏ (tối đa 31 tài khoản)',
  big: 'Gói đại gia đình (tối đa 100 tài khoản)',
  payg: 'Gói theo nhu cầu (không giới hạn tài khoản)',
  FREE: 'Gói Gia Đình (Miễn phí · tối đa 3 tài khoản)',
  FAMILY_PRO: 'Gói Gia Tộc (tối đa 25 tài khoản)',
  CLAN_PRO: 'Gói Nhà Thờ Tổ (tối đa 100 tài khoản)',
  CLAN_LIFETIME: 'Từ Đường Vĩnh Viễn (tối đa 150 tài khoản)',
}

interface AppHeaderProps {
  user: AuthUser
  active: AppSection
  occasions?: MemorialEvent[]
  onNavigate: Navigate
  onLogout: () => void
}

interface AppNotification {
  id: string
  title: string
  detail: string
  time: string
  target: AppSection
}

export default function AppHeader({ user, active, occasions = [], onNavigate, onLogout }: AppHeaderProps) {
  const [menuOpen, setMenuOpen] = useState(false)
  const [notifOpen, setNotifOpen] = useState(false)
  const [menuPinned, setMenuPinned] = useState(false)
  const [notifPinned, setNotifPinned] = useState(false)
  const [readIds, setReadIds] = useState<string[]>([])
  const [dbNotifications, setDbNotifications] = useState<V2NotificationItem[]>([])
  const [dbUnreadCount, setDbUnreadCount] = useState(0)
  const [emailRemindersEnabled, setEmailRemindersEnabled] = useState(true)
  const [emailRemindersEntitled, setEmailRemindersEntitled] = useState(false)
  const [notifPrefLoaded, setNotifPrefLoaded] = useState(false)
  const [savingPref, setSavingPref] = useState(false)
  const [prefNotice, setPrefNotice] = useState('')
  const [activeModal, setActiveModal] = useState<'profile' | 'family' | null>(null)
  const [editingFamilyName, setEditingFamilyName] = useState(false)
  const [familyNameDraft, setFamilyNameDraft] = useState('')
  const [familyLineageDraft, setFamilyLineageDraft] = useState('')
  const [familyHometownDraft, setFamilyHometownDraft] = useState('')
  const [familyAvatarDraft, setFamilyAvatarDraft] = useState<string | null>(null)
  const [savingFamily, setSavingFamily] = useState(false)
  const [familyEditError, setFamilyEditError] = useState('')
  const familyFileRef = useRef<HTMLInputElement>(null)
  const accountRef = useRef<HTMLDivElement>(null)
  const notifCloseTimer = useRef(0)
  const menuCloseTimer = useRef(0)
  const storedUser = user
  const displayName = storedUser?.full_name?.trim() || storedUser?.email || 'Thành viên'

  const notifications = useMemo<AppNotification[]>(() => {
    const upcoming = getUpcomingOccasions(occasions, 30)
    return upcoming.slice(0, 6).map((item) => ({
      id: item.id,
      title: item.title,
      detail: `${item.lunarLabel} · ${formatFullDate(item.solar)} · Chính giỗ ${item.chinhGioTime}`,
      time: countdownLabel(item.daysLeft),
      target: 'calendar',
    }))
  }, [occasions])

  const loadDbNotifications = useCallback(async () => {
    if (!readV2Session()) return
    try {
      const res = await v2NotificationsApi.list(storedUser?.family_owner_id)
      setDbNotifications(res.notifications)
      setDbUnreadCount(res.unread_count)
      setEmailRemindersEnabled(res.email_reminders_enabled)
      setEmailRemindersEntitled(res.email_reminders_entitled)
      setNotifPrefLoaded(true)
    } catch {
      // Fallback êm về danh sách occasions sắp tới nếu API chưa sẵn sàng
    }
  }, [storedUser?.family_owner_id])

  useEffect(() => {
    void loadDbNotifications()
  }, [loadDbNotifications])

  const readSet = useMemo(() => new Set(readIds), [readIds])
  const unreadUpcomingCount = notifications.filter((item) => !readSet.has(item.id)).length
  const unreadCount = dbUnreadCount + unreadUpcomingCount

  const canHoverDevice = () => window.matchMedia('(hover: hover)').matches

  const clearTimers = () => {
    window.clearTimeout(notifCloseTimer.current)
    window.clearTimeout(menuCloseTimer.current)
  }

  const closeAllMenus = useCallback(() => {
    clearTimers()
    setMenuOpen(false)
    setNotifOpen(false)
    setMenuPinned(false)
    setNotifPinned(false)
  }, [])

  useEffect(() => () => clearTimers(), [])

  useEffect(() => {
    if (!menuOpen && !notifOpen && !activeModal) return undefined
    const handleOutsideClick = (event: MouseEvent) => {
      if (accountRef.current && !accountRef.current.contains(event.target as Node)) {
        closeAllMenus()
      }
    }
    const handleEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        if (activeModal) setActiveModal(null)
        else closeAllMenus()
      }
    }
    document.addEventListener('mousedown', handleOutsideClick)
    document.addEventListener('keydown', handleEscape)
    return () => {
      document.removeEventListener('mousedown', handleOutsideClick)
      document.removeEventListener('keydown', handleEscape)
    }
  }, [menuOpen, notifOpen, activeModal, closeAllMenus])

  const handleNotifEnter = (pointerType: string) => {
    if (pointerType === 'touch' || !canHoverDevice()) return
    window.clearTimeout(notifCloseTimer.current)
    window.clearTimeout(menuCloseTimer.current)
    setMenuOpen(false)
    setMenuPinned(false)
    setNotifOpen(true)
  }

  const handleNotifLeave = (pointerType: string) => {
    if (pointerType === 'touch' || !canHoverDevice() || notifPinned) return
    window.clearTimeout(notifCloseTimer.current)
    notifCloseTimer.current = window.setTimeout(() => {
      setNotifOpen(false)
    }, 150)
  }

  const handleMenuEnter = (pointerType: string) => {
    if (pointerType === 'touch' || !canHoverDevice()) return
    window.clearTimeout(menuCloseTimer.current)
    window.clearTimeout(notifCloseTimer.current)
    setNotifOpen(false)
    setNotifPinned(false)
    setMenuOpen(true)
  }

  const handleMenuLeave = (pointerType: string) => {
    if (pointerType === 'touch' || !canHoverDevice() || menuPinned) return
    window.clearTimeout(menuCloseTimer.current)
    menuCloseTimer.current = window.setTimeout(() => {
      setMenuOpen(false)
    }, 150)
  }

  const handleBellClick = () => {
    window.clearTimeout(notifCloseTimer.current)
    setMenuOpen(false)
    setMenuPinned(false)
    if (notifOpen && !notifPinned) {
      setNotifPinned(true)
      return
    }
    const next = !notifOpen
    setNotifOpen(next)
    setNotifPinned(next)
    if (next) {
      setPrefNotice('')
      void loadDbNotifications()
    }
  }

  const handleProfileClick = () => {
    window.clearTimeout(menuCloseTimer.current)
    setNotifOpen(false)
    setNotifPinned(false)
    if (menuOpen && !menuPinned) {
      setMenuPinned(true)
      return
    }
    const next = !menuOpen
    setMenuOpen(next)
    setMenuPinned(next)
  }

  const markRead = (id: string) => {
    setReadIds((prev) => (prev.includes(id) ? prev : [...prev, id]))
  }

  const handleDbNotifClick = (item: V2NotificationItem) => {
    if (!item.is_read) {
      setDbNotifications((prev) =>
        prev.map((row) => (row.id === item.id ? { ...row, is_read: true } : row)),
      )
      setDbUnreadCount((prev) => Math.max(0, prev - 1))
      void v2NotificationsApi.markRead(item.id).catch(() => {
        void loadDbNotifications()
      })
    }
    closeAllMenus()
    if (item.link_path && item.link_path.startsWith('/dashboard/')) {
      window.history.pushState(null, '', item.link_path)
      window.dispatchEvent(new PopStateEvent('popstate'))
      return
    }
    onNavigate('calendar')
  }

  const handleMarkAllRead = () => {
    setReadIds(notifications.map((item) => item.id))
    if (readV2Session() && dbUnreadCount > 0) {
      setDbNotifications((prev) => prev.map((row) => ({ ...row, is_read: true })))
      setDbUnreadCount(0)
      void v2NotificationsApi.markAllRead(storedUser?.family_owner_id).catch(() => {
        void loadDbNotifications()
      })
    }
  }

  const handleToggleEmailReminders = async () => {
    if (!readV2Session() || savingPref) return
    const next = !emailRemindersEnabled
    setSavingPref(true)
    setPrefNotice('')
    setEmailRemindersEnabled(next)
    try {
      await v2NotificationsApi.updatePreferences(next)
      setPrefNotice(next ? 'Đã bật nhắc lịch qua Email.' : 'Đã tạm tắt nhắc lịch qua Email.')
    } catch {
      setEmailRemindersEnabled(!next)
      setPrefNotice('Chưa cập nhật được tùy chọn.')
    } finally {
      setSavingPref(false)
    }
  }

  const reminderBadgeText = (stage: number | null) => {
    if (stage === 1) return 'Ngày mai'
    if (stage === 3) return 'Còn 3 ngày'
    if (stage === 7) return 'Còn 7 ngày'
    return 'Nhắc lịch'
  }

  return (
    <>
      <header className={`home-header${storedUser?.role === 'Admin' ? ' home-header--admin' : ''}`}>
        <HomeBrand onLanding={() => onNavigate('landing')} />
        <nav className="home-nav" aria-label="Điều hướng chính">
          {appNavigation.map(([view, label]) => (
            <button
              className={active === view ? 'is-active' : ''}
              aria-current={active === view ? 'page' : undefined}
              type="button"
              key={view}
              onClick={() => onNavigate(view)}
            >
              {label}
            </button>
          ))}
          {storedUser?.role === 'Admin' && (
            <button
              className={active === 'accounts' ? 'is-active' : ''}
              aria-current={active === 'accounts' ? 'page' : undefined}
              type="button"
              onClick={() => onNavigate('accounts')}
            >
              Quản trị tài khoản
            </button>
          )}
        </nav>
        <div className="home-account" ref={accountRef}>
          <div
            className="home-account__group home-account__group--bell"
            onPointerEnter={(event) => handleNotifEnter(event.pointerType)}
            onPointerLeave={(event) => handleNotifLeave(event.pointerType)}
            onBlur={(event) => {
              if (!event.currentTarget.contains(event.relatedTarget as Node | null)) {
                setNotifOpen(false)
                setNotifPinned(false)
              }
            }}
          >
            <button
              className={`home-account__bell${notifOpen ? ' is-open' : ''}`}
              type="button"
              aria-label={`Thông báo${unreadCount > 0 ? ` (${unreadCount} chưa đọc)` : ''}`}
              aria-expanded={notifOpen}
              onClick={handleBellClick}
            >
              <img src={bellIcon} alt="" />
              {unreadCount > 0 && <span className="home-account__badge">{unreadCount}</span>}
            </button>
            <div
              className={`home-notif__dropdown${notifOpen ? ' is-open' : ''}`}
              role="dialog"
              aria-label="Danh sách thông báo"
              aria-hidden={!notifOpen}
              inert={!notifOpen}
            >
              <div className="home-notif__head">
                <strong>Thông báo</strong>
                {unreadCount > 0 && (
                  <button
                    type="button"
                    onClick={handleMarkAllRead}
                  >
                    Đọc tất cả
                  </button>
                )}
              </div>
              <div className="home-notif__list">
                {dbNotifications.length > 0 && (
                  <>
                    <p className="home-notif__section-label">Nhắc lịch tự động</p>
                    {dbNotifications.map((item) => (
                      <button
                        type="button"
                        key={item.id}
                        className={`home-notif__item${item.is_read ? '' : ' is-unread'}`}
                        onClick={() => handleDbNotifClick(item)}
                      >
                        <div className="home-notif__title">
                          <strong>{item.title}</strong>
                          <small>{reminderBadgeText(item.reminder_stage)}</small>
                        </div>
                        <p>{item.body}</p>
                      </button>
                    ))}
                  </>
                )}
                {notifications.length > 0 && dbNotifications.length > 0 && (
                  <p className="home-notif__section-label">Sắp tới trong 30 ngày</p>
                )}
                {notifications.length === 0 && dbNotifications.length === 0 ? (
                  <p className="home-notif__empty">Chưa có ngày giỗ nào sắp tới trong 30 ngày.</p>
                ) : notifications.map((item) => {
                  const unread = !readSet.has(item.id)
                  return (
                    <button
                      type="button"
                      key={item.id}
                      className={`home-notif__item${unread ? ' is-unread' : ''}`}
                      onClick={() => {
                        markRead(item.id)
                        closeAllMenus()
                        onNavigate(item.target)
                      }}
                    >
                      <div className="home-notif__title">
                        <strong>{item.title}</strong>
                        <small>{item.time}</small>
                      </div>
                      <p>{item.detail}</p>
                    </button>
                  )
                })}
              </div>
              {notifPrefLoaded && (
                <div className="home-notif__footer">
                  <label className="home-notif__toggle">
                    <input
                      type="checkbox"
                      checked={emailRemindersEnabled}
                      disabled={savingPref}
                      onChange={() => { void handleToggleEmailReminders() }}
                    />
                    <span>Nhắc lịch giỗ qua Email (7/3/1 ngày)</span>
                  </label>
                  {prefNotice && <small className="home-notif__pref-note" role="status">{prefNotice}</small>}
                  {!emailRemindersEntitled && (
                    <div className="home-notif__upgrade">
                      <small>Tính năng nhắc Email có từ Gói Gia Tộc</small>
                      {storedUser?.role === 'Admin' && (
                        <button
                          type="button"
                          onClick={() => {
                            closeAllMenus()
                            onNavigate('billing')
                          }}
                        >
                          Xem gói
                        </button>
                      )}
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
          <span className="home-account__rule" />
          <div
            className="home-account__group home-account__group--profile"
            onPointerEnter={(event) => handleMenuEnter(event.pointerType)}
            onPointerLeave={(event) => handleMenuLeave(event.pointerType)}
            onBlur={(event) => {
              if (!event.currentTarget.contains(event.relatedTarget as Node | null)) {
                setMenuOpen(false)
                setMenuPinned(false)
              }
            }}
          >
            <button
              className={`home-account__profile${menuOpen ? ' is-open' : ''}`}
              type="button"
              aria-expanded={menuOpen}
              aria-haspopup="menu"
              onClick={handleProfileClick}
              aria-label={`Mở tài khoản của ${displayName}`}
            >
              <span
                className="home-account__avatar"
                style={storedUser?.avatar_path ? { background: 'transparent', padding: 0, border: '1px solid #c8b994' } : undefined}
              >
                <img
                  src={storedUser?.avatar_path || avatarIcon}
                  alt=""
                  className={storedUser?.avatar_path ? 'h-full w-full rounded-full object-cover' : undefined}
                />
              </span>
              <span className="home-account__name">{displayName}</span>
              <img className="home-account__chevron" src={chevronDownIcon} alt="" />
            </button>
            <div
              className={`home-account__dropdown${menuOpen ? ' is-open' : ''}`}
              role="menu"
              aria-hidden={!menuOpen}
              inert={!menuOpen}
            >
              <div className="home-account__meta">
                <strong>{displayName}</strong>
                {storedUser?.email && <span>{storedUser.email}</span>}
                {storedUser?.family_name && <span>Gia phả: {storedUser.family_name}</span>}
                <span>{storedUser?.role === 'Admin' ? 'Quản trị gia đình' : 'Thành viên gia đình'}</span>
              </div>
              <button type="button" role="menuitem" onClick={() => { closeAllMenus(); onNavigate('pickFamily') }}>Đổi gia phả</button>
              <button type="button" role="menuitem" onClick={() => { closeAllMenus(); setActiveModal('profile') }}>Hồ sơ tài khoản</button>
              <button type="button" role="menuitem" onClick={() => { closeAllMenus(); setActiveModal('family') }}>Thông tin gia phả</button>
              {storedUser?.role === 'Admin' && (
                <button type="button" role="menuitem" onClick={() => { closeAllMenus(); onNavigate('billing') }}>Gói cước & Nâng cấp</button>
              )}
              <hr />
              <button
                type="button"
                role="menuitem"
                className="is-danger"
                onClick={() => {
                  closeAllMenus()
                  onLogout()
                }}
              >
                Đăng xuất
              </button>
            </div>
          </div>
        </div>
      </header>

      {activeModal === 'profile' && (
        <ProfileModal
          user={storedUser}
          onClose={() => setActiveModal(null)}
          onSaved={() => {
            setActiveModal(null)
            window.location.reload()
          }}
          onChangePassword={() => {
            setActiveModal(null)
            onNavigate('changePassword')
          }}
        />
      )}

      {activeModal === 'family' && (
        <div
          className="home-modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-labelledby="header-modal-title"
          onMouseDown={(event) => event.target === event.currentTarget && setActiveModal(null)}
        >
          <div className="home-modal">
            <div className="flex items-start justify-between gap-4">
              <div>
                <p className="home-modal__eyebrow">THÔNG TIN GIA PHẢ</p>
                <h2 id="header-modal-title">Thông tin gia phả</h2>
              </div>
              {storedUser?.role === 'Admin' && !editingFamilyName && (
                <button
                  type="button"
                  title="Chỉnh sửa thông tin gia phả"
                  aria-label="Chỉnh sửa thông tin gia phả"
                  onClick={() => {
                    setFamilyNameDraft(storedUser?.family_name ?? '')
                    setFamilyLineageDraft(storedUser?.family_lineage_name ?? '')
                    setFamilyHometownDraft(storedUser?.family_hometown ?? '')
                    setFamilyAvatarDraft(storedUser?.family_avatar_url ?? null)
                    setFamilyEditError('')
                    setEditingFamilyName(true)
                  }}
                  className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-gold-border bg-cream-surface text-green hover:bg-[#efe6cf] cursor-pointer"
                >
                  <svg viewBox="0 0 24 24" className="h-4 w-4 fill-none stroke-current" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                    <path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7" />
                    <path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z" />
                  </svg>
                </button>
              )}
            </div>
            {editingFamilyName ? (
              <form
                className="mt-4 space-y-3"
                onSubmit={async (e) => {
                  e.preventDefault()
                  if (!storedUser?.family_owner_id || savingFamily) return
                  if (familyNameDraft.trim().length < 2) {
                    setFamilyEditError('Tên gia phả cần từ 2 ký tự trở lên.')
                    return
                  }
                  setSavingFamily(true)
                  setFamilyEditError('')
                  try {
                    await v2FamiliesApi.update(storedUser.family_owner_id, {
                      name: familyNameDraft.trim(),
                      lineage_name: familyLineageDraft.trim() || null,
                      hometown: familyHometownDraft || null,
                      avatar_url: familyAvatarDraft,
                    })
                    setEditingFamilyName(false)
                    setActiveModal(null)
                    window.location.reload()
                  } catch (err) {
                    setFamilyEditError(err instanceof Error ? err.message : 'Không cập nhật được thông tin gia phả.')
                  } finally {
                    setSavingFamily(false)
                  }
                }}
              >
                <div className="flex items-center gap-4 pb-3 border-b border-[#e5d8b8]">
                  <span className="v2-family-avatar">
                    {familyAvatarDraft ? (
                      <img src={familyAvatarDraft} alt="" className="h-9 w-[54px] rounded-[6px] object-cover block" />
                    ) : (
                      <svg viewBox="0 0 90 60" width="54" height="36" aria-hidden="true">
                        <rect width="90" height="60" rx="6" fill="#da251d" />
                        <polygon fill="#ffde00" points="45,12 49.4,25.5 63.6,25.5 52.1,33.9 56.5,47.4 45,39.1 33.5,47.4 37.9,33.9 26.4,25.5 40.6,25.5" />
                      </svg>
                    )}
                  </span>
                  <div className="flex flex-wrap items-center gap-2">
                    <input
                      ref={familyFileRef}
                      type="file"
                      accept="image/*"
                      className="hidden"
                      onChange={(e) => {
                        const file = e.target.files?.[0]
                        if (!file || !file.type.startsWith('image/')) return
                        const reader = new FileReader()
                        reader.onload = () => setFamilyAvatarDraft(String(reader.result ?? ''))
                        reader.readAsDataURL(file)
                      }}
                    />
                    <button type="button" className="onb-btn onb-btn--ghost onb-btn--sm" onClick={() => familyFileRef.current?.click()}>
                      Tải ảnh đại diện
                    </button>
                    {familyAvatarDraft && (
                      <button type="button" className="onb-link onb-link--danger text-xs" onClick={() => setFamilyAvatarDraft(null)}>
                        Dùng mặc định
                      </button>
                    )}
                  </div>
                </div>
                <label className="onb-field">
                  Tên gia đình / Chi họ *
                  <input
                    autoFocus
                    className="w-full"
                    value={familyNameDraft}
                    onChange={(e) => { setFamilyNameDraft(e.target.value); setFamilyEditError('') }}
                  />
                </label>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-4">
                  <label className="onb-field min-w-0">
                    Dòng họ
                    <input className="w-full min-w-0" value={familyLineageDraft} onChange={(e) => setFamilyLineageDraft(e.target.value)} />
                  </label>
                  <label className="onb-field min-w-0">
                    Quê quán
                    <select className="province-select w-full min-w-0" value={familyHometownDraft} onChange={(e) => setFamilyHometownDraft(e.target.value)}>
                      <option value="">Chọn tỉnh / thành phố</option>
                      <optgroup label="Thành phố">{CITIES.map((c) => <option key={c}>{c}</option>)}</optgroup>
                      <optgroup label="Tỉnh">{PROVINCES.map((p) => <option key={p}>{p}</option>)}</optgroup>
                    </select>
                  </label>
                </div>
                {familyEditError && <p className="onb-error" role="alert">{familyEditError}</p>}
                <div className="home-modal__actions">
                  <button type="button" className="is-secondary" disabled={savingFamily} onClick={() => setEditingFamilyName(false)}>Hủy</button>
                  <button type="submit" disabled={savingFamily}>{savingFamily ? 'Đang lưu…' : 'Lưu thay đổi'}</button>
                </div>
              </form>
            ) : (
              <>
                <dl className="home-modal__details">
                  <div>
                    <dt>Ảnh đại diện</dt>
                    <dd className="flex justify-end">
                      {storedUser?.family_avatar_url ? (
                        <img src={storedUser.family_avatar_url} alt="" className="h-8 w-12 rounded-[5px] object-cover border border-gold-border" />
                      ) : (
                        <svg viewBox="0 0 90 60" width="42" height="28" className="rounded-[4px] border border-gold-border" aria-hidden="true">
                          <rect width="90" height="60" rx="6" fill="#da251d" />
                          <polygon fill="#ffde00" points="45,12 49.4,25.5 63.6,25.5 52.1,33.9 56.5,47.4 45,39.1 33.5,47.4 37.9,33.9 26.4,25.5 40.6,25.5" />
                        </svg>
                      )}
                    </dd>
                  </div>
                  <div><dt>Tên gia phả</dt><dd>{storedUser?.family_name || 'Chưa cập nhật'}</dd></div>
                  <div><dt>Dòng họ</dt><dd>{storedUser?.family_lineage_name || 'Chưa cập nhật'}</dd></div>
                  <div><dt>Quê quán</dt><dd>{storedUser?.family_hometown || 'Chưa cập nhật'}</dd></div>
                  <div><dt>Gói dịch vụ</dt><dd>{storedUser?.plan_code ? PLAN_LABELS[storedUser.plan_code] : storedUser?.plan ? PLAN_LABELS[storedUser.plan] : 'Chưa xác định'}</dd></div>
                  <div><dt>Giới hạn thành viên</dt><dd>{storedUser?.member_limit ? `${storedUser.member_limit} tài khoản` : 'Không giới hạn'}</dd></div>
                  <div><dt>Vai trò hiện tại</dt><dd>{storedUser?.role === 'Admin' ? 'Quản trị gia đình' : 'Thành viên gia đình'}</dd></div>
                </dl>
                <div className="home-modal__actions">
                  <button type="button" className="is-secondary" autoFocus onClick={() => setActiveModal(null)}>Đóng</button>
                  {storedUser?.role !== 'Admin' && (
                    <button
                      type="button"
                      onClick={() => {
                        setActiveModal(null)
                        onNavigate('services')
                      }}
                    >
                      Xem bảng giá dịch vụ
                    </button>
                  )}
                </div>
              </>
            )}
          </div>
        </div>
      )}
    </>
  )
}
