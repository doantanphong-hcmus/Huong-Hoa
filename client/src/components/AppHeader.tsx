import { useCallback, useEffect, useRef, useState } from 'react'
import bellIcon from '../assets/images/home/icons/bell.svg'
import avatarIcon from '../assets/images/home/icons/avatar-default.svg'
import chevronDownIcon from '../assets/images/home/icons/chevron-down.svg'
import type { AuthUser } from '../lib/api'
import type { AppSection, Navigate } from '../types/app'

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

interface AppHeaderProps {
  user: AuthUser
  active: AppSection
  onNavigate: Navigate
  onLogout: () => void
}

interface AppNotification {
  id: string
  title: string
  detail: string
  time: string
  target: AppSection
  unread: boolean
}

const INITIAL_NOTIFICATIONS: AppNotification[] = [
  {
    id: 'notif-1',
    title: 'Sắp tới ngày giỗ Ông Hai (Đoàn Văn Hải)',
    detail: '10/11 âm lịch · Chuẩn bị mâm cúng và nhắc bà con tham dự.',
    time: 'Hôm nay',
    target: 'calendar',
    unread: true,
  },
  {
    id: 'notif-2',
    title: 'Còn công việc chuẩn bị lễ cần hoàn tất',
    detail: 'Kiểm tra danh sách đặt bánh tét, hoa huệ và xác nhận khách mời.',
    time: '2 giờ trước',
    target: 'preparation',
    unread: true,
  },
  {
    id: 'notif-3',
    title: 'Ký ức mới trong sổ gia đình',
    detail: 'Đoàn Tấn Phong vừa chia sẻ "Cuốn sổ tay gia phả viết tay của Ông Hai".',
    time: 'Hôm qua',
    target: 'memories',
    unread: true,
  },
  {
    id: 'notif-4',
    title: 'Gia phả đã cập nhật đủ 5 thế hệ',
    detail: 'Xem lại sơ đồ phả hệ và bài vị số các cụ đời 1–2.',
    time: '3 ngày trước',
    target: 'family',
    unread: false,
  },
]

export default function AppHeader({ user, active, onNavigate, onLogout }: AppHeaderProps) {
  const [menuOpen, setMenuOpen] = useState(false)
  const [notifOpen, setNotifOpen] = useState(false)
  const [menuPinned, setMenuPinned] = useState(false)
  const [notifPinned, setNotifPinned] = useState(false)
  const [notifications, setNotifications] = useState<AppNotification[]>(INITIAL_NOTIFICATIONS)
  const accountRef = useRef<HTMLDivElement>(null)
  const notifCloseTimer = useRef(0)
  const menuCloseTimer = useRef(0)
  const storedUser = user
  const displayName = storedUser?.full_name?.trim() || storedUser?.email || 'Tấn Phong'
  const unreadCount = notifications.filter((item) => item.unread).length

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
    if (!menuOpen && !notifOpen) return undefined
    const handleOutsideClick = (event: MouseEvent) => {
      if (accountRef.current && !accountRef.current.contains(event.target as Node)) {
        closeAllMenus()
      }
    }
    const handleEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        closeAllMenus()
      }
    }
    document.addEventListener('mousedown', handleOutsideClick)
    document.addEventListener('keydown', handleEscape)
    return () => {
      document.removeEventListener('mousedown', handleOutsideClick)
      document.removeEventListener('keydown', handleEscape)
    }
  }, [menuOpen, notifOpen, closeAllMenus])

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

  return (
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
                  onClick={() => setNotifications((prev) => prev.map((item) => ({ ...item, unread: false })))}
                >
                  Đọc tất cả
                </button>
              )}
            </div>
            <div className="home-notif__list">
              {notifications.map((item) => (
                <button
                  type="button"
                  key={item.id}
                  className={`home-notif__item${item.unread ? ' is-unread' : ''}`}
                  onClick={() => {
                    setNotifications((prev) => prev.map((n) => n.id === item.id ? { ...n, unread: false } : n))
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
              ))}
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
            <button type="button" role="menuitem" onClick={closeAllMenus}>Hồ sơ tài khoản</button>
            <button type="button" role="menuitem" onClick={closeAllMenus}>Cài đặt gia đình</button>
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
  )
}
