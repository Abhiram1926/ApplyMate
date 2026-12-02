import { useState } from 'react'
import { Link } from 'react-router-dom'
import { ArrowRightLeft, BellPlus, CalendarPlus, Check, ChevronRight, FileSearch, LayoutDashboard, Search, Wrench, X } from 'lucide-react'
import Badge from '../common/Badge'
import Button from '../common/Button'
import { useToast } from '../../hooks/useToast'
import { cancelAgentAction, confirmAgentAction } from '../../services/aiService'
import { getErrorMessage } from '../../utils/apiError'
import { cn } from '../../utils/cn'

const TOOL_META = {
  search_applications: { icon: Search },
  search_documents: { icon: FileSearch },
  get_dashboard_stats: { icon: LayoutDashboard },
  create_reminder: { icon: BellPlus, label: 'Reminder' },
  update_application_status: { icon: ArrowRightLeft, label: 'Status change' },
  schedule_interview: { icon: CalendarPlus, label: 'Interview' },
}

const STATUS = {
  pending: { tone: 'warning', label: 'Waiting for you' },
  completed: { tone: 'success', label: 'Done' },
  failed: { tone: 'danger', label: 'Failed' },
  cancelled: { tone: 'neutral', label: 'Cancelled' },
  expired: { tone: 'neutral', label: 'Expired' },
}

// A proposal the tool rejected (bad id, date in the past) never became a real proposal:
// it's shown as a step, not as a card. executed_at is set once the user confirmed.
export function isProposal(action) {
  return action.kind === 'write' && (action.status !== 'failed' || Boolean(action.executed_at))
}

function resultLink(action) {
  if (action.status !== 'completed') return null
  if (action.tool_name === 'update_application_status') return { to: `/applications/${action.arguments.application_id}`, label: 'Open application' }
  return { to: '/calendar', label: 'Open calendar' }
}

/*
  What the agent did while writing a reply:
    - lookups ("Searched “Northwind”: 1 found") in a collapsible list: transparency without noise,
    - proposed changes as cards with Confirm / Cancel. Nothing changes until the user confirms.
*/
export default function AgentActions({ actions, onChange }) {
  if (!actions?.length) return null
  const proposals = actions.filter(isProposal)
  const steps = actions.filter((action) => !isProposal(action))
  return (
    <div className="mt-3 space-y-2 border-t border-slate-200/70 pt-2">
      {steps.length > 0 && <ToolSteps actions={steps} />}
      {proposals.map((action) => (
        <ProposedChange key={action.id} action={action} onChange={onChange} />
      ))}
    </div>
  )
}

function ToolSteps({ actions }) {
  return (
    <details className="group text-xs">
      <summary className="focus-ring inline-flex cursor-pointer list-none items-center gap-1.5 rounded text-muted hover:text-ink">
        <ChevronRight className="size-3.5 transition-transform group-open:rotate-90" aria-hidden="true" />
        <Wrench className="size-3.5" aria-hidden="true" />
        Used {actions.length} {actions.length === 1 ? 'tool' : 'tools'}
      </summary>
      <ol className="mt-1.5 space-y-1 pl-5" aria-label="Tool calls">
        {actions.map((action) => {
          const Icon = TOOL_META[action.tool_name]?.icon ?? Wrench
          const failed = action.status === 'failed'
          return (
            <li key={action.id} className="flex items-start gap-1.5">
              <Icon className="mt-0.5 size-3.5 shrink-0 text-muted" aria-hidden="true" />
              <span className={cn(failed && 'text-red-700')}>
                {action.summary}
                {failed && action.error && <span className="text-muted"> ({action.error})</span>}
              </span>
            </li>
          )
        })}
      </ol>
    </details>
  )
}

function ProposedChange({ action, onChange }) {
  const { showToast } = useToast()
  const [busy, setBusy] = useState(null) // 'confirm' | 'cancel' | null
  const meta = TOOL_META[action.tool_name] ?? { icon: Wrench, label: 'Change' }
  const status = STATUS[action.status] ?? STATUS.pending
  const link = resultLink(action)
  const Icon = meta.icon

  async function respond(choice) {
    setBusy(choice)
    try {
      const updated = choice === 'confirm' ? await confirmAgentAction(action.id) : await cancelAgentAction(action.id)
      onChange?.(updated)
      if (updated.status === 'failed') showToast({ title: 'The change could not be made', description: updated.error, tone: 'error' })
      else if (updated.status === 'completed') showToast({ title: 'Done', description: updated.summary })
    } catch (err) {
      showToast({ title: 'Could not update this action', description: getErrorMessage(err), tone: 'error' })
    } finally {
      setBusy(null)
    }
  }

  return (
    <div role="group" aria-label={`Proposed change: ${action.summary}`} className="rounded-lg border border-slate-200 bg-surface p-3">
      <div className="flex items-start gap-2">
        <Icon className="mt-0.5 size-4 shrink-0 text-primary-700" aria-hidden="true" />
        <div className="min-w-0 flex-1">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-muted">{meta.label}</p>
          <p className="text-sm text-ink">{action.summary}</p>
          {action.error && <p className="mt-1 text-xs text-red-700">{action.error}</p>}
        </div>
        <Badge tone={status.tone}>{status.label}</Badge>
      </div>
      {action.status === 'pending' && (
        <div className="mt-2 flex justify-end gap-2">
          <Button size="sm" variant="outline" leftIcon={X} loading={busy === 'cancel'} disabled={Boolean(busy)} onClick={() => respond('cancel')}>
            Cancel
          </Button>
          <Button size="sm" leftIcon={Check} loading={busy === 'confirm'} disabled={Boolean(busy)} onClick={() => respond('confirm')}>
            Confirm
          </Button>
        </div>
      )}
      {link && (
        <Link to={link.to} className="focus-ring mt-2 inline-block rounded text-xs font-medium text-primary-700 hover:underline">
          {link.label}
        </Link>
      )}
    </div>
  )
}
