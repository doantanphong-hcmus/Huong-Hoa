import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { createClient } from '@supabase/supabase-js'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const envPath = path.resolve(__dirname, '../.env')

function loadEnv(filePath) {
  const raw = fs.readFileSync(filePath, 'utf8')
  const env = {}
  for (const line of raw.split(/\r?\n/)) {
    const trimmed = line.trim()
    if (!trimmed || trimmed.startsWith('#')) continue
    const idx = trimmed.indexOf('=')
    if (idx === -1) continue
    const key = trimmed.slice(0, idx).trim()
    let val = trimmed.slice(idx + 1).trim()
    if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
      val = val.slice(1, -1)
    }
    env[key] = val
  }
  return env
}

function makePortraitSvg(initials, bg = '#6f160f', fg = '#f8d47f') {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="180" height="220" viewBox="0 0 180 220"><rect width="180" height="220" rx="14" fill="${bg}"/><rect x="8" y="8" width="164" height="204" rx="10" fill="none" stroke="${fg}" stroke-width="2" opacity="0.65"/><circle cx="90" cy="78" r="34" fill="${fg}" opacity="0.22"/><text x="90" y="90" text-anchor="middle" font-family="Georgia,serif" font-size="34" font-weight="bold" fill="${fg}">${initials}</text><path d="M36 186c8-32 32-46 54-46s46 14 54 46" fill="${fg}" opacity="0.22"/></svg>`
  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`
}

const env = loadEnv(envPath)
const supabaseUrl = env.SUPABASE_URL
const serviceKey = env.SUPABASE_SECRET_KEY || env.SUPABASE_SERVICE_ROLE_KEY
if (!supabaseUrl || !serviceKey) {
  throw new Error('Missing SUPABASE_URL or SUPABASE_SECRET_KEY in server/.env')
}

const supabase = createClient(supabaseUrl, serviceKey, {
  auth: { autoRefreshToken: false, persistSession: false },
})

