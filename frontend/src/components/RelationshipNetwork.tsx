import { useId } from 'react'
import type { Requirement, RequirementRelationship } from '../brief.generated'

const NODE_WIDTH = 164
const NODE_HEIGHT = 64

export function RelationshipNetwork({ requirements, links, selectedId, affectedIds, onSelect }: {
  requirements: Requirement[]
  links: RequirementRelationship[]
  selectedId: string
  affectedIds: ReadonlySet<string>
  onSelect: (id: string) => void
}) {
  const arrow = useId()
  const columns = Math.min(4, Math.max(2, Math.ceil(Math.sqrt(requirements.length))))
  const rows = Math.ceil(requirements.length / columns)
  const width = columns * 221
  const height = rows * 124 + 12
  const positions = new Map(requirements.map(({ id }, index) => {
    const row = Math.floor(index / columns)
    const rowSize = Math.min(columns, requirements.length - row * columns)
    return [id, {
      x: width / 2 + (index % columns - (rowSize - 1) / 2) * 221,
      y: 65 + row * 124,
    }] as const
  }))
  return (
    <div className="relationship-network" role="region" aria-label="All connected requirements" tabIndex={0}>
      <div className="relationship-network-canvas" style={{ width, maxWidth: columns === 2 ? '100%' : undefined, height }}>
        <svg className="relationship-network-lines" width="100%" height={height} viewBox={`0 0 ${width} ${height}`}
          preserveAspectRatio="none" aria-hidden="true">
          <defs>
            <marker id={arrow} markerWidth="8" markerHeight="8" refX="7" refY="4" orient="auto">
              <path d="M0 0L8 4L0 8z" fill="context-stroke" />
            </marker>
          </defs>
          {links.map(({ source_requirement_id: source, target_requirement_id: target, type }) => {
            const a = positions.get(source)!
            const b = positions.get(target)!
            const dx = b.x - a.x
            const dy = b.y - a.y
            const length = Math.hypot(dx, dy)
            const x = dx / length
            const y = dy / length
            const inset = Math.min(NODE_WIDTH / 2 / Math.abs(x), NODE_HEIGHT / 2 / Math.abs(y)) + 4
            const bend = dy === 0 ? -20 : dx === 0 ? 28 : 0
            const conflict = type === 'contradicts'
            return <path key={JSON.stringify([type, source, target])}
              d={`M ${a.x + x * inset} ${a.y + y * inset} Q ${(a.x + b.x) / 2 - y * bend} ${(a.y + b.y) / 2 + x * bend} ${b.x - x * inset} ${b.y - y * inset}`}
              className="relationship-network-edge" data-kind={type} data-active={source === selectedId || target === selectedId}
              data-trace={type !== 'contradicts' && affectedIds.has(source) && affectedIds.has(target)}
              markerEnd={conflict ? undefined : `url(#${arrow})`} />
          })}
        </svg>
        {requirements.map(({ id, description, status }) => {
          const { x, y } = positions.get(id)!
          return <button key={id} type="button" className="relationship-network-node"
            style={{ left: `${100 * x / width}%`, top: y, width: `${100 * NODE_WIDTH / width}%`, height: NODE_HEIGHT }}
            aria-label={`${description} · ${status}`} aria-pressed={id === selectedId}
            data-affected={id !== selectedId && affectedIds.has(id)} title={description}
            onClick={() => onSelect(id)}>
            <span className="relationship-node-status" data-status={status}>{status}</span>
            <span className="relationship-node-title">{description}</span>
          </button>
        })}
      </div>
    </div>
  )
}
