import { useCallback, useEffect } from 'react'
import type { ReactNode } from 'react'
import PublicHeader, { type LandingSectionId, type PublicHeaderUser } from '../../components/PublicHeader'
import type { V2User } from '../../lib/v2Api'
import heroImage from '../../assets/images/landing/hero-incense-book.webp'
import memorialCalendarImage from '../../assets/images/landing/story-memorial-calendar.webp'
import familyGatheringImage from '../../assets/images/landing/story-family-gathering.webp'
import familyLegacyImage from '../../assets/images/landing/story-family-legacy.webp'
import footerIllustration from '../../assets/images/landing/footer-village.webp'
import mailIcon from '../../assets/images/landing/icons/mail.svg'
import mapPinIcon from '../../assets/images/landing/icons/map-pin.svg'
import phoneIcon from '../../assets/images/landing/icons/phone.svg'

interface LandingActions {
  user?: PublicHeaderUser | null
  initialSection?: LandingSectionId
  onSectionHandled?: () => void
  onLogin: () => void
  onServices: () => void
  onBuy: () => void
  onFamilies?: () => void
  onLogout?: () => void
  onChangePassword?: () => void
  onProfileUpdated?: (user: V2User) => void
}

const v2Features = [
  {
    eyebrow: 'Lịch giỗ chuẩn xác',
    title: 'Âm – dương tự động & xuất .ics',
    description: 'Quy đổi ngày giỗ âm lịch sang dương lịch từng năm (kể cả tháng nhuận), tải file .ics vào Google / Apple Calendar và nhắc lịch qua email.',
  },
  {
    eyebrow: 'Điều phối trọn vẹn',
    title: 'Chuẩn bị lễ 2 tầng & mâm cỗ',
    description: 'Tách rõ lễ Tiên thường và Chính giỗ, phân công nhiều người phụ trách từng việc và tự động gợi ý số mâm theo lượng khách xác nhận.',
  },
  {
    eyebrow: 'Gắn kết con cháu',
    title: 'Thiệp mời RSVP qua Zalo',
    description: 'Gửi link mời riêng /rsvp/:token để người thân ở xa xem lịch trình, báo tham dự và gửi lời nhắn mà không cần đăng nhập.',
  },
  {
    eyebrow: 'Quản trị linh hoạt',
    title: 'Đa gia phả & phân quyền 5 vai trò',
    description: 'Một tài khoản tham gia nhiều họ nội – ngoại, phân quyền rõ ràng cho Trưởng tộc, Quản trị viên, Thủ quỹ, Biên tập và Thành viên.',
  },
]

const storyChapters = [
  {
    id: 'story-roots',
    eyebrow: '01 — Gìn giữ',
    title: 'Ngày giỗ chẳng phai.',
    description: 'Lưu giữ thông tin tổ tiên, ngày kỵ âm lịch và những dịp tưởng nhớ quan trọng trong một không gian trang nghiêm, rõ ràng — để dù ở đâu, con cháu vẫn luôn nhớ về cội nguồn.',
    image: memorialCalendarImage,
    alt: 'Lịch giỗ âm dương và sổ gia phả trên bàn thờ Việt',
    highlights: ['Tự động đổi âm – dương hàng năm', 'Bản in cây gia phả & danh sách ngày giỗ A4'],
    cta: 'Khởi tạo lịch giỗ',
    target: 'buy' as const,
  },
  {
    id: 'story-gather',
    eyebrow: '02 — Sum vầy',
    title: 'Một ngày giỗ, muôn tấm lòng.',
    description: 'Không còn cảnh nhắc việc rời rạc qua tin nhắn. Cả nhà cùng xem danh sách việc cần lo, chia người phụ trách, chuẩn bị mâm cơm và xác nhận tham dự qua thiệp mời Zalo.',
    image: familyGatheringImage,
    alt: 'Gia đình Việt quây quần chuẩn bị ngày giỗ',
    highlights: ['Phân công lễ Tiên thường & Chính giỗ', 'Chốt số mâm cỗ theo RSVP thực tế'],
    cta: 'Xem cách bắt đầu',
    target: 'how-it-works' as const,
  },
  {
    id: 'story-legacy',
    eyebrow: '03 — Tiếp nối',
    title: 'Để tình thân nối dài.',
    description: 'Mỗi mùa giỗ đi qua đều để lại ảnh, câu chuyện và kinh nghiệm chuẩn bị quý báu. Tất cả được lưu giữ theo từng sự kiện để thế hệ sau dễ dàng tra cứu và tự hào về dòng họ.',
    image: familyLegacyImage,
    alt: 'Nhiều thế hệ trong gia đình Việt cùng nhau lưu giữ ký ức',
    highlights: ['Album ký ức gắn với từng dịp giỗ', 'Đa gia phả nội – ngoại trong một tài khoản'],
    cta: 'So sánh gói dịch vụ',
    target: 'services' as const,
  },
]

