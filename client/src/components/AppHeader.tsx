import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import bellIcon from '../assets/images/home/icons/bell.svg'
import avatarIcon from '../assets/images/home/icons/avatar-default.svg'
import chevronDownIcon from '../assets/images/home/icons/chevron-down.svg'
import { countdownLabel, formatFullDate, getUpcomingOccasions } from '../data/calendar'
import type { AuthUser } from '../lib/api'
import type { AppSection, MemorialEvent, Navigate } from '../types/app'

function HomeBrand() {
  return (
    <div className="home-brand" aria-label="Hương Hỏa — Gìn giữ nếp nhà Việt">
      <span className="home-brand__name">Hương Hỏa</span>
      <span className="home-brand__rule" />
      <span className="home-brand__tagline">GÌN GIỮ<br />NẾP NHÀ VIỆT</span>
    </div>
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
  payg: 'Pay as you go (không giới hạn tài khoản)',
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
  const [activeModal, setActiveModal] = useState<'profile' | 'family' | null>(null)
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

  const readSet = useMemo(() => new Set(readIds), [readIds])
  const unreadCount = notifications.filter((item) => !readSet.has(item.id)).length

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

  return (
    <>
      <header className={`home-header${storedUser?.role === 'Admin' ? ' home-header--admin' : ''}`}>
        <HomeBrand />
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
            <>
              <button
                className={active === 'accounts' ? 'is-active' : ''}
                aria-current={active === 'accounts' ? 'page' : undefined}
                type="button"
                onClick={() => onNavigate('accounts')}
              >
                Quản trị tài khoản
              </button>
              <button
                className={active === 'billing' ? 'is-active' : ''}
                aria-current={active === 'billing' ? 'page' : undefined}
                type="button"
                onClick={() => onNavigate('billing')}
              >
                Gói & Nâng cấp
              </button>
            </>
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
                    onClick={() => setReadIds(notifications.map((item) => item.id))}
                  >
                    Đọc tất cả
                  </button>
                )}
              </div>
              <div className="home-notif__list">
                {notifications.length === 0 ? (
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
              <span className="home-account__avatar"><img src={avatarIcon} alt="" /></span>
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
                <span>{storedUser?.role === 'Admin' ? 'Admin · Quản lý gia đình' : 'Member · Chỉ xem'}</span>
              </div>
              <button type="button" role="menuitem" onClick={() => { closeAllMenus(); onNavigate('pickFamily') }}>Đổi gia phả</button>
              <button type="button" role="menuitem" onClick={() => { closeAllMenus(); setActiveModal('profile') }}>Hồ sơ tài khoản</button>
              <button type="button" role="menuitem" onClick={() => { closeAllMenus(); setActiveModal('family') }}>Cài đặt gia đình</button>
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
        <div
          className="home-modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-labelledby="header-modal-title"
          onMouseDown={(event) => event.target === event.currentTarget && setActiveModal(null)}
        >
          <div className="home-modal">
            <p className="home-modal__eyebrow">TÀI KHOẢN CÁ NHÂN</p>
            <h2 id="header-modal-title">Hồ sơ tài khoản</h2>
            <dl className="home-modal__details">
              <div><dt>Họ và tên</dt><dd>{storedUser?.full_name?.trim() || 'Chưa cập nhật'}</dd></div>
              <div><dt>Email</dt><dd>{storedUser?.email || 'Chưa cập nhật'}</dd></div>
              <div><dt>Gia phả đang mở</dt><dd>{storedUser?.family_name || 'Chưa chọn gia phả'}</dd></div>
              <div><dt>Vai trò</dt><dd>{storedUser?.role === 'Admin' ? 'Admin · Quản lý gia đình' : 'Member · Chỉ xem'}</dd></div>
            </dl>
            <div className="home-modal__actions">
              <button type="button" className="is-secondary" autoFocus onClick={() => setActiveModal(null)}>Đóng</button>
              <button
                type="button"
                onClick={() => {
                  setActiveModal(null)
                  onNavigate('changePassword')
                }}
              >
                Đổi mật khẩu
              </button>
            </div>
          </div>
        </div>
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
            <p className="home-modal__eyebrow">THÔNG TIN GIA PHẢ</p>
            <h2 id="header-modal-title">Cài đặt gia đình</h2>
            <dl className="home-modal__details">
              <div><dt>Tên gia phả</dt><dd>{storedUser?.family_name || 'Chưa cập nhật'}</dd></div>
              <div><dt>Gói dịch vụ</dt><dd>{storedUser?.plan_code ? PLAN_LABELS[storedUser.plan_code] : storedUser?.plan ? PLAN_LABELS[storedUser.plan] : 'Chưa xác định'}</dd></div>
              <div><dt>Giới hạn thành viên</dt><dd>{storedUser?.member_limit ? `${storedUser.member_limit} tài khoản` : 'Không giới hạn'}</dd></div>
              <div><dt>Quyền hiện tại</dt><dd>{storedUser?.role === 'Admin' ? 'Admin · Quản lý gia đình' : 'Member · Chỉ xem'}</dd></div>
            </dl>
            <div className="home-modal__actions">
              <button type="button" className="is-secondary" autoFocus onClick={() => setActiveModal(null)}>Đóng</button>
              <button
                type="button"
                className="is-secondary"
                onClick={() => {
                  setActiveModal(null)
                  onNavigate('pickFamily')
                }}
              >
                Đổi gia phả
              </button>
              {storedUser?.role === 'Admin' && (
                <button
                  type="button"
                  onClick={() => {
                    setActiveModal(null)
                    onNavigate('accounts')
                  }}
                >
                  Quản trị tài khoản
                </button>
              )}
              <button
                type="button"
                className={storedUser?.role === 'Admin' ? 'is-secondary' : ''}
                onClick={() => {
                  setActiveModal(null)
                  onNavigate(storedUser?.role === 'Admin' ? 'billing' : 'services')
                }}
              >
                {storedUser?.role === 'Admin' ? 'Nâng cấp gói dịch vụ' : 'Xem gói dịch vụ'}
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  )
}
