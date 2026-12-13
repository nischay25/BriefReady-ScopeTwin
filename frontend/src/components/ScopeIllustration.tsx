export function ScopeIllustration() {
  return (
    <figure className="scope-illustration">
      <svg viewBox="0 0 380 182" role="img" aria-labelledby="scope-illustration-title">
        <title id="scope-illustration-title">One client request branches into two interpretations and converges into an agreed scope</title>
        <g className="illustration-links" fill="none" strokeWidth="1.7">
          <path d="M127 90 C145 90 137 47 158 47 M127 90 C145 90 137 133 158 133" />
          <path d="M232 47 C253 47 245 90 263 90 M232 133 C253 133 245 90 263 90" />
        </g>
        <rect className="illustration-source" x="7" y="64" width="120" height="52" rx="8" />
        <text x="67" y="85" textAnchor="middle">Client request</text>
        <text className="illustration-detail" x="67" y="103" textAnchor="middle">One open decision</text>
        <rect className="illustration-option" x="158" y="26" width="74" height="42" rx="7" />
        <text x="195" y="52" textAnchor="middle">Option A</text>
        <rect className="illustration-option" x="158" y="112" width="74" height="42" rx="7" />
        <text x="195" y="138" textAnchor="middle">Option B</text>
        <rect className="illustration-result" x="263" y="64" width="110" height="52" rx="8" />
        <text className="illustration-result-label" x="318" y="85" textAnchor="middle">Agreed scope</text>
        <text className="illustration-detail illustration-result-label" x="318" y="103" textAnchor="middle">After client review</text>
      </svg>
    </figure>
  )
}
