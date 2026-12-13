export const DEFAULT_PRINT_SCALE = 0.65
export const MIN_PRINT_SCALE = 0.06
export const MAX_PRINT_SCALE = 1.0

export const PRINT_TILE_WIDTH = 1080
export const PRINT_TILE_HEIGHT = 752
export const PRINT_TILE_OVERLAP = 36
export const PRINT_SEAM_INSET = PRINT_TILE_OVERLAP / 2

export const PRINT_FRAME_PADDING = {
  left: 132,
  right: 132,
  top: 156,
  bottom: 48,
} as const

export type PrintSplitMode = 'single' | 'horizontal' | 'vertical' | 'grid'

export interface PrintTile {
  index: number
  row: number
  col: number
  offsetX: number
  offsetY: number
  overlapLeft: number
  overlapTop: number
  seamLeft: number | null
  seamRight: number | null
  seamTop: number | null
  seamBottom: number | null
}

export interface TreePrintPlan {
  scale: number
  scaledTreeWidth: number
  scaledTreeHeight: number
  posterWidth: number
  posterHeight: number
  treeOffsetX: number
  treeOffsetY: number
  cols: number
  rows: number
  totalPages: number
  splitMode: PrintSplitMode
  tiles: PrintTile[]
}

/**
 * Computes the maximum zoom scale at which the full framed poster still fits
 * on a single A4 landscape print tile.
 */
export function computeFitSinglePageScale(canvasWidth: number, canvasHeight: number): number {
  if (canvasWidth <= 0 || canvasHeight <= 0) return DEFAULT_PRINT_SCALE
  const availW = PRINT_TILE_WIDTH - PRINT_FRAME_PADDING.left - PRINT_FRAME_PADDING.right
  const availH = PRINT_TILE_HEIGHT - PRINT_FRAME_PADDING.top - PRINT_FRAME_PADDING.bottom
  const fit = Math.min(1, availW / canvasWidth, availH / canvasHeight)
  const floored = Math.floor(fit * 1000) / 1000
  return Math.max(MIN_PRINT_SCALE, floored)
}

/**
 * Computes the complete poster dimensions (tree + seamless scroll frame) and
 * splits it horizontally, vertically, or as a 2D grid into A4 landscape tiles.
 */
export function computeTreePrintPlan(
  canvasWidth: number,
  canvasHeight: number,
  requestedScale = DEFAULT_PRINT_SCALE,
): TreePrintPlan {
  const safeW = Math.max(1, canvasWidth)
  const safeH = Math.max(1, canvasHeight)
  const scale = Number(Math.max(MIN_PRINT_SCALE, Math.min(MAX_PRINT_SCALE, requestedScale)).toFixed(3))

  const scaledTreeWidth = Math.ceil(safeW * scale)
  const scaledTreeHeight = Math.ceil(safeH * scale)

  const rawPosterW = PRINT_FRAME_PADDING.left + scaledTreeWidth + PRINT_FRAME_PADDING.right
  const rawPosterH = PRINT_FRAME_PADDING.top + scaledTreeHeight + PRINT_FRAME_PADDING.bottom

  const posterWidth = Math.max(PRINT_TILE_WIDTH, rawPosterW)
  const posterHeight = Math.max(PRINT_TILE_HEIGHT, rawPosterH)

  const innerW = posterWidth - PRINT_FRAME_PADDING.left - PRINT_FRAME_PADDING.right
  const innerH = posterHeight - PRINT_FRAME_PADDING.top - PRINT_FRAME_PADDING.bottom
  const treeOffsetX = PRINT_FRAME_PADDING.left + Math.max(0, Math.round((innerW - scaledTreeWidth) / 2))
  const treeOffsetY = PRINT_FRAME_PADDING.top + Math.max(0, Math.min(28, Math.round((innerH - scaledTreeHeight) / 2)))

  const stepX = PRINT_TILE_WIDTH - PRINT_TILE_OVERLAP
  const stepY = PRINT_TILE_HEIGHT - PRINT_TILE_OVERLAP

  const cols = posterWidth <= PRINT_TILE_WIDTH ? 1 : Math.ceil((posterWidth - PRINT_TILE_OVERLAP) / stepX)
  const rows = posterHeight <= PRINT_TILE_HEIGHT ? 1 : Math.ceil((posterHeight - PRINT_TILE_OVERLAP) / stepY)

  const splitMode: PrintSplitMode =
    cols === 1 && rows === 1
      ? 'single'
      : cols > 1 && rows === 1
        ? 'horizontal'
        : cols === 1 && rows > 1
          ? 'vertical'
          : 'grid'

  const tiles: PrintTile[] = []
  let index = 0
  for (let row = 0; row < rows; row += 1) {
    const offsetY = row === 0 ? 0 : row * stepY
    const overlapTop = row > 0 ? PRINT_TILE_OVERLAP : 0
    const seamTop = row > 0 ? PRINT_SEAM_INSET : null
    const seamBottom = row < rows - 1 ? PRINT_SEAM_INSET : null
    for (let col = 0; col < cols; col += 1) {
      const offsetX = col === 0 ? 0 : col * stepX
      const overlapLeft = col > 0 ? PRINT_TILE_OVERLAP : 0
      const seamLeft = col > 0 ? PRINT_SEAM_INSET : null
      const seamRight = col < cols - 1 ? PRINT_SEAM_INSET : null
      index += 1
      tiles.push({
        index,
        row,
        col,
        offsetX,
        offsetY,
        overlapLeft,
        overlapTop,
        seamLeft,
        seamRight,
        seamTop,
        seamBottom,
      })
    }
  }

  return {
    scale,
    scaledTreeWidth,
    scaledTreeHeight,
    posterWidth,
    posterHeight,
    treeOffsetX,
    treeOffsetY,
    cols,
    rows,
    totalPages: tiles.length,
    splitMode,
    tiles,
  }
}

export function formatSplitModeLabel(plan: Pick<TreePrintPlan, 'splitMode' | 'cols' | 'rows' | 'totalPages'>): string {
  switch (plan.splitMode) {
    case 'single':
      return 'Vừa 1 trang A4 ngang'
    case 'horizontal':
      return `Chia ngang: ${plan.totalPages} trang (${plan.cols} cột × 1 hàng)`
    case 'vertical':
      return `Chia dọc: ${plan.totalPages} trang (1 cột × ${plan.rows} hàng)`
    case 'grid':
      return `Chia ngang & dọc: ${plan.totalPages} trang (${plan.cols} cột × ${plan.rows} hàng)`
  }
}
