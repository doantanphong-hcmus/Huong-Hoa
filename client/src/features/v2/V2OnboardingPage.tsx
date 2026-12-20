import { useRef, useState } from 'react'
import OnboardingShell from '../../components/OnboardingShell'
import { CITIES, PROVINCES } from '../plans/checkout'
import {
  V2ApiError,
  v2FamiliesApi,
  type V2FamilySummary,
  type V2MemorialPreview,
  type V2RegionDialect,
} from '../../lib/v2Api'
import { focusField } from './formUx'

export default function V2OnboardingPage({
  onBack,
  onLogout,
  onCreated,
}: {
  onBack: () => void
  onLogout: () => void
  onCreated: (family: V2FamilySummary) => void
}) {
  const [name, setName] = useState('')
  const [lineage, setLineage] = useState('')
  const [hometown, setHometown] = useState('')
  const [dialect, setDialect] = useState<V2RegionDialect>('south')
  const [address, setAddress] = useState('')

  const [addAncestor, setAddAncestor] = useState(true)
  const [ancName, setAncName] = useState('')
  const [ancHonorific, setAncHonorific] = useState('Ông Nội')
  const [ancGender, setAncGender] = useState<'male' | 'female'>('male')
  const [ancDay, setAncDay] = useState('15')
  const [ancMonth, setAncMonth] = useState('7')
  const [ancYear, setAncYear] = useState('')

  const [fieldErrors, setFieldErrors] = useState<Record<string, string | undefined>>({})
  const [formError, setFormError] = useState('')
  const [busy, setBusy] = useState(false)
  const [createdResult, setCreatedResult] = useState<{
    family: V2FamilySummary
    preview: V2MemorialPreview | null
  } | null>(null)

  const nameRef = useRef<HTMLInputElement>(null)
  const ancNameRef = useRef<HTMLInputElement>(null)
  const dayRef = useRef<HTMLInputElement>(null)
  const monthRef = useRef<HTMLInputElement>(null)
  const yearRef = useRef<HTMLInputElement>(null)

  const submit = async (event: React.FormEvent) => {
    event.preventDefault()
    if (busy) return
    const next: Record<string, string> = {}
    if (name.trim().length < 2) {
      next.name = 'Vui lòng nhập tên gia đình / chi họ (từ 2 ký tự trở lên).'
    }
    if (addAncestor) {
      if (ancName.trim().length < 2 || /\d/.test(ancName)) {
        next.ancestor_full_name = 'Họ tên vị tiền nhân cần từ 2 chữ cái và không chứa chữ số.'
      }
      const d = Number(ancDay)
      const m = Number(ancMonth)
      if (!Number.isInteger(d) || d < 1 || d > 30) next.death_lunar_day = 'Ngày âm lịch từ 1 đến 30.'
      if (!Number.isInteger(m) || m < 1 || m > 12) next.death_lunar_month = 'Tháng âm lịch từ 1 đến 12.'
      if (ancYear.trim()) {
        const y = Number(ancYear)
        if (!Number.isInteger(y) || y < 1800 || y > new Date().getFullYear()) {
          next.death_lunar_year = `Năm mất từ 1800 đến ${new Date().getFullYear()}.`
        }
      }
    }

    const firstKey = ['name', 'ancestor_full_name', 'death_lunar_day', 'death_lunar_month', 'death_lunar_year'].find(
      (k) => next[k],
    )
    if (firstKey) {
      setFieldErrors(next)
      focusField(
        {
          name: nameRef,
          ancestor_full_name: ancNameRef,
          death_lunar_day: dayRef,
          death_lunar_month: monthRef,
          death_lunar_year: yearRef,
        },
        firstKey,
      )
      return
    }

    setBusy(true)
    setFieldErrors({})
    setFormError('')
    try {
      const res = await v2FamiliesApi.create({
        name: name.trim(),
        lineage_name: lineage.trim() || undefined,
        hometown: hometown || undefined,
        region_dialect: dialect,
        ancestral_house_address: address.trim() || undefined,
        ...(addAncestor
          ? {
              first_ancestor: {
                full_name: ancName.trim(),
                honorific: ancHonorific.trim() || undefined,
                gender: ancGender,
                death_lunar_day: Number(ancDay),
                death_lunar_month: Number(ancMonth),
                ...(ancYear.trim() ? { death_lunar_year: Number(ancYear) } : {}),
              },
            }
          : {}),
      })
      setCreatedResult({ family: res.family, preview: res.first_memorial_preview })
    } catch (err) {
      if (err instanceof V2ApiError && err.field) {
        setFieldErrors({ [err.field]: err.message })
        focusField(
          {
            name: nameRef,
            ancestor_full_name: ancNameRef,
            death_lunar_day: dayRef,
            death_lunar_month: monthRef,
            death_lunar_year: yearRef,
          },
          err.field,
        )
      } else {
        setFormError(err instanceof Error ? err.message : 'Chưa tạo được gia đình.')
      }
    } finally {
      setBusy(false)
    }
  }

  if (createdResult) {
    const { family, preview } = createdResult
    return (
      <OnboardingShell actions={<button type="button" className="onb-link" onClick={onLogout}>Đăng xuất</button>}>
        <section className="purchase-done">
          <span className="purchase-done__icon" aria-hidden="true">✓</span>
          <p className="purchase-done__eyebrow">KHỞI TẠO THÀNH CÔNG · GÓI GIA ĐÌNH (MIỄN PHÍ)</p>
          <h1>{family.name}</h1>
          <p className="purchase-done__lead">
            Bạn là Trưởng tộc (Owner). Không gian gia phả miễn phí (20 hồ sơ · 3 tài khoản) đã sẵn sàng.
          </p>
          {preview ? (
            <div className="purchase-done__next" style={{ marginTop: 22 }}>
              <h2>Ngày giỗ tính tự động theo Âm lịch</h2>
              <p style={{ margin: '8px 0 4px', fontWeight: 600 }}>{preview.title} ({preview.kind})</p>
              <p style={{ margin: '0 0 4px' }}>
                <strong>Tiên thường (cúng rước):</strong> {preview.eve_date} ({preview.eve_lunar}) lúc {preview.eve_time}
              </p>
              <p style={{ margin: 0 }}>
                <strong>Chính giỗ:</strong> {preview.date} ({preview.lunar}) lúc {preview.time}
              </p>
              {preview.note && <p className="onb-hint">{preview.note}</p>}
            </div>
          ) : null}
          <div className="purchase-done__tools">
            <button type="button" className="onb-btn" onClick={() => onCreated(family)}>
              Vào không gian gia đình →
            </button>
          </div>
        </section>
      </OnboardingShell>
    )
  }

  return (
    <OnboardingShell
      wide
      actions={
        <>
          <button type="button" className="onb-link" onClick={onBack}>← Danh sách gia phả</button>
          <button type="button" className="onb-link" onClick={onLogout}>Đăng xuất</button>
        </>
      }
    >
      <div className="purchase">
        <form className="purchase__section" noValidate onSubmit={submit}>
          <p className="onb-eyebrow">ONBOARDING 60 GIÂY · MIỄN PHÍ</p>
          <h1>Khởi tạo không gian gia phả</h1>
          <label className="onb-field">
            Tên gia đình / Chi họ *
            <input
              ref={nameRef}
              autoFocus
              className={fieldErrors.name ? 'is-invalid' : ''}
              placeholder="Ví dụ: Chi 2 Họ Nguyễn · Bến Tre"
              value={name}
              onChange={(e) => {
                setName(e.target.value)
                setFieldErrors((p) => ({ ...p, name: undefined }))
              }}
            />
            {fieldErrors.name && <span className="field-error" role="alert">{fieldErrors.name}</span>}
          </label>

          <div className="purchase__row">
            <label className="onb-field">
              Dòng họ
              <input placeholder="Ví dụ: Nguyễn" value={lineage} onChange={(e) => setLineage(e.target.value)} />
            </label>
            <label className="onb-field">
              Quê quán
              <select className="province-select" value={hometown} onChange={(e) => setHometown(e.target.value)}>
                <option value="">Chọn tỉnh / thành phố</option>
                <optgroup label="Thành phố">{CITIES.map((c) => <option key={c}>{c}</option>)}</optgroup>
                <optgroup label="Tỉnh">{PROVINCES.map((p) => <option key={p}>{p}</option>)}</optgroup>
              </select>
            </label>
          </div>

          <div className="purchase__row">
            <label className="onb-field">
              Vùng miền phong tục (xưng hô & mẫu lễ)
              <select value={dialect} onChange={(e) => setDialect(e.target.value as V2RegionDialect)}>
                <option value="south">Miền Nam / Tây Nam Bộ (có Tiên thường)</option>
                <option value="central">Miền Trung</option>
                <option value="north">Miền Bắc</option>
              </select>
            </label>
            <label className="onb-field">
              Địa chỉ nhà thờ / nơi cúng chính
              <input placeholder="Ví dụ: Ấp An Hòa, Châu Thành" value={address} onChange={(e) => setAddress(e.target.value)} />
            </label>
          </div>

          <label className="onb-check" style={{ marginTop: 12 }}>
            <input type="checkbox" checked={addAncestor} onChange={(e) => setAddAncestor(e.target.checked)} />
            <span>Thêm ngay 1 vị tiền nhân để xem thử lịch giỗ Âm–Dương năm nay</span>
          </label>

          {addAncestor && (
            <div style={{ padding: 16, borderRadius: 12, background: '#fffdf7', border: '1px solid #dfd2b5', marginTop: 8 }}>
              <div className="purchase__row">
                <label className="onb-field">
                  Họ tên người đã khuất *
                  <input
                    ref={ancNameRef}
                    className={fieldErrors.ancestor_full_name ? 'is-invalid' : ''}
                    placeholder="Ví dụ: Nguyễn Văn An"
                    value={ancName}
                    onChange={(e) => {
                      setAncName(e.target.value)
                      setFieldErrors((p) => ({ ...p, ancestor_full_name: undefined }))
                    }}
                  />
                  {fieldErrors.ancestor_full_name && <span className="field-error" role="alert">{fieldErrors.ancestor_full_name}</span>}
                </label>
                <label className="onb-field">
                  Tôn xưng trong nhà
                  <input placeholder="Ông Nội, Cố Hai…" value={ancHonorific} onChange={(e) => setAncHonorific(e.target.value)} />
                </label>
              </div>
              <div className="purchase__row">
                <label className="onb-field">
                  Giới tính *
                  <select value={ancGender} onChange={(e) => setAncGender(e.target.value as 'male' | 'female')}>
                    <option value="male">Nam</option>
                    <option value="female">Nữ</option>
                  </select>
                </label>
                <label className="onb-field">
                  Năm mất âm lịch (tùy chọn)
                  <input
                    ref={yearRef}
                    type="number"
                    className={fieldErrors.death_lunar_year ? 'is-invalid' : ''}
                    placeholder="Ví dụ: 1998"
                    value={ancYear}
                    onChange={(e) => {
                      setAncYear(e.target.value)
                      setFieldErrors((p) => ({ ...p, death_lunar_year: undefined }))
                    }}
                  />
                  {fieldErrors.death_lunar_year && <span className="field-error" role="alert">{fieldErrors.death_lunar_year}</span>}
                </label>
              </div>
              <div className="purchase__row">
                <label className="onb-field">
                  Ngày mất Âm lịch (1–30) *
                  <input
                    ref={dayRef}
                    type="number"
                    min={1}
                    max={30}
                    className={fieldErrors.death_lunar_day ? 'is-invalid' : ''}
                    value={ancDay}
                    onChange={(e) => {
                      setAncDay(e.target.value)
                      setFieldErrors((p) => ({ ...p, death_lunar_day: undefined }))
                    }}
                  />
                  {fieldErrors.death_lunar_day && <span className="field-error" role="alert">{fieldErrors.death_lunar_day}</span>}
                </label>
                <label className="onb-field">
                  Tháng mất Âm lịch (1–12) *
                  <input
                    ref={monthRef}
                    type="number"
                    min={1}
                    max={12}
                    className={fieldErrors.death_lunar_month ? 'is-invalid' : ''}
                    value={ancMonth}
                    onChange={(e) => {
                      setAncMonth(e.target.value)
                      setFieldErrors((p) => ({ ...p, death_lunar_month: undefined }))
                    }}
                  />
                  {fieldErrors.death_lunar_month && <span className="field-error" role="alert">{fieldErrors.death_lunar_month}</span>}
                </label>
              </div>
            </div>
          )}

          {formError && <p className="onb-error" style={{ marginTop: 14 }} role="alert">{formError}</p>}
          <div className="purchase__nav">
            <button type="submit" className="onb-btn" disabled={busy}>
              {busy ? 'Đang khởi tạo…' : 'Tạo gia đình miễn phí →'}
            </button>
          </div>
        </form>

        <aside className="purchase__summary">
          <div className={name.trim() ? 'plaque' : 'plaque is-empty'}>
            <span className="plaque__name">{name.trim() || 'Gia phả của bạn'}</span>
            <span className="plaque__place">{hometown || 'Hương Hỏa Việt Nam'}</span>
          </div>
          <div className="order-plan">
            <p className="order-plan__name">Gói Gia Đình (Miễn phí)</p>
            <span className="order-plan__tag">0đ · Không giới hạn thời gian</span>
          </div>
          <ul className="order-perks">
            <li>Tối đa 3 tài khoản người thân</li>
            <li>Tối đa 20 hồ sơ cây gia phả & bài vị</li>
            <li>Tự quy đổi Âm–Dương (tháng thiếu 30→29, nhuận)</li>
            <li>Nâng cấp bất kỳ lúc nào khi dòng họ đông hơn</li>
          </ul>
        </aside>
      </div>
    </OnboardingShell>
  )
}
