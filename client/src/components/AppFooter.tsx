import type { AppView } from '../types/app'

export interface AppFooterProps {
  /** Điều hướng nội bộ trong ứng dụng (tùy chọn). */
  onNavigate?: (view: AppView) => void
  /** Chế độ hiển thị: `workspace` (sau khi chọn gia phả) hoặc `public` (trang /services, chọn gia phả). */
  mode?: 'workspace' | 'public'
  /** Hiển thị nút về đầu trang nếu không có onNavigate. */
  onHome?: () => void
  onServices?: () => void
}

export default function AppFooter({
  onNavigate,
  mode = 'workspace',
  onHome,
  onServices,
}: AppFooterProps) {
  const go = (view: AppView) => {
    if (onNavigate) {
      onNavigate(view)
      window.scrollTo({ top: 0, behavior: 'smooth' })
      return
    }
    if (view === 'landing' && onHome) {
      onHome()
      return
    }
    if (view === 'services' && onServices) {
      onServices()
    }
  }

  return (
    <footer
      className="app-footer print:hidden w-full border-t border-[#c9a66d]/70 bg-[#f7f0df] text-[#344527]"
      aria-label="Chân trang Hương Hỏa"
    >
      <div className="mx-auto flex max-w-[1440px] flex-col gap-5 px-5 py-6 sm:px-8 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-col gap-1 sm:flex-row sm:items-center sm:gap-3">
          <button
            type="button"
            onClick={() => go(mode === 'workspace' ? 'home' : 'landing')}
            className="w-fit cursor-pointer border-0 bg-transparent p-0 text-left font-serif text-xl font-medium tracking-tight text-[#344527] transition hover:text-[#24331b]"
          >
            Hương Hỏa
          </button>
          <span className="hidden h-4 w-px bg-[#c9a66d] sm:inline-block" aria-hidden="true" />
          <span className="text-[11px] font-medium uppercase tracking-[0.22em] text-[#6c562e]">
            Gìn giữ nếp nhà Việt
          </span>
        </div>

        <nav className="flex flex-wrap items-center gap-x-5 gap-y-2 text-[13px] font-medium" aria-label="Liên kết nhanh">
          {mode === 'workspace' ? (
            <>
              <button type="button" onClick={() => go('family')} className="cursor-pointer border-0 bg-transparent p-0 text-[#344527]/90 transition hover:text-[#24331b] hover:underline">
                Gia phả
              </button>
              <button type="button" onClick={() => go('calendar')} className="cursor-pointer border-0 bg-transparent p-0 text-[#344527]/90 transition hover:text-[#24331b] hover:underline">
                Lịch giỗ
              </button>
              <button type="button" onClick={() => go('preparation')} className="cursor-pointer border-0 bg-transparent p-0 text-[#344527]/90 transition hover:text-[#24331b] hover:underline">
                Chuẩn bị lễ
              </button>
              <button type="button" onClick={() => go('memories')} className="cursor-pointer border-0 bg-transparent p-0 text-[#344527]/90 transition hover:text-[#24331b] hover:underline">
                Ký ức
              </button>
              <button type="button" onClick={() => go('billing')} className="cursor-pointer border-0 bg-transparent p-0 text-[#344527]/90 transition hover:text-[#24331b] hover:underline">
                Gói cước
              </button>
            </>
          ) : (
            <>
              <button type="button" onClick={() => go('landing')} className="cursor-pointer border-0 bg-transparent p-0 text-[#344527]/90 transition hover:text-[#24331b] hover:underline">
                Trang chủ
              </button>
              <button type="button" onClick={() => go('services')} className="cursor-pointer border-0 bg-transparent p-0 text-[#344527]/90 transition hover:text-[#24331b] hover:underline">
                Gói cước
              </button>
              <button type="button" onClick={() => go('pickFamily')} className="cursor-pointer border-0 bg-transparent p-0 text-[#344527]/90 transition hover:text-[#24331b] hover:underline">
                Không gian gia phả
              </button>
            </>
          )}
          <a href="mailto:lienhe@huonghoa.vn" className="text-[#344527]/90 no-underline transition hover:text-[#24331b] hover:underline">
            Hỗ trợ
          </a>
          <button
            type="button"
            onClick={() => go('services')}
            className="cursor-pointer border-0 bg-transparent p-0 text-[#344527]/90 transition hover:text-[#24331b] hover:underline"
          >
            Chính sách
          </button>
        </nav>

        <p className="m-0 text-xs text-[#6c562e]">
          © 2026 Hương Hỏa. Mọi quyền được bảo lưu.
        </p>
      </div>
    </footer>
  )
}
