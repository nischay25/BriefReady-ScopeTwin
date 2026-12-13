import type { Brief } from '../brief.generated'
import { dependencyIndex, validatedRelationships } from '../relationships'
import { useLanguage } from '../language-context'

export function RequirementRelationships({ brief }: { brief: Brief }) {
  const { t } = useLanguage()
  const links = validatedRelationships(brief)
  const requirements = new Map(brief.requirements.map((item) => [item.id, item]))
  const { cyclic } = dependencyIndex(links)
  const hasExistingConflict = brief.requirements.some((item) => item.review_reason === 'contradiction')

  return (
    <section className="card panel-content relationship-panel" aria-labelledby="relationships-title">
      <h3 id="relationships-title">{t('Dependencies and conflicts')}</h3>
      {cyclic.size > 0 && (
        <p className="notice">{t('Some requirements depend on each other. Ask the client which work can start first.')}</p>
      )}
      {links.length === 0 ? (
        <p className="muted">{hasExistingConflict
          ? t('No links between separate requirements were verified. See the conflicting wording in the requirement review above.')
          : t('No evidence-linked dependencies, conflicts, or missing prerequisites were detected.')}</p>
      ) : (
        <ul className="relationship-list">
          {links.map((link) => {
            const source = requirements.get(link.source_requirement_id)!
            const target = requirements.get(link.target_requirement_id)!
            const conflict = link.type === 'contradicts'
            const missing = link.type === 'missing_prerequisite'
            const label = conflict
              ? link.certainty === 'potential' ? 'Potential conflict' : 'Confirmed contradiction'
              : missing ? 'Missing prerequisite' : 'Dependency'
            const consequence = conflict
              ? link.certainty === 'potential'
                ? 'These instructions may apply under different conditions. Ask the client when each applies.'
                : 'These instructions cannot both apply as written. Ask the client which takes precedence.'
              : missing
                ? 'The request describes the work but leaves out something needed to proceed.'
                : 'Clarifying the prerequisite helps the team plan the dependent work.'
            return (
              <li key={`${link.type}:${source.id}:${target.id}`} className="relationship-item">
                <span className="tag" data-tone={conflict ? link.certainty === 'potential' ? 'unclear' : 'conflict'
                  : missing ? 'missing' : 'confirmed'}>{t(label)}</span>
                <div className="relationship-pair">
                  <div><strong>{source.description}</strong><blockquote>{link.source_evidence.quote}</blockquote></div>
                  <span className="relationship-connector">
                    {t(conflict ? link.certainty === 'potential' ? 'may conflict with' : 'conflicts with' : 'requires')} <span aria-hidden="true">→</span>
                  </span>
                  <div><strong>{target.description}</strong>
                    {link.target_evidence && link.target_evidence.quote !== link.source_evidence.quote && (
                      <blockquote>{link.target_evidence.quote}</blockquote>
                    )}
                  </div>
                </div>
                <p className="muted">{t(consequence)}</p>
              </li>
            )
          })}
        </ul>
      )}
    </section>
  )
}
