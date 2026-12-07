import { useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { ArrowLeft, Briefcase, ExternalLink, Pencil, Sparkles, Trash2 } from 'lucide-react'
import PageHeader from '../components/common/PageHeader'
import { Card, CardBody, CardHeader } from '../components/common/Card'
import Button from '../components/common/Button'
import Spinner from '../components/common/Spinner'
import Alert from '../components/common/Alert'
import ConfirmDialog from '../components/common/ConfirmDialog'
import { StatusBadge } from '../components/common/Badge'
import StatusSelect from '../components/applications/StatusSelect'
import ApplicationFormModal from '../components/applications/ApplicationFormModal'
import InterviewsSection from '../components/applications/InterviewsSection'
import SimilarApplications from '../components/applications/SimilarApplications'
import WritingDraftsCard from '../components/ai/WritingDrafts'
import { useApiQuery } from '../hooks/useApiQuery'
import { useToast } from '../hooks/useToast'
import { deleteApplication, getApplication, updateApplicationStatus } from '../services/applicationsService'
import { getErrorCode, getErrorMessage } from '../utils/apiError'
import { formatDate, formatDateTime, formatSalaryRange } from '../utils/format'
import { getStatusMeta, workModeLabel } from '../utils/applicationStatus'

export function DetailItem({ label, children }) {
  return (
    <div>
      <dt className="text-xs font-medium uppercase tracking-wide text-muted">{label}</dt>
      <dd className="mt-1 text-sm text-ink">{children || '-'}</dd>
    </div>
  )
}

export default function ApplicationDetailPage() {
  const { id } = useParams() // the :id part of /applications/:id
  const navigate = useNavigate()
  const { showToast } = useToast()
  const { data: application, loading, error, setData } = useApiQuery(() => getApplication(id), [id])
  const [editOpen, setEditOpen] = useState(false)
  const [deleteOpen, setDeleteOpen] = useState(false)
  const [savingStatus, setSavingStatus] = useState(false)

  if (loading) return <Spinner label="Loading application…" />
  if (error) {
    return (
      <Alert title={getErrorCode(error) === 'not_found' ? 'Application not found' : 'Could not load application'}>
        {getErrorMessage(error)} <Link to="/applications" className="font-medium underline">Back to applications</Link>
      </Alert>
    )
  }

  async function changeStatus(status) {
    setSavingStatus(true)
    try {
      setData(await updateApplicationStatus(application.id, status))
      showToast({ title: `Status changed to ${getStatusMeta(status).label}` })
    } catch (err) {
      showToast({ title: 'Could not update status', description: getErrorMessage(err), tone: 'error' })
    } finally {
      setSavingStatus(false)
    }
  }

  return (
    <>
      <Link to="/applications" className="focus-ring mb-4 inline-flex items-center gap-1 rounded text-sm text-muted hover:text-ink">
        <ArrowLeft className="size-4" aria-hidden="true" /> All applications
      </Link>

      <PageHeader icon={Briefcase}
        title={application.job_title}
        description={
          <>
            <Link to={`/companies/${application.company.id}`} className="font-medium text-primary-700 hover:text-primary-900">{application.company.name}</Link>
            {application.location && ` · ${application.location}`}
          </>
        }
        actions={
          <>
            <Button variant="secondary" leftIcon={Sparkles} onClick={() => navigate(`/ai/analyzer?application=${application.id}`)}>Analyze with AI</Button>
            <Button variant="outline" leftIcon={Pencil} onClick={() => setEditOpen(true)}>Edit</Button>
            <Button variant="outline" leftIcon={Trash2} className="text-red-700" onClick={() => setDeleteOpen(true)}>Delete</Button>
          </>
        }
      />

      <div className="grid grid-cols-[minmax(0,1fr)] gap-6 lg:grid-cols-3">
        <div className="space-y-6 lg:col-span-2">
          <Card>
            <CardHeader title="Job description" />
            <CardBody>
              {application.job_description ? (
                <p className="whitespace-pre-wrap text-sm leading-relaxed text-ink">{application.job_description}</p>
              ) : (
                <p className="text-sm text-muted">No description saved. Edit the application and paste it in. The AI analyzer needs it.</p>
              )}
            </CardBody>
          </Card>
          <InterviewsSection applicationId={application.id} />
          {application.notes && (
            <Card>
              <CardHeader title="Notes" />
              <CardBody><p className="whitespace-pre-wrap text-sm text-ink">{application.notes}</p></CardBody>
            </Card>
          )}
        </div>

        <div className="space-y-6">
        <Card className="h-fit">
          <CardHeader title="Details" action={<StatusBadge status={application.status} />} />
          <CardBody className="space-y-5">
            <div className="flex items-center justify-between gap-3">
              <span className="text-sm font-medium">Update status</span>
              <StatusSelect value={application.status} onChange={changeStatus} disabled={savingStatus} />
            </div>
            <dl className="grid grid-cols-2 gap-4">
              <DetailItem label="Applied">{formatDate(application.applied_on)}</DetailItem>
              <DetailItem label="Follow up">{formatDate(application.follow_up_on)}</DetailItem>
              <DetailItem label="Work mode">{workModeLabel(application.work_mode)}</DetailItem>
              <DetailItem label="Salary">{formatSalaryRange(application.salary_min, application.salary_max, application.salary_currency)}</DetailItem>
              <DetailItem label="Added">{formatDateTime(application.created_at)}</DetailItem>
              <DetailItem label="Updated">{formatDateTime(application.updated_at)}</DetailItem>
            </dl>
            {application.job_url && (
              // rel="noopener noreferrer": the opened site can't control this tab or see where the user came from.
              <a href={application.job_url} target="_blank" rel="noopener noreferrer" className="focus-ring inline-flex items-center gap-1 rounded text-sm font-medium text-primary-700 hover:text-primary-900">
                View job posting <ExternalLink className="size-4" aria-hidden="true" />
              </a>
            )}
          </CardBody>
        </Card>
        <WritingDraftsCard application={application} />
        <SimilarApplications applicationId={application.id} />
        </div>
      </div>

      <ApplicationFormModal
        open={editOpen}
        onClose={() => setEditOpen(false)}
        application={application}
        onSaved={(saved) => {
          setData(saved)
          showToast({ title: 'Application updated' })
        }}
      />
      <ConfirmDialog
        open={deleteOpen}
        onClose={() => setDeleteOpen(false)}
        title="Delete this application?"
        description={`"${application.job_title}" at ${application.company.name} and its interviews will be permanently deleted.`}
        onConfirm={async () => {
          await deleteApplication(application.id)
          showToast({ title: 'Application deleted' })
          navigate('/applications', { replace: true })
        }}
      />
    </>
  )
}
