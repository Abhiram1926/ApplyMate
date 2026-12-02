import { useState } from 'react'
import { BookOpen, ChevronDown, FileText, MessagesSquare, Send, Sparkles } from 'lucide-react'
import PageHeader from '../components/common/PageHeader'
import { Card, CardBody, CardHeader } from '../components/common/Card'
import Button from '../components/common/Button'
import Input from '../components/common/Input'
import Select from '../components/common/Select'
import Textarea from '../components/common/Textarea'
import Badge from '../components/common/Badge'
import Alert from '../components/common/Alert'
import EmptyState from '../components/common/EmptyState'
import Spinner from '../components/common/Spinner'
import AIStatusBanner from '../components/ai/AIStatusBanner'
import TruthfulnessNotice from '../components/ai/TruthfulnessNotice'
import { useApiQuery } from '../hooks/useApiQuery'
import { useAuth } from '../hooks/useAuth'
import { useForm } from '../hooks/useForm'
import { evaluateAnswer, generateQuestions, getAnalysis, listAnalyses } from '../services/aiService'
import { listApplications } from '../services/applicationsService'
import { getErrorMessage } from '../utils/apiError'
import { formatDate } from '../utils/format'
import { rules } from '../utils/validation'
import { cn } from '../utils/cn'

export const CATEGORIES = [
  { value: 'job_description', label: 'Based on a job description (recommended)' },
  { value: 'javascript', label: 'JavaScript' },
  { value: 'react', label: 'React' },
  { value: 'python', label: 'Python' },
  { value: 'fastapi', label: 'FastAPI' },
  { value: 'sql', label: 'SQL' },
  { value: 'full_stack', label: 'Full Stack Development' },
  { value: 'hr', label: 'HR Interview' },
  { value: 'project_based', label: 'Project-based Interview' },
]

const LEVELS = [
  { value: 'intern', label: 'Intern' },
  { value: 'junior', label: 'Junior (0–2 years)' },
  { value: 'mid', label: 'Mid-level (2–5 years)' },
  { value: 'senior', label: 'Senior (5+ years)' },
]

export const LEVEL_META = {
  beginner: { label: 'Beginner', tone: 'success', hint: 'Definitions and basics' },
  intermediate: { label: 'Intermediate', tone: 'warning', hint: 'Applying it, trade-offs, debugging' },
  advanced: { label: 'Advanced', tone: 'danger', hint: 'Design, performance, edge cases' },
}
// Question sets saved before levels existed used easy / medium / hard.
const OLD_DIFFICULTY = { easy: 'beginner', medium: 'intermediate', hard: 'advanced' }
export const levelOf = (question) => question.level ?? OLD_DIFFICULTY[question.difficulty] ?? 'intermediate'

const SCHEMA = {
  role: [rules.required('Enter the role you are preparing for'), rules.minLength(2, 'Too short')],
  projectDescription: [[(value, all) => all.category !== 'project_based' || value.trim().length >= 20, 'Describe your project (at least 20 characters)']],
  jobDescription: [[(value, all) => all.category !== 'job_description' || Boolean(all.applicationId) || value.trim().length >= 50, 'Paste the job description (at least 50 characters) or choose an application']],
}

