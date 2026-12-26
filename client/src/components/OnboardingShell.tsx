import type { ReactNode } from 'react'
import PublicHeader, { type PublicHeaderProps } from './PublicHeader'

interface OnboardingShellProps {
  actions?: ReactNode
  children: ReactNode
  wide?: boolean
  header?: PublicHeaderProps
  footer?: ReactNode
}

/** Khung chung cho các trang ngoài không gian gia phả (Dịch vụ, Không gian gia phả, Tạo gia phả, Thanh toán). */
export default function OnboardingShell({ actions, children, wide = false, header, footer }: OnboardingShellProps) {
  return (
    <div className="onb">
      {header ? (
        <PublicHeader {...header} />
      ) : (
        <header className="header">
          <div className="brand" aria-label="Hương Hỏa — Gìn giữ nếp nhà Việt" style={{ cursor: 'default' }}>
            <span className="brand__name">Hương Hỏa</span>
            <span className="brand__rule" />
            <span className="brand__tagline">GÌN GIỮ<br />NẾP NHÀ VIỆT</span>
          </div>
          <div />
          <div className="header__actions">{actions}</div>
        </header>
      )}
      <main className={wide ? 'onb__main onb__main--wide' : 'onb__main'}>{children}</main>
      {footer}
    </div>
  )
}
