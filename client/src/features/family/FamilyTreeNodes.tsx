import type { FamilyMemberRecord } from '../../data/familyStore'
import type { ConnectorLine, TreeGenerationRow } from './familyTreeLayout'
import { formatSouthernRankLabel, getKinshipTitle } from './kinship'

interface FamilyTreeNodesProps {
  rows: TreeGenerationRow[]
  connectorPaths: ConnectorLine[]
  canvasSize: { width: number; height: number }
  focusMember?: FamilyMemberRecord
  isMemberMatched?: (member: FamilyMemberRecord) => boolean
  onSelectMember?: (memberId: string) => void
  interactive?: boolean
}

/** Shared tree generation + SVG connector renderer used by both interactive view and print poster. */
export default function FamilyTreeNodes({
  rows,
  connectorPaths,
  canvasSize,
  focusMember,
  isMemberMatched,
  onSelectMember,
  interactive = true,
}: FamilyTreeNodesProps) {
  const renderCard = (member: FamilyMemberRecord) => {
    const matched = isMemberMatched ? isMemberMatched(member) : true
    const kinship = focusMember ? getKinshipTitle(member, focusMember) : ''
    const className = `family-member${member.id === focusMember?.id ? ' is-current' : ''}${
      interactive ? (matched ? ' is-matched' : ' is-dimmed') : ''
    }`
    const content = (
      <>
        <span>
          {kinship} · {formatSouthernRankLabel(member)}
        </span>
        <strong>{member.name}</strong>
        <small>
          {member.birth_year ? `${member.birth_year} — ${member.death_year ?? 'nay'}` : 'Chưa cập nhật'}
        </small>
      </>
    )

    if (!interactive) {
      return (
        <div key={member.id} className={className}>
          {content}
        </div>
      )
    }

    return (
      <button
        type="button"
        key={member.id}
        data-member-id={member.id}
        onClick={() => onSelectMember?.(member.id)}
        className={className}
      >
        {content}
      </button>
    )
  }

  return (
    <>
      {canvasSize.width > 0 && canvasSize.height > 0 && (
        <svg
          className="family-tree__links"
          width={canvasSize.width}
          height={canvasSize.height}
          viewBox={`0 0 ${canvasSize.width} ${canvasSize.height}`}
          aria-hidden="true"
        >
          {connectorPaths.map((line) => (
            <path key={line.key} d={line.d} />
          ))}
        </svg>
      )}
      {rows.map((row, index) => (
        <div className={`family-generation family-generation--${Math.min(index + 1, 5)}`} key={row.key}>
          <p>{row.label}</p>
          <div className="family-generation__row">
            {row.units.map((unit) =>
              unit.spouse ? (
                <div className="family-couple" key={unit.key}>
                  {renderCard(unit.primary)}
                  {renderCard(unit.spouse)}
                </div>
              ) : (
                <div className="family-single" key={unit.key}>
                  {renderCard(unit.primary)}
                </div>
              ),
            )}
          </div>
        </div>
      ))}
    </>
  )
}
