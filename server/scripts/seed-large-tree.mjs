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

/**
 * Large 6-generation family tree dataset (~90 members total when merged with seed-5gen)
 * designed to stress-test tree layout, filtering, zooming, and print pagination/scaling.
 */
export const LARGE_TREE_MEMBERS = [
  // Branch 0 (Gen 2-6, eldest branch so tree reaches 6 generations)
  { key: 'dai', name: 'Đoàn Văn Đại', role: 'Bác cả', generation: 2, birth_year: 1938, death_year: 2012, southern_rank: 'Hai', fatherKey: '@an', motherKey: '@sen' },
  { key: 'be', name: 'Trần Thị Bé', role: 'Hôn phối', generation: 2, birth_year: 1940, death_year: 2015, spouseKey: 'dai' },

  { key: 'thanh', name: 'Đoàn Văn Thành', role: 'Con trưởng', generation: 3, birth_year: 1960, death_year: 2022, southern_rank: 'Hai', fatherKey: 'dai', motherKey: 'be' },
  { key: 'hong', name: 'Nguyễn Thị Hồng', role: 'Hôn phối', generation: 3, birth_year: 1962, death_year: null, spouseKey: 'thanh' },
  { key: 'le', name: 'Đoàn Thị Lệ', role: 'Con gái', generation: 3, birth_year: 1963, death_year: null, southern_rank: 'Ba', fatherKey: 'dai', motherKey: 'be' },
  { key: 'toan', name: 'Lê Văn Toàn', role: 'Hôn phối', generation: 3, birth_year: 1961, death_year: null, spouseKey: 'le' },
  { key: 'nghia', name: 'Đoàn Văn Nghĩa', role: 'Con thứ', generation: 3, birth_year: 1966, death_year: null, southern_rank: 'Tư', fatherKey: 'dai', motherKey: 'be' },
  { key: 'tuyet', name: 'Phạm Thị Tuyết', role: 'Hôn phối', generation: 3, birth_year: 1968, death_year: null, spouseKey: 'nghia' },

  { key: 'tuan', name: 'Đoàn Minh Tuấn', role: 'Cháu nội', generation: 4, birth_year: 1982, death_year: null, southern_rank: 'Hai', fatherKey: 'thanh', motherKey: 'hong' },
  { key: 'bich', name: 'Võ Ngọc Bích', role: 'Hôn phối', generation: 4, birth_year: 1984, death_year: null, spouseKey: 'tuan' },
  { key: 'linh', name: 'Đoàn Thị Mỹ Linh', role: 'Cháu nội', generation: 4, birth_year: 1985, death_year: null, southern_rank: 'Ba', fatherKey: 'thanh', motherKey: 'hong' },
  { key: 'danh', name: 'Trương Công Danh', role: 'Hôn phối', generation: 4, birth_year: 1983, death_year: null, spouseKey: 'linh' },
  { key: 'quan', name: 'Đoàn Minh Quân', role: 'Cháu nội', generation: 4, birth_year: 1988, death_year: null, southern_rank: 'Tư', fatherKey: 'thanh', motherKey: 'hong' },
  { key: 'phuong_h', name: 'Huỳnh Thị Phương', role: 'Hôn phối', generation: 4, birth_year: 1990, death_year: null, spouseKey: 'quan' },
  { key: 'tam_le', name: 'Lê Thị Thanh Tâm', role: 'Cháu ngoại', generation: 4, birth_year: 1986, death_year: null, southern_rank: 'Hai', fatherKey: 'toan', motherKey: 'le' },
  { key: 'huy_p', name: 'Phan Quốc Huy', role: 'Hôn phối', generation: 4, birth_year: 1985, death_year: null, spouseKey: 'tam_le' },
  { key: 'phuc_le', name: 'Lê Hoàng Phúc', role: 'Cháu ngoại', generation: 4, birth_year: 1989, death_year: null, southern_rank: 'Ba', fatherKey: 'toan', motherKey: 'le' },
  { key: 'trung', name: 'Đoàn Văn Trung', role: 'Cháu nội', generation: 4, birth_year: 1990, death_year: null, southern_rank: 'Hai', fatherKey: 'nghia', motherKey: 'tuyet' },
  { key: 'tu_dang', name: 'Đặng Thị Cẩm Tú', role: 'Hôn phối', generation: 4, birth_year: 1992, death_year: null, spouseKey: 'trung' },
  { key: 'tran_bao', name: 'Đoàn Thị Bảo Trân', role: 'Cháu nội', generation: 4, birth_year: 1994, death_year: null, southern_rank: 'Ba', fatherKey: 'nghia', motherKey: 'tuyet' },

  { key: 'kiet', name: 'Đoàn Gia Kiệt', role: 'Chắt nội', generation: 5, birth_year: 2004, death_year: null, southern_rank: 'Hai', fatherKey: 'tuan', motherKey: 'bich' },
  { key: 'han_n', name: 'Nguyễn Ngọc Hân', role: 'Hôn phối', generation: 5, birth_year: 2005, death_year: null, spouseKey: 'kiet' },
  { key: 'nhi', name: 'Đoàn Ngọc Nhi', role: 'Chắt nội', generation: 5, birth_year: 2008, death_year: null, southern_rank: 'Ba', fatherKey: 'tuan', motherKey: 'bich' },
  { key: 'long_tr', name: 'Trương Bảo Long', role: 'Chắt', generation: 5, birth_year: 2009, death_year: null, southern_rank: 'Hai', fatherKey: 'danh', motherKey: 'linh' },
  { key: 'chau_tr', name: 'Trương Minh Châu', role: 'Chắt', generation: 5, birth_year: 2012, death_year: null, southern_rank: 'Ba', fatherKey: 'danh', motherKey: 'linh' },
  { key: 'khoi', name: 'Đoàn Minh Khôi', role: 'Chắt nội', generation: 5, birth_year: 2014, death_year: null, southern_rank: 'Hai', fatherKey: 'quan', motherKey: 'phuong_h' },
  { key: 'vy', name: 'Đoàn Thảo Vy', role: 'Chắt nội', generation: 5, birth_year: 2017, death_year: null, southern_rank: 'Ba', fatherKey: 'quan', motherKey: 'phuong_h' },
  { key: 'khanh_p', name: 'Phan Gia Khánh', role: 'Chắt', generation: 5, birth_year: 2011, death_year: null, southern_rank: 'Hai', fatherKey: 'huy_p', motherKey: 'tam_le' },
  { key: 'nhat_minh', name: 'Đoàn Nhật Minh', role: 'Chắt nội', generation: 5, birth_year: 2018, death_year: null, southern_rank: 'Hai', fatherKey: 'trung', motherKey: 'tu_dang' },
  { key: 'an_nhien', name: 'Đoàn An Nhiên', role: 'Chắt nội', generation: 5, birth_year: 2021, death_year: null, southern_rank: 'Ba', fatherKey: 'trung', motherKey: 'tu_dang' },

  // Gen 6
  { key: 'thien_an', name: 'Đoàn Thiên Ân', role: 'Chút nội', generation: 6, birth_year: 2025, death_year: null, southern_rank: 'Hai', fatherKey: 'kiet', motherKey: 'han_n' },

  // Expand existing Hai + Mai branch
  { key: 'dat_lam', name: 'Lâm Quốc Đạt', role: 'Hôn phối', generation: 3, birth_year: 1976, death_year: null, spouseKey: '@thao' },
  { key: 'tri', name: 'Đoàn Minh Trí', role: 'Con thứ', generation: 3, birth_year: 1980, death_year: null, southern_rank: 'Tư', fatherKey: '@hai', motherKey: '@mai' },
  { key: 'ngoc_ly', name: 'Lý Thị Ngọc', role: 'Hôn phối', generation: 3, birth_year: 1982, death_year: null, spouseKey: 'tri' },
  { key: 'nhat_nam', name: 'Đoàn Nhật Nam', role: 'Cháu nội', generation: 4, birth_year: 2004, death_year: null, southern_rank: 'Tư', fatherKey: '@khang', motherKey: '@lan' },
  { key: 'thao_nguyen', name: 'Lâm Thảo Nguyên', role: 'Cháu ngoại', generation: 4, birth_year: 2003, death_year: null, southern_rank: 'Hai', fatherKey: 'dat_lam', motherKey: '@thao' },
  { key: 'gia_thinh', name: 'Lâm Gia Thịnh', role: 'Cháu ngoại', generation: 4, birth_year: 2007, death_year: null, southern_rank: 'Ba', fatherKey: 'dat_lam', motherKey: '@thao' },
  { key: 'bao_anh', name: 'Đoàn Bảo Anh', role: 'Cháu nội', generation: 4, birth_year: 2006, death_year: null, southern_rank: 'Hai', fatherKey: 'tri', motherKey: 'ngoc_ly' },
  { key: 'minh_khoa', name: 'Đoàn Minh Khoa', role: 'Cháu nội', generation: 4, birth_year: 2010, death_year: null, southern_rank: 'Ba', fatherKey: 'tri', motherKey: 'ngoc_ly' },

  // Expand existing Ba branch
  { key: 'hung_ba', name: 'Nguyễn Văn Hùng', role: 'Hôn phối', generation: 2, birth_year: 1948, death_year: 2018, spouseKey: '@ba' },
  { key: 'tam_ng', name: 'Nguyễn Minh Tâm', role: 'Con trưởng', generation: 3, birth_year: 1974, death_year: null, southern_rank: 'Hai', fatherKey: 'hung_ba', motherKey: '@ba' },
  { key: 'yen', name: 'Hoàng Thị Yến', role: 'Hôn phối', generation: 3, birth_year: 1976, death_year: null, spouseKey: 'tam_ng' },
  { key: 'nga', name: 'Nguyễn Thị Hạnh Nga', role: 'Con gái', generation: 3, birth_year: 1977, death_year: null, southern_rank: 'Ba', fatherKey: 'hung_ba', motherKey: '@ba' },
  { key: 'dung_cao', name: 'Cao Văn Dũng', role: 'Hôn phối', generation: 3, birth_year: 1975, death_year: null, spouseKey: 'nga' },
  { key: 'viet', name: 'Nguyễn Quốc Việt', role: 'Con thứ', generation: 3, birth_year: 1980, death_year: null, southern_rank: 'Tư', fatherKey: 'hung_ba', motherKey: '@ba' },
  { key: 'dung_dang', name: 'Đặng Thị Dung', role: 'Hôn phối', generation: 3, birth_year: 1982, death_year: null, spouseKey: 'viet' },
  { key: 'hoang_anh', name: 'Nguyễn Hoàng Anh', role: 'Cháu ngoại', generation: 4, birth_year: 2000, death_year: null, southern_rank: 'Hai', fatherKey: 'tam_ng', motherKey: 'yen' },
  { key: 'ha_tran', name: 'Trần Thu Hà', role: 'Hôn phối', generation: 4, birth_year: 2001, death_year: null, spouseKey: 'hoang_anh' },
  { key: 'thien_ng', name: 'Nguyễn Minh Thiện', role: 'Cháu ngoại', generation: 4, birth_year: 2004, death_year: null, southern_rank: 'Ba', fatherKey: 'tam_ng', motherKey: 'yen' },
  { key: 'duc_cao', name: 'Cao Minh Đức', role: 'Cháu ngoại', generation: 4, birth_year: 2002, death_year: null, southern_rank: 'Hai', fatherKey: 'dung_cao', motherKey: 'nga' },
  { key: 'mai_cao', name: 'Cao Ngọc Mai', role: 'Cháu ngoại', generation: 4, birth_year: 2006, death_year: null, southern_rank: 'Ba', fatherKey: 'dung_cao', motherKey: 'nga' },
  { key: 'chi_ng', name: 'Nguyễn Thảo Chi', role: 'Cháu ngoại', generation: 4, birth_year: 2008, death_year: null, southern_rank: 'Hai', fatherKey: 'viet', motherKey: 'dung_dang' },
  { key: 'gia_phuc', name: 'Nguyễn Gia Phúc', role: 'Chắt', generation: 5, birth_year: 2024, death_year: null, southern_rank: 'Hai', fatherKey: 'hoang_anh', motherKey: 'ha_tran' },

  // Expand existing Tu + Lien branch
  { key: 'ngoc_anh', name: 'Đoàn Thị Ngọc Ánh', role: 'Con gái', generation: 3, birth_year: 1985, death_year: null, southern_rank: 'Ba', fatherKey: '@tu', motherKey: '@lien' },
  { key: 'kien', name: 'Bùi Văn Kiên', role: 'Hôn phối', generation: 3, birth_year: 1983, death_year: null, spouseKey: 'ngoc_anh' },
  { key: 'gia_hung', name: 'Đoàn Gia Hưng', role: 'Con thứ', generation: 3, birth_year: 1988, death_year: null, southern_rank: 'Tư', fatherKey: '@tu', motherKey: '@lien' },
  { key: 'kim_phan', name: 'Phan Thị Kim', role: 'Hôn phối', generation: 3, birth_year: 1990, death_year: null, spouseKey: 'gia_hung' },
  { key: 'ngoc_phuong', name: 'Đoàn Ngọc Phương', role: 'Cháu nội', generation: 4, birth_year: 2012, death_year: null, southern_rank: 'Ba', fatherKey: '@bao', motherKey: '@hanh' },
  { key: 'gia_han', name: 'Bùi Gia Hân', role: 'Cháu ngoại', generation: 4, birth_year: 2011, death_year: null, southern_rank: 'Hai', fatherKey: 'kien', motherKey: 'ngoc_anh' },
  { key: 'anh_khoa', name: 'Bùi Anh Khoa', role: 'Cháu ngoại', generation: 4, birth_year: 2015, death_year: null, southern_rank: 'Ba', fatherKey: 'kien', motherKey: 'ngoc_anh' },
  { key: 'kha_han', name: 'Đoàn Khả Hân', role: 'Cháu nội', generation: 4, birth_year: 2016, death_year: null, southern_rank: 'Hai', fatherKey: 'gia_hung', motherKey: 'kim_phan' },

  // New Gen 2 sibling branches: Nam, Sau, Bay
  { key: 'nam', name: 'Đoàn Văn Năm', role: 'Thứ nam', generation: 2, birth_year: 1956, death_year: 2021, southern_rank: 'Năm', fatherKey: '@an', motherKey: '@sen' },
  { key: 'hoa', name: 'Trần Thị Hoa', role: 'Hôn phối', generation: 2, birth_year: 1958, death_year: null, spouseKey: 'nam' },
  { key: 'sau', name: 'Đoàn Thị Sáu', role: 'Thứ nữ', generation: 2, birth_year: 1958, death_year: null, southern_rank: 'Sáu', fatherKey: '@an', motherKey: '@sen' },
  { key: 'minh_le', name: 'Lê Hoàng Minh', role: 'Hôn phối', generation: 2, birth_year: 1955, death_year: 2020, spouseKey: 'sau' },
  { key: 'bay', name: 'Đoàn Văn Bảy', role: 'Thứ nam', generation: 2, birth_year: 1961, death_year: null, southern_rank: 'Bảy', fatherKey: '@an', motherKey: '@sen' },
  { key: 'lan_anh', name: 'Ngô Thị Lan Anh', role: 'Hôn phối', generation: 2, birth_year: 1963, death_year: null, spouseKey: 'bay' },

  { key: 'tung', name: 'Đoàn Văn Tùng', role: 'Con trưởng', generation: 3, birth_year: 1980, death_year: null, southern_rank: 'Hai', fatherKey: 'nam', motherKey: 'hoa' },
  { key: 'mai_phuong', name: 'Vũ Thị Mai Phương', role: 'Hôn phối', generation: 3, birth_year: 1982, death_year: null, spouseKey: 'tung' },
  { key: 'thuy', name: 'Đoàn Thị Thu Thủy', role: 'Con gái', generation: 3, birth_year: 1983, death_year: null, southern_rank: 'Ba', fatherKey: 'nam', motherKey: 'hoa' },
  { key: 'son_ho', name: 'Hồ Văn Sơn', role: 'Hôn phối', generation: 3, birth_year: 1981, death_year: null, spouseKey: 'thuy' },
  { key: 'dat_doan', name: 'Đoàn Văn Đạt', role: 'Con thứ', generation: 3, birth_year: 1986, death_year: null, southern_rank: 'Tư', fatherKey: 'nam', motherKey: 'hoa' },
  { key: 'ha_trinh', name: 'Trịnh Thị Hà', role: 'Hôn phối', generation: 3, birth_year: 1988, death_year: null, spouseKey: 'dat_doan' },

  { key: 'bich_ngoc', name: 'Lê Thị Bích Ngọc', role: 'Con trưởng', generation: 3, birth_year: 1982, death_year: null, southern_rank: 'Hai', fatherKey: 'minh_le', motherKey: 'sau' },
  { key: 'long_dinh', name: 'Đinh Văn Long', role: 'Hôn phối', generation: 3, birth_year: 1980, death_year: null, spouseKey: 'bich_ngoc' },
  { key: 'hoang_nam', name: 'Lê Hoàng Nam', role: 'Con thứ', generation: 3, birth_year: 1985, death_year: null, southern_rank: 'Ba', fatherKey: 'minh_le', motherKey: 'sau' },
  { key: 'thao_duong', name: 'Dương Thị Thảo', role: 'Hôn phối', generation: 3, birth_year: 1987, death_year: null, spouseKey: 'hoang_nam' },

  { key: 'thanh_phong', name: 'Đoàn Thanh Phong', role: 'Con trưởng', generation: 3, birth_year: 1986, death_year: null, southern_rank: 'Hai', fatherKey: 'bay', motherKey: 'lan_anh' },
  { key: 'diep', name: 'Phạm Ngọc Diệp', role: 'Hôn phối', generation: 3, birth_year: 1988, death_year: null, spouseKey: 'thanh_phong' },
  { key: 'thanh_tu', name: 'Đoàn Thanh Tú', role: 'Con thứ', generation: 3, birth_year: 1990, death_year: null, southern_rank: 'Ba', fatherKey: 'bay', motherKey: 'lan_anh' },

  { key: 'bao_lam', name: 'Đoàn Bảo Lâm', role: 'Cháu nội', generation: 4, birth_year: 2005, death_year: null, southern_rank: 'Hai', fatherKey: 'tung', motherKey: 'mai_phuong' },
  { key: 'khai_hoan', name: 'Đoàn Khải Hoàn', role: 'Cháu nội', generation: 4, birth_year: 2009, death_year: null, southern_rank: 'Ba', fatherKey: 'tung', motherKey: 'mai_phuong' },
  { key: 'minh_quang', name: 'Hồ Minh Quang', role: 'Cháu ngoại', generation: 4, birth_year: 2008, death_year: null, southern_rank: 'Hai', fatherKey: 'son_ho', motherKey: 'thuy' },
  { key: 'ngoc_anh_ho', name: 'Hồ Ngọc Anh', role: 'Cháu ngoại', generation: 4, birth_year: 2012, death_year: null, southern_rank: 'Ba', fatherKey: 'son_ho', motherKey: 'thuy' },
  { key: 'hai_dang', name: 'Đoàn Hải Đăng', role: 'Cháu nội', generation: 4, birth_year: 2014, death_year: null, southern_rank: 'Hai', fatherKey: 'dat_doan', motherKey: 'ha_trinh' },
  { key: 'gia_bao_dinh', name: 'Đinh Gia Bảo', role: 'Cháu ngoại', generation: 4, birth_year: 2007, death_year: null, southern_rank: 'Hai', fatherKey: 'long_dinh', motherKey: 'bich_ngoc' },
  { key: 'ngoc_ha_dinh', name: 'Đinh Ngọc Hà', role: 'Cháu ngoại', generation: 4, birth_year: 2011, death_year: null, southern_rank: 'Ba', fatherKey: 'long_dinh', motherKey: 'bich_ngoc' },
  { key: 'minh_khang_le', name: 'Lê Minh Khang', role: 'Cháu ngoại', generation: 4, birth_year: 2013, death_year: null, southern_rank: 'Hai', fatherKey: 'hoang_nam', motherKey: 'thao_duong' },
  { key: 'thien_nhan', name: 'Đoàn Thiện Nhân', role: 'Cháu nội', generation: 4, birth_year: 2015, death_year: null, southern_rank: 'Hai', fatherKey: 'thanh_phong', motherKey: 'diep' },
  { key: 'bao_chau', name: 'Đoàn Bảo Châu', role: 'Cháu nội', generation: 4, birth_year: 2019, death_year: null, southern_rank: 'Ba', fatherKey: 'thanh_phong', motherKey: 'diep' },
]