export default function InterviewPrepPage() {
  const { user } = useAuth()
  const [questionSet, setQuestionSet] = useState(null)
  const applications = useApiQuery(() => listApplications({ pageSize: 100 }), [])
  const history = useApiQuery(() => listAnalyses({ types: ['interview_questions'], pageSize: 10 }), [])

  const form = useForm(
    { role: user?.target_role ?? '', experienceLevel: 'junior', category: 'job_description', count: '6', applicationId: '', jobDescription: '', projectDescription: '' },
    SCHEMA,
  )

  const onGenerate = form.handleSubmit(async (values) => {
    const result = await generateQuestions(values)
    setQuestionSet(result)
    history.reload({ silent: true })
  })

  const field = (name) => ({ name, value: form.values[name], onChange: form.handleChange, error: form.errors[name] })

  return (
    <>
      <PageHeader title="Interview Prep" description="Generate realistic questions, study model answers, then practice and get AI feedback." />
      <AIStatusBanner />

      <div className="grid gap-6 xl:grid-cols-[minmax(0,360px)_1fr]">
        <div className="space-y-6">
          <Card>
            <CardHeader title="Generate questions" />
            <CardBody>
              <form onSubmit={onGenerate} noValidate className="space-y-4">
                {form.formError && <Alert>{form.formError}</Alert>}
                <Input label="Job role" placeholder="e.g. Frontend Developer" required {...field('role')} />
                <Select label="Experience level" options={LEVELS} {...field('experienceLevel')} />
                <Select label="Category" options={CATEGORIES} {...field('category')} />
                {form.values.category === 'project_based' && (
                  <Textarea label="Your project" rows={4} placeholder="What it does, tech stack, your role, challenges…" {...field('projectDescription')} />
                )}
                <Select label={form.values.category === 'job_description' ? 'Application' : 'Tailor to an application (optional)'} placeholder="None: paste a description instead" options={(applications.data?.items ?? []).map((item) => ({ value: item.id, label: `${item.job_title} @ ${item.company.name}` }))} {...field('applicationId')} />
                <Textarea
                  label={form.values.category === 'job_description' ? 'Job description' : 'Job description (optional)'}
                  rows={5}
                  placeholder="Paste the job description: every question will test something it asks for."
                  hint={form.values.applicationId && !form.values.jobDescription.trim() ? "Leave empty to use the application's saved description." : undefined}
                  {...field('jobDescription')}
                />
                <Select label="Number of questions" hint="Split evenly into beginner, intermediate and advanced." options={['3', '6', '9', '12'].map((n) => ({ value: n, label: `${n} (${n / 3} per level)` }))} {...field('count')} />
                <Button type="submit" className="w-full" leftIcon={Sparkles} loading={form.submitting}>
                  {form.submitting ? 'Generating…' : 'Generate questions'}
                </Button>
              </form>
            </CardBody>
          </Card>

          <Card>
            <CardHeader title="Previous question sets" />
            {history.data?.items.length ? (
              <ul className="divide-y divide-slate-100">
                {history.data.items.map((item) => (
                  <li key={item.id}>
                    <button
                      type="button"
                      onClick={async () => setQuestionSet(await getAnalysis(item.id))}
                      className={cn('focus-ring w-full px-5 py-3 text-left hover:bg-slate-50', questionSet?.id === item.id && 'bg-primary-50/60')}
                    >
                      <span className="block truncate text-sm font-medium">{item.title}</span>
                      <span className="text-xs text-muted">{formatDate(item.created_at)}</span>
                    </button>
                  </li>
                ))}
              </ul>
            ) : (
              <CardBody><p className="text-sm text-muted">Generated sets are saved here.</p></CardBody>
            )}
          </Card>
        </div>

        <div className="space-y-4">
          {form.submitting ? (
            <Card><CardBody className="py-16 text-center"><Spinner label="Generating questions…" /></CardBody></Card>
          ) : questionSet ? (
            <QuestionSet questionSet={questionSet} />
          ) : (
            <Card>
              <EmptyState icon={MessagesSquare} title="No questions yet" description="Choose a role, level and category, then generate a practice set." />
            </Card>
          )}
        </div>
      </div>
    </>
  )
}

// Questions grouped Beginner -> Intermediate -> Advanced, numbered continuously.
function QuestionSet({ questionSet }) {
  const { result } = questionSet
  let number = 0
  return (
    <>
      <div className="space-y-2">
        <p className="text-sm text-muted">{questionSet.title}</p>
        {result.based_on_job_description && (
          <p className="flex items-center gap-1.5 text-xs text-muted">
            <FileText className="size-3.5" aria-hidden="true" /> Every question quotes the line of the job description it tests.
          </p>
        )}
        {result.truthfulness && <TruthfulnessNotice check={result.truthfulness} />}
      </div>
      {Object.entries(LEVEL_META).map(([level, meta]) => {
        const questions = result.questions.filter((question) => levelOf(question) === level)
        if (!questions.length) return null
        return (
          <section key={level} aria-labelledby={`level-${level}`} className="space-y-3">
            <h2 id={`level-${level}`} className="flex items-center gap-2 pt-2 text-sm font-semibold text-ink">
              <Badge tone={meta.tone}>{meta.label}</Badge>
              <span className="font-normal text-muted">{meta.hint} · {questions.length} question{questions.length === 1 ? '' : 's'}</span>
            </h2>
            {questions.map((question) => {
              number += 1
              return <QuestionCard key={`${questionSet.id}-${number}`} number={number} question={question} meta={result} />
            })}
          </section>
        )
      })}
    </>
  )
}