async function run() {
  const { data: existing, error: fetchErr } = await supabase
    .from('family_members')
    .select('id, owner_id, name, generation, birth_year, death_year')

  if (fetchErr) throw fetchErr
  if (!existing || existing.length === 0) {
    throw new Error('No existing family_members found to determine owner_id')
  }

  const ownerId = existing[0].owner_id
  const byName = new Map(existing.map((m) => [m.name, m]))

  async function ensureMember(spec) {
    const found = byName.get(spec.name)
    if (found) {
      const { error } = await supabase
        .from('family_members')
        .update({
          role: spec.role,
          generation: spec.generation,
          birth_year: spec.birth_year,
          death_year: spec.death_year,
          southern_rank: spec.southern_rank ?? null,
          father_id: spec.father_id ?? null,
          mother_id: spec.mother_id ?? null,
          spouse_id: spec.spouse_id ?? null,
          is_hidden: false,
        })
        .eq('id', found.id)
      if (error) throw error
      return found.id
    }
    const { data, error } = await supabase
      .from('family_members')
      .insert({
        owner_id: ownerId,
        name: spec.name,
        role: spec.role,
        generation: spec.generation,
        birth_year: spec.birth_year,
        death_year: spec.death_year,
        southern_rank: spec.southern_rank ?? null,
        father_id: spec.father_id ?? null,
        mother_id: spec.mother_id ?? null,
        spouse_id: spec.spouse_id ?? null,
        is_hidden: false,
      })
      .select('id')
      .single()
    if (error) throw error
    byName.set(spec.name, { id: data.id, owner_id: ownerId, ...spec })
    return data.id
  }

  async function setSpouse(idA, idB) {
    const { error: e1 } = await supabase.from('family_members').update({ spouse_id: idB }).eq('id', idA)
    if (e1) throw e1
    const { error: e2 } = await supabase.from('family_members').update({ spouse_id: idA }).eq('id', idB)
    if (e2) throw e2
  }

  async function upsertDeceased(memberId, profile) {
    const { error } = await supabase.from('deceased_profiles').upsert(
      {
        member_id: memberId,
        owner_id: ownerId,
        honorific: profile.honorific,
        portrait_url: profile.portrait_url,
        biography: profile.biography,
        grave_location: profile.grave_location,
        grave_map_url: profile.grave_map_url,
        favorite_foods: profile.favorite_foods,
        lunar_day: profile.lunar_day,
        lunar_month: profile.lunar_month,
        death_lunar_year: profile.death_lunar_year,
        death_lunar_leap: false,
        leap_policy: 'regular',
        eve_worship_time: '17:00',
        default_worship_time: '10:00',
      },
      { onConflict: 'member_id' },
    )
    if (error) throw error
  }

  // Gen 1
  const anId = await ensureMember({ name: 'Đoàn Văn An', role: 'Thủy tổ', generation: 1, birth_year: 1918, death_year: 1996 })
  const senId = await ensureMember({ name: 'Nguyễn Thị Sen', role: 'Thủy tổ', generation: 1, birth_year: 1922, death_year: 2004 })
  await setSpouse(anId, senId)

  // Gen 2
  const haiId = await ensureMember({ name: 'Đoàn Văn Hải', role: 'Trưởng nam', generation: 2, birth_year: 1945, death_year: 2019, southern_rank: 'Hai', father_id: anId, mother_id: senId })
  const maiId = await ensureMember({ name: 'Lê Thị Mai', role: 'Hôn phối', generation: 2, birth_year: 1948, death_year: null })
  await setSpouse(haiId, maiId)

  await ensureMember({ name: 'Đoàn Thị Ba', role: 'Trưởng nữ', generation: 2, birth_year: 1950, death_year: null, southern_rank: 'Ba', father_id: anId, mother_id: senId })

  const tuId = await ensureMember({ name: 'Đoàn Văn Tư', role: 'Thứ nam', generation: 2, birth_year: 1954, death_year: null, southern_rank: 'Tư', father_id: anId, mother_id: senId })
  const lienId = await ensureMember({ name: 'Phạm Thị Liên', role: 'Hôn phối', generation: 2, birth_year: 1956, death_year: null })
  await setSpouse(tuId, lienId)

  // Gen 3
  const khangId = await ensureMember({ name: 'Đoàn Minh Khang', role: 'Con trưởng', generation: 3, birth_year: 1974, death_year: null, southern_rank: 'Hai', father_id: haiId, mother_id: maiId })
  const lanId = await ensureMember({ name: 'Trần Ngọc Lan', role: 'Hôn phối', generation: 3, birth_year: 1976, death_year: null })
  await setSpouse(khangId, lanId)

  await ensureMember({ name: 'Đoàn Thị Thảo', role: 'Con gái', generation: 3, birth_year: 1978, death_year: null, southern_rank: 'Ba', father_id: haiId, mother_id: maiId })

  const baoId = await ensureMember({ name: 'Đoàn Gia Bảo', role: 'Con trai', generation: 3, birth_year: 1982, death_year: null, southern_rank: 'Hai', father_id: tuId, mother_id: lienId })
  const hanhId = await ensureMember({ name: 'Võ Thị Hạnh', role: 'Hôn phối', generation: 3, birth_year: 1984, death_year: null })
  await setSpouse(baoId, hanhId)

  // Gen 4
  const phongId = await ensureMember({ name: 'Đoàn Tấn Phong', role: 'Cháu đích tôn', generation: 4, birth_year: 1998, death_year: null, southern_rank: 'Hai', father_id: khangId, mother_id: lanId })
  const thuId = await ensureMember({ name: 'Nguyễn Minh Thư', role: 'Hôn phối', generation: 4, birth_year: 1999, death_year: null })
  await setSpouse(phongId, thuId)

  await ensureMember({ name: 'Đoàn Thu Hương', role: 'Cháu nội', generation: 4, birth_year: 2001, death_year: null, southern_rank: 'Ba', father_id: khangId, mother_id: lanId })
  await ensureMember({ name: 'Đoàn Quốc Anh', role: 'Cháu nội', generation: 4, birth_year: 2008, death_year: null, southern_rank: 'Hai', father_id: baoId, mother_id: hanhId })

  // Gen 5
  await ensureMember({ name: 'Đoàn Gia Huy', role: 'Chắt nội', generation: 5, birth_year: 2022, death_year: null, southern_rank: 'Hai', father_id: phongId, mother_id: thuId })
  await ensureMember({ name: 'Đoàn Bảo Ngọc', role: 'Chắt nội', generation: 5, birth_year: 2024, death_year: null, southern_rank: 'Ba', father_id: phongId, mother_id: thuId })

  // Deceased profiles with full portraits, GPS, favorite foods, and lunar dates
  await upsertDeceased(anId, {
    honorific: 'Ông Cố',
    portrait_url: makePortraitSvg('ĐVA', '#5d1810', '#f6d687'),
    biography: 'Thủy tổ chi họ Đoàn tại miền Nam, cả đời cần kiệm, dạy con cháu giữ nếp gia phong và chữ hiếu.',
    grave_location: 'Nghĩa trang Bình Hưng Hòa, Khu A1, Hàng 3, TP.HCM',
    grave_map_url: '10.7769, 106.7009',
    favorite_foods: ['Bánh tét', 'Thịt kho hột vịt', 'Trà sen'],
    lunar_day: 30,
    lunar_month: 6,
    death_lunar_year: 1996,
  })

  await upsertDeceased(senId, {
    honorific: 'Bà Cố',
    portrait_url: makePortraitSvg('NTS', '#3b512a', '#f8ead0'),
    biography: 'Hiền thê của cụ Đoàn Văn An, chăm lo hương khói tổ tiên và gắn kết anh em con cháu nhiều thế hệ.',
    grave_location: 'Nghĩa trang Bình Hưng Hòa, Khu A1, Hàng 3 (cạnh phần mộ Cụ Ông), TP.HCM',
    grave_map_url: '10.7769, 106.7011',
    favorite_foods: ['Chè trôi nước', 'Bánh ít trần', 'Hoa huệ trắng'],
    lunar_day: 15,
    lunar_month: 8,
    death_lunar_year: 2004,
  })

  await upsertDeceased(haiId, {
    honorific: 'Ông Hai',
    portrait_url: makePortraitSvg('ĐVH', '#4a3519', '#f7dfb0'),
    biography: 'Trưởng nam đời thứ hai, người gìn giữ gia phả và tổ chức các dịp giỗ chạp hàng năm của dòng họ.',
    grave_location: 'Hoa viên Nghĩa trang Bình Dương, Khu B2, Lô 14',
    grave_map_url: '11.1456, 106.6472',
    favorite_foods: ['Cá lóc kho tộ', 'Canh chua bông điên điển', 'Cà phê sữa đá'],
    lunar_day: 10,
    lunar_month: 11,
    death_lunar_year: 2019,
  })

  console.log('Seeded 5 generations successfully for owner:', ownerId)
}

run().catch((err) => {
  console.error(err)
  process.exit(1)
})
