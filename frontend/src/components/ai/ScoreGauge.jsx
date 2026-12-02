import { cn } from '../../utils/cn'

export function scoreTone(score) {
  if (score == null) return { label: 'Not available', color: 'text-slate-400', ring: 'stroke-slate-300' }
  if (score >= 75) return { label: 'High coverage', color: 'text-emerald-600', ring: 'stroke-emerald-500' }
  if (score >= 50) return { label: 'Partial coverage', color: 'text-primary-700', ring: 'stroke-primary-600' }
  return { label: 'Low coverage', color: 'text-amber-700', ring: 'stroke-amber-500' }
}

/*
  Circular score indicator drawn with SVG.
  The circle's outline length is 2πr. Setting stroke-dasharray to that length and
  stroke-dashoffset to (1 - score/100) × length draws only "score %" of the ring.
  The number is also in the text, so screen readers and color-blind users get it too.
*/
// `label` names WHAT is measured (e.g. "Keyword / skill coverage"), so nobody mistakes it for an ATS or hiring score.
export default function ScoreGauge({ score, size = 112, label = 'Keyword / skill coverage' }) {
  const radius = 44
  const circumference = 2 * Math.PI * radius
  const tone = scoreTone(score)
  const offset = circumference * (1 - (score ?? 0) / 100)

  return (
    <div className="flex shrink-0 flex-col items-center gap-2" role="img" aria-label={score == null ? 'Score not available' : `${label}: ${score} out of 100, ${tone.label}`}>
      <div className="relative" style={{ width: size, height: size }}>
        <svg width={size} height={size} viewBox="0 0 100 100" className="-rotate-90" aria-hidden="true">
          <circle cx="50" cy="50" r={radius} strokeWidth="9" fill="none" className="stroke-slate-100" />
          <circle
            cx="50" cy="50" r={radius} strokeWidth="9" fill="none" strokeLinecap="round"
            strokeDasharray={circumference} strokeDashoffset={offset}
            className={cn(tone.ring, 'transition-[stroke-dashoffset] duration-700')}
          />
        </svg>
        {/* Number centered on top of the ring */}
        <div className="absolute inset-0 flex flex-col items-center justify-center" aria-hidden="true">
          <span className={cn('text-3xl font-semibold leading-none tabular-nums', tone.color)}>{score ?? '–'}</span>
          <span className="mt-1 text-[10px] font-medium uppercase tracking-wide text-muted">/ 100</span>
        </div>
      </div>
      <span className={cn('text-sm font-medium', tone.color)}>{tone.label}</span>
      <span className="max-w-[9rem] text-center text-[11px] leading-tight text-muted">{label}</span>
    </div>
  )
}
