import { useEffect, useRef, useState } from 'react'
import avatarDefaultIcon from '../assets/images/home/icons/avatar-default.svg'
import chevronDownIcon from '../assets/images/home/icons/chevron-down.svg'
import closeIcon from '../assets/images/landing/icons/close.svg'
import menuIcon from '../assets/images/landing/icons/menu.svg'
import type { V2User } from '../lib/v2Api'
import ProfileModal from './ProfileModal'

export interface PublicHeaderUser {
  id?: string
  full_name?: string | null
  email?: string | null
  phone?: string | null
  avatar_path?: string | null
}

export interface PublicHeaderProps {
  active?: 'landing' | 'services' | 'families'
  user?: PublicHeaderUser | null
  onTop: () => void
  onSelectSlide: (index: number) => void
  onServices: () => void
  onFamilies?: () => void
  onLogin: () => void
  onSignup: () => void
  onLogout?: () => void
  onChangePassword?: () => void
  onProfileUpdated?: (user: V2User) => void
}

export default function PublicHeader({
  active = 'landing',
  user,
  onTop,
  onSelectSlide,
  onServices,
  onFamilies,
  onLogin,
  onSignup,
  onLogout,
  onChangePassword,
  onProfileUpdated,
}: PublicHeaderProps) {
  const [menuOpen, setMenuOpen] = useState(false)
  const [profileMenuOpen, setProfileMenuOpen] = useState(false)
  const [profileModalOpen, setProfileModalOpen] = useState(false)
  const dropdownRef = useRef<HTMLDivElement>(null)
  const userName = user?.full_name?.trim() || user?.email?.split('@')[0] || ''

  useEffect(() => {
    if (!profileMenuOpen) return undefined
    const onOutside = (e: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target as Node)) {
        setProfileMenuOpen(false)
      }
    }
    const onEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setProfileMenuOpen(false)
    }
    document.addEventListener('mousedown', onOutside)
    document.addEventListener('keydown', onEsc)
    return () => {
      document.removeEventListener('mousedown', onOutside)
      document.removeEventListener('keydown', onEsc)
    }
  }, [profileMenuOpen])

  const handleSlide = (index: number) => {
    setMenuOpen(false)
    onSelectSlide(index)
  }

  return (
    <>
      <header className="header">
        <button
          className="brand"
          type="button"
          aria-label="Hương Hỏa — Về đầu trang"
          onClick={() => {
            setMenuOpen(false)
            onTop()
          }}
        >
          <span className="brand__name">Hương Hỏa</span>
          <span className="brand__rule" />
          <span className="brand__tagline">GÌN GIỮ<br />NẾP NHÀ VIỆT</span>
        </button>

        <nav className={menuOpen ? 'nav nav--open' : 'nav'} aria-label="Điều hướng chính">
          <button type="button" onClick={() => handleSlide(0)}>CÂU CHUYỆN</button>
          <button type="button" onClick={() => handleSlide(1)}>GIÁ TRỊ</button>
          <button type="button" onClick={() => handleSlide(2)}>TÍNH NĂNG</button>
          <button
            type="button"
            className={active === 'services' ? 'is-active' : undefined}
            aria-current={active === 'services' ? 'page' : undefined}
            onClick={() => {
              setMenuOpen(false)
              onServices()
            }}
          >
            DỊCH VỤ
          </button>

          <div className="nav__mobile-actions">
            {user ? (
              <>
                <button
                  className="button button--primary"
                  type="button"
                  onClick={() => {
                    setMenuOpen(false)
                    onFamilies?.()
                  }}
                >
                  Gia phả
                </button>
                {onLogout && (
                  <button
                    className="button button--danger-outline"
                    type="button"
                    onClick={() => {
                      setMenuOpen(false)
                      onLogout()
                    }}
                  >
                    Đăng xuất
                  </button>
                )}
              </>
            ) : (
              <>
                <button
                  className="button button--primary"
                  type="button"
                  onClick={() => {
                    setMenuOpen(false)
                    onSignup()
                  }}
                >
                  Đăng kí
                </button>
                <button
                  className="button button--outline"
                  type="button"
                  onClick={() => {
                    setMenuOpen(false)
                    onLogin()
                  }}
                >
                  Đăng nhập
                </button>
              </>
            )}
          </div>
        </nav>

        <div className="header__actions">
          {user ? (
            <>
              <button
                type="button"
                onClick={onFamilies}
                className={`h-10 rounded-[10px] px-4 text-sm font-semibold border transition cursor-pointer ${
                  active === 'families'
                    ? 'bg-green text-cream-warm border-green'
                    : 'bg-transparent text-green border-green hover:bg-green/8'
                }`}
              >
                Gia phả
              </button>

              <div className="relative" ref={dropdownRef}>
                <button
                  type="button"
                  aria-expanded={profileMenuOpen}
                  aria-haspopup="menu"
                  onClick={() => setProfileMenuOpen((v) => !v)}
                  className="flex items-center gap-2 rounded-full border border-gold-border bg-cream-card/90 py-1 pl-1.5 pr-3 hover:border-green transition cursor-pointer"
                >
                  <img
                    src={user.avatar_path || avatarDefaultIcon}
                    alt=""
                    className="h-8 w-8 rounded-full object-cover border border-gold-border/60 bg-cream-surface"
                  />
                  <span className="max-w-[140px] truncate text-sm font-semibold text-green-forest">
                    {userName}
                  </span>
                  <img src={chevronDownIcon} alt="" className="h-3.5 w-3.5 opacity-75" />
                </button>

                {profileMenuOpen && (
                  <div
                    role="menu"
                    className="absolute right-0 mt-2 w-60 rounded-xl border border-gold-border bg-cream-card p-1.5 shadow-xl z-50"
                  >
                    <div className="px-3 py-2 border-b border-[#e8dcc2] mb-1">
                      <p className="m-0 text-sm font-semibold text-green-deep truncate">{user.full_name || userName}</p>
                      {user.email && <p className="m-0 text-xs text-[#5b6650] truncate">{user.email}</p>}
                    </div>
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        setProfileMenuOpen(false)
                        setProfileModalOpen(true)
                      }}
                      className="w-full text-left px-3 py-2 rounded-lg text-sm text-green-deep hover:bg-[#efe6cf] bg-transparent border-0 cursor-pointer"
                    >
                      Hồ sơ tài khoản
                    </button>
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        setProfileMenuOpen(false)
                        onFamilies?.()
                      }}
                      className="w-full text-left px-3 py-2 rounded-lg text-sm text-green-deep hover:bg-[#efe6cf] bg-transparent border-0 cursor-pointer"
                    >
                      Không gian gia phả
                    </button>
                    {onChangePassword && (
                      <button
                        type="button"
                        role="menuitem"
                        onClick={() => {
                          setProfileMenuOpen(false)
                          onChangePassword()
                        }}
                        className="w-full text-left px-3 py-2 rounded-lg text-sm text-green-deep hover:bg-[#efe6cf] bg-transparent border-0 cursor-pointer"
                      >
                        Đổi mật khẩu
                      </button>
                    )}
                    {onLogout && (
                      <>
                        <hr className="my-1 border-[#e8dcc2]" />
                        <button
                          type="button"
                          role="menuitem"
                          onClick={() => {
                            setProfileMenuOpen(false)
                            onLogout()
                          }}
                          className="w-full text-left px-3 py-2 rounded-lg text-sm font-medium text-crimson hover:bg-[#fbe9e5] bg-transparent border-0 cursor-pointer"
                        >
                          Đăng xuất
                        </button>
                      </>
                    )}
                  </div>
                )}
              </div>
            </>
          ) : (
            <>
              <button className="button button--primary" type="button" onClick={onSignup}>Đăng kí</button>
              <button className="button button--outline" type="button" onClick={onLogin}>Đăng nhập</button>
            </>
          )}
          <button
            className="icon-button header__menu"
            type="button"
            aria-expanded={menuOpen}
            aria-label={menuOpen ? 'Đóng menu' : 'Mở menu'}
            onClick={() => setMenuOpen(!menuOpen)}
          >
            <img src={menuOpen ? closeIcon : menuIcon} alt="" />
          </button>
        </div>
      </header>

      {profileModalOpen && user && (
        <ProfileModal
          user={{
            id: user.id ?? '',
            email: user.email ?? null,
            full_name: user.full_name ?? null,
            phone: user.phone ?? null,
            avatar_path: user.avatar_path ?? null,
          }}
          onClose={() => setProfileModalOpen(false)}
          onSaved={(updated) => {
            setProfileModalOpen(false)
            onProfileUpdated?.(updated)
          }}
          onChangePassword={() => {
            setProfileModalOpen(false)
            onChangePassword?.()
          }}
        />
      )}
    </>
  )
}
