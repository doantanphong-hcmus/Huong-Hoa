import { useEffect, useMemo, useRef, useState } from 'react'
import preserveTraditionCalligraphy from '../../assets/images/family/calligraphy-preserve-tradition.png'
import rememberRootsCalligraphy from '../../assets/images/family/calligraphy-remember-roots.png'
import type { FamilyMemberRecord } from '../../data/familyStore'
import FamilyTreeNodes from './FamilyTreeNodes'
import type { ConnectorLine, TreeGenerationRow } from './familyTreeLayout'
import {
  computeFitSinglePageScale,
  computeTreePrintPlan,
  DEFAULT_PRINT_SCALE,
  formatSplitModeLabel,
  MAX_PRINT_SCALE,
  MIN_PRINT_SCALE,
  PRINT_TILE_HEIGHT,
  PRINT_TILE_WIDTH,
} from './familyPrintLayout'

interface FamilyTreePrintPreviewProps {
  familyTitle: string
  familyTitleSize: number
  rows: TreeGenerationRow[]
  connectorPaths: ConnectorLine[]
  canvasSize: { width: number; height: number }
  treeView: 'full' | 'three'
  focusMember?: FamilyMemberRecord
  onClose: () => void
}

const SCALE_PRESETS = [
  { label: '50%', value: 0.5 },
  { label: 'Mặc định 65%', value: DEFAULT_PRINT_SCALE },
  { label: '80%', value: 0.8 },
  { label: '100%', value: 1.0 },
] as const