const v2Steps = [
  {
    step: '01',
    title: 'Tạo gia phả & hồ sơ tổ tiên',
    description: 'Khởi tạo không gian dòng họ miễn phí, nhập phả hệ nhiều đời và ngày kỵ âm lịch chỉ trong vài phút.',
  },
  {
    step: '02',
    title: 'Lên lịch giỗ & phân công việc',
    description: 'Mời người thân bằng mã mời chữ ngắn gọn, chia việc chuẩn bị lễ 2 tầng và theo dõi tiến độ trực quan.',
  },
  {
    step: '03',
    title: 'Gửi thiệp RSVP & lưu ký ức',
    description: 'Gửi link RSVP qua Zalo, chốt số mâm tiệc và lưu lại ảnh, câu chuyện sau mỗi mùa giỗ cho thế hệ sau.',
  },
]

const v2PlanSummary = [
  {
    name: 'Gói Gia Đình',
    price: 'Miễn phí mãi mãi',
    note: 'Dành cho hộ gia đình nhỏ bắt đầu lưu gia phả và lịch giỗ âm – dương.',
    bullets: [
      'Lịch giỗ âm – dương tự động & xuất .ics',
      'Hồ sơ tổ tiên & in bảng ngày giỗ A4',
      'Phù hợp gia đình bắt đầu số hóa',
    ],
    cta: 'Bắt đầu miễn phí',
    action: 'buy' as const,
    highlight: false,
  },
  {
    name: 'Gói Gia Tộc',
    price: 'Theo năm',
    note: 'Đầy đủ công cụ điều phối mùa giỗ, phân công và minh bạch quỹ giỗ.',
    bullets: [
      'Chuẩn bị lễ 2 tầng & ước lượng mâm cỗ',
      'Thiệp mời RSVP qua Zalo không cần đăng nhập',
      'Sổ thu – chi hùn giỗ rõ ràng cho cả nhà',
    ],
    cta: 'Xem chi tiết gói',
    action: 'services' as const,
    highlight: true,
  },
  {
    name: 'Gói Nhà Thờ Tổ',
    price: 'Theo năm / trọn đời',
    note: 'Mở rộng cho đại gia tộc, nhiều chi họ và lưu giữ lâu dài nhiều thế hệ.',
    bullets: [
      'Mở rộng tối đa 100 tài khoản thành viên',
      'Phân quyền Thủ quỹ & nhật ký kiểm toán',
      'Hỗ trợ đóng góp một lần, dùng trọn đời',
    ],
    cta: 'Xem chi tiết gói',
    action: 'services' as const,
    highlight: false,
  },
]