function QuestionCard({ number, question, meta }) {
  const [showAnswer, setShowAnswer] = useState(false)
  const [answer, setAnswer] = useState('')
  const [feedback, setFeedback] = useState(null)
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)

  async function submitAnswer(event) {
    event.preventDefault()
    if (answer.trim().length < 10) return setError('Write at least a couple of sentences first.')
    setError('')
    setLoading(true)
    try {
      const result = await evaluateAnswer({ question: question.question, answer: answer.trim(), role: meta.role, experienceLevel: meta.experience_level, category: meta.category })
      setFeedback(result.result)
    } catch (err) {
      setError(getErrorMessage(err))
    } finally {
      setLoading(false)
    }
  }

  return (
    <Card>
      <CardBody className="space-y-4">
        <div className="flex items-start justify-between gap-3">
          <h3 className="font-medium text-ink"><span className="text-muted">{number}.</span> {question.question}</h3>
          <Badge tone={LEVEL_META[levelOf(question)].tone}>{LEVEL_META[levelOf(question)].label}</Badge>
        </div>
        {(question.topic || question.jd_reference || question.in_resume === false) && (
          <div className="space-y-1 text-xs text-muted">
            {question.topic && <p>Topic: <span className="font-medium text-ink">{question.topic}</span></p>}
            {question.jd_reference && <p>From the job description: <q className="italic">{question.jd_reference}</q></p>}
            {question.in_resume === false && (
              <p className="flex items-center gap-1 text-amber-800">
                <BookOpen className="size-3.5" aria-hidden="true" /> Not on your resume: study this before the interview.
              </p>
            )}
          </div>
        )}

        <button type="button" aria-expanded={showAnswer} onClick={() => setShowAnswer((value) => !value)} className="focus-ring inline-flex items-center gap-1 rounded text-sm font-medium text-primary-700 hover:text-primary-900">
          <ChevronDown className={cn('size-4 transition-transform', showAnswer && 'rotate-180')} aria-hidden="true" />
          {showAnswer ? 'Hide suggested answer' : 'Show suggested answer'}
        </button>
        {showAnswer && (
          <div className="space-y-2 rounded-lg bg-slate-50 p-4 text-sm">
            <p className="whitespace-pre-wrap text-ink">{question.suggested_answer}</p>
            {question.key_points?.length > 0 && (
              <>
                <p className="pt-1 text-xs font-semibold uppercase tracking-wider text-muted">Key points</p>
                <ul className="list-disc space-y-0.5 pl-5">{question.key_points.map((point) => <li key={point}>{point}</li>)}</ul>
              </>
            )}
          </div>
        )}

        <form onSubmit={submitAnswer} noValidate className="space-y-2">
          <Textarea label="Your answer" rows={4} value={answer} onChange={(event) => setAnswer(event.target.value)} placeholder="Answer in your own words, as you would in the interview…" />
          {error && <Alert>{error}</Alert>}
          <Button type="submit" size="sm" variant="outline" leftIcon={Send} loading={loading}>Get feedback</Button>
        </form>

        {feedback && (
          <div className="space-y-3 rounded-lg border border-secondary-100 bg-secondary-50/50 p-4 text-sm" aria-live="polite">
            <p className="font-medium text-ink">
              Score: <span className="text-secondary-700">{feedback.score}/10</span>, {feedback.verdict}
            </p>
            <div className="grid gap-3 md:grid-cols-2">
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
      </CardBody>
    </Card>
  )
}
