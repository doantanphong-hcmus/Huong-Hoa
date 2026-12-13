import { readFile } from 'node:fs/promises'
import assert from 'node:assert/strict'
import { fileURLToPath } from 'node:url'
import { createServer } from 'vite'

const app = await readFile(new URL('../src/features/family/FamilyPage.tsx', import.meta.url), 'utf8')
const styles = [
  await readFile(new URL('../src/styles/family.css', import.meta.url), 'utf8'),
  await readFile(new URL('../src/styles/print.css', import.meta.url), 'utf8'),
].join('\n')
if (!app.includes("setTab('members')") || !app.includes('family-members__filters')) throw new Error('Family member tab is not wired')
if (!app.includes('revealTree()') || !app.includes("next === 'family' ? revealTree()") || !styles.includes('.family-scroll.is-open') || !styles.includes('1350ms cubic-bezier')) throw new Error('Family scroll opening transition is missing')
if (!app.includes('family-title-curve') || !app.includes('familyTitleSize') || !app.includes('textAnchor="middle"') || !styles.includes('.family-banner-copy__title')) throw new Error('Scalable curved family banner copy is missing')
if (app.includes('family-tree__pillar')) throw new Error('Decorative pillar must not obstruct the family tree')
if (!app.includes('treeMembers = useMemo(') || !app.includes('setConnectorPaths((prev) =>')) {
  throw new Error('Family tree memoization and layout equality guards are missing')
}
if (!styles.includes('@media print') || !app.includes('family-scroll__backdrop')) throw new Error('Printable family tree layout is missing')
if (!styles.includes('.family-scroll__roller { display: none !important; }')) throw new Error('Print layout must hide the decorative rollers')
const tablet = await readFile(new URL('../src/features/family/DigitalTabletPanel.tsx', import.meta.url), 'utf8')
const store = await readFile(new URL('../src/data/familyStore.ts', import.meta.url), 'utf8')
const s204Migration = await readFile(new URL('../../supabase/migrations/202612010001_s2_04_deceased_profiles.sql', import.meta.url), 'utf8')
if (!app.includes("setTab('tablet')") || !tablet.includes('buildGraveDirectionsUrl') || !tablet.includes('onAddWorshipPerson') || !app.includes('openTabletQuickAdd') || !store.includes('validateMemberDates') || !s204Migration.includes('set_deceased_hidden')) {
  throw new Error('S2-04 deceased profile and digital tablet checks failed')
}