const v2Faqs = [
  {
    q: 'Gia đình nhỏ có dùng miễn phí lâu dài được không?',
    a: 'Có. Gói Gia Đình miễn phí mãi mãi cho lịch giỗ âm – dương và hồ sơ gia phả cơ bản; bạn chỉ nâng cấp khi cần mở rộng số tài khoản hoặc tính năng điều phối nâng cao.',
  },
  {
    q: 'Người lớn tuổi không rành công nghệ có xác nhận dự giỗ được không?',
    a: 'Có. Bạn chỉ cần gửi link thiệp mời RSVP qua Zalo, người thân bấm mở là có thể xem ngày giờ, địa điểm và báo tham dự mà không cần tạo tài khoản.',
  },
  {
    q: 'Một tài khoản có thể quản lý cả bên nội và bên ngoại không?',
    a: 'Có. Kiến trúc đa gia phả cho phép một tài khoản tham gia hoặc sở hữu nhiều không gian gia phả độc lập và chuyển đổi nhanh bất cứ lúc nào.',
  },
  {
    q: 'Có thể in gia phả hoặc danh sách ngày giỗ ra giấy A4 không?',
    a: 'Có. Hương Hỏa hỗ trợ xem trước và in cây gia phả khổ ngang A4 cùng bảng tổng hợp ngày giỗ khổ dọc A4 sạch đẹp.',
  },
]

function FooterColumn({ title, children }: { title: string; children: ReactNode }) {
  return <div className="footer__column"><h2>{title}</h2>{children}</div>
}

