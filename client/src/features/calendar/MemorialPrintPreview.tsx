import { useEffect } from 'react'
import type { MemorialEvent } from '../../types/app'

interface MemorialPrintPreviewProps {
  year: number
  occasions: MemorialEvent[]
  onYearChange: (year: number) => void
  onClose: () => void
}

function formatSolarDate(isoDate?: string): string {
  if (!isoDate) return '—'
  const parts = isoDate.split('-')
  if (parts.length !== 3) return isoDate
  return `${parts[2]}/${parts[1]}/${parts[0]}`
}

export default function MemorialPrintPreview({
  year,
  occasions,
  onYearChange,
  onClose,
}: MemorialPrintPreviewProps) {
  useEffect(() => {
    const prevHtmlOverflow = document.documentElement.style.overflow
    const prevBodyOverflow = document.body.style.overflow
    document.documentElement.style.overflow = 'hidden'
    document.body.style.overflow = 'hidden'
    document.documentElement.classList.add('memorial-print-mode')

    const handleEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose()
    }
    document.addEventListener('keydown', handleEscape)

    return () => {
      document.documentElement.style.overflow = prevHtmlOverflow
      document.body.style.overflow = prevBodyOverflow
      document.documentElement.classList.remove('memorial-print-mode')
      document.removeEventListener('keydown', handleEscape)
    }
  }, [onClose])

  const sortedEvents = [...occasions]
    .filter((item) => item.date.startsWith(`${year}-`) || (item.eve_date && item.eve_date.startsWith(`${year}-`)))
    .sort((a, b) => a.date.localeCompare(b.date))

  return (
    <div
      className="memorial-preview-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="memorial-preview-title"
      onMouseDown={(event) => event.target === event.currentTarget && onClose()}
    >
      <div className="memorial-preview-toolbar">
        <strong id="memorial-preview-title">Xem trước bản in Lịch giỗ (Khổ A4 dọc)</strong>
        <div className="memorial-preview-toolbar__actions">
          <button
            type="button"
            className="memorial-preview-btn"
            onClick={() => year > 1801 && onYearChange(year - 1)}
            aria-label="Năm trước"
          >
            ‹ {year - 1}
          </button>
          <span className="memorial-preview-year">Năm {year}</span>
          <button
            type="button"
            className="memorial-preview-btn"
            onClick={() => year < 2198 && onYearChange(year + 1)}
            aria-label="Năm sau"
          >
            {year + 1} ›
          </button>
          <button
            type="button"
            className="memorial-preview-btn is-primary"
            onClick={() => window.print()}
          >
            ▣&nbsp; In / Xuất PDF (A4)
          </button>
          <button type="button" className="memorial-preview-btn" onClick={onClose}>
            Đóng
          </button>
        </div>
      </div>

      <div className="memorial-preview-scroll">
        <article className="memorial-a4-sheet">
          <header className="memorial-a4-header">
            <p className="memorial-a4-header__brand">HƯƠNG HỎA · GÌN GIỮ NẾP NHÀ VIỆT</p>
            <h1>LỊCH CÚNG GIỖ GIA ĐÌNH NĂM {year}</h1>
            <p className="memorial-a4-header__sub">
              Bảng tra cứu ngày giỗ Âm – Dương lịch, Tiên thường &amp; Chính giỗ (dán cạnh bàn thờ)
            </p>
          </header>

          {sortedEvents.length ? (
            <table className="memorial-a4-table">
              <thead>
                <tr>
                  <th style={{ width: '6%' }}>STT</th>
                  <th style={{ width: '25%' }}>Người quá cố</th>
                  <th style={{ width: '14%' }}>Ngày âm</th>
                  <th style={{ width: '14%' }}>Ngày dương</th>
                  <th style={{ width: '15%' }}>Tiên thường</th>
                  <th style={{ width: '15%' }}>Chính giỗ</th>
                  <th style={{ width: '11%' }}>Phân loại</th>
                </tr>
              </thead>
              <tbody>
                {sortedEvents.map((event, index) => (
                  <tr key={event.id ?? `${event.date}-${index}`}>
                    <td className="is-center">{index + 1}</td>
                    <td>
                      <strong>{event.title}</strong>
                      {event.note && <small className="memorial-a4-note">{event.note}</small>}
                    </td>
                    <td>{event.lunar}</td>
                    <td>{formatSolarDate(event.date)}</td>
                    <td>
                      {event.eve_date ? (
                        <>
                          <span>{formatSolarDate(event.eve_date)}</span>
                          {event.eve_time && <small>{event.eve_time.slice(0, 5)}</small>}
                        </>
                      ) : (
                        '—'
                      )}
                    </td>
                    <td>
                      <span>{formatSolarDate(event.date)}</span>
                      {event.time && <small>{event.time.slice(0, 5)}</small>}
                    </td>
                    <td className="is-center">{event.kind || 'Cát kỵ'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : (
            <p className="memorial-a4-empty">Chưa có ngày giỗ nào được cấu hình trong năm {year}.</p>
          )}

          <footer className="memorial-a4-footer">
            <span>Tổng số ngày giỗ trong năm {year}: <strong>{sortedEvents.length}</strong></span>
            <span>In từ hệ thống Hương Hỏa</span>
          </footer>
        </article>
      </div>
    </div>
  )
}
