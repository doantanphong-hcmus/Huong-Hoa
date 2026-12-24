import { useEffect, useState } from 'react'
import { Calendar, CheckCircle2, Flame, MapPin, Users } from '../../components/Icons'
import { v2EventsApi, type V2PublicRsvpResponse } from '../../lib/v2Api'

interface V2RsvpPublicPageProps {
  token: string
  onHome: () => void
}

function formatViDate(iso: string): string {
  const parts = iso.split('-')
  if (parts.length !== 3) return iso
  return `${Number(parts[2])}/${Number(parts[1])}/${parts[0]}`
}

export default function V2RsvpPublicPage({ token, onHome }: V2RsvpPublicPageProps) {
  const [data, setData] = useState<V2PublicRsvpResponse | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  const [householdName, setHouseholdName] = useState('')
  const [contactPhone, setContactPhone] = useState('')
  const [status, setStatus] = useState<'confirmed' | 'maybe' | 'declined'>('confirmed')
  const [guestCount, setGuestCount] = useState(2)
  const [tribute, setTribute] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [submitError, setSubmitError] = useState('')
  const [submittedMsg, setSubmittedMsg] = useState('')

  useEffect(() => {
    let active = true
    setLoading(true)
    setError('')
    v2EventsApi
      .getPublicRsvp(token)
      .then((res) => {
        if (!active) return
        setData(res)
      })
      .catch((err: unknown) => {
        if (!active) return
        setError(err instanceof Error ? err.message : 'Không tải được thiệp mời dự giỗ.')
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => { active = false }
  }, [token])

  async function handleSubmit(event: React.FormEvent) {
    event.preventDefault()
    if (!householdName.trim()) {
      setSubmitError('Vui lòng nhập tên gia đình hoặc họ tên của bạn.')
      return
    }
    setSubmitting(true)
    setSubmitError('')
    try {
      const res = await v2EventsApi.submitPublicRsvp(token, {
        household_name: householdName.trim(),
        contact_phone: contactPhone.trim() || null,
        rsvp_status: status,
        guest_count: status === 'confirmed' ? guestCount : null,
        remote_tribute_message: tribute.trim() || null,
      })
      setSubmittedMsg(res.message)
      const refreshed = await v2EventsApi.getPublicRsvp(token)
      setData(refreshed)
    } catch (err: unknown) {
      setSubmitError(err instanceof Error ? err.message : 'Không gửi được phản hồi.')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className="min-h-screen bg-[#fbf5e7] text-[#2c3323] px-4 py-8 sm:py-12">
      <div className="max-w-2xl mx-auto">
        <div className="flex items-center justify-between mb-6">
          <button
            type="button"
            onClick={onHome}
            className="text-left"
            style={{ background: 'none', border: 0, cursor: 'pointer', padding: 0 }}
          >
            <span className="font-serif text-2xl font-bold text-[#344b24] tracking-tight">Hương Hỏa</span>
            <span className="block text-[11px] uppercase tracking-[0.16em] text-[#8d7648]">
              Thiệp mời dự giỗ gia đình
            </span>
          </button>
        </div>

        {loading && (
          <div className="rounded-2xl border border-[#dfd2b5] bg-[#fffdf7] p-8 text-center text-[#5c5a4e]">
            Đang mở thiệp mời…
          </div>
        )}

        {!loading && error && (
          <div className="rounded-2xl border border-[#e3b9b5] bg-[#fffaf8] p-8 text-center">
            <p className="text-[#9d2920] font-medium mb-4">{error}</p>
            <button
              type="button"
              onClick={onHome}
              className="px-5 py-2.5 rounded-lg text-sm font-semibold"
              style={{ background: '#344b24', color: '#fff9e9', border: 0, cursor: 'pointer' }}
            >
              Về trang chủ Hương Hỏa
            </button>
          </div>
        )}

        {!loading && data && (
          <div className="space-y-6">
            {/* Invitation Hero Card */}
            <section className="rounded-2xl border border-[#d6c6a2] bg-[#fffdf7] p-6 sm:p-8 shadow-sm">
              <p className="text-xs font-semibold uppercase tracking-[0.18em] text-[#9d2920] mb-1">
                Kính mời bà con con cháu · {data.family_name}
              </p>
              <h1 className="font-serif text-2xl sm:text-3xl font-bold text-[#253619] mb-2">
                {data.event.title}
              </h1>
              {data.subjects.length > 0 && (
                <p className="text-sm text-[#5f5d50] mb-5">
                  Tưởng niệm: <strong className="text-[#2c3323]">{data.subjects.join(' · ')}</strong>
                </p>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-4 border-t border-[#eee4cc] text-sm">
                <div className="flex items-start gap-2.5">
                  <Calendar className="w-4 h-4 text-[#a8894e] mt-0.5 shrink-0" />
                  <div>
                    <div className="font-semibold text-[#2c3323]">
                      Chính giỗ: {formatViDate(data.event.main_solar_date)} · {data.event.main_time}
                    </div>
                    <div className="text-xs text-[#6e6b5e]">
                      Tiên thường: {formatViDate(data.event.eve_solar_date)} · {data.event.eve_time}
                    </div>
                    {data.event.lunar_day && data.event.lunar_month && (
                      <div className="text-xs text-[#8d7648] mt-0.5">
                        Âm lịch: ngày {data.event.lunar_day}/{data.event.lunar_month}
                        {data.event.is_lunar_leap ? ' nhuận' : ''}/{data.event.lunar_year}
                      </div>
                    )}
                  </div>
                </div>

                <div className="flex items-start gap-2.5">
                  <MapPin className="w-4 h-4 text-[#a8894e] mt-0.5 shrink-0" />
                  <div>
                    <div className="font-semibold text-[#2c3323]">
                      {data.event.location_name || data.family_name}
                    </div>
                    <div className="text-xs text-[#6e6b5e]">
                      {data.event.location_address || data.family_hometown || 'Địa điểm theo thông báo gia đình'}
                    </div>
                  </div>
                </div>
              </div>
            </section>

            {/* RSVP Form */}
            {data.allow_rsvp && (
              <section className="rounded-2xl border border-[#d6c6a2] bg-[#fffdf7] p-6 sm:p-8 shadow-sm">
                {submittedMsg ? (
                  <div className="text-center py-4 space-y-3">
                    <CheckCircle2 className="w-12 h-12 text-[#344b24] mx-auto" />
                    <h2 className="font-serif text-xl font-bold text-[#253619]">Đã gửi phản hồi thành công</h2>
                    <p className="text-sm text-[#5c5a4e]">{submittedMsg}</p>
                    <button
                      type="button"
                      onClick={() => {
                        setSubmittedMsg('')
                        setHouseholdName('')
                        setTribute('')
                      }}
                      className="mt-2 px-4 py-2 rounded-lg text-sm font-medium border border-[#c8b994] text-[#344b24] bg-transparent cursor-pointer"
                    >
                      Gửi thêm phản hồi cho hộ khác
                    </button>
                  </div>
                ) : (
                  <form onSubmit={handleSubmit} className="space-y-4">
                    <div>
                      <h2 className="font-serif text-xl font-bold text-[#253619]">
                        Xác nhận tham dự & Thắp hương từ xa
                      </h2>
                      <p className="text-xs text-[#6e6b5e] mt-1">
                        Không cần đăng nhập — gia đình sẽ dùng số người dự để chuẩn bị mâm cỗ chu đáo.
                      </p>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <label className="block text-sm font-medium text-[#2c3323]">
                        Tên hộ gia đình / Họ tên *
                        <input
                          required
                          maxLength={100}
                          value={householdName}
                          onChange={(e) => { setSubmitError(''); setHouseholdName(e.target.value) }}
                          placeholder="Ví dụ: Gia đình chú Tư, Cô Sáu..."
                          className="mt-1 w-full rounded-lg border border-[#d6c6a2] bg-white px-3 py-2 text-sm"
                        />
                      </label>
                      <label className="block text-sm font-medium text-[#2c3323]">
                        Số điện thoại liên hệ (không bắt buộc)
                        <input
                          maxLength={20}
                          value={contactPhone}
                          onChange={(e) => setContactPhone(e.target.value)}
                          placeholder="0901 234 567"
                          className="mt-1 w-full rounded-lg border border-[#d6c6a2] bg-white px-3 py-2 text-sm"
                        />
                      </label>
                    </div>

                    <div>
                      <span className="block text-sm font-medium text-[#2c3323] mb-2">
                        Gia đình mình có về dự được không?
                      </span>
                      <div className="grid grid-cols-3 gap-2">
                        {(
                          [
                            ['confirmed', 'Có về dự'],
                            ['maybe', 'Chưa chắc chắn'],
                            ['declined', 'Ở xa / Không về được'],
                          ] as const
                        ).map(([val, label]) => (
                          <button
                            key={val}
                            type="button"
                            onClick={() => setStatus(val)}
                            className="px-3 py-2.5 rounded-lg text-xs sm:text-sm font-semibold transition cursor-pointer"
                            style={
                              status === val
                                ? { background: '#344b24', color: '#fff9e9', border: '1px solid #344b24' }
                                : { background: '#fbf5e7', color: '#344b24', border: '1px solid #d6c6a2' }
                            }
                          >
                            {label}
                          </button>
                        ))}
                      </div>
                    </div>

                    {status === 'confirmed' && (
                      <label className="block text-sm font-medium text-[#2c3323]">
                        <span className="inline-flex items-center gap-1.5">
                          <Users className="w-4 h-4 text-[#a8894e]" />
                          Số người tham dự (1–50)
                        </span>
                        <input
                          type="number"
                          min={1}
                          max={50}
                          value={guestCount}
                          onChange={(e) => setGuestCount(Math.max(1, Math.min(50, Number(e.target.value) || 1)))}
                          className="mt-1 w-32 rounded-lg border border-[#d6c6a2] bg-white px-3 py-2 text-sm"
                        />
                      </label>
                    )}

                    {data.allow_tribute && (
                      <label className="block text-sm font-medium text-[#2c3323]">
                        <span className="inline-flex items-center gap-1.5">
                          <Flame className="w-4 h-4 text-[#9d2920]" />
                          Lời nhắn thắp hương từ xa (tối đa 500 ký tự)
                        </span>
                        <textarea
                          rows={3}
                          maxLength={500}
                          value={tribute}
                          onChange={(e) => setTribute(e.target.value)}
                          placeholder="Ví dụ: Con cháu ở xa xin kính bái vọng về ông bà, chúc đại gia đình bình an..."
                          className="mt-1 w-full rounded-lg border border-[#d6c6a2] bg-white px-3 py-2 text-sm"
                        />
                      </label>
                    )}

                    {submitError && (
                      <p className="text-sm text-[#9d2920] font-medium" role="alert">
                        {submitError}
                      </p>
                    )}

                    <button
                      type="submit"
                      disabled={submitting}
                      className="w-full py-3 rounded-xl text-sm font-semibold cursor-pointer"
                      style={{ background: '#344b24', color: '#fff9e9', border: 0 }}
                    >
                      {submitting ? 'Đang gửi phản hồi…' : 'Gửi xác nhận cho gia đình'}
                    </button>
                  </form>
                )}
              </section>
            )}

            {/* Public Tributes Wall */}
            {data.tributes.length > 0 && (
              <section className="rounded-2xl border border-[#d6c6a2] bg-[#fffdf7] p-6 sm:p-8 shadow-sm">
                <h3 className="font-serif text-lg font-bold text-[#253619] mb-3 flex items-center gap-2">
                  <Flame className="w-4 h-4 text-[#9d2920]" />
                  Lời nhắn thắp hương từ xa ({data.tributes.length})
                </h3>
                <div className="space-y-3">
                  {data.tributes.map((t) => (
                    <div key={t.id} className="rounded-xl bg-[#fbf5e7] border border-[#ebe0c6] p-3.5">
                      <div className="text-sm font-semibold text-[#2c3323]">{t.household_name}</div>
                      <p className="text-sm text-[#4e4c42] mt-1 whitespace-pre-line">
                        {t.remote_tribute_message}
                      </p>
                    </div>
                  ))}
                </div>
              </section>
            )}
          </div>
        )}
      </div>
    </div>
  )
}
