import { useState } from 'react'
import avatarIcon from '../../assets/images/home/icons/avatar-default.svg'
import phoenixDividerImage from '../../assets/images/family/phoenix-divider.png'
import { buildGraveDirectionsUrl, buildGraveEmbedUrl } from '../../data/familyStore'
import type { FamilyMemberRecord } from '../../data/familyStore'

interface DigitalTabletPanelProps {
  members: FamilyMemberRecord[]
  selectedId: string
  onSelect: (id: string) => void
  isAdmin: boolean
  onEditMember: (member: FamilyMemberRecord) => void
  onAddWorshipPerson: () => void
}

export default function DigitalTabletPanel({
  members,
  selectedId,
  onSelect,
  isAdmin,
  onEditMember,
  onAddWorshipPerson,
}: DigitalTabletPanelProps) {
  const [query, setQuery] = useState('')
  const deceasedMembers = members.filter((member) => member.death_year !== null && !member.is_hidden)
  const filtered = deceasedMembers.filter((member) => {
    const keyword = query.trim().toLocaleLowerCase('vi')
    if (!keyword) return true
    return (
      member.name.toLocaleLowerCase('vi').includes(keyword) ||
      (member.honorific ?? '').toLocaleLowerCase('vi').includes(keyword)
    )
  })
  const activeMember = filtered.find((member) => member.id === selectedId) ?? filtered[0] ?? null
  const directionsUrl = activeMember ? buildGraveDirectionsUrl(activeMember) : null
  const embedUrl = activeMember ? buildGraveEmbedUrl(activeMember) : null

  return (
    <section className="family-members family-tablet-section" aria-labelledby="digital-tablet-title">
      <header className="family-members__heading">
        <div>
          <h2 id="digital-tablet-title">Bài vị số</h2>
          <p>Lưu giữ tôn xưng, ảnh thờ, tiểu sử, món cúng và vị trí mộ phần của người đã khuất.</p>
        </div>
        <img src={phoenixDividerImage} alt="" />
      </header>

      <div className="family-members__filters">
        <label>
          <span aria-hidden="true"><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><circle cx="11" cy="11" r="7" /><path d="m20 20-3.5-3.5" /></svg></span>
          <input
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Tìm theo tên hoặc tôn xưng"
          />
        </label>
        {isAdmin && (
          <button type="button" onClick={onAddWorshipPerson}>
            ＋ Thêm người thờ cúng
          </button>
        )}
      </div>

      <div className="family-tablet__layout">
        <div className="family-member-table">
          <div className="family-member-table__head family-tablet__list-head">
            <strong>Người quá cố</strong>
            <strong>Đời</strong>
            <strong>Ngày giỗ</strong>
          </div>
          {filtered.map((member) => (
            <button
              className={`family-tablet__list-row${activeMember?.id === member.id ? ' is-selected' : ''}`}
              type="button"
              key={member.id}
              onClick={() => onSelect(member.id)}
            >
              <span className="family-avatar">
                <img
                  className={member.portrait_url ? 'is-portrait' : ''}
                  src={member.portrait_url || avatarIcon}
                  alt={member.portrait_url ? `Ảnh thờ ${member.name}` : ''}
                />
              </span>
              <strong>
                {member.honorific ? `${member.honorific} — ` : ''}
                {member.name}
              </strong>
              <span>{member.generation}</span>
              <span>
                {member.lunar_day && member.lunar_month
                  ? `${member.lunar_day}/${member.lunar_month} ÂL`
                  : 'Chưa cập nhật'}
              </span>
            </button>
          ))}
          {!filtered.length && (
            <p className="family-member-table__empty">
              Chưa có hồ sơ người quá cố nào đang hiển thị.
            </p>
          )}
        </div>

        {activeMember ? (
          <article key={activeMember.id} className="family-tablet-card" aria-label={`Bài vị ${activeMember.name}`}>
            <div className="family-tablet-card__header">
              <div className="family-tablet-card__portrait">
                <img
                  className={activeMember.portrait_url ? 'is-portrait' : ''}
                  src={activeMember.portrait_url || avatarIcon}
                  alt={`Ảnh thờ ${activeMember.name}`}
                />
              </div>
              <div className="family-tablet-card__title">
                {activeMember.honorific && (
                  <span className="family-tablet-card__honorific">{activeMember.honorific}</span>
                )}
                <h3>{activeMember.name}</h3>
                <p>
                  Đời thứ {activeMember.generation}
                  {activeMember.southern_rank ? ` · Thứ ${activeMember.southern_rank}` : ''}
                  {' · '}
                  {activeMember.birth_year ?? '—'} – {activeMember.death_year ?? '—'}
                </p>
                <div className="family-tablet-card__memorial">
                  <span>
                    Ngày giỗ:{' '}
                    <strong>
                      {activeMember.lunar_day && activeMember.lunar_month
                        ? `${activeMember.lunar_day}/${activeMember.lunar_month} Âm lịch`
                        : 'Chưa cập nhật'}
                    </strong>
                  </span>
                  <span>
                    Chính giỗ:{' '}
                    <strong>{activeMember.default_worship_time?.slice(0, 5) ?? '10:00'}</strong>
                  </span>
                  <span>Tiên thường: <strong>{activeMember.eve_worship_time?.slice(0, 5) ?? '17:00'}</strong> ngày trước Chính giỗ</span>
                </div>
              </div>
            </div>

            <div className="family-tablet-card__body">
              <div className="family-tablet-card__block">
                <h4>Tiểu sử</h4>
                <p>{activeMember.biography.trim() || 'Chưa cập nhật tiểu sử.'}</p>
              </div>

              <div className="family-tablet-card__block">
                <h4>Món ăn yêu thích</h4>
                {activeMember.favorite_foods.length ? (
                  <ul className="family-tablet-card__foods">
                    {activeMember.favorite_foods.map((food) => (
                      <li key={food}>{food}</li>
                    ))}
                  </ul>
                ) : (
                  <p>Chưa cập nhật món ăn yêu thích.</p>
                )}
              </div>

              <div className="family-tablet-card__block">
                <h4>Vị trí mộ phần</h4>
                <p>{activeMember.grave_location.trim() || 'Chưa cập nhật vị trí mộ phần.'}</p>
                {embedUrl && (
                  <div className="family-tablet-card__map-preview">
                    <iframe
                      title={`Bản đồ vị trí mộ phần ${activeMember.name}`}
                      src={embedUrl}
                      loading="lazy"
                      referrerPolicy="no-referrer-when-downgrade"
                    />
                  </div>
                )}
              </div>
            </div>

            <div className="family-tablet-card__actions">
              {directionsUrl ? (
                <a
                  className="family-tablet-card__map-btn"
                  href={directionsUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  ⌖&nbsp; Mở bản đồ chỉ đường tới mộ
                </a>
              ) : (
                <button className="family-tablet-card__map-btn is-disabled" type="button" disabled>
                  ⌖&nbsp; Chưa có tọa độ/địa chỉ mộ
                </button>
              )}
              {isAdmin && (
                <button
                  className="family-tablet-card__edit-btn"
                  type="button"
                  onClick={() => onEditMember(activeMember)}
                >
                  ✎&nbsp; Cập nhật bài vị
                </button>
              )}
            </div>
          </article>
        ) : (
          <div className="family-tablet-card family-tablet-card--empty">
            <p>Chọn một người quá cố ở danh sách bên trái để xem bài vị số.</p>
          </div>
        )}
      </div>
    </section>
  )
}

