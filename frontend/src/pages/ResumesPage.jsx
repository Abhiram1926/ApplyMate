import { useState } from 'react'
import { Link } from 'react-router-dom'
import { AlertTriangle, Download, Eye, FilePenLine, FileText, Pencil, ScanSearch, Star, Trash2 } from 'lucide-react'
import PageHeader from '../components/common/PageHeader'
import { Card, CardBody, CardHeader } from '../components/common/Card'
import Button from '../components/common/Button'
import Badge from '../components/common/Badge'
import Spinner from '../components/common/Spinner'
import Alert from '../components/common/Alert'
import EmptyState from '../components/common/EmptyState'
import Modal from '../components/common/Modal'
import Input from '../components/common/Input'
import ConfirmDialog from '../components/common/ConfirmDialog'
import ResumeUploader from '../components/resume/ResumeUploader'
import { useApiQuery } from '../hooks/useApiQuery'
import { useToast } from '../hooks/useToast'
import { deleteResume, downloadResume, getResume, listResumes, renameResume, setDefaultResume } from '../services/resumesService'
import { getErrorMessage } from '../utils/apiError'
import { formatDateTime, formatFileSize } from '../utils/format'
import { SkeletonCard } from '../components/common/Skeleton'
import { cn } from '../utils/cn'

