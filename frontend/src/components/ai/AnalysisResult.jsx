import { CheckCircle2, CircleDashed, Info, Lightbulb, XCircle } from 'lucide-react'
import ScoreGauge from './ScoreGauge'
import TruthfulnessNotice from './TruthfulnessNotice'
import Badge from '../common/Badge'
import { Card, CardBody, CardHeader } from '../common/Card'
import { formatDateTime } from '../../utils/format'

function ChipList({ items, tone }) {
  if (!items?.length) return <p className="text-sm text-muted">None identified.</p>
  return (
    <ul className="flex flex-wrap gap-1.5">
      {items.map((item) => <li key={item}><Badge tone={tone}>{item}</Badge></li>)}
    </ul>
  )
}

function BulletList({ items, icon: Icon = Lightbulb }) {
  if (!items?.length) return <p className="text-sm text-muted">Nothing to show.</p>
  return (
    <ul className="space-y-2">
      {items.map((item) => (
        <li key={item} className="flex gap-2 text-sm text-ink">
          <Icon className="mt-0.5 size-4 shrink-0 text-secondary-600" aria-hidden="true" /> <span>{item}</span>
        </li>
      ))}
    </ul>
  )
}

function Section({ title, children }) {
  return (
    <section className="space-y-2">
      <h3 className="text-xs font-semibold uppercase tracking-wider text-muted">{title}</h3>
      {children}
    </section>
  )
}

const IMPORTANCE_TONE = { high: 'primary', medium: 'secondary', low: 'neutral' }
const STATUS_META = {
  met: { icon: CheckCircle2, className: 'text-emerald-600', label: 'Met' },
  partial: { icon: CircleDashed, className: 'text-amber-600', label: 'Partial' },
  missing: { icon: XCircle, className: 'text-red-600', label: 'Missing' },
}

// "Why this score?": the transparent formula, with the actual numbers.
function ScoreExplanation({ analysis }) {
  const breakdown = analysis.result.score_breakdown ?? {}
  return (
    <div className="rounded-lg bg-primary-50/60 p-4 text-sm">
      <p className="flex items-center gap-1.5 font-medium text-primary-900">
        <Info className="size-4" aria-hidden="true" /> {breakdown.label ?? 'Score'}: how it's calculated
      </p>
      <p className="mt-1 text-primary-900/80">{breakdown.method}</p>
      {analysis.analysis_type === 'resume_analysis' && breakdown.by_importance && (
        <p className="mt-2 text-primary-900/80">
          Found {['high', 'medium', 'low'].map((level) => `${breakdown.by_importance[level].found}/${breakdown.by_importance[level].total} ${level}`).join(', ')}-importance keywords
          {' '}→ {breakdown.matched_weight} of {breakdown.total_weight} weighted points.
        </p>
      )}
      {analysis.analysis_type === 'job_match' && breakdown.counts && (
        <p className="mt-2 text-primary-900/80">
          {breakdown.counts.met} met, {breakdown.counts.partial} partial, {breakdown.counts.missing} missing → {breakdown.earned_weight} of {breakdown.total_weight} weighted points.
        </p>
      )}
    </div>
  )
}

