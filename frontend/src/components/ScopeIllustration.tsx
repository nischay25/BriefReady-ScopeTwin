import { useLanguage } from '../language-context'

export function ScopeIllustration() {
  const { t } = useLanguage()
  return (
    <figure className="scope-illustration">
      <svg viewBox="0 0 380 182" role="img" aria-labelledby="scope-illustration-title">
        <title id="scope-illustration-title">{t('Compare two interpretations and their impact before agreeing on scope')}</title>
        <g className="illustration-links" fill="none" strokeWidth="1.7">
          <path d="M127 90 C145 90 137 47 158 47 M127 90 C145 90 137 133 158 133" />
          <path d="M232 47 C253 47 245 69 263 69 M232 133 C253 133 245 69 263 69 M318 92 V112" />
        </g>
        <rect className="illustration-source" x="7" y="64" width="120" height="52" rx="8" />
        <text x="67" y="85" textAnchor="middle">{t('Client request')}</text>
        <text className="illustration-detail" x="67" y="103" textAnchor="middle">{t('One open decision')}</text>
        <rect className="illustration-option" x="158" y="26" width="74" height="42" rx="7" />
        <text x="195" y="52" textAnchor="middle">{t('Option A')}</text>
        <rect className="illustration-option" x="158" y="112" width="74" height="42" rx="7" />
        <text x="195" y="138" textAnchor="middle">{t('Option B')}</text>
        <rect className="illustration-option" x="263" y="47" width="110" height="45" rx="8" />
        <text x="318" y="74" textAnchor="middle">{t('Compare impact')}</text>
        <rect className="illustration-result" x="263" y="112" width="110" height="45" rx="8" />
        <text className="illustration-result-label" x="318" y="130" textAnchor="middle">{t('Agreed scope')}</text>
        <text className="illustration-detail illustration-result-label" x="318" y="145" textAnchor="middle">{t('After client review')}</text>
      </svg>
    </figure>
  )
}