export const LARGE_TREE_DECEASED = [
  {
    key: 'dai',
    honorific: 'Bác Cả',
    initials: 'ĐVĐ',
    bg: '#5d1810',
    biography: 'Trưởng nam chi cả đời thứ 2, giữ nghề dạy học và lập hương ước dòng họ.',
    grave_location: 'Nghĩa trang Bình Hưng Hòa, Khu A2, Hàng 5, TP.HCM',
    grave_map_url: '10.7774, 106.7014',
    favorite_foods: ['Bánh chưng', 'Gà luộc lá chanh'],
    lunar_day: 12,
    lunar_month: 3,
    death_lunar_year: 2012,
  },
  {
    key: 'be',
    honorific: 'Bác Gái Cả',
    initials: 'TTB',
    bg: '#3b512a',
    biography: 'Hiền thê bác cả Đoàn Văn Đại, đảm đang việc họ hàng lễ tết.',
    grave_location: 'Nghĩa trang Bình Hưng Hòa, Khu A2, Hàng 5, TP.HCM',
    grave_map_url: '10.7774, 106.7016',
    favorite_foods: ['Chè đậu xanh', 'Xôi gấc'],
    lunar_day: 24,
    lunar_month: 7,
    death_lunar_year: 2015,
  },
  {
    key: 'thanh',
    honorific: 'Anh Cả Thành',
    initials: 'ĐVT',
    bg: '#4a3519',
    biography: 'Con trưởng nhánh bác cả, gắn bó với quê hương và công tác khuyến học.',
    grave_location: 'Hoa viên Nghĩa trang Bình Dương, Khu C1, Lô 8',
    grave_map_url: '11.1460, 106.6480',
    favorite_foods: ['Thịt kho tàu', 'Trà lài'],
    lunar_day: 5,
    lunar_month: 9,
    death_lunar_year: 2022,
  },
  {
    key: 'hung_ba',
    honorific: 'Dượng Ba',
    initials: 'NVH',
    bg: '#3f3024',
    biography: 'Phu quân cô Đoàn Thị Ba, hiền hòa và thương yêu con cháu.',
    grave_location: 'Nghĩa trang Đa Phước, Khu B, TP.HCM',
    grave_map_url: '10.6780, 106.6632',
    favorite_foods: ['Canh khổ qua', 'Cơm tấm'],
    lunar_day: 19,
    lunar_month: 4,
    death_lunar_year: 2018,
  },
  {
    key: 'nam',
    honorific: 'Chú Năm',
    initials: 'ĐVN',
    bg: '#5a2217',
    biography: 'Thứ nam đời thứ 2, luôn đứng ra kết nối các chi họ dịp giỗ tổ.',
    grave_location: 'Hoa viên Nghĩa trang Bình Dương, Khu B4, Lô 21',
    grave_map_url: '11.1459, 106.6475',
    favorite_foods: ['Lẩu mắm', 'Bánh xèo'],
    lunar_day: 22,
    lunar_month: 10,
    death_lunar_year: 2021,
  },
  {
    key: 'minh_le',
    honorific: 'Dượng Sáu',
    initials: 'LHM',
    bg: '#2f4627',
    biography: 'Phu quân cô Đoàn Thị Sáu, tận tụy chăm lo gia đình và con cháu.',
    grave_location: 'Nghĩa trang Đa Phước, Khu C, TP.HCM',
    grave_map_url: '10.6785, 106.6638',
    favorite_foods: ['Vịt nấu chao', 'Trà đá'],
    lunar_day: 8,
    lunar_month: 2,
    death_lunar_year: 2020,
  },
]

