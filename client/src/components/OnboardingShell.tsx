import type { ReactNode } from 'react'

/** Khung chung cho các trang ngoài ứng dụng chính: dịch vụ, mua gói, đổi mật khẩu, chọn gia phả. */
export default function OnboardingShell({ actions, children, wide = false }: { actions?: ReactNode; children: ReactNode; wide?: boolean }) {
  return (
    <div className="onb">
      <header className="onb__bar">
        <div className="onb__brand" aria-label="Hương Hỏa — Gìn giữ nếp nhà Việt">
          <span className="onb__name">Hương Hỏa</span>
          <span className="onb__tagline">GÌN GIỮ NẾP NHÀ VIỆT</span>
        </div>
        <div className="onb__actions">{actions}</div>
      </header>
      <main className={wide ? 'onb__main onb__main--wide' : 'onb__main'}>{children}</main>
    </div>
  )
}
