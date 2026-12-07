import { Link } from 'react-router-dom'
import { Briefcase, FileText } from 'lucide-react'

// Where a citation leads: a job description -> its application page; a resume -> the Resumes page.
export function citationHref(citation) {
  return citation.source_type === 'application' ? `/applications/${citation.source_id}` : '/resumes'
}

/*
  The sources an AI answer cited, as chips: "S1 · Resume: Demo · Projects".
  The snippet is shown on hover/focus (title) so the user can check the evidence.
*/
export default function Citations({ citations, label = 'Sources' }) {
  if (!citations?.length) return null
  return (
    <div className="mt-3 border-t border-slate-200/70 pt-2">
      <p className="mb-1.5 text-[11px] font-semibold uppercase tracking-wider text-muted">{label}</p>
      <ul className="flex flex-wrap gap-1.5">
        {citations.map((citation) => {
          const Icon = citation.source_type === 'application' ? Briefcase : FileText
          return (
            <li key={citation.label} className="min-w-0 max-w-full">
              <Link
                to={citationHref(citation)}
                title={citation.snippet}
                className="focus-ring inline-flex max-w-full items-center gap-1.5 rounded-full border border-slate-200 bg-surface px-2.5 py-1 text-xs text-ink hover:border-primary-300 hover:bg-primary-50"
              >
                <span className="font-semibold text-primary-700">{citation.label}</span>
                <Icon className="size-3.5 shrink-0 text-muted" aria-hidden="true" />
                <span className="truncate">{citation.source_title}{citation.section ? ` · ${citation.section}` : ''}</span>
              </Link>
            </li>
          )
        })}
      </ul>
    </div>
  )
}