/** Full-frame A4 landscape tiled print preview that splits both tree and decorative border seamlessly. */
export default function FamilyTreePrintPreview({
  familyTitle,
  familyTitleSize,
  rows,
  connectorPaths,
  canvasSize,
  treeView,
  focusMember,
  onClose,
}: FamilyTreePrintPreviewProps) {
  const [printScale, setPrintScale] = useState(DEFAULT_PRINT_SCALE)
  const [showGuides, setShowGuides] = useState(true)
  const [previewMode, setPreviewMode] = useState<'overview' | 'actual'>('overview')
  const [previewViewportWidth, setPreviewViewportWidth] = useState(1120)
  const scrollAreaRef = useRef<HTMLDivElement | null>(null)

  useEffect(() => {
    const prevHtmlOverflow = document.documentElement.style.overflow
    const prevBodyOverflow = document.body.style.overflow
    document.documentElement.style.overflow = 'hidden'
    document.body.style.overflow = 'hidden'
    document.documentElement.classList.add('family-print-mode')

    const handleEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose()
    }
    document.addEventListener('keydown', handleEscape)

    return () => {
      document.documentElement.style.overflow = prevHtmlOverflow
      document.body.style.overflow = prevBodyOverflow
      document.documentElement.classList.remove('family-print-mode')
      document.removeEventListener('keydown', handleEscape)
    }
  }, [onClose])

  useEffect(() => {
    const area = scrollAreaRef.current
    if (!area) return undefined
    const measure = () => {
      if (area.clientWidth > 0) setPreviewViewportWidth(area.clientWidth)
    }
    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(area)
    return () => observer.disconnect()
  }, [])

  const singlePageScale = useMemo(
    () => computeFitSinglePageScale(canvasSize.width, canvasSize.height),
    [canvasSize.width, canvasSize.height],
  )

  const plan = useMemo(
    () => computeTreePrintPlan(canvasSize.width, canvasSize.height, printScale),
    [canvasSize.width, canvasSize.height, printScale],
  )

  const gridNaturalWidth = plan.cols * PRINT_TILE_WIDTH + Math.max(0, plan.cols - 1) * 18
  const gridNaturalHeight = plan.rows * PRINT_TILE_HEIGHT + Math.max(0, plan.rows - 1) * 18
  const overviewScale = useMemo(() => {
    if (previewMode === 'actual') return 1
    const avail = Math.max(320, previewViewportWidth - 48)
    return Number(Math.min(0.82, avail / gridNaturalWidth).toFixed(4))
  }, [previewMode, previewViewportWidth, gridNaturalWidth])

  const stepPrintScale = (delta: number) => {
    setPrintScale((prev) =>
      Number(Math.max(MIN_PRINT_SCALE, Math.min(MAX_PRINT_SCALE, prev + delta)).toFixed(2)),
    )
  }

  return (
    <div
      className="family-print-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="family-print-title"
      onMouseDown={(event) => event.target === event.currentTarget && onClose()}
    >
      <div className="family-print-toolbar">
        <div className="family-print-toolbar__top">
          <div className="family-print-toolbar__meta">
            <strong id="family-print-title">Xem trước bản in Phả đồ (Khổ A4 ngang)</strong>
            <span className="family-print-badge">{formatSplitModeLabel(plan)}</span>
          </div>

          <div className="family-print-toolbar__actions">
            <button
              type="button"
              className="family-print-btn"
              onClick={() => setPreviewMode((m) => (m === 'overview' ? 'actual' : 'overview'))}
            >
              {previewMode === 'overview' ? 'Xem kích thước thật' : 'Thu gọn tổng thể'}
            </button>

            <button type="button" className="family-print-btn is-primary" onClick={() => window.print()}>
              ▣&nbsp; In / Xuất PDF ({plan.totalPages} trang)
            </button>

            <button type="button" className="family-print-btn" onClick={onClose}>
              Đóng
            </button>
          </div>
        </div>

        <div className="family-print-toolbar__controls">
          <div className="family-print-presets" role="group" aria-label="Tỷ lệ thu phóng khi in">
            <button
              type="button"
              disabled={plan.scale <= MIN_PRINT_SCALE}
              onClick={() => stepPrintScale(-0.05)}
              aria-label="Giảm tỷ lệ in"
            >
              −
            </button>
            <span className="family-print-scale-readout">{Math.round(plan.scale * 100)}%</span>
            <button
              type="button"
              disabled={plan.scale >= MAX_PRINT_SCALE}
              onClick={() => stepPrintScale(0.05)}
              aria-label="Tăng tỷ lệ in"
            >
              ＋
            </button>
            {SCALE_PRESETS.map((preset) => (
              <button
                key={preset.label}
                type="button"
                className={Math.abs(plan.scale - preset.value) < 0.01 ? 'is-active' : ''}
                onClick={() => setPrintScale(preset.value)}
              >
                {preset.label}
              </button>
            ))}
            <button
              type="button"
              className={Math.abs(plan.scale - singlePageScale) < 0.01 ? 'is-active' : ''}
              onClick={() => setPrintScale(singlePageScale)}
            >
              Vừa 1 trang ({Math.round(singlePageScale * 100)}%)
            </button>
          </div>

          <label className={`family-print-check${plan.totalPages <= 1 ? ' is-disabled' : ''}`}>
            <input
              type="checkbox"
              checked={showGuides}
              disabled={plan.totalPages <= 1}
              onChange={(event) => setShowGuides(event.target.checked)}
            />
            <span>Hiện mép ghép trang</span>
          </label>
        </div>
      </div>

      <div ref={scrollAreaRef} className="family-print-scroll">
        <div
          className="family-print-stage-sizer"
          style={{
            width: Math.ceil(gridNaturalWidth * overviewScale),
            height: Math.ceil(gridNaturalHeight * overviewScale),
          }}
        >
          <div
            className="family-print-grid"
            style={{
              gridTemplateColumns: `repeat(${plan.cols}, ${PRINT_TILE_WIDTH}px)`,
              transform: overviewScale !== 1 ? `scale(${overviewScale})` : undefined,
            }}
          >
            {plan.tiles.map((tile) => {
              const W = plan.posterWidth
              const H = plan.posterHeight
              const uid = `p-${tile.index}`
              return (
                <section
                  key={`${tile.row}-${tile.col}`}
                  className="family-print-sheet"
                  aria-label={`Trang in hàng ${tile.row + 1} cột ${tile.col + 1}`}
                >
                  <div
                    className="family-print-poster"
                    style={{
                      width: W,
                      height: H,
                      transform: `translate(${-tile.offsetX}px, ${-tile.offsetY}px)`,
                    }}
                  >
                    <svg
                      className="family-poster__frame-svg"
                      width={W}
                      height={H}
                      viewBox={`0 0 ${W} ${H}`}
                      aria-hidden="true"
                    >
                      <defs>
                        <radialGradient id={`${uid}-bg`} cx="50%" cy="34%" r="68%">
                          <stop offset="0%" stopColor="#0f2c50" />
                          <stop offset="62%" stopColor="#091d36" />
                          <stop offset="100%" stopColor="#061326" />
                        </radialGradient>
                        <pattern id={`${uid}-clouds`} width="180" height="120" patternUnits="userSpaceOnUse">
                          <path d="M24 58c8-12 24-12 32 0 7-6 18-3 22 6 8-2 15 4 14 12H16c-6-7-1-17 8-18z" fill="none" stroke="#d8a648" strokeWidth="1.1" opacity="0.24" />
                          <path d="M108 26c6-9 19-9 25 0 6-4 14-2 17 5 6-1 11 4 10 9h-58c-5-5-1-13 6-14z" fill="none" stroke="#d8a648" strokeWidth="1" opacity="0.2" />
                        </pattern>
                        <pattern id={`${uid}-meander-h`} width="36" height="18" patternUnits="userSpaceOnUse">
                          <path d="M0 2h36M0 16h36M3 6h12v6H7V9h4M21 6h12v6h-8V9h4" fill="none" stroke="#d8a648" strokeWidth="1.8" />
                        </pattern>
                        <pattern id={`${uid}-meander-v`} width="18" height="36" patternUnits="userSpaceOnUse">
                          <path d="M2 0v36M16 0v36M6 3v12h6V7H9v4M6 21v12h6v-8H9v4" fill="none" stroke="#d8a648" strokeWidth="1.8" />
                        </pattern>
                      </defs>
                      <rect x="0" y="0" width={W} height={H} fill={`url(#${uid}-bg)`} />
                      <rect x="0" y="0" width={W} height={H} fill={`url(#${uid}-clouds)`} />
                      <rect x="34" y="10" width={Math.max(0, W - 68)} height="18" fill={`url(#${uid}-meander-h)`} />
                      <rect x="34" y={H - 28} width={Math.max(0, W - 68)} height="18" fill={`url(#${uid}-meander-h)`} />
                      <rect x="10" y="34" width="18" height={Math.max(0, H - 68)} fill={`url(#${uid}-meander-v)`} />
                      <rect x={W - 28} y="34" width="18" height={Math.max(0, H - 68)} fill={`url(#${uid}-meander-v)`} />
                      {[
                        [8, 8],
                        [W - 34, 8],
                        [8, H - 34],
                        [W - 34, H - 34],
                      ].map(([cx, cy], cIdx) => (
                        <g key={cIdx} transform={`translate(${cx}, ${cy})`}>
                          <rect x="2" y="2" width="22" height="22" fill="none" stroke="#e7bd66" strokeWidth="2.2" />
                          <rect x="7" y="7" width="12" height="12" fill="none" stroke="#e7bd66" strokeWidth="1.6" />
                          <rect x="11" y="11" width="4" height="4" fill="#e7bd66" />
                        </g>
                      ))}
                    </svg>

                    <div className="family-poster__banner">
                      <svg className="family-poster__banner-svg" viewBox="0 0 680 120" role="img" aria-label={familyTitle}>
                        <defs>
                          <linearGradient id={`poster-red-${tile.index}`} x1="0" y1="0" x2="0" y2="1">
                            <stop offset="0%" stopColor="#9c2118" />
                            <stop offset="55%" stopColor="#6f140e" />
                            <stop offset="100%" stopColor="#4c0c08" />
                          </linearGradient>
                          <linearGradient id={`poster-gold-${tile.index}`} x1="0" y1="0" x2="1" y2="1">
                            <stop offset="0%" stopColor="#f9df96" />
                            <stop offset="50%" stopColor="#cf9b3c" />
                            <stop offset="100%" stopColor="#8d5b18" />
                          </linearGradient>
                          <path id={`poster-title-arc-${tile.index}`} d="M 96 74 Q 340 24 584 74" />
                        </defs>
                        <path
                          d="M 52 38 Q 340 -4 628 38 L 606 102 Q 340 60 74 102 Z"
                          fill={`url(#poster-red-${tile.index})`}
                          stroke={`url(#poster-gold-${tile.index})`}
                          strokeWidth="4"
                        />
                        <rect x="34" y="28" width="22" height="82" rx="9" fill={`url(#poster-gold-${tile.index})`} stroke="#4c0c08" strokeWidth="2" />
                        <rect x="624" y="28" width="22" height="82" rx="9" fill={`url(#poster-gold-${tile.index})`} stroke="#4c0c08" strokeWidth="2" />
                        <text
                          className="family-poster__banner-title"
                          textAnchor="middle"
                          style={{ fontSize: Math.max(17, Math.min(27, familyTitleSize * 0.92)) }}
                        >
                          <textPath href={`#poster-title-arc-${tile.index}`} startOffset="50%" textAnchor="middle">
                            {familyTitle}
                          </textPath>
                        </text>
                      </svg>
                    </div>

                    <div className="family-poster__couplet family-poster__couplet--left">
                      <img src={preserveTraditionCalligraphy} alt="Giữ nếp nhà" />
                    </div>
                    <div className="family-poster__couplet family-poster__couplet--right">
                      <img src={rememberRootsCalligraphy} alt="Nhớ cội nguồn" />
                    </div>

                    <div
                      className={`family-tree-canvas family-poster__tree${treeView === 'full' ? ' is-full' : ' is-three'}`}
                      style={{
                        left: plan.treeOffsetX,
                        top: plan.treeOffsetY,
                        width: canvasSize.width > 0 ? canvasSize.width : undefined,
                        height: canvasSize.height > 0 ? canvasSize.height : undefined,
                        transform: plan.scale !== 1 ? `scale(${plan.scale})` : undefined,
                      }}
                    >
                      <FamilyTreeNodes
                        rows={rows}
                        connectorPaths={connectorPaths}
                        canvasSize={canvasSize}
                        focusMember={focusMember}
                        interactive={false}
                      />
                    </div>
                  </div>

                  {showGuides && tile.seamLeft !== null && (
                    <span
                      className="family-print-guide family-print-guide--v"
                      style={{ left: tile.seamLeft }}
                      aria-hidden="true"
                    />
                  )}
                  {showGuides && tile.seamRight !== null && (
                    <span
                      className="family-print-guide family-print-guide--v"
                      style={{ right: tile.seamRight }}
                      aria-hidden="true"
                    />
                  )}
                  {showGuides && tile.seamTop !== null && (
                    <span
                      className="family-print-guide family-print-guide--h"
                      style={{ top: tile.seamTop }}
                      aria-hidden="true"
                    />
                  )}
                  {showGuides && tile.seamBottom !== null && (
                    <span
                      className="family-print-guide family-print-guide--h"
                      style={{ bottom: tile.seamBottom }}
                      aria-hidden="true"
                    />
                  )}
                  {showGuides && plan.totalPages > 1 && (
                    <span className="family-print-tile-tag">
                      H{tile.row + 1}·C{tile.col + 1} ({tile.index}/{plan.totalPages})
                    </span>
                  )}
                </section>
              )
            })}
          </div>
        </div>
      </div>
    </div>
  )
}
