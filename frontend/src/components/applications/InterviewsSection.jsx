import { useState } from 'react'
import { CalendarPlus, Check, ExternalLink, Pencil, Trash2 } from 'lucide-react'
import { Card, CardHeader } from '../common/Card'
import Button from '../common/Button'
import Badge from '../common/Badge'
import Spinner from '../common/Spinner'
import ConfirmDialog from '../common/ConfirmDialog'
import InterviewFormModal, { INTERVIEW_MODES } from '../scheduling/InterviewFormModal'
import { useApiQuery } from '../../hooks/useApiQuery'
import { useToast } from '../../hooks/useToast'
import { deleteInterview, listInterviews, setInterviewStatus } from '../../services/schedulingService'
import { formatDateTime } from '../../utils/format'
import { getErrorMessage } from '../../utils/apiError'

const STATUS_TONE = { scheduled: 'primary', completed: 'success', cancelled: 'neutral' }

// Interview rounds for one application (shown on the application detail page).
export default function InterviewsSection({ applicationId }) {
  const { showToast } = useToast()
  const query = useApiQuery(() => listInterviews({ applicationId }), [applicationId])
  const [editing, setEditing] = useState(null) // null = closed, {} = new, interview = edit
  const [deleting, setDeleting] = useState(null)

  async function complete(interview) {
    try {
      await setInterviewStatus(interview.id, 'completed')
      showToast({ title: 'Marked as completed' })
      query.reload({ silent: true })
    } catch (error) {
      showToast({ title: 'Could not update interview', description: getErrorMessage(error), tone: 'error' })
    }
  }

  const interviews = query.data?.items ?? []

  return (
    <Card>
      <CardHeader title="Interviews" description="Rounds, times and links" action={<Button size="sm" variant="outline" leftIcon={CalendarPlus} onClick={() => setEditing({})}>Schedule</Button>} />
      {query.loading && !query.data ? (
        <div className="p-5"><Spinner /></div>
      ) : interviews.length === 0 ? (
        <p className="px-5 py-6 text-sm text-muted">No interviews scheduled for this application yet.</p>
      ) : (
        <ul className="divide-y divide-slate-100">
          {interviews.map((interview) => (
            <li key={interview.id} className="flex flex-col gap-2 px-5 py-3 sm:flex-row sm:items-center sm:justify-between">
              <div className="min-w-0">
                <p className="text-sm font-medium text-ink">
                  {interview.round_name} <Badge tone={STATUS_TONE[interview.status]} className="ml-1">{interview.status}</Badge>
                </p>
                <p className="text-xs text-muted">
                  {formatDateTime(interview.scheduled_at)} · {interview.duration_minutes} min · {INTERVIEW_MODES.find((m) => m.value === interview.mode)?.label}
                  {interview.interviewer_name && ` · with ${interview.interviewer_name}`}
                </p>
              </div>
              <div className="flex flex-wrap gap-1">
                {interview.meeting_link && (
                  <a href={interview.meeting_link} target="_blank" rel="noopener noreferrer" className="focus-ring inline-flex h-8 items-center gap-1 rounded-lg px-2 text-xs font-medium text-primary-700 hover:bg-primary-50">
                    Join <ExternalLink className="size-3" aria-hidden="true" />
                  </a>
                )}
                {interview.status === 'scheduled' && <Button size="sm" variant="ghost" leftIcon={Check} onClick={() => complete(interview)}>Completed</Button>}
                <Button size="sm" variant="ghost" leftIcon={Pencil} aria-label={`Edit ${interview.round_name}`} onClick={() => setEditing(interview)}>Edit</Button>
                <Button size="sm" variant="ghost" leftIcon={Trash2} className="text-red-700" aria-label={`Delete ${interview.round_name}`} onClick={() => setDeleting(interview)}>Delete</Button>
              </div>
            </li>
          ))}
        </ul>
      )}

      <InterviewFormModal
        open={editing !== null}
        onClose={() => setEditing(null)}
        interview={editing?.id ? editing : null}
        applicationId={applicationId}
        onSaved={() => {
          showToast({ title: editing?.id ? 'Interview updated' : 'Interview scheduled' })
          query.reload({ silent: true })
        }}
      />
      <ConfirmDialog
        open={Boolean(deleting)}
        onClose={() => setDeleting(null)}
        title={`Delete "${deleting?.round_name}"?`}
        onConfirm={async () => {
          await deleteInterview(deleting.id)
          showToast({ title: 'Interview deleted' })
          query.reload({ silent: true })
        }}
      />
    </Card>
  )
}
