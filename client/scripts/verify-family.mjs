import { readFile } from 'node:fs/promises'

const app = await readFile(new URL('../src/features/family/FamilyPage.tsx', import.meta.url), 'utf8')
const root = await readFile(new URL('../src/app/App.tsx', import.meta.url), 'utf8')
const migration = await readFile(new URL('../../supabase/migrations/202611280001_mvp_family.sql', import.meta.url), 'utf8')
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
if (!root.includes('loadFamily()') || !root.includes('saveFamilyMember(member)') || !migration.includes('seed_mvp_family()')) throw new Error('Family storage is not wired')
if (!app.includes("setTab('tablet')") || !tablet.includes('buildGraveDirectionsUrl') || !store.includes('validateMemberDates') || !s204Migration.includes('set_deceased_hidden')) {
  throw new Error('S2-04 deceased profile and digital tablet checks failed')
}

console.log('family data check passed')
