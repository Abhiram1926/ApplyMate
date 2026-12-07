import { useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { ArrowLeft, Briefcase, Building2, ExternalLink, Mail, Pencil, Phone, Plus, Trash2, UserRound } from 'lucide-react'
import PageHeader from '../components/common/PageHeader'
import { Card, CardBody, CardHeader } from '../components/common/Card'
import Button from '../components/common/Button'
import Spinner from '../components/common/Spinner'
import Alert from '../components/common/Alert'
import EmptyState from '../components/common/EmptyState'
import ConfirmDialog from '../components/common/ConfirmDialog'
import DataTable from '../components/common/DataTable'
import { StatusBadge } from '../components/common/Badge'
import CompanyFormModal from '../components/companies/CompanyFormModal'
import { DetailItem } from './ApplicationDetailPage'
import { useApiQuery } from '../hooks/useApiQuery'
import { useToast } from '../hooks/useToast'
import { deleteCompany, getCompany } from '../services/companiesService'
import { getErrorMessage } from '../utils/apiError'
import { formatDate } from '../utils/format'

const APPLICATION_COLUMNS = [
  {
    key: 'job_title',
    header: 'Role',
    render: (row) => <Link to={`/applications/${row.id}`} className="focus-ring rounded font-medium hover:text-primary-700">{row.job_title}</Link>,
  },
  { key: 'status', header: 'Status', render: (row) => <StatusBadge status={row.status} /> },
  { key: 'applied_on', header: 'Applied', className: 'text-muted', render: (row) => formatDate(row.applied_on) },
]

export default function CompanyDetailPage() {
  const { id } = useParams()
  const navigate = useNavigate()
  const { showToast } = useToast()
  const { data: company, loading, error, reload } = useApiQuery(() => getCompany(id), [id])
  const [editOpen, setEditOpen] = useState(false)
  const [deleteOpen, setDeleteOpen] = useState(false)

  if (loading) return <Spinner label="Loading company…" />
  if (error) {
    return (
      <Alert title="Could not load company">
        {getErrorMessage(error)} <Link to="/companies" className="font-medium underline">Back to companies</Link>
      </Alert>
    )
  }

  return (
    <>
      <Link to="/companies" className="focus-ring mb-4 inline-flex items-center gap-1 rounded text-sm text-muted hover:text-ink">
        <ArrowLeft className="size-4" aria-hidden="true" /> All companies
      </Link>
      <PageHeader icon={Building2}
        title={company.name}
        description={[company.industry, company.location].filter(Boolean).join(' · ') || undefined}
        actions={
          <>
            <Button variant="outline" leftIcon={Pencil} onClick={() => setEditOpen(true)}>Edit</Button>
            <Button variant="outline" leftIcon={Trash2} className="text-red-700" onClick={() => setDeleteOpen(true)}>Delete</Button>
          </>
        }
      />

      <div className="grid grid-cols-[minmax(0,1fr)] gap-6 lg:grid-cols-3">
        <Card className="overflow-hidden lg:col-span-2">
          <CardHeader title="Applications" description={`${company.application_count} at this company`} />
          <DataTable
            caption={`Applications at ${company.name}`}
            columns={APPLICATION_COLUMNS}
            rows={company.applications}
            emptyState={<EmptyState icon={Briefcase} title="No applications here yet" />}
          />
        </Card>

        <div className="space-y-6">
          <Card>
            <CardHeader title="Recruiter" />
            <CardBody className="space-y-2 text-sm">
              {company.recruiter_name || company.recruiter_email || company.recruiter_phone ? (
                <>
                  {company.recruiter_name && <p className="font-medium">{company.recruiter_name}</p>}
                  {company.recruiter_email && (
                    <a href={`mailto:${company.recruiter_email}`} className="focus-ring flex items-center gap-2 rounded text-primary-700 hover:text-primary-900">
                      <Mail className="size-4" aria-hidden="true" /> {company.recruiter_email}
                    </a>
                  )}
                  {company.recruiter_phone && (
                    <a href={`tel:${company.recruiter_phone}`} className="focus-ring flex items-center gap-2 rounded text-primary-700 hover:text-primary-900">
                      <Phone className="size-4" aria-hidden="true" /> {company.recruiter_phone}
                    </a>
                  )}
                </>
              ) : (
                <div className="flex flex-col items-start gap-3">
                  <p className="text-muted">Save the recruiter's name, email or phone here, so they are at hand before every round.</p>
                  <Button variant="outline" size="sm" leftIcon={UserRound} onClick={() => setEditOpen(true)}>Add recruiter</Button>
                </div>
              )}
            </CardBody>
          </Card>
          <Card>
            <CardHeader title="About" />
            <CardBody>
              <dl className="space-y-4">
                <DetailItem label="Website">
                  {company.website ? (
                    <a href={company.website} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 break-all text-primary-700 hover:text-primary-900">
                      {company.website.replace(/^https?:\/\//, '')} <ExternalLink aria-hidden="true" />
                    </a>
                  ) : (
                    <AddLink label="Add website" onClick={() => setEditOpen(true)} />
                  )}
                </DetailItem>
                {(company.industry || company.location) && (
                  <>
                    {company.industry && <DetailItem label="Industry">{company.industry}</DetailItem>}
                    {company.location && <DetailItem label="Location">{company.location}</DetailItem>}
                  </>
                )}
                <DetailItem label="Notes">
                  {company.notes ? <span className="whitespace-pre-wrap">{company.notes}</span> : <AddLink label="Add notes (interview rounds, referral, salary range…)" onClick={() => setEditOpen(true)} />}
                </DetailItem>
              </dl>
            </CardBody>
          </Card>
        </div>
      </div>

      <CompanyFormModal
        open={editOpen}
        onClose={() => setEditOpen(false)}
        company={company}
        onSaved={() => {
          showToast({ title: 'Company updated' })
          reload({ silent: true })
        }}
      />
      <ConfirmDialog
        open={deleteOpen}
        onClose={() => setDeleteOpen(false)}
        title={company.application_count ? `${company.name} can't be deleted yet` : `Delete ${company.name}?`}
        description={
          company.application_count
            ? `It still has ${company.application_count} ${company.application_count === 1 ? 'application' : 'applications'}. Delete those first (or move them to another company), then delete the company.`
            : 'This removes the company and its recruiter details. This cannot be undone.'
        }
        confirmDisabled={company.application_count > 0}
        onConfirm={async () => {
          await deleteCompany(company.id)
          showToast({ title: 'Company deleted' })
          navigate('/companies', { replace: true })
        }}
      />
    </>
  )
}

function AddLink({ label, onClick }) {
  return (
    <button type="button" onClick={onClick} className="focus-ring inline-flex items-center gap-1 rounded text-sm font-medium text-primary-700 hover:text-primary-900">
      <Plus aria-hidden="true" /> {label}
    </button>
  )
}
