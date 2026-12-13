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
if (!app.includes('revealTree()') || !app.includes("next === 'family' ? revealTree()") || !styles.includes('.family-scroll.is-open') || !styles.includes('3750ms cubic-bezier')) throw new Error('Family scroll opening transition is missing')
if (!app.includes('family-title-curve') || !app.includes('familyTitleSize') || !app.includes('textAnchor="middle"') || !styles.includes('.family-banner-copy__title')) throw new Error('Scalable curved family banner copy is missing')
if (app.includes('family-tree__pillar')) throw new Error('Decorative pillar must not obstruct the family tree')
if (!styles.includes('@media print') || !app.includes('family-scroll__backdrop')) throw new Error('Printable family tree layout is missing')
if (!styles.includes('.family-scroll__roller { display: none !important; }')) throw new Error('Print layout must hide the decorative rollers')
const tablet = await readFile(new URL('../src/features/family/DigitalTabletPanel.tsx', import.meta.url), 'utf8')
const store = await readFile(new URL('../src/data/familyStore.ts', import.meta.url), 'utf8')
const s204Migration = await readFile(new URL('../../supabase/migrations/202612010001_s2_04_deceased_profiles.sql', import.meta.url), 'utf8')
if (!app.includes("setTab('tablet')") || !tablet.includes('buildGraveDirectionsUrl') || !store.includes('validateMemberDates') || !s204Migration.includes('set_deceased_hidden')) {
  throw new Error('S2-04 deceased profile and digital tablet checks failed')
}

const server = await createServer({ root: fileURLToPath(new URL('..',import.meta.url)), server: { middlewareMode: true }, appType: 'custom' })
try {
  const { validateMemberDates } = await server.ssrLoadModule('/src/data/familyStore.ts')
  const living = { birth_year: 1950, death_year: null, lunar_day: null, lunar_month: null, death_lunar_year: null, death_lunar_leap: false }
  assert.equal(validateMemberDates(living),null)
  for (const stale of [{ lunar_day: 1 },{ lunar_month: 6 },{ death_lunar_year: 2022 },{ death_lunar_leap: true }]) assert.notEqual(validateMemberDates({ ...living,...stale }),null)
} finally { await server.close() }

console.log('family data and living-profile validation checks passed')
