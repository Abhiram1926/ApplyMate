import { useEffect, useMemo, useRef, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import {
  ArrowRight, BookOpen, Bookmark, BookmarkCheck, Check, CheckCircle2, ChevronDown, Code2, FileText, FolderGit2,
  GraduationCap, Lightbulb, ListChecks, MessageSquareText, Mic, RefreshCw, ScanSearch, Search, Send, Shuffle, Sparkles,
  Target, Trash2, Users,
} from 'lucide-react'
import PageHeader from '../components/common/PageHeader'
import { Card, CardBody, CardHeader } from '../components/common/Card'
import Button from '../components/common/Button'
import MockInterview from '../components/interview/MockInterview'
import Select from '../components/common/Select'
import Textarea from '../components/common/Textarea'
import Badge from '../components/common/Badge'
import Alert from '../components/common/Alert'
import Spinner from '../components/common/Spinner'
import ConfirmDialog from '../components/common/ConfirmDialog'
import Modal from '../components/common/Modal'
import Dropdown from '../components/common/Dropdown'
import AIStatusBanner from '../components/ai/AIStatusBanner'
import TruthfulnessNotice from '../components/ai/TruthfulnessNotice'
import { PREP_PER_LEVEL } from '../components/ai/InterviewPrepCTA'
import { useApiQuery } from '../hooks/useApiQuery'
import { useToast } from '../hooks/useToast'
import { createInterviewPrep, deleteAnalysis, evaluateAnswer, getAnalysis, listAnalyses, saveInterviewProgress } from '../services/aiService'
import { getErrorMessage } from '../utils/apiError'
import { formatDate } from '../utils/format'
import { cn } from '../utils/cn'

export const LEVEL_META = {
  beginner: { label: 'Beginner', tone: 'success', hint: 'Fundamentals and definitions', bar: 'bg-emerald-500', ring: 'ring-emerald-200', soft: 'bg-emerald-50', text: 'text-emerald-700' },
  intermediate: { label: 'Intermediate', tone: 'warning', hint: 'Applying it, trade-offs, debugging', bar: 'bg-amber-500', ring: 'ring-amber-200', soft: 'bg-amber-50', text: 'text-amber-800' },
  advanced: { label: 'Advanced', tone: 'danger', hint: 'Design, performance, edge cases', bar: 'bg-rose-500', ring: 'ring-rose-200', soft: 'bg-rose-50', text: 'text-rose-700' },
}
const LEVELS = Object.keys(LEVEL_META)
// Question sets saved before levels existed used easy / medium / hard.
const OLD_DIFFICULTY = { easy: 'beginner', medium: 'intermediate', hard: 'advanced' }
export const levelOf = (question) => question.level ?? OLD_DIFFICULTY[question.difficulty] ?? 'intermediate'

const TYPE_META = {
  technical: { label: 'Technical', icon: Code2 },
  scenario: { label: 'Scenario', icon: Lightbulb },
  behavioral: { label: 'Behavioral', icon: Users },
  project: { label: 'Project', icon: FolderGit2 },
}

const SOURCE_LABELS = { resume_analysis: 'Resume analysis', job_match: 'Job match', resume_optimization: 'Optimized resume' }
const prepTitle = (title) => title.replace(/^Interview prep · /, '')

export default function InterviewPrepPage() {
  const [searchParams, setSearchParams] = useSearchParams()
  const selectedId = searchParams.get('set')
  const [prep, setPrep] = useState(null)
  const [loadingSet, setLoadingSet] = useState(false)
  const [loadError, setLoadError] = useState('')

  const sets = useApiQuery(() => listAnalyses({ types: ['interview_questions'], pageSize: 30 }), [])
  const sources = useApiQuery(() => listAnalyses({ types: ['resume_analysis', 'job_match', 'resume_optimization'], pageSize: 30 }), [])

  // No set chosen: open the most recent one.
  useEffect(() => {
    if (!selectedId && sets.data?.items.length) setSearchParams({ set: sets.data.items[0].id }, { replace: true })
  }, [selectedId, sets.data, setSearchParams])

  useEffect(() => {
    if (!selectedId) return setPrep(null)
    let active = true
    setLoadingSet(true)
    setLoadError('')
    getAnalysis(selectedId)
      .then((data) => active && setPrep(data))
      .catch((err) => active && setLoadError(getErrorMessage(err)))
      .finally(() => active && setLoadingSet(false))
    return () => { active = false }
  }, [selectedId])

  function openSet(id) {
    setSearchParams({ set: id })
    window.scrollTo?.({ top: 0, behavior: 'smooth' })
  }

  function onCreated(created) {
    sets.reload({ silent: true })
    openSet(created.id)
  }

  function onDeleted() {
    setPrep(null)
    setSearchParams({}, { replace: true })
    sets.reload()
  }

  const hasSets = Boolean(sets.data?.items.length)
  const firstLoad = sets.loading && !sets.data

  return (
    <>
      <PageHeader icon={GraduationCap}
        title="Interview Prep"
        description="Questions built from your resume analysis: the job's requirements, your strengths and your gaps, in three difficulty levels."
      />
      <AIStatusBanner />

      {firstLoad ? (
        <Card><CardBody className="py-16"><Spinner label="Loading your prep sets…" /></CardBody></Card>
      ) : !hasSets && !selectedId ? (
        <GetStarted sources={sources.data?.items ?? []} loadingSources={sources.loading && !sources.data} onCreated={onCreated} />
      ) : (
        <div className="space-y-6">
          <SetSwitcher
            sets={sets.data?.items ?? []}
            total={sets.data?.total ?? 0}
            selectedId={selectedId}
            onOpen={openSet}
            sources={sources.data?.items ?? []}
            onCreated={onCreated}
          />
          {loadError && <Alert>{loadError}</Alert>}
          {loadingSet && !prep ? (
            <Card><CardBody className="py-16"><Spinner label="Opening prep set…" /></CardBody></Card>
          ) : prep ? (
            <PrepSet key={prep.id} prep={prep} onDeleted={onDeleted} onRegenerated={onCreated} />
          ) : null}
        </div>
      )}
    </>
  )
}

// ---------- creating a prep set ----------

function useCreatePrep(onCreated) {
  const { showToast } = useToast()
  const [creating, setCreating] = useState(false)
  const [error, setError] = useState('')
  async function create(analysisId, force = false) {
    setError('')
    setCreating(true)
    try {
      const created = await createInterviewPrep({ analysisId, perLevel: PREP_PER_LEVEL, force })
      if (created.cached) showToast({ title: 'Opened your existing prep set', description: 'This analysis already has one. Use "New questions" to generate a fresh set.', tone: 'info' })
      onCreated(created)
    } catch (err) {
      setError(getErrorMessage(err))
    } finally {
      setCreating(false)
    }
  }
  return { create, creating, error }
}

const sourceOptions = (items) => items.map((item) => ({
  value: item.id,
  label: `${item.title} · ${SOURCE_LABELS[item.analysis_type] ?? 'Analysis'}${item.match_score != null ? ` · ${item.match_score}%` : ''}`,
}))

function GetStarted({ sources, loadingSources, onCreated }) {
  const [analysisId, setAnalysisId] = useState('')
  const { create, creating, error } = useCreatePrep(onCreated)
  useEffect(() => { if (!analysisId && sources.length) setAnalysisId(sources[0].id) }, [sources, analysisId])

  const steps = [
    { icon: ScanSearch, title: 'Analyze your resume', text: 'Compare your resume with the job description in the AI Analyzer.' },
    { icon: Sparkles, title: `Generate ${PREP_PER_LEVEL * 3} questions`, text: 'Built from that job description, your strengths and your skill gaps.' },
    { icon: ListChecks, title: 'Practice and track', text: 'Study model answers, write your own, get feedback, tick off what you know.' },
  ]

  return (
    <Card className="overflow-hidden">
      <div className="selection-on-dark bg-gradient-to-br from-primary-800 via-primary-700 to-secondary-700 px-5 py-8 text-white sm:px-8">
        <GraduationCap className="size-8 text-white/80" aria-hidden="true" />
        <h2 className="mt-3 text-xl font-semibold sm:text-2xl">Get interview-ready for a specific job</h2>
        <p className="mt-1 max-w-2xl text-sm text-white/85">
          No forms to fill in: your prep set comes from a resume analysis you have already run, so every question is about the job you are applying for.
        </p>
      </div>
      <CardBody className="space-y-6">
        <ol className="grid grid-cols-[minmax(0,1fr)] gap-4 sm:grid-cols-3">
          {steps.map(({ icon: Icon, title, text }, index) => (
            <li key={title} className="rounded-xl border border-slate-200 p-4">
              <span className="flex items-center gap-2 text-sm font-semibold text-ink">
                <span className="grid size-7 place-items-center rounded-full bg-primary-50 text-xs text-primary-700">{index + 1}</span>
                <Icon className="size-4 text-primary-700" aria-hidden="true" />{title}
              </span>
              <p className="mt-1.5 text-sm text-muted">{text}</p>
            </li>
          ))}
        </ol>

        {loadingSources ? <Spinner /> : sources.length ? (
          <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
            <Select className="min-w-0" label="Build from this analysis" value={analysisId} onChange={(event) => setAnalysisId(event.target.value)} options={sourceOptions(sources)} />
            <Button leftIcon={Sparkles} loading={creating} onClick={() => create(analysisId)} disabled={!analysisId} className="sm:w-auto">
              {creating ? 'Writing questions… (up to a minute)' : `Generate ${PREP_PER_LEVEL * 3} questions`}
            </Button>
          </div>
        ) : (
          <div className="flex flex-col items-start gap-3 rounded-xl bg-slate-50 p-4 sm:flex-row sm:items-center sm:justify-between">
            <p className="text-sm text-muted">You have no resume analyses yet. Run one first, then come back, or use the button on the result.</p>
            <Link to="/ai/analyzer" className="focus-ring inline-flex h-10 shrink-0 items-center gap-2 rounded-lg bg-primary-600 px-4 text-sm font-medium text-white hover:bg-primary-700">
              Analyze my resume <ArrowRight className="size-4" aria-hidden="true" />
            </Link>
          </div>
        )}
        {error && <Alert>{error}</Alert>}
      </CardBody>
    </Card>
  )
}

// Compact bar above the set: switch between saved sets, or start a new one in a dialog.
function SetSwitcher({ sets, total, selectedId, onOpen, sources, onCreated }) {
  const [newOpen, setNewOpen] = useState(false)
  return (
    <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
      <div className="flex min-w-0 flex-1 items-center gap-3">
        <span className="hidden shrink-0 text-sm font-medium text-muted sm:block" aria-hidden="true">Prep set</span>
        <Dropdown
          aria-label="Prep set"
          value={selectedId ?? ''}
          onChange={(next) => onOpen(String(next))}
          options={sets.map((item) => ({ value: item.id, label: prepTitle(item.title), description: formatDate(item.created_at) }))}
          className="font-medium"
        />
      </div>
      <div className="flex items-center gap-3">
        <span className="hidden text-xs text-muted md:block">{total} saved</span>
        <Button leftIcon={Sparkles} onClick={() => setNewOpen(true)} className="flex-1 sm:flex-none">New prep set</Button>
      </div>
      <NewPrepModal open={newOpen} onClose={() => setNewOpen(false)} sources={sources} onCreated={(created) => { setNewOpen(false); onCreated(created) }} />
    </div>
  )
}

function NewPrepModal({ open, onClose, sources, onCreated }) {
  const [analysisId, setAnalysisId] = useState('')
  const { create, creating, error } = useCreatePrep(onCreated)
  useEffect(() => { if (!analysisId && sources.length) setAnalysisId(sources[0].id) }, [sources, analysisId])

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="New prep set"
      description={`${PREP_PER_LEVEL * 3} questions in three levels, built from one of your analyses.`}
      footer={sources.length ? (
        <>
          <Button variant="outline" onClick={onClose}>Cancel</Button>
          <Button leftIcon={Sparkles} loading={creating} onClick={() => create(analysisId)} disabled={!analysisId}>
            {creating ? 'Writing questions… (up to a minute)' : `Generate ${PREP_PER_LEVEL * 3} questions`}
          </Button>
        </>
      ) : null}
    >
      {sources.length ? (
        <fieldset className="space-y-2">
          <legend className="mb-2 text-sm font-medium text-ink">Build from this analysis</legend>
          <ul className="max-h-80 space-y-2 overflow-y-auto pr-1">
            {sources.map((item) => (
              <li key={item.id}>
                <label className={cn('flex cursor-pointer items-center gap-3 rounded-xl border p-3 transition-colors has-[:focus-visible]:outline has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-primary-600', analysisId === item.id ? 'border-primary-300 bg-primary-50/60' : 'border-line hover:bg-slate-50')}>
                  <input type="radio" name="prep-source" value={item.id} checked={analysisId === item.id} onChange={() => setAnalysisId(item.id)} className="size-4 accent-primary-600" />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-medium text-ink">{item.title}</span>
                    <span className="text-xs text-muted">{SOURCE_LABELS[item.analysis_type] ?? 'Analysis'} · {formatDate(item.created_at)}</span>
                  </span>
                  {item.match_score != null && <span className="shrink-0 rounded-full bg-slate-100 px-2 py-0.5 text-xs font-semibold tabular-nums text-ink">{item.match_score}%</span>}
                </label>
              </li>
            ))}
          </ul>
          {error && <Alert>{error}</Alert>}
        </fieldset>
      ) : (
        <Link to="/ai/analyzer" className="focus-ring inline-flex items-center gap-1 rounded text-sm font-medium text-primary-700 hover:text-primary-800">
          Run a resume analysis first <ArrowRight className="size-4" aria-hidden="true" />
        </Link>
      )}
    </Modal>
  )
}

