import { useEffect, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { History, RefreshCw, ScanSearch, Sparkles, Trash2 } from 'lucide-react'
import PageHeader from '../components/common/PageHeader'
import { Card, CardBody, CardHeader } from '../components/common/Card'
import Button from '../components/common/Button'
import Select from '../components/common/Select'
import Textarea from '../components/common/Textarea'
import Alert from '../components/common/Alert'
import EmptyState from '../components/common/EmptyState'
import Spinner from '../components/common/Spinner'
import ConfirmDialog from '../components/common/ConfirmDialog'
import AnalysisResult from '../components/ai/AnalysisResult'
import ResumeOptimization from '../components/ai/ResumeOptimization'
import InterviewPrepCTA from '../components/ai/InterviewPrepCTA'
import AIStatusBanner from '../components/ai/AIStatusBanner'
import { scoreTone } from '../components/ai/ScoreGauge'
import { useApiQuery } from '../hooks/useApiQuery'
import { useToast } from '../hooks/useToast'
import { deleteAnalysis, getAnalysis, listAnalyses, runAnalysis } from '../services/aiService'
import { listResumes } from '../services/resumesService'
import { listApplications } from '../services/applicationsService'
import { getErrorMessage } from '../utils/apiError'
import { formatDate } from '../utils/format'
import { cn } from '../utils/cn'

const MODES = [
  { id: 'resume_analysis', label: 'Analysis', button: 'Analyze', hint: 'Keyword / skill coverage, matching & missing skills, honest improvements and skills to learn.' },
  { id: 'job_match', label: 'Job match', button: 'Analyze', hint: 'Requirement-by-requirement fit, project ideas and interview topics.' },
  { id: 'resume_optimization', label: 'Optimize', button: 'Optimize my resume', hint: "Rewrites your EXISTING bullets for this job. Never adds skills, tools or numbers you don't have." },
]

export const ANALYSIS_TYPE_LABELS = { resume_analysis: 'Resume analysis', job_match: 'Job match', resume_optimization: 'Optimized resume' }

export default function AIAnalyzerPage() {
  const { showToast } = useToast()
  const [searchParams] = useSearchParams()
  const [mode, setMode] = useState(MODES.some((item) => item.id === searchParams.get('mode')) ? searchParams.get('mode') : 'resume_analysis')
  const [resumeId, setResumeId] = useState('')
  const [applicationId, setApplicationId] = useState(searchParams.get('application') ?? '')
  const [jobDescription, setJobDescription] = useState('')
  const [running, setRunning] = useState(false)
  const [error, setError] = useState('')
  const [analysis, setAnalysis] = useState(null)
  const [deleteOpen, setDeleteOpen] = useState(false)

  const resumes = useApiQuery(() => listResumes(), [])
  const applications = useApiQuery(() => listApplications({ pageSize: 100, sort: 'applied_on', direction: 'desc' }), [])
  const history = useApiQuery(() => listAnalyses({ types: ['resume_analysis', 'job_match', 'resume_optimization'], pageSize: 15 }), [])

  // Pre-select the default resume once resumes load.
  useEffect(() => {
    if (!resumeId && resumes.data?.length) {
      setResumeId((resumes.data.find((resume) => resume.is_default) ?? resumes.data[0]).id)
    }
  }, [resumes.data, resumeId])

  const selectedApplication = applications.data?.items.find((item) => item.id === applicationId)
  const usesSavedDescription = Boolean(selectedApplication?.job_description) && !jobDescription.trim()

  async function analyze(force = false, kind = mode) {
    setError('')
    if (!resumeId) return setError('Upload a resume first.')
    if (!usesSavedDescription && jobDescription.trim().length < 50) {
      return setError(selectedApplication ? 'This application has no saved description. Paste the job description below.' : 'Paste a job description (at least 50 characters) or choose an application.')
    }
    setRunning(true)
    try {
      const result = await runAnalysis(kind, { resumeId, applicationId, jobDescription: usesSavedDescription ? '' : jobDescription, force })
      setAnalysis(result)
      history.reload({ silent: true })
      if (result.cached) showToast({ title: 'Showing your earlier result', description: 'Same resume and job description, so no new AI call was needed.', tone: 'info' })
    } catch (err) {
      setError(getErrorMessage(err))
    } finally {
      setRunning(false)
    }
  }

  async function openHistory(id) {
    try {
      setAnalysis(await getAnalysis(id))
      setError('')
    } catch (err) {
      showToast({ title: 'Could not open analysis', description: getErrorMessage(err), tone: 'error' })
    }
  }

  const noResumes = resumes.data && resumes.data.length === 0

  return (
    <>
      <PageHeader icon={ScanSearch} title="AI Resume Analyzer" description="Compare your resume with a job description and get specific, honest feedback." />
      <AIStatusBanner />

      <div className="grid grid-cols-[minmax(0,1fr)] gap-6 xl:grid-cols-[minmax(0,380px)_minmax(0,1fr)]">
        <div className="space-y-6">
          <Card>
            <CardHeader title="New analysis" />
            <CardBody className="space-y-4">
              <div role="tablist" aria-label="Analysis type" className="grid grid-cols-3 gap-1 rounded-lg bg-slate-100 p-1">
                {MODES.map((item) => (
                  <button
                    key={item.id}
                    role="tab"
                    type="button"
                    aria-selected={mode === item.id}
                    onClick={() => setMode(item.id)}
                    className={cn('focus-ring truncate whitespace-nowrap rounded-md px-2 py-1.5 text-[13px] font-medium transition-colors', mode === item.id ? 'bg-surface text-primary-700 shadow-card' : 'text-muted hover:text-ink')}
                  >
                    {item.label}
                  </button>
                ))}
              </div>
              <p className="text-xs text-muted">{MODES.find((item) => item.id === mode).hint}</p>

              {noResumes ? (
                <Alert tone="info">You need a resume first. <Link to="/resumes" className="font-medium underline">Upload one</Link></Alert>
              ) : (
                <Select
                  label="Resume"
                  value={resumeId}
                  onChange={(event) => setResumeId(event.target.value)}
                  options={(resumes.data ?? []).map((resume) => ({ value: resume.id, label: `${resume.title}${resume.is_default ? ' (default)' : ''}` }))}
                />
              )}

              <Select
                label="Application (optional)"
                value={applicationId}
                onChange={(event) => setApplicationId(event.target.value)}
                placeholder="None: paste a description instead"
                options={(applications.data?.items ?? []).map((item) => ({ value: item.id, label: `${item.job_title} @ ${item.company.name}` }))}
              />

              <Textarea
                label="Job description"
                rows={8}
                value={jobDescription}
                onChange={(event) => setJobDescription(event.target.value)}
                placeholder="Paste the full job description here…"
                hint={usesSavedDescription ? "Leave empty to use the application's saved description." : `${jobDescription.trim().length} characters (minimum 50)`}
              />

              {error && <Alert>{error}</Alert>}
              <Button className="w-full" leftIcon={Sparkles} loading={running} disabled={noResumes} onClick={() => analyze(false)}>
                {running ? 'Working… (10–30 seconds)' : MODES.find((item) => item.id === mode).button}
              </Button>
              <p className="text-xs text-muted">Emails, phone numbers and links are removed from your resume before it is sent to the AI.</p>
            </CardBody>
          </Card>

          <Card>
            <CardHeader title="Recent analyses" action={<History className="size-4 text-muted" aria-hidden="true" />} />
            {history.loading && !history.data ? (
              <CardBody><Spinner /></CardBody>
            ) : history.data?.items.length ? (
              <ul className="divide-y divide-slate-100">
                {history.data.items.map((item) => (
                  <li key={item.id}>
                    <button type="button" onClick={() => openHistory(item.id)} className={cn('focus-ring flex w-full items-center justify-between gap-3 px-5 py-3 text-left hover:bg-slate-50', analysis?.id === item.id && 'bg-primary-50/60')}>
                      <span className="min-w-0">
                        <span className="block truncate text-sm font-medium text-ink">{item.title}</span>
                        <span className="text-xs text-muted">{ANALYSIS_TYPE_LABELS[item.analysis_type] ?? 'Analysis'} · {formatDate(item.created_at)}</span>
                      </span>
                      <span className={cn('text-sm font-semibold tabular-nums', scoreTone(item.match_score).color)}>{item.match_score ?? '–'}</span>
                    </button>
                  </li>
                ))}
              </ul>
            ) : (
              <CardBody><p className="text-sm text-muted">Your analyses will be listed here.</p></CardBody>
            )}
          </Card>
        </div>

        <div>
          {running ? (
            <Card><CardBody className="py-16 text-center"><Spinner label="Analyzing your resume…" /><p className="mt-3 text-sm text-muted">Reading your resume and the job description…</p></CardBody></Card>
          ) : analysis ? (
            (() => {
              const actions = (
                <div className="flex gap-1">
                  <Button size="sm" variant="ghost" leftIcon={RefreshCw} onClick={() => analyze(true, analysis.analysis_type)} title="Run the AI again even though a result exists">Re-run</Button>
                  <Button size="sm" variant="ghost" leftIcon={Trash2} className="text-red-700" onClick={() => setDeleteOpen(true)}>Delete</Button>
                </div>
              )
              return (
                <div className="space-y-6">
                  <InterviewPrepCTA key={analysis.id} analysis={analysis} />
                  {analysis.analysis_type === 'resume_optimization'
                    ? <ResumeOptimization analysis={analysis} actions={actions} />
                    : <AnalysisResult analysis={analysis} actions={actions} />}
                </div>
              )
            })()
          ) : (
            <Card>
              <EmptyState icon={ScanSearch} title="No analysis selected" description="Choose a resume, add a job description and click Analyze. Results include an estimated match score with an explanation of how it was calculated." />
            </Card>
          )}
        </div>
      </div>

      <ConfirmDialog
        open={deleteOpen}
        onClose={() => setDeleteOpen(false)}
        title="Delete this analysis?"
        onConfirm={async () => {
          await deleteAnalysis(analysis.id)
          setAnalysis(null)
          showToast({ title: 'Analysis deleted' })
          history.reload({ silent: true })
        }}
      />
    </>
  )
}
