import { useEffect, useRef, type KeyboardEvent, type ReactNode } from 'react'
import type { Brief } from '../brief.generated'
import { workspaceLinks, type WorkspaceSection } from '../workspace-navigation'
import { useLanguage } from '../language-context'

const iconProps = {
  viewBox: '0 0 20 20',
  width: 18,
  height: 18,
  fill: 'none',
  stroke: 'currentColor',
  strokeWidth: 1.5,
  strokeLinecap: 'round' as const,
  strokeLinejoin: 'round' as const,
  'aria-hidden': true,
}

const icons: Record<WorkspaceSection, ReactNode> = {
  overview: (
    <svg {...iconProps}>
      <rect x="3" y="3" width="6" height="6" rx="1.2" />
      <rect x="11" y="3" width="6" height="6" rx="1.2" />
      <rect x="3" y="11" width="6" height="6" rx="1.2" />
      <rect x="11" y="11" width="6" height="6" rx="1.2" />
    </svg>
  ),
  review: (
    <svg {...iconProps}>
      <path d="M5 3.5h8l2.5 2.5v10.5H5z" />
      <path d="M7.5 8h5M7.5 11h5M7.5 14h3" />
    </svg>
  ),
  'relationships-title': (
    <svg {...iconProps}><circle cx="5" cy="10" r="2.5" /><circle cx="15" cy="5" r="2.5" /><circle cx="15" cy="15" r="2.5" /><path d="m7.3 9 5.4-3m-5.4 5 5.4 3" /></svg>
  ),
  'scope-twin': (
    <svg {...iconProps}>
      <rect x="2.5" y="4" width="6.5" height="12" rx="1.4" />
      <rect x="11" y="4" width="6.5" height="12" rx="1.4" />
      <path d="M9 10h2" />
    </svg>
  ),
  'scope-impact-title': (
    <svg {...iconProps}>
      <path d="M3 16.5h14" />
      <path d="M5.5 16.5v-5M10 16.5V7M14.5 16.5v-8" />
    </svg>
  ),
  'scope-changes': (
    <svg {...iconProps}>
      <path d="M3 6h13l-3-3M17 14H4l3 3M16 6l-3 3M4 14l3-3" />
    </svg>
  ),
  'questions-title': (
    <svg {...iconProps}>
      <circle cx="10" cy="10" r="7" />
      <path d="M7.8 7.8a2.3 2.3 0 1 1 3.4 2c-.7.4-1.2.9-1.2 1.7" />
      <path d="M10 14.6v.2" />
    </svg>
  ),
  brief: (
    <svg {...iconProps}>
      <path d="M5 3h7l3 3v11H5z" />
      <path d="M8 7.5h4M8 10.5h4M8 13.5h2.5" />
    </svg>
  ),
}

function nextFocus(event: KeyboardEvent<HTMLElement>) {
  const links = Array.from(event.currentTarget.querySelectorAll<HTMLAnchorElement>('a[data-section]'))
  const current = links.indexOf(document.activeElement as HTMLAnchorElement)
  if (current < 0) return
  let next = current
  if (event.key === 'ArrowDown' || event.key === 'ArrowRight') next = Math.min(links.length - 1, current + 1)
  else if (event.key === 'ArrowUp' || event.key === 'ArrowLeft') next = Math.max(0, current - 1)
  else if (event.key === 'Home') next = 0
  else if (event.key === 'End') next = links.length - 1
  else return
  event.preventDefault()
  links[next]?.focus()
}

export function WorkspaceNav({ section, brief, checkedIds, deliverableIds, collapsed, onToggle }: {
  section: WorkspaceSection
  brief: Brief
  checkedIds: string[]
  deliverableIds: string[]
  collapsed: boolean
  onToggle: () => void
}) {
  const { t, ui } = useLanguage()
  const navRef = useRef<HTMLElement>(null)
  useEffect(() => {
    const nav = navRef.current
    const active = nav?.querySelector('[aria-current="page"]')
    if (!nav || !active || nav.scrollWidth <= nav.clientWidth) return
    const item = active.getBoundingClientRect()
    const viewport = nav.getBoundingClientRect()
    if (item.left < viewport.left) nav.scrollLeft -= viewport.left - item.left + 4
    else if (item.right > viewport.right) nav.scrollLeft += item.right - viewport.right + 4
  }, [section, ui])

  const counts = { Confirmed: 0, Unclear: 0, Missing: 0 }
  for (const requirement of brief.requirements) counts[requirement.status] += 1
  const checked = deliverableIds.filter((id) => checkedIds.includes(id)).length

  return (
    <aside className="workspace-sidebar" aria-label={t('Workspace sidebar')}>
      <div className="sidebar-head">
        <p className="eyebrow">{t('Analysis workspace')}</p>
        <button type="button" className="sidebar-toggle" onClick={onToggle}
          aria-label={t(collapsed ? 'Expand sidebar' : 'Collapse sidebar')}
          title={t(collapsed ? 'Expand sidebar' : 'Collapse sidebar')}
          aria-expanded={!collapsed} aria-controls="workspace-review-status">
          <svg {...iconProps}><rect x="2.5" y="4" width="15" height="12" rx="2" /><path d="M7.5 4v12" /></svg>
        </button>
      </div>
      <nav ref={navRef} className="workspace-nav" aria-label={t('Analysis workspace')} onKeyDown={nextFocus}>
        {workspaceLinks.map(([id, title]) => (
          <a
            key={id}
            href={`#${id}`}
            data-section={id}
            title={collapsed ? t(title) : undefined}
            aria-label={t(title)}
            aria-current={section === id ? 'page' : undefined}
          >
            <span className="nav-icon" aria-hidden="true">{icons[id]}</span>
            <span className="nav-title" aria-hidden="true">{t(title)}</span>
          </a>
        ))}
      </nav>
      <section className="sidebar-summary" id="workspace-review-status" aria-label={t('Review status')}>
        <p className="eyebrow">{t('Review status')}</p>
        <div className="summary-row" data-tone="confirmed">
          <span className="status-dot" aria-hidden="true" />
          <span className="summary-label">{t('Confirmed')}</span>
          <span className="summary-value">{counts.Confirmed}</span>
        </div>
        <div className="summary-row" data-tone="unclear">
          <span className="status-dot" aria-hidden="true" />
          <span className="summary-label">{t('Unclear')}</span>
          <span className="summary-value">{counts.Unclear}</span>
        </div>
        <div className="summary-row" data-tone="missing">
          <span className="status-dot" aria-hidden="true" />
          <span className="summary-label">{t('Missing')}</span>
          <span className="summary-value">{counts.Missing}</span>
        </div>
        <div className="summary-progress">
          <div className="summary-row">
            <span className="summary-label">{t('Deliverables')}</span>
            <span className="summary-value">{checked}/{deliverableIds.length}</span>
          </div>
          <span className="progress-track" aria-hidden="true">
            <span
              className="progress-fill"
              style={{ width: deliverableIds.length ? `${(checked / deliverableIds.length) * 100}%` : '0%' }}
            />
          </span>
        </div>
      </section>
    </aside>
  )
}