const server = await createServer({ root: fileURLToPath(new URL('..',import.meta.url)), server: { middlewareMode: true }, appType: 'custom' })
try {
  const { validateMemberDates } = await server.ssrLoadModule('/src/data/familyStore.ts')
  const {
    createEmptyMemberDraft,
    findMatchingMembers,
    mergeMemberIntoDraft,
    partitionQuickAddCandidates,
    validateEditorFields,
  } = await server.ssrLoadModule('/src/features/family/tabletQuickAdd.ts')
  const { buildFullTreeRows, buildThreeGenRows } = await server.ssrLoadModule('/src/features/family/familyTreeLayout.ts')
  const {
    computeFitSinglePageScale,
    computeTreePrintPlan,
    DEFAULT_PRINT_SCALE,
    formatSplitModeLabel,
    PRINT_TILE_HEIGHT,
    PRINT_TILE_WIDTH,
  } = await server.ssrLoadModule('/src/features/family/familyPrintLayout.ts')

  const living = { birth_year: 1950, death_year: null, lunar_day: null, lunar_month: null, death_lunar_year: null, death_lunar_leap: false }
  assert.equal(validateMemberDates(living),null)
  for (const stale of [{ lunar_day: 1 },{ lunar_month: 6 },{ death_lunar_year: 2022 },{ death_lunar_leap: true }]) assert.notEqual(validateMemberDates({ ...living,...stale }),null)

  const existingMembers = [
    {
      ...createEmptyMemberDraft({
        name: 'Đoàn Thị Thảo',
        generation: 3,
        birth_year: 1968,
        father_id: 'father-1',
        mother_id: 'mother-1',
        favorite_foods: ['Chè trôi nước'],
      }),
      id: 'm-living',
      is_hidden: false,
    },
    {
      ...createEmptyMemberDraft({
        name: 'Đoàn Văn An',
        generation: 1,
        birth_year: 1918,
        death_year: 1996,
      }),
      id: 'm-deceased',
      is_hidden: false,
    },
    {
      ...createEmptyMemberDraft({
        name: 'Nguyễn Văn Ẩn',
        generation: 2,
        birth_year: 1940,
        death_year: 2005,
      }),
      id: 'm-hidden',
      is_hidden: true,
    },
  ]

  const candidates = partitionQuickAddCandidates(existingMembers)
  assert.deepEqual(candidates.living.map((m) => m.id), ['m-living'])
  assert.deepEqual(candidates.hiddenDeceased.map((m) => m.id), ['m-hidden'])

  const matches = findMatchingMembers('  doan   thi thao ', existingMembers)
  assert.deepEqual(matches.map((m) => m.id), ['m-living'])

  const typedDraft = createEmptyMemberDraft({
    name: 'doan thi thao',
    death_year: 2024,
    lunar_day: 12,
    lunar_month: 4,
    honorific: 'Cô Thảo',
  })
  const touched = new Set(['name', 'death_year', 'lunar_day', 'lunar_month', 'honorific'])
  const merged = mergeMemberIntoDraft(existingMembers[0], typedDraft, 'Bánh tét', touched)
  assert.equal(merged.draft.id, 'm-living')
  assert.equal(merged.draft.name, 'Đoàn Thị Thảo')
  assert.equal(merged.draft.generation, 3)
  assert.equal(merged.draft.birth_year, 1968)
  assert.equal(merged.draft.father_id, 'father-1')
  assert.equal(merged.draft.death_year, 2024)
  assert.equal(merged.draft.lunar_day, 12)
  assert.equal(merged.draft.lunar_month, 4)
  assert.equal(merged.draft.honorific, 'Cô Thảo')
  assert.equal(merged.foodText, 'Chè trôi nước, Bánh tét')

  const tabletMissingDeath = validateEditorFields(createEmptyMemberDraft({ name: 'Ông Bảy' }), 'tablet-add')
  assert.ok(tabletMissingDeath.death_year)
  const partialLunar = validateEditorFields(
    createEmptyMemberDraft({ name: 'Ông Bảy', death_year: 2020, lunar_day: 10 }),
    'tablet-add',
  )
  assert.ok(partialLunar.lunar_month)

  // Full-tree layout checks across 5 generations & collateral branches
  const mk = (id, name, generation, extra = {}) => ({
    ...createEmptyMemberDraft({ name, generation, ...extra }),
    id,
    is_hidden: false,
  })
  const fiveGen = [
    mk('an', 'Đoàn Văn An', 1, { birth_year: 1918, death_year: 1996, spouse_id: 'sen' }),
    mk('sen', 'Nguyễn Thị Sen', 1, { birth_year: 1922, death_year: 2004, spouse_id: 'an' }),
    mk('hai', 'Đoàn Văn Hải', 2, { birth_year: 1945, death_year: 2019, father_id: 'an', mother_id: 'sen', spouse_id: 'mai' }),
    mk('mai', 'Lê Thị Mai', 2, { birth_year: 1948, spouse_id: 'hai' }),
    mk('tu', 'Đoàn Văn Tư', 2, { birth_year: 1954, father_id: 'an', mother_id: 'sen', spouse_id: 'lien' }),
    mk('lien', 'Phạm Thị Liên', 2, { birth_year: 1956, spouse_id: 'tu' }),
    mk('khang', 'Đoàn Minh Khang', 3, { birth_year: 1974, father_id: 'hai', mother_id: 'mai' }),
    mk('bao', 'Đoàn Gia Bảo', 3, { birth_year: 1982, father_id: 'tu', mother_id: 'lien' }),
    mk('phong', 'Đoàn Tấn Phong', 4, { birth_year: 1998, father_id: 'khang' }),
    mk('huy', 'Đoàn Gia Huy', 5, { birth_year: 2022, father_id: 'phong' }),
  ]
  const fullRows = buildFullTreeRows(fiveGen)
  assert.deepEqual(fullRows.map((r) => r.generation), [1, 2, 3, 4, 5])
  assert.equal(fullRows[1].units.length, 2) // 2 couples in gen 2
  assert.deepEqual(
    fullRows[2].units.map((u) => u.primary.id),
    ['khang', 'bao'], // ordered by parent branch (hai before tu)
  )
  const threeRows = buildThreeGenRows(fiveGen, fiveGen[0])
  assert.deepEqual(threeRows.map((r) => r.generation), [1, 2])
  // Children's spouses (Mai & Liên) are included in the 3-gen slice
  assert.equal(threeRows[1].units.length, 2)

  // Print tiling checks: default 65% scale + single / horizontal / vertical / grid splits
  const singlePlan = computeTreePrintPlan(1100, 620, DEFAULT_PRINT_SCALE)
  assert.equal(singlePlan.splitMode, 'single')
  assert.equal(singlePlan.totalPages, 1)
  assert.equal(formatSplitModeLabel(singlePlan), 'Vừa 1 trang A4 ngang')

  const horizPlan = computeTreePrintPlan(2400, 620, DEFAULT_PRINT_SCALE)
  assert.equal(horizPlan.splitMode, 'horizontal')
  assert.ok(horizPlan.cols >= 2 && horizPlan.rows === 1)
  assert.ok(horizPlan.tiles[1].offsetX > 0 && horizPlan.tiles[1].overlapLeft > 0)

  const vertPlan = computeTreePrintPlan(1100, 1400, DEFAULT_PRINT_SCALE)
  assert.equal(vertPlan.splitMode, 'vertical')
  assert.ok(vertPlan.cols === 1 && vertPlan.rows >= 2)
  assert.ok(vertPlan.tiles[1].offsetY > 0 && vertPlan.tiles[1].overlapTop > 0)

  const gridPlan = computeTreePrintPlan(7200, 920, 0.8)
  assert.equal(gridPlan.splitMode, 'grid')
  assert.ok(gridPlan.cols >= 2 && gridPlan.rows >= 2)
  // Seam continuity check: horizontal & vertical seam lines must align on the exact same poster coordinates
  const t00 = gridPlan.tiles[0]
  const t01 = gridPlan.tiles[1]
  const t10 = gridPlan.tiles[gridPlan.cols]
  assert.equal(
    t00.offsetX + PRINT_TILE_WIDTH - t00.seamRight,
    t01.offsetX + t01.seamLeft,
  )
  assert.equal(
    t00.offsetY + PRINT_TILE_HEIGHT - t00.seamBottom,
    t10.offsetY + t10.seamTop,
  )
  const lastTile = gridPlan.tiles[gridPlan.tiles.length - 1]
  assert.ok(lastTile.offsetX + PRINT_TILE_WIDTH >= gridPlan.posterWidth)
  assert.ok(lastTile.offsetY + PRINT_TILE_HEIGHT >= gridPlan.posterHeight)

  const fitScaleSingle = computeFitSinglePageScale(7200, 920)
  const fittedPlan = computeTreePrintPlan(7200, 920, fitScaleSingle)
  assert.equal(fittedPlan.splitMode, 'single')
} finally { await server.close() }

console.log('family data and living-profile validation checks passed')