export default function AnalysisResult({ analysis, actions }) {
  const { result } = analysis
  const isJobMatch = analysis.analysis_type === 'job_match'

  return (
    <Card>
      <CardHeader
        title={analysis.title}
        description={`${isJobMatch ? 'Job match' : 'Resume analysis'} · resume "${result.resume_title ?? 'deleted'}" · ${formatDateTime(analysis.created_at)}${analysis.cached ? ' · reused earlier result (no new AI call)' : ''}`}
        action={actions}
      />
      <CardBody className="space-y-6">
        <div className="flex flex-col gap-6 sm:flex-row sm:items-center">
          <ScoreGauge score={analysis.match_score} label={result.score_breakdown?.label ?? (isJobMatch ? 'Requirement coverage' : 'Keyword / skill coverage')} />
          <div className="flex-1 space-y-3">
            <p className="text-sm leading-relaxed text-ink">{result.summary}</p>
            <ScoreExplanation analysis={analysis} />
          </div>
        </div>

        <TruthfulnessNotice check={result.truthfulness} />

        {isJobMatch ? (
          <>
            <Section title="Requirements">
              <ul className="divide-y divide-slate-100 rounded-lg border border-slate-200">
                {result.requirements.map((req) => {
                  const meta = STATUS_META[req.status]
                  return (
                    <li key={req.requirement} className="flex gap-3 p-3">
                      <meta.icon className={`mt-0.5 size-5 shrink-0 ${meta.className}`} aria-label={meta.label} />
                      <div className="min-w-0 flex-1">
                        <p className="text-sm font-medium text-ink">
                          {req.requirement}{' '}
                          <Badge tone={req.category === 'must_have' ? 'primary' : 'neutral'} className="ml-1">{req.category === 'must_have' ? 'Must have' : 'Nice to have'}</Badge>
                        </p>
                        {req.evidence && <p className="mt-0.5 text-sm text-muted">Evidence: {req.evidence}</p>}
                      </div>
                    </li>
                  )
                })}
              </ul>
            </Section>
            <div className="grid gap-6 md:grid-cols-2">
              <Section title="Suggested projects"><BulletList items={result.suggested_projects} /></Section>
              <Section title="Improvements (using only what's on your resume)"><BulletList items={result.improvements} /></Section>
            </div>
            <Section title="Interview preparation topics"><ChipList items={result.interview_topics} tone="secondary" /></Section>
          </>
        ) : (
          <>
            <div className="grid gap-6 md:grid-cols-2">
              <Section title="Matching skills"><ChipList items={result.matching_skills} tone="success" /></Section>
              <Section title="Not on your resume (treated as not known)"><ChipList items={result.missing_skills} tone="danger" /></Section>
            </div>
            <Section title="Keyword analysis">
              <div className="overflow-x-auto rounded-lg border border-slate-200">
                <table className="min-w-full divide-y divide-slate-200 text-sm">
                  <caption className="sr-only">Job description keywords and whether your resume shows them</caption>
                  <thead className="bg-slate-50 text-left text-xs font-semibold uppercase tracking-wide text-muted">
                    <tr><th scope="col" className="px-3 py-2">Keyword</th><th scope="col" className="px-3 py-2">Importance</th><th scope="col" className="px-3 py-2">In resume</th><th scope="col" className="px-3 py-2">Evidence</th></tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {result.keywords.map((item) => (
                      <tr key={item.keyword}>
                        <td className="px-3 py-2 font-medium">{item.keyword}</td>
                        <td className="px-3 py-2"><Badge tone={IMPORTANCE_TONE[item.importance]}>{item.importance}</Badge></td>
                        <td className="px-3 py-2">{item.found_in_resume ? <span className="text-emerald-700">Yes</span> : <span className="text-red-700">No</span>}</td>
                        <td className="px-3 py-2 text-muted">{item.evidence || '-'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </Section>
            <Section title="Relevant experience"><BulletList items={result.relevant_experience} icon={CheckCircle2} /></Section>
            {result.project_relevance?.length > 0 && (
              <Section title="Project relevance">
                <ul className="space-y-2">
                  {result.project_relevance.map((project) => (
                    <li key={project.project} className="text-sm">
                      <span className="font-medium">{project.project}</span> <Badge tone={IMPORTANCE_TONE[project.relevance]}>{project.relevance}</Badge>
                      <p className="text-muted">{project.reason}</p>
                    </li>
                  ))}
                </ul>
              </Section>
            )}
            <div className="grid gap-6 md:grid-cols-2">
              <Section title="Resume improvements (using only what's on your resume)"><BulletList items={result.improvement_suggestions} /></Section>
              <Section title="Skills to learn before adding them"><ChipList items={result.recommended_topics} tone="secondary" /></Section>
            </div>
          </>
        )}

        <p className="border-t border-slate-100 pt-4 text-xs text-muted">{result.disclaimer}</p>
      </CardBody>
    </Card>
  )
}
