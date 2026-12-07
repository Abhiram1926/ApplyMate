import { useId, useState } from 'react'
import { Link } from 'react-router-dom'
import { Briefcase, FileSearch, FileText, Volume2 } from 'lucide-react'
import { citationHref } from '../ai/Citations'
import { isProposal } from '../ai/AgentActions'
import { cn } from '../../utils/cn'

/*
  One slim row under each Buddy answer instead of stacked blocks inside the bubble:

    [ Listen ]  [ 3 sources ]  [ Looked up 1 thing ]   (a highlighted pill = its list is open)

  Sources and tool steps open as a compact list only when asked for. Proposed changes
  (which need Confirm / Cancel) are NOT here: they stay inside the bubble, where they can't be missed.
*/
const pill =
  'focus-ring inline-flex h-7 items-center gap-1 rounded-full border px-2 text-xs font-medium transition-colors'

export default function BuddyMessageFooter({ message, canSpeak, speaking, onSpeak, onStop }) {
  const [open, setOpen] = useState(null) // 'sources' | 'tools' | null
  const panelId = useId()
  const citations = message.citations ?? []
  const steps = (message.actions ?? []).filter((action) => !isProposal(action))
  if (!canSpeak && !citations.length && !steps.length) return null

  const toggle = (name) => setOpen((current) => (current === name ? null : name))

  return (
    <div className="mt-1.5">
      <div className="flex flex-wrap items-center gap-1">
        {canSpeak && (
          <button
            type="button"
            onClick={speaking ? onStop : onSpeak}
            aria-label={speaking ? 'Stop reading this answer' : 'Read this answer aloud'}
            className={cn(pill, speaking ? 'border-primary-200 bg-primary-50 text-primary-700' : 'border-line bg-surface text-muted hover:border-primary-200 hover:text-primary-700')}
          >
            {speaking ? <SoundBars /> : <Volume2 aria-hidden="true" />}
            {speaking ? 'Stop' : 'Listen'}
          </button>
        )}
        {citations.length > 0 && (
          <button
            type="button"
            onClick={() => toggle('sources')}
            aria-expanded={open === 'sources'}
            aria-controls={panelId}
            className={cn(pill, open === 'sources' ? 'border-primary-200 bg-primary-50 text-primary-700' : 'border-line bg-surface text-muted hover:text-ink')}
          >
            <FileText aria-hidden="true" />
            {citations.length} {citations.length === 1 ? 'source' : 'sources'}
          </button>
        )}
        {steps.length > 0 && (
          <button
            type="button"
            onClick={() => toggle('tools')}
            title="What Buddy checked in your own data before answering" 
            aria-expanded={open === 'tools'}
            aria-controls={panelId}
            className={cn(pill, open === 'tools' ? 'border-primary-200 bg-primary-50 text-primary-700' : 'border-line bg-surface text-muted hover:text-ink')}
          >
            <FileSearch aria-hidden="true" />
            Looked up {steps.length} {steps.length === 1 ? 'thing' : 'things'}
          </button>
        )}
      </div>

      {open && (
        <div id={panelId} className="mt-2 animate-pop overflow-hidden rounded-xl border border-line bg-surface">
          {open === 'sources' ? (
            <ul className="divide-y divide-slate-100" aria-label="Sources">
              {citations.map((citation) => {
                const Icon = citation.source_type === 'application' ? Briefcase : FileText
                return (
                  <li key={citation.label}>
                    <Link to={citationHref(citation)} title={citation.snippet} className="focus-ring flex min-w-0 items-center gap-2.5 px-3 py-2 transition-colors hover:bg-primary-50/60">
                      <span className="grid size-7 shrink-0 place-items-center rounded-lg bg-primary-50 text-[11px] font-bold text-primary-700">{citation.label}</span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-xs font-medium text-ink">{citation.source_title}</span>
                        {citation.section && <span className="block truncate text-[11px] text-muted">{citation.section}</span>}
                      </span>
                      <Icon className="text-slate-400" aria-hidden="true" />
                    </Link>
                  </li>
                )
              })}
            </ul>
          ) : (
            <ol className="divide-y divide-slate-100 text-xs" aria-label="What Buddy looked up">
              {steps.map((action) => (
                <li key={action.id} className={cn('px-3 py-2', action.status === 'failed' ? 'text-red-700' : 'text-ink')}>
                  {action.summary}
                  {action.status === 'failed' && action.error && <span className="text-muted"> ({action.error})</span>}
                </li>
              ))}
            </ol>
          )}
        </div>
      )}
    </div>
  )
}

// Three little bars that bounce while Buddy is speaking (instead of a "stop" square).
function SoundBars() {
  return (
    <span className="flex h-4 w-4 items-end justify-center gap-[2px]" aria-hidden="true">
      {[0, 180, 90].map((delay) => (
        <span key={delay} className="buddy-eq w-[3px] rounded-full bg-current" style={{ animationDelay: `${delay}ms` }} />
      ))}
    </span>
  )
}