const ANCHOR_NAMES = {
  '@an': 'Đoàn Văn An',
  '@sen': 'Nguyễn Thị Sen',
  '@hai': 'Đoàn Văn Hải',
  '@mai': 'Lê Thị Mai',
  '@ba': 'Đoàn Thị Ba',
  '@tu': 'Đoàn Văn Tư',
  '@lien': 'Phạm Thị Liên',
  '@khang': 'Đoàn Minh Khang',
  '@lan': 'Trần Ngọc Lan',
  '@thao': 'Đoàn Thị Thảo',
  '@bao': 'Đoàn Gia Bảo',
  '@hanh': 'Võ Thị Hạnh',
}

async function run() {
  const env = loadEnv(envPath)
  const supabaseUrl = env.SUPABASE_URL
  const serviceKey = env.SUPABASE_SECRET_KEY || env.SUPABASE_SERVICE_ROLE_KEY
  if (!supabaseUrl || !serviceKey) {
    throw new Error('Missing SUPABASE_URL or SUPABASE_SECRET_KEY in server/.env')
  }

  const supabase = createClient(supabaseUrl, serviceKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  })

  const { data: existing, error: fetchErr } = await supabase
    .from('family_members')
    .select('id, owner_id, name, generation, birth_year, death_year')

  if (fetchErr) throw fetchErr
  if (!existing?.length) throw new Error('No existing family_members found')

  const ownerId = existing[0].owner_id
  const byName = new Map(existing.filter((m) => m.owner_id === ownerId).map((m) => [m.name, m]))
  const idByKey = new Map()
  for (const [anchorKey, name] of Object.entries(ANCHOR_NAMES)) {
    const found = byName.get(name)
    if (found) idByKey.set(anchorKey, found.id)
  }

  for (const spec of LARGE_TREE_MEMBERS) {
    const fatherId = spec.fatherKey ? (idByKey.get(spec.fatherKey) ?? null) : null
    const motherId = spec.motherKey ? (idByKey.get(spec.motherKey) ?? null) : null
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
          father_id: fatherId,
          mother_id: motherId,
        })
        .eq('id', found.id)
      if (error) throw error
      idByKey.set(spec.key, found.id)
    } else {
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
          father_id: fatherId,
          mother_id: motherId,
        })
        .select('id')
        .single()
      if (error) throw error
      idByKey.set(spec.key, data.id)
    }
  }

  for (const spec of LARGE_TREE_MEMBERS) {
    if (!spec.spouseKey) continue
    const aId = idByKey.get(spec.key)
    const bId = idByKey.get(spec.spouseKey)
    if (!aId || !bId) continue
    await supabase.from('family_members').update({ spouse_id: bId }).eq('id', aId)
    await supabase.from('family_members').update({ spouse_id: aId }).eq('id', bId)
  }

  for (const profile of LARGE_TREE_DECEASED) {
    const memberId = idByKey.get(profile.key)
    if (!memberId) continue
    const { error } = await supabase.from('deceased_profiles').upsert(
      {
        member_id: memberId,
        owner_id: ownerId,
        honorific: profile.honorific,
        portrait_url: makePortraitSvg(profile.initials, profile.bg),
        biography: profile.biography,
        grave_location: profile.grave_location,
        grave_map_url: profile.grave_map_url,
        lunar_day: profile.lunar_day,
        lunar_month: profile.lunar_month,
        death_lunar_year: profile.death_lunar_year,
        death_lunar_leap: false,
        leap_policy: 'regular',
        eve_worship_time: '17:00',
        default_worship_time: '10:00',
        is_hidden: false,
      },
      { onConflict: 'member_id' },
    )
    if (error) throw error
    for (const foodName of profile.favorite_foods) {
      await supabase
        .from('favorite_foods')
        .upsert(
          { member_id: memberId, owner_id: ownerId, name: foodName },
          { onConflict: 'member_id,name' },
        )
    }
  }

  console.log(`Seeded ${LARGE_TREE_MEMBERS.length} expanded members for owner:`, ownerId)
}

if (import.meta.url === `file://${process.argv[1]}`) {
  run().catch((err) => {
    console.error(err)
    process.exit(1)
  })
}