export default function LandingPage({
  user,
  initialSection,
  onSectionHandled,
  onLogin,
  onServices,
  onBuy,
  onFamilies,
  onLogout,
  onChangePassword,
  onProfileUpdated,
}: LandingActions) {
  const isSignedIn = Boolean(user)
  const primaryAction = isSignedIn ? (onFamilies ?? onBuy) : onBuy

  const scrollToSection = useCallback((section: LandingSectionId) => {
    if (section === 'top') {
      window.scrollTo({ top: 0, behavior: 'smooth' })
      return
    }
    const target = document.getElementById(section)
    if (!target) return
    const headerHeight = document.querySelector<HTMLElement>('.header')?.offsetHeight ?? 84
    const top = Math.max(0, target.getBoundingClientRect().top + window.scrollY - headerHeight - 8)
    window.scrollTo({ top, behavior: 'smooth' })
  }, [])

  useEffect(() => {
    document.documentElement.classList.add('landing-is-open')
    return () => {
      document.documentElement.classList.remove('landing-is-open')
    }
  }, [])

  useEffect(() => {
    if (!initialSection) return
    const frame = requestAnimationFrame(() => {
      scrollToSection(initialSection)
      onSectionHandled?.()
    })
    return () => cancelAnimationFrame(frame)
  }, [initialSection, scrollToSection, onSectionHandled])

  return (
    <div className="landing-page">
      <PublicHeader
        active="landing"
        user={user}
        onTop={() => scrollToSection('top')}
        onSelectSlide={() => scrollToSection('features')}
        onSelectSection={scrollToSection}
        onServices={onServices}
        onFamilies={onFamilies}
        onLogin={onLogin}
        onSignup={onBuy}
        onLogout={onLogout}
        onChangePassword={onChangePassword}
        onProfileUpdated={onProfileUpdated}
      />

      <main className="bg-[#fbf5e7] text-[#344527]">
        {/* Hero */}
        <section className="mx-auto max-w-[1440px] px-4 pt-5 pb-8 sm:px-6 lg:px-10 lg:pt-7 lg:pb-12" aria-label="Giới thiệu Hương Hỏa">
          <div className="relative overflow-hidden rounded-[22px] bg-[#24331b] shadow-[0_18px_48px_rgba(36,51,27,0.16)] min-h-[470px] sm:min-h-[520px] lg:min-h-[calc(100svh-142px)] lg:max-h-[680px]">
            <img
              src={heroImage}
              alt="Sổ gia phả và lư hương trong căn nhà Việt"
              className="absolute inset-0 h-full w-full object-cover"
            />
            <div
              className="absolute inset-0"
              style={{
                background:
                  'linear-gradient(90deg, rgba(16, 25, 12, 0.78) 0%, rgba(16, 25, 12, 0.58) 44%, rgba(16, 25, 12, 0.16) 82%, rgba(16, 25, 12, 0.08) 100%)',
              }}
            />

            <div className="relative z-10 flex h-full min-h-[470px] sm:min-h-[520px] lg:min-h-[calc(100svh-142px)] lg:max-h-[680px] flex-col justify-center px-6 py-12 sm:px-12 lg:max-w-[640px] lg:px-16">
              <p className="mb-4 flex items-center gap-3 text-xs font-medium uppercase tracking-[0.34em] text-[#f0e3bf]">
                <span className="h-px w-8 bg-[#d8c78f]" aria-hidden="true" />
                Hương Hỏa
              </p>
              <h1 className="m-0 font-serif text-[clamp(2.25rem,4.6vw,4.25rem)] font-normal italic leading-[1.08] tracking-tight text-[#fff9e9]">
                Gìn giữ nếp nhà,<br />kết nối tình thân.
              </h1>
              <div className="my-4 flex items-center gap-3 text-lg text-[#d8c78f]" aria-hidden="true">
                <span className="h-px w-12 bg-[#d8c78f]/80" />
                <span>✤</span>
                <span className="h-px w-12 bg-[#d8c78f]/80" />
              </div>
              <p className="m-0 max-w-[46ch] font-serif text-base italic leading-relaxed text-[#f7f0df]/95 sm:text-lg">
                Không gian số trang nghiêm để lưu giữ gia phả, quy đổi lịch giỗ âm – dương và cùng nhau chuẩn bị những mùa giỗ trọn vẹn.
              </p>

              <div className="mt-7 flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  onClick={primaryAction}
                  className="lp-btn lp-btn--hero-light h-12 px-6 text-[15px]"
                >
                  {isSignedIn ? 'Vào không gian gia phả' : 'Bắt đầu miễn phí'}
                  <span aria-hidden="true">→</span>
                </button>
                <button
                  type="button"
                  onClick={onServices}
                  className="lp-btn lp-btn--hero-ghost h-12 px-5 text-[15px]"
                >
                  Xem bảng giá
                </button>
              </div>
            </div>

            <button
              type="button"
              onClick={() => scrollToSection('features')}
              className="lp-scroll-cue absolute right-6 bottom-5 z-10 hidden items-center gap-2 text-xs font-medium tracking-[0.12em] uppercase transition hover:translate-y-0.5 sm:inline-flex"
            >
              Khám phá tính năng <span aria-hidden="true">↓</span>
            </button>
          </div>
        </section>

        {/* Tính năng nổi bật */}
        <section id="features" className="mx-auto max-w-[1440px] scroll-mt-24 px-5 py-14 sm:px-8 lg:px-14 lg:py-16" aria-labelledby="v2-features-heading">
          <div className="mb-9 max-w-2xl">
            <p className="mb-2 text-xs font-semibold uppercase tracking-[0.26em] text-[#6c562e]">Tính năng nổi bật</p>
            <h2 id="v2-features-heading" className="m-0 font-serif text-3xl font-medium italic tracking-tight text-[#24331b] sm:text-4xl">
              Tất cả cho một mùa giỗ chỉn chu, nhẹ nhàng.
            </h2>
          </div>
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
            {v2Features.map((item) => (
              <article
                key={item.title}
                className="flex flex-col rounded-2xl border border-[#c8b994]/80 bg-[#fffaf0] p-6 shadow-sm transition hover:-translate-y-0.5 hover:border-[#a8894e]"
              >
                <span className="mb-3 text-[11px] font-semibold uppercase tracking-[0.2em] text-[#a8894e]">{item.eyebrow}</span>
                <h3 className="mt-0 mb-2.5 font-serif text-xl font-medium text-[#24331b]">{item.title}</h3>
                <p className="m-0 text-sm leading-relaxed text-[#344527]/85">{item.description}</p>
              </article>
            ))}
          </div>
        </section>

        {/* Câu chuyện & Giá trị — editorial xen kẽ, cuộn tự nhiên */}
        <section id="story" className="scroll-mt-24 border-y border-[#c9a66d]/45 bg-[#f7f0df]" aria-labelledby="story-heading">
          <div className="mx-auto max-w-[1440px] px-5 py-14 sm:px-8 lg:px-14 lg:py-20">
            <div className="mb-12 max-w-2xl">
              <p className="mb-2 text-xs font-semibold uppercase tracking-[0.26em] text-[#6c562e]">Câu chuyện & giá trị</p>
              <h2 id="story-heading" className="m-0 font-serif text-3xl font-medium italic tracking-tight text-[#24331b] sm:text-4xl">
                Giữ nếp cũ, bằng sự tiện lợi hôm nay.
              </h2>
            </div>

            <div className="flex flex-col gap-14 lg:gap-20">
              {storyChapters.map((chapter, idx) => {
                const reversed = idx % 2 === 1
                const handleChapterAction = () => {
                  if (chapter.target === 'buy') primaryAction()
                  else if (chapter.target === 'services') onServices()
                  else scrollToSection('how-it-works')
                }
                return (
                  <article
                    key={chapter.id}
                    className={`grid items-center gap-8 lg:grid-cols-12 lg:gap-12 ${reversed ? 'lg:[&>*:first-child]:order-2' : ''}`}
                  >
                    <div className="lg:col-span-6">
                      <div className="overflow-hidden rounded-2xl border border-[#c8b994]/70 bg-[#fbf5e7] p-2 shadow-sm">
                        <img
                          src={chapter.image}
                          alt={chapter.alt}
                          className="aspect-[16/11] w-full rounded-xl object-cover"
                        />
                      </div>
                    </div>
                    <div className="lg:col-span-6">
                      <div className="mb-3 flex items-center gap-3 text-xs font-semibold uppercase tracking-[0.24em] text-[#6c562e]">
                        <span>{chapter.eyebrow}</span>
                        <span className="h-px w-12 bg-[#c9a66d]" aria-hidden="true" />
                      </div>
                      <h3 className="mt-0 mb-4 font-serif text-3xl font-normal italic leading-tight text-[#24331b] sm:text-[2.4rem]">
                        {chapter.title}
                      </h3>
                      <p className="m-0 max-w-[52ch] text-[15px] leading-relaxed text-[#344527]/90 sm:text-base">
                        {chapter.description}
                      </p>
                      <ul className="mt-5 mb-6 flex flex-col gap-2 pl-0 list-none text-sm font-medium text-[#344527]">
                        {chapter.highlights.map((h) => (
                          <li key={h} className="flex items-center gap-2.5">
                            <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-[#a8894e]" aria-hidden="true" />
                            <span>{h}</span>
                          </li>
                        ))}
                      </ul>
                      <button
                        type="button"
                        onClick={handleChapterAction}
                        className="lp-btn lp-btn--outline h-11 px-5 text-sm"
                      >
                        {chapter.cta}
                        <span aria-hidden="true">→</span>
                      </button>
                    </div>
                  </article>
                )
              })}
            </div>
          </div>
        </section>

        {/* Quy trình 3 bước */}
        <section id="how-it-works" className="mx-auto max-w-[1440px] scroll-mt-24 px-5 py-14 sm:px-8 lg:px-14 lg:py-18" aria-labelledby="v2-steps-heading">
          <div className="mb-10 max-w-2xl">
            <p className="mb-2 text-xs font-semibold uppercase tracking-[0.26em] text-[#6c562e]">Cách dùng đơn giản</p>
            <h2 id="v2-steps-heading" className="m-0 font-serif text-3xl font-medium italic tracking-tight text-[#24331b] sm:text-4xl">
              Ba bước để cả nhà cùng đồng lòng.
            </h2>
          </div>
          <div className="grid gap-6 md:grid-cols-3">
            {v2Steps.map((s) => (
              <div key={s.step} className="rounded-2xl border border-[#c8b994]/75 bg-[#fffdf7] p-6 shadow-sm">
                <span className="mb-4 inline-flex h-10 w-10 items-center justify-center rounded-full border border-[#c9a66d] bg-[#f7f0df] font-serif text-base font-semibold text-[#344527]">
                  {s.step}
                </span>
                <h3 className="mt-0 mb-2 font-serif text-xl font-medium text-[#24331b]">{s.title}</h3>
                <p className="m-0 text-sm leading-relaxed text-[#344527]/85">{s.description}</p>
              </div>
            ))}
          </div>
        </section>

        {/* Tóm tắt gói dịch vụ */}
        <section id="plans" className="border-t border-[#c9a66d]/45 bg-[#f7f0df]" aria-labelledby="v2-plans-heading">
          <div className="mx-auto max-w-[1440px] px-5 py-14 sm:px-8 lg:px-14 lg:py-18">
            <div className="mb-10 flex flex-col justify-between gap-4 md:flex-row md:items-end">
              <div className="max-w-3xl">
                <p className="mb-2 text-xs font-semibold uppercase tracking-[0.26em] text-[#6c562e]">Gói dịch vụ</p>
                <h2 id="v2-plans-heading" className="m-0 font-serif text-3xl font-medium italic tracking-tight text-[#24331b] text-balance sm:text-4xl">
                  Bắt đầu miễn phí, nâng cấp khi dòng họ lớn dần.
                </h2>
              </div>
              <button
                type="button"
                onClick={onServices}
                className="lp-btn lp-btn--soft h-11 w-fit shrink-0 px-5 text-sm"
              >
                Xem chi tiết bảng giá →
              </button>
            </div>
            <div className="grid items-stretch gap-5 md:grid-cols-3">
              {v2PlanSummary.map((plan) => (
                <article
                  key={plan.name}
                  className={`relative flex flex-col rounded-2xl p-7 transition hover:-translate-y-0.5 ${
                    plan.highlight
                      ? 'border-2 border-[#344b24] bg-[#fffdf7] text-[#24331b] shadow-[0_12px_32px_rgba(36,51,27,0.10)]'
                      : 'border border-[#c8b994]/90 bg-[#fffaf0] text-[#344527] shadow-sm'
                  }`}
                >
                  {plan.highlight && (
                    <span className="absolute -top-3 left-7 rounded-full bg-[#344b24] px-3 py-1 text-[11px] font-semibold tracking-wide text-[#fff9e9]">
                      Phổ biến nhất
                    </span>
                  )}
                  <h3 className="m-0 font-serif text-2xl font-medium text-[#24331b]">{plan.name}</h3>
                  <p className="mt-1.5 mb-3 text-sm font-semibold text-[#a8894e]">{plan.price}</p>
                  <p className="mt-0 mb-5 text-sm leading-relaxed text-[#344527]/85">{plan.note}</p>
                  <ul className="mt-0 mb-7 flex flex-col gap-2.5 border-t border-[#c9a66d]/35 pt-5 pl-0 list-none text-sm text-[#344527]">
                    {plan.bullets.map((b) => (
                      <li key={b} className="flex items-start gap-2.5">
                        <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-[#a8894e]" aria-hidden="true" />
                        <span>{b}</span>
                      </li>
                    ))}
                  </ul>
                  <button
                    type="button"
                    onClick={plan.action === 'services' ? onServices : primaryAction}
                    className={`lp-btn mt-auto h-11 w-full px-5 text-sm ${
                      plan.highlight ? 'lp-btn--primary' : 'lp-btn--outline'
                    }`}
                  >
                    {plan.action === 'buy' && isSignedIn ? 'Vào gia phả' : plan.cta}
                    <span aria-hidden="true">→</span>
                  </button>
                </article>
              ))}
            </div>
          </div>
        </section>

        {/* FAQ ngắn */}
        <section id="faq" className="mx-auto max-w-[960px] px-5 py-14 sm:px-8 lg:py-18" aria-labelledby="v2-faq-heading">
          <div className="mb-8 text-center">
            <p className="mb-2 text-xs font-semibold uppercase tracking-[0.26em] text-[#6c562e]">Giải đáp nhanh</p>
            <h2 id="v2-faq-heading" className="m-0 font-serif text-3xl font-medium italic tracking-tight text-[#24331b] sm:text-4xl">
              Câu hỏi thường gặp
            </h2>
          </div>
          <div className="flex flex-col gap-3">
            {v2Faqs.map((item) => (
              <details
                key={item.q}
                className="group rounded-xl border border-[#c8b994]/80 bg-[#fffdf7] px-5 py-4 open:border-[#a8894e]"
              >
                <summary className="cursor-pointer list-none font-serif text-lg font-medium text-[#24331b] marker:hidden">
                  <span className="flex items-center justify-between gap-4">
                    <span>{item.q}</span>
                    <span className="text-xl text-[#a8894e] transition group-open:rotate-45" aria-hidden="true">+</span>
                  </span>
                </summary>
                <p className="mt-3 mb-0 text-sm leading-relaxed text-[#344527]/85">{item.a}</p>
              </details>
            ))}
          </div>
        </section>
      </main>

      <section id="footer" className="footer-view" aria-label="Thông tin Hương Hỏa">
        <img className="footer__panorama" src={footerIllustration} alt="Gia đình quây quần bên ngôi nhà Việt" />
        <footer className="footer">
          <div className="footer__grid">
            <div className="footer__intro">
              <div className="footer__brand">Hương Hỏa</div>
              <div className="footer__tagline">GÌN GIỮ NẾP NHÀ VIỆT</div>
              <p>Không chỉ là một ứng dụng, Hương Hỏa là không gian số để gìn giữ ký ức tổ tiên, tổ chức ngày giỗ và gắn kết các thế hệ trong gia đình.</p>
            </div>
            <FooterColumn title="Về Hương Hỏa">
              <button type="button" onClick={() => scrollToSection('story')}>Câu chuyện thương hiệu</button>
              <button type="button" onClick={() => scrollToSection('features')}>Tính năng nổi bật</button>
              <button type="button" onClick={() => scrollToSection('how-it-works')}>Cách sử dụng</button>
              <button type="button" onClick={() => scrollToSection('faq')}>Câu hỏi thường gặp</button>
            </FooterColumn>
            <FooterColumn title="Tính năng">
              <button type="button" onClick={() => scrollToSection('features')}>Lịch giỗ âm – dương</button>
              <button type="button" onClick={() => scrollToSection('features')}>Chuẩn bị lễ 2 tầng</button>
              <button type="button" onClick={() => scrollToSection('features')}>Thiệp mời RSVP Zalo</button>
              <button type="button" onClick={() => scrollToSection('story')}>Lưu giữ ký ức</button>
              <button type="button" onClick={onServices}>Phân quyền thành viên</button>
            </FooterColumn>
            <FooterColumn title="Dịch vụ">
              <button type="button" onClick={onServices}>Gói Gia Đình (Miễn phí)</button>
              <button type="button" onClick={onServices}>Gói Gia Tộc</button>
              <button type="button" onClick={onServices}>Gói Nhà Thờ Tổ</button>
              <button type="button" onClick={primaryAction}>{isSignedIn ? 'Vào không gian gia phả' : 'Dùng thử miễn phí'}</button>
            </FooterColumn>
            <FooterColumn title="Liên hệ">
              <div className="contact"><img src={mapPinIcon} alt="" /><span>TP. Hồ Chí Minh, Việt Nam</span></div>
              <div className="contact"><img src={mailIcon} alt="" /><span>lienhe@huonghoa.vn</span></div>
              <div className="contact"><img src={phoneIcon} alt="" /><span>+84 90 123 4567</span></div>
            </FooterColumn>
          </div>
          <div className="footer__copyright">© 2026 Hương Hỏa. Tất cả quyền được bảo lưu.</div>
        </footer>
      </section>
    </div>
  )
}