export default function ResumesPage() {
  const { showToast } = useToast()
  const query = useApiQuery(() => listResumes(), [])
  const [viewing, setViewing] = useState(null) // full resume (with text) shown in a modal
  const [renaming, setRenaming] = useState(null)
  const [deleting, setDeleting] = useState(null)
  const [busyId, setBusyId] = useState(null)

  async function run(resume, action, successMessage) {
    setBusyId(resume.id)
    try {
      await action()
      if (successMessage) showToast({ title: successMessage })
    } catch (error) {
      showToast({ title: 'Something went wrong', description: getErrorMessage(error), tone: 'error' })
    } finally {
      setBusyId(null)
    }
  }

  const resumes = query.data ?? []

  return (
    <>
      <PageHeader title="Resumes" icon={FileText} description={query.data ? `${resumes.length} version${resumes.length === 1 ? '' : 's'}. The default one is pre-selected for AI analysis.` : 'Keep every version of your resume. The default one is pre-selected for AI analysis.'} actions={<Link to="/resumes/builder" className="focus-ring inline-flex h-10 items-center gap-2 rounded-lg border border-line bg-surface px-4 text-sm font-medium text-ink shadow-card transition-colors hover:border-slate-300 hover:bg-slate-50"><FilePenLine className="size-4" aria-hidden="true" />Build a resume</Link>} />

      <div className="grid grid-cols-[minmax(0,1fr)] gap-6 lg:grid-cols-3">
        <Card className="h-fit lg:sticky lg:top-24">
          <CardHeader title="Upload a resume" description="Your file stays private to your account." />
          <CardBody>
            <ResumeUploader
              onUploaded={(resume) => {
                showToast({ title: 'Resume uploaded', description: resume.text_length ? `${resume.page_count} page(s) read successfully.` : 'Uploaded, but no text was found.' })
                query.reload({ silent: true })
              }}
            />
          </CardBody>
        </Card>

        <div className="space-y-4 lg:col-span-2">
          {query.loading && !query.data && <><span className="sr-only"><Spinner label="Loading resumes…" /></span><SkeletonCard lines={2} /><SkeletonCard lines={2} /></>}
          {query.error && <Alert title="Could not load resumes">{getErrorMessage(query.error)}</Alert>}
          {query.data && resumes.length === 0 && (
            <Card>
              <EmptyState icon={FileText} title="No resumes yet" description="Upload your first PDF resume to start using the AI analyzer." />
            </Card>
          )}

          {resumes.map((resume) => (
            <Card key={resume.id} className={cn('transition-shadow hover:shadow-raised', resume.is_default && 'border-primary-200 ring-1 ring-primary-100')}>
              <CardBody className="flex flex-col gap-4">
                <div className="flex min-w-0 gap-4">
                  <span className="relative grid h-14 w-11 shrink-0 place-items-center rounded-lg border border-red-100 bg-red-50 text-red-600">
                    <FileText className="size-5" aria-hidden="true" />
                    <span className="absolute -bottom-1.5 rounded bg-red-600 px-1 text-[9px] font-bold uppercase tracking-wide text-white">PDF</span>
                  </span>
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <h2 className="truncate text-[15px] font-semibold text-ink">{resume.title}</h2>
                      {resume.is_default && <Badge tone="primary"><Star className="size-3 fill-current" aria-hidden="true" />Default</Badge>}
                    </div>
                    <p className="truncate text-sm text-muted">{resume.original_filename}</p>
                    <p className="mt-1 text-xs text-muted">
                      {formatFileSize(resume.file_size_bytes)} · {resume.page_count} page(s) · uploaded {formatDateTime(resume.created_at)}
                    </p>
                    {resume.text_length === 0 && (
                      <p className="mt-2 flex items-center gap-1 text-xs text-amber-700">
                        <AlertTriangle className="size-3.5" aria-hidden="true" /> No text found. It may be a scanned image, so AI analysis won't work.
                      </p>
                    )}
                  </div>
                </div>

                <div className="-mx-2 flex flex-wrap gap-1 border-t border-slate-100 pt-3">
                  <Link to="/ai/analyzer" className="focus-ring inline-flex h-8 items-center gap-1.5 rounded-lg px-3 text-sm font-medium text-primary-700 transition-colors hover:bg-primary-50">
                    <ScanSearch className="size-4" aria-hidden="true" /> Analyze
                  </Link>
                  <Button size="sm" variant="ghost" leftIcon={Eye} disabled={busyId === resume.id}
                    onClick={() => run(resume, async () => setViewing(await getResume(resume.id)))}>
                    Text
                  </Button>
                  <Button size="sm" variant="ghost" leftIcon={Download} disabled={busyId === resume.id}
                    onClick={() => run(resume, () => downloadResume(resume))}>
                    Download
                  </Button>
                  {!resume.is_default && (
                    <Button size="sm" variant="ghost" leftIcon={Star} disabled={busyId === resume.id}
                      onClick={() => run(resume, async () => { await setDefaultResume(resume.id); await query.reload({ silent: true }) }, 'Default resume updated')}>
                      Make default
                    </Button>
                  )}
                  <Button size="sm" variant="ghost" leftIcon={Pencil} aria-label={`Rename ${resume.title}`} onClick={() => setRenaming(resume)}>
                    Rename
                  </Button>
                  <Button size="sm" variant="ghost" leftIcon={Trash2} className="text-red-700 hover:bg-red-50 sm:ml-auto" aria-label={`Delete ${resume.title}`} onClick={() => setDeleting(resume)}>
                    Delete
                  </Button>
                </div>
              </CardBody>
            </Card>
          ))}
        </div>
      </div>

      <Modal open={Boolean(viewing)} onClose={() => setViewing(null)} size="lg" title={viewing?.title ?? ''} description="Text extracted from your PDF. This is what the AI reads.">
        <pre className="max-h-[60vh] whitespace-pre-wrap rounded-lg bg-slate-50 p-4 font-sans text-sm text-ink">
          {viewing?.extracted_text || 'No text could be extracted from this PDF.'}
        </pre>
      </Modal>

      <RenameModal
        resume={renaming}
        onClose={() => setRenaming(null)}
        onSaved={() => {
          showToast({ title: 'Resume renamed' })
          query.reload({ silent: true })
        }}
      />

      <ConfirmDialog
        open={Boolean(deleting)}
        onClose={() => setDeleting(null)}
        title={`Delete "${deleting?.title}"?`}
        description={deleting?.is_default ? 'This is your default resume. Your newest other resume will become the default.' : 'This cannot be undone.'}
        onConfirm={async () => {
          await deleteResume(deleting.id)
          showToast({ title: 'Resume deleted' })
          await query.reload({ silent: true })
        }}
      />
    </>
  )
}

function RenameModal({ resume, onClose, onSaved }) {
  const [title, setTitle] = useState('')
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)
  const [lastId, setLastId] = useState(null)

  // Reset the field when a different resume is opened ("adjusting state during render").
  if (resume && resume.id !== lastId) {
    setLastId(resume.id)
    setTitle(resume.title)
    setError('')
  }

  async function save(event) {
    event.preventDefault()
    if (!title.trim()) {
      setError('Title is required')
      return
    }
    setSaving(true)
    try {
      await renameResume(resume.id, title.trim())
      onSaved()
      onClose()
    } catch (err) {
      setError(getErrorMessage(err))
    } finally {
      setSaving(false)
    }
  }

  return (
    <Modal
      open={Boolean(resume)}
      onClose={onClose}
      size="sm"
      title="Rename resume"
      footer={
        <>
          <Button variant="outline" onClick={onClose}>Cancel</Button>
          <Button type="submit" form="rename-form" loading={saving}>Save</Button>
        </>
      }
    >
      <form id="rename-form" onSubmit={save} noValidate>
        <Input label="Title" value={title} onChange={(event) => { setTitle(event.target.value); setError('') }} error={error} maxLength={200} required />
      </form>
    </Modal>
  )
}