// ---------- one prep set ----------

function useProgress(prep) {
  const { showToast } = useToast()
  const tracked = prep.result.kind === 'interview_prep' // older quick sets have no question ids on the server
  const initial = prep.result.progress ?? {}
  const [practiced, setPracticed] = useState(() => new Set(initial.practiced ?? []))
  const [bookmarked, setBookmarked] = useState(() => new Set(initial.bookmarked ?? []))
  const dirty = useRef(false)

  // Save a moment after the last click, so ticking several questions makes one request.
  useEffect(() => {
    if (!tracked || !dirty.current) return undefined
    const timer = setTimeout(() => {
      saveInterviewProgress(prep.id, { practiced: [...practiced], bookmarked: [...bookmarked] })
        .catch((err) => showToast({ title: 'Progress not saved', description: getErrorMessage(err), tone: 'error' }))
    }, 600)
    return () => clearTimeout(timer)
  }, [practiced, bookmarked, tracked, prep.id, showToast])

  const toggle = (setter) => (id) => {
    dirty.current = true
    setter((current) => {
      const next = new Set(current)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  }
  return { tracked, practiced, bookmarked, togglePracticed: toggle(setPracticed), toggleBookmarked: toggle(setBookmarked) }
}

function PrepSet({ prep, onDeleted, onRegenerated }) {
  const { result } = prep
  const questions = useMemo(
    () => (result.questions ?? []).map((question, index) => ({ ...question, id: question.id ?? `q${index + 1}`, level: levelOf(question) })),
    [result.questions],
  )
  const progress = useProgress(prep)
  const [level, setLevel] = useState('all')
  const [query, setQuery] = useState('')
  const [topic, setTopic] = useState('')
  const [onlyGaps, setOnlyGaps] = useState(false)
  const [onlyBookmarked, setOnlyBookmarked] = useState(false)
  const [hidePracticed, setHidePracticed] = useState(false)
  const [openIds, setOpenIds] = useState(() => new Set())
  const [deleteOpen, setDeleteOpen] = useState(false)
  const [mockOpen, setMockOpen] = useState(false)
  const regenerate = useCreatePrep(onRegenerated)

  const topics = useMemo(() => [...new Set(questions.map((q) => q.topic).filter(Boolean))].sort((a, b) => a.localeCompare(b)), [questions])
  const gapTopics = useMemo(() => [...new Set(questions.filter((q) => q.in_resume === false).map((q) => q.topic))], [questions])

  const filtered = questions.filter((q) => {
    if (level !== 'all' && q.level !== level) return false
    if (topic && q.topic !== topic) return false
    if (onlyGaps && q.in_resume !== false) return false
    if (onlyBookmarked && !progress.bookmarked.has(q.id)) return false
    if (hidePracticed && progress.practiced.has(q.id)) return false
    const text = query.trim().toLowerCase()
    return !text || `${q.question} ${q.topic ?? ''} ${q.jd_reference ?? ''}`.toLowerCase().includes(text)
  })
  const numberOf = useMemo(() => new Map(questions.map((q, index) => [q.id, index + 1])), [questions])

  function toggleOpen(id) {
    setOpenIds((current) => {
      const next = new Set(current)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  }

  // "Random question": jump to one you haven't practiced yet, like a real interviewer would.
  function randomQuestion() {
    const pool = filtered.filter((q) => !progress.practiced.has(q.id))
    const pick = (pool.length ? pool : filtered)[Math.floor(Math.random() * (pool.length || filtered.length))]
    if (!pick) return
    setOpenIds((current) => new Set(current).add(pick.id))
    requestAnimationFrame(() => document.getElementById(`question-${pick.id}`)?.scrollIntoView?.({ behavior: 'smooth', block: 'center' }))
  }

  const filtersActive = level !== 'all' || query || topic || onlyGaps || onlyBookmarked || hidePracticed
  function clearFilters() {
    setLevel('all'); setQuery(''); setTopic(''); setOnlyGaps(false); setOnlyBookmarked(false); setHidePracticed(false)
  }

  return (
    <>
      <Overview
        prep={prep}
        questions={questions}
        progress={progress}
        gapTopics={gapTopics}
        activeLevel={level}
        onLevel={(value) => setLevel((current) => (current === value ? 'all' : value))}
        onTopic={(value) => { setTopic(value); setLevel('all') }}
        actions={
          <div className="flex flex-wrap gap-2">
            {result.source_analysis_id && (
              <Button size="sm" variant="outline" leftIcon={RefreshCw} loading={regenerate.creating} onClick={() => regenerate.create(result.source_analysis_id, true)}>
                New questions
              </Button>
            )}
            <Button size="sm" leftIcon={Mic} onClick={() => setMockOpen(true)} disabled={questions.length === 0}>
              Mock interview
            </Button>
            <Button size="sm" variant="outline" leftIcon={Trash2} onClick={() => setDeleteOpen(true)}>
              Delete
            </Button>
          </div>
        }
      />
      {regenerate.error && <Alert>{regenerate.error}</Alert>}
      {result.truthfulness && <TruthfulnessNotice check={result.truthfulness} />}

      {/* toolbar: level tabs + search + filters, kept in view while scrolling */}
      <div className="z-10 space-y-3 lg:sticky lg:top-16 lg:-mx-8 lg:bg-canvas/90 lg:px-8 lg:py-3 lg:backdrop-blur-md">
        <div role="tablist" aria-label="Difficulty level" className="flex gap-1 overflow-x-auto rounded-lg bg-slate-100 p-1">
          {['all', ...LEVELS].map((value) => {
            const count = value === 'all' ? questions.length : questions.filter((q) => q.level === value).length
            return (
              <button
                key={value}
                type="button"
                role="tab"
                aria-selected={level === value}
                onClick={() => setLevel(value)}
                className={cn('focus-ring flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-md px-3 py-1.5 text-sm font-medium', level === value ? 'bg-surface text-primary-800 shadow-sm' : 'text-muted hover:text-ink')}
              >
                {value !== 'all' && <span className={cn('size-2 rounded-full', LEVEL_META[value].bar)} aria-hidden="true" />}
                {value === 'all' ? 'All' : LEVEL_META[value].label}
                <span className="tabular-nums text-xs text-muted">{count}</span>
              </button>
            )
          })}
        </div>
        <div className="flex flex-col gap-2 md:flex-row md:items-center">
          <label className="relative min-w-0 flex-1">
            <span className="sr-only">Search questions</span>
            <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted" aria-hidden="true" />
            <input
              type="search"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Search questions, topics…"
              className="focus-ring h-10 w-full rounded-lg border border-line bg-surface pl-9 pr-3 text-sm text-ink shadow-card placeholder:text-slate-400"
            />
          </label>
          <div className="md:w-52">
            <Dropdown aria-label="Topic" value={topic} onChange={(next) => setTopic(String(next))} options={[{ value: '', label: 'All topics' }, ...topics.map((item) => ({ value: item, label: item }))]} />
          </div>
          <Button size="md" variant="outline" leftIcon={Shuffle} onClick={randomQuestion} disabled={!filtered.length}>Random question</Button>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <FilterChip active={onlyGaps} onClick={() => setOnlyGaps((v) => !v)} icon={BookOpen}>Skill gaps</FilterChip>
          {progress.tracked && <FilterChip active={onlyBookmarked} onClick={() => setOnlyBookmarked((v) => !v)} icon={Bookmark}>Bookmarked</FilterChip>}
          {progress.tracked && <FilterChip active={hidePracticed} onClick={() => setHidePracticed((v) => !v)} icon={CheckCircle2}>Hide practiced</FilterChip>}
          <span className="ml-auto text-xs text-muted" aria-live="polite">Showing {filtered.length} of {questions.length}</span>
          {filtersActive && <button type="button" onClick={clearFilters} className="focus-ring rounded text-xs font-medium text-primary-700 hover:text-primary-900">Clear filters</button>}
        </div>
      </div>

      {filtered.length === 0 ? (
        <Card><CardBody className="py-10 text-center text-sm text-muted">No questions match these filters.</CardBody></Card>
      ) : (
        LEVELS.map((value) => {
          const group = filtered.filter((q) => q.level === value)
          if (!group.length) return null
          const meta = LEVEL_META[value]
          return (
            <section key={value} aria-labelledby={`level-${value}`} className="space-y-3">
              <h2 id={`level-${value}`} className="flex flex-wrap items-center gap-2 pt-2 text-sm font-semibold text-ink">
                <Badge tone={meta.tone}>{meta.label}</Badge>
                <span className="font-normal text-muted">{meta.hint} · {group.length} question{group.length === 1 ? '' : 's'}</span>
              </h2>
              {group.map((question) => (
                <QuestionCard
                  key={question.id}
                  number={numberOf.get(question.id)}
                  question={question}
                  meta={result}
                  open={openIds.has(question.id)}
                  onToggleOpen={() => toggleOpen(question.id)}
                  progress={progress}
                />
              ))}
            </section>
          )
        })
      )}

      <MockInterview
        open={mockOpen}
        onClose={() => setMockOpen(false)}
        questions={questions}
        meta={result}
        practiced={progress.practiced}
        onPracticed={(id) => {
          if (progress.tracked && !progress.practiced.has(id)) progress.togglePracticed(id)
        }}
      />

      <ConfirmDialog
        open={deleteOpen}
        onClose={() => setDeleteOpen(false)}
        title="Delete this prep set?"
        onConfirm={async () => {
          await deleteAnalysis(prep.id)
          onDeleted()
        }}
      />
    </>
  )
}

function FilterChip({ active, onClick, icon: Icon, children }) {
  return (
    <button
      type="button"
      aria-pressed={active}
      onClick={onClick}
      className={cn(
        'focus-ring inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-medium ring-1 ring-inset transition-colors',
        active ? 'bg-primary-600 text-white ring-primary-800' : 'bg-surface text-ink ring-slate-300 hover:bg-slate-50',
      )}
    >
      <Icon className="size-3.5" aria-hidden="true" />{children}
    </button>
  )
}

function ProgressRing({ value }) {
  const radius = 34
  const circumference = 2 * Math.PI * radius
  return (
    <div className="relative size-24 shrink-0" role="img" aria-label={`Readiness ${value}%`}>
      <svg viewBox="0 0 80 80" className="size-full -rotate-90" aria-hidden="true">
        <circle cx="40" cy="40" r={radius} fill="none" stroke="var(--color-primary-100)" strokeWidth="7" />
        <circle
          cx="40" cy="40" r={radius} fill="none" stroke="var(--color-primary-600)" strokeWidth="7" strokeLinecap="round"
          strokeDasharray={circumference} strokeDashoffset={circumference * (1 - value / 100)}
          className="transition-[stroke-dashoffset] duration-500"
        />
      </svg>
      <span className="absolute inset-0 grid place-items-center text-center">
        <span>
          <span className="block font-display text-xl font-bold tabular-nums text-ink">{value}%</span>
          <span className="block text-[10px] font-semibold uppercase tracking-wider text-muted">ready</span>
        </span>
      </span>
    </div>
  )
}

// A list of skill chips that shows the first few and expands on request.
function ChipList({ items, tone, renderItem, limit = 8 }) {
  const [expanded, setExpanded] = useState(false)
  const visible = expanded ? items : items.slice(0, limit)
  return (
    <>
      <ul className="mt-3 flex flex-wrap gap-1.5">
        {visible.map((item) => <li key={item}>{renderItem ? renderItem(item) : <Badge tone={tone}>{item}</Badge>}</li>)}
      </ul>
      {items.length > limit && (
        <button type="button" onClick={() => setExpanded((v) => !v)} className="focus-ring mt-2 rounded text-xs font-medium text-primary-700 hover:text-primary-800">
          {expanded ? 'Show less' : `Show all ${items.length}`}
        </button>
      )}
    </>
  )
}

function Overview({ prep, questions, progress, gapTopics, activeLevel, onLevel, onTopic, actions }) {
  const { result } = prep
  const practicedCount = questions.filter((q) => progress.practiced.has(q.id)).length
  const readiness = questions.length ? Math.round((practicedCount / questions.length) * 100) : 0
  const strengths = result.strengths ?? []
  const role = result.role ?? prepTitle(prep.title)

  return (
    <Card className="overflow-hidden">
      <div className="relative flex flex-col gap-5 border-b border-slate-100 bg-gradient-to-br from-primary-50/80 via-surface to-surface p-5 sm:flex-row sm:items-center sm:p-6">
        {progress.tracked && <ProgressRing value={readiness} />}
        <div className="min-w-0 flex-1">
          <p className="text-xs font-semibold uppercase tracking-wider text-primary-600">Interview prep</p>
          <h2 className="mt-1 text-[22px] font-bold leading-tight tracking-tight text-ink sm:text-2xl">{role}</h2>
          <p className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-muted">
            {result.source_title && result.source_title !== role && (
              <span className="flex min-w-0 items-center gap-1"><FileText className="size-3.5 shrink-0" aria-hidden="true" /><span className="truncate">{result.source_title}</span></span>
            )}
            <span className="flex items-center gap-1"><ListChecks className="size-3.5" aria-hidden="true" />{questions.length} questions</span>
            {progress.tracked && <span>{practicedCount} practiced</span>}
            <span>{formatDate(prep.created_at)}</span>
          </p>
        </div>
        <div className="sm:self-start">{actions}</div>
      </div>

      <CardBody className="space-y-6">
        <div className="grid grid-cols-[minmax(0,1fr)] gap-3 sm:grid-cols-3">
          {LEVELS.map((value) => {
            const meta = LEVEL_META[value]
            const inLevel = questions.filter((q) => q.level === value)
            const done = inLevel.filter((q) => progress.practiced.has(q.id)).length
            const percent = inLevel.length ? Math.round((done / inLevel.length) * 100) : 0
            return (
              <button
                key={value}
                type="button"
                onClick={() => onLevel(value)}
                aria-pressed={activeLevel === value}
                className={cn('focus-ring rounded-xl border p-4 text-left transition-shadow hover:shadow-md', activeLevel === value ? `border-transparent ring-2 ${meta.ring} ${meta.soft}` : 'border-slate-200')}
              >
                <span className="flex items-center justify-between gap-2">
                  <span className={cn('text-sm font-semibold', meta.text)}>{meta.label}</span>
                  <span className="text-2xl font-semibold tabular-nums text-ink">{inLevel.length}</span>
                </span>
                <span className="mt-0.5 block text-xs text-muted">{meta.hint}</span>
                {progress.tracked && (
                  <>
                    <span className="mt-3 block h-1.5 overflow-hidden rounded-full bg-slate-100">
                      <span className={cn('block h-full rounded-full transition-[width] duration-500', meta.bar)} style={{ width: `${percent}%` }} />
                    </span>
                    <span className="mt-1 block text-xs tabular-nums text-muted">{done} of {inLevel.length} practiced</span>
                  </>
                )}
              </button>
            )
          })}
        </div>

        {(strengths.length > 0 || gapTopics.length > 0) && (
          <div className="grid grid-cols-[minmax(0,1fr)] gap-4 md:grid-cols-2">
            {strengths.length > 0 && (
              <div className="rounded-xl bg-emerald-50/60 p-4">
                <p className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-emerald-800"><Target className="size-3.5" aria-hidden="true" />Your strengths for this job</p>
                <ChipList items={strengths} tone="success" />
              </div>
            )}
            {gapTopics.length > 0 && (
              <div className="rounded-xl bg-amber-50/70 p-4">
                <p className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-amber-900"><BookOpen className="size-3.5" aria-hidden="true" />Study first: not on your resume</p>
                <ChipList
                  items={gapTopics}
                  renderItem={(skill) => {
                    const count = questions.filter((q) => q.topic === skill).length
                    return (
                      <button type="button" onClick={() => onTopic(skill)} className="focus-ring rounded-full" title={`Show the ${count} ${skill} questions`}>
                        <Badge tone="warning">{skill} <span className="tabular-nums opacity-70">{count}</span></Badge>
                      </button>
                    )
                  }}
                />
                <p className="mt-2 text-xs text-amber-900/80">Be honest in the interview: say you are learning these, and show how quickly you pick things up.</p>
              </div>
            )}
          </div>
        )}
      </CardBody>
    </Card>
  )
}

function QuestionCard({ number, question, meta, open, onToggleOpen, progress }) {
  const [practiceOpen, setPracticeOpen] = useState(false)
  const [answer, setAnswer] = useState('')
  const [feedback, setFeedback] = useState(null)
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)
  const levelMeta = LEVEL_META[question.level]
  const type = TYPE_META[question.question_type]
  const practiced = progress.practiced.has(question.id)
  const bookmarked = progress.bookmarked.has(question.id)

  async function submitAnswer(event) {
    event.preventDefault()
    if (answer.trim().length < 10) return setError('Write at least a couple of sentences first.')
    setError('')
    setLoading(true)
    try {
      const result = await evaluateAnswer({ question: question.question, answer: answer.trim(), role: meta.role || 'Candidate', experienceLevel: meta.experience_level ?? 'junior', category: meta.category ?? 'job_description' })
      setFeedback(result.result)
      if (progress.tracked && !practiced) progress.togglePracticed(question.id)
    } catch (err) {
      setError(getErrorMessage(err))
    } finally {
      setLoading(false)
    }
  }

  return (
    <article
      id={`question-${question.id}`}
      aria-labelledby={`question-${question.id}-title`}
      className={cn('scroll-mt-48 rounded-2xl border bg-surface shadow-card transition-all duration-200 hover:shadow-raised', practiced ? 'border-emerald-200 bg-emerald-50/20' : 'border-line', (open || practiceOpen) && 'shadow-raised')}
    >
      <div className="space-y-3 p-4 sm:px-5">
        <div className="flex items-start gap-3">
          <span
            className={cn('grid size-8 shrink-0 place-items-center rounded-lg text-xs font-bold tabular-nums', practiced ? 'bg-emerald-100 text-emerald-700' : cn(levelMeta.soft, levelMeta.text))}
            title={levelMeta.label}
          >
            {practiced ? <Check className="size-4" aria-label="Practiced" /> : number}
          </span>
          <h3 id={`question-${question.id}-title`} className="min-w-0 flex-1 pt-1 text-[15px] font-semibold leading-snug text-ink">{question.question}</h3>
          {progress.tracked && (
            <div className="-mr-1 -mt-0.5 flex shrink-0">
              <button
                type="button"
                aria-pressed={bookmarked}
                aria-label={bookmarked ? 'Remove bookmark' : 'Bookmark question'}
                title={bookmarked ? 'Remove bookmark' : 'Bookmark'}
                onClick={() => progress.toggleBookmarked(question.id)}
                className={cn('focus-ring grid size-9 place-items-center rounded-lg transition-colors hover:bg-slate-100', bookmarked ? 'text-primary-600' : 'text-slate-400 hover:text-ink')}
              >
                {bookmarked ? <BookmarkCheck className="size-[18px]" aria-hidden="true" /> : <Bookmark className="size-[18px]" aria-hidden="true" />}
              </button>
              <button
                type="button"
                aria-pressed={practiced}
                aria-label={practiced ? 'Mark as not practiced' : 'Mark as practiced'}
                title={practiced ? 'Practiced' : 'Mark as practiced'}
                onClick={() => progress.togglePracticed(question.id)}
                className={cn('focus-ring grid size-9 place-items-center rounded-lg transition-colors hover:bg-slate-100', practiced ? 'text-emerald-600' : 'text-slate-400 hover:text-ink')}
              >
                <CheckCircle2 className="size-[18px]" aria-hidden="true" />
              </button>
            </div>
          )}
        </div>

        <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between sm:pl-11">
          <div className="flex flex-wrap items-center gap-1.5">
            {type && <Badge tone="neutral"><type.icon className="size-3" aria-hidden="true" />{type.label}</Badge>}
            {question.topic && <Badge tone="primary">{question.topic}</Badge>}
            {question.in_resume === false && <Badge tone="warning"><BookOpen className="size-3" aria-hidden="true" />Not on your resume: study this</Badge>}
          </div>
          <div className="-ml-2 flex flex-wrap gap-1 sm:ml-0 sm:shrink-0">
            <Button size="sm" variant="ghost" aria-expanded={open} onClick={onToggleOpen} className={cn(open && 'bg-primary-50 text-primary-700')}>
              <ChevronDown className={cn('size-4 transition-transform', open && 'rotate-180')} aria-hidden="true" />
              {open ? 'Hide suggested answer' : 'Show suggested answer'}
            </Button>
            <Button size="sm" variant="ghost" leftIcon={MessageSquareText} aria-expanded={practiceOpen} onClick={() => setPracticeOpen((v) => !v)} className={cn(practiceOpen && 'bg-primary-50 text-primary-700')}>
              {practiceOpen ? 'Close practice' : 'Practice my answer'}
            </Button>
          </div>
        </div>

          {open && (
            <div className="animate-rise space-y-2 rounded-xl border border-slate-100 bg-slate-50 p-4 text-sm sm:ml-11">
              {question.jd_reference && (
                <p className="text-xs text-muted">From the job description: <q className="italic">{question.jd_reference}</q></p>
              )}
              <p className="whitespace-pre-wrap leading-relaxed text-ink">{question.suggested_answer}</p>
              {question.key_points?.length > 0 && (
                <>
                  <p className="pt-1 text-xs font-semibold uppercase tracking-wider text-muted">Key points</p>
                  <ul className="space-y-1">
                    {question.key_points.map((point) => (
                      <li key={point} className="flex gap-2"><Check className="mt-0.5 size-4 shrink-0 text-emerald-600" aria-hidden="true" />{point}</li>
                    ))}
                  </ul>
                </>
              )}
            </div>
          )}

          {practiceOpen && (
            <form onSubmit={submitAnswer} noValidate className="space-y-2 sm:ml-11">
              <Textarea label="Your answer" rows={4} value={answer} onChange={(event) => setAnswer(event.target.value)} placeholder="Answer in your own words, as you would in the interview…" />
              {error && <Alert>{error}</Alert>}
              <Button type="submit" size="sm" leftIcon={Send} loading={loading}>Get feedback</Button>
            </form>
          )}

          {feedback && (
            <div className="space-y-3 rounded-lg border border-secondary-100 bg-secondary-50/50 p-4 text-sm sm:ml-11" aria-live="polite">
              <p className="font-medium text-ink">
                Score: <span className="text-secondary-700">{feedback.score}/10</span>, {feedback.verdict}
              </p>
              <div className="grid grid-cols-[minmax(0,1fr)] gap-3 md:grid-cols-2">
                <div>
                  <p className="text-xs font-semibold uppercase tracking-wider text-emerald-700">Strengths</p>
                  <ul className="mt-1 list-disc space-y-0.5 pl-5">{feedback.strengths.map((item) => <li key={item}>{item}</li>)}</ul>
                </div>
                <div>
                  <p className="text-xs font-semibold uppercase tracking-wider text-amber-700">To improve</p>
                  <ul className="mt-1 list-disc space-y-0.5 pl-5">{feedback.improvements.map((item) => <li key={item}>{item}</li>)}</ul>
                </div>
              </div>
              <div>
                <p className="text-xs font-semibold uppercase tracking-wider text-muted">Improved answer</p>
                <p className="mt-1 whitespace-pre-wrap">{feedback.improved_answer}</p>
              </div>
            </div>
          )}
      </div>
    </article>
  )
}
