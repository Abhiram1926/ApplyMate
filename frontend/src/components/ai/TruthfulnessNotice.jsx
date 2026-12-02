import { ShieldCheck } from 'lucide-react'

/*
  What our code changed after checking the AI's output against the resume.
  ApplyMate's rule: anything not on the resume is treated as unknown, so the AI may not
  suggest it, highlight it or put it into a rewritten bullet. Showing the corrections keeps
  that process transparent instead of silently editing the AI's answer.
*/
export default function TruthfulnessNotice({ check }) {
  if (!check) return null
  const corrections = check.corrections ?? []
  const removed = check.removed ?? []
  const changes = corrections.length + removed.length

  return (
    <details className="group rounded-lg border border-emerald-200 bg-emerald-50/60 p-3 text-sm">
      <summary className="focus-ring flex cursor-pointer list-none items-start gap-2 rounded">
        <ShieldCheck className="mt-0.5 size-4 shrink-0 text-emerald-700" aria-hidden="true" />
        <span>
          <span className="font-medium text-emerald-900">Checked against your resume</span>
          <span className="block text-emerald-900/80">
            {changes === 0
              ? 'Everything here is backed by your resume text. Nothing had to be corrected.'
              : `Our checks corrected ${changes} item${changes === 1 ? '' : 's'} the AI got wrong or tried to add. Show details`}
          </span>
        </span>
      </summary>
      {changes > 0 && (
        <div className="mt-3 space-y-3 pl-6">
          {corrections.length > 0 && (
            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-emerald-900/70">Corrected</p>
              <ul className="mt-1 space-y-1">
                {corrections.map((item, index) => (
                  <li key={`c-${index}`}><span className="font-medium">{item.item}</span>: {item.change}</li>
                ))}
              </ul>
            </div>
          )}
          {removed.length > 0 && (
            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-emerald-900/70">Removed</p>
              <ul className="mt-1 space-y-1.5">
                {removed.map((item, index) => (
                  <li key={`r-${index}`}>
                    <span className="text-ink line-through decoration-slate-400">{item.item}</span>
                    <span className="block text-emerald-900/80">{item.reason}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}
          <p className="text-xs text-emerald-900/70">{check.rule}</p>
        </div>
      )}
    </details>
  )
}
