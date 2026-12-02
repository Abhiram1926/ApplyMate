import { useState } from 'react'
import { ArrowRight, BookOpen, Check, Copy, Lightbulb } from 'lucide-react'
import Badge from '../common/Badge'
import Button from '../common/Button'
import { Card, CardBody, CardHeader } from '../common/Card'
import TruthfulnessNotice from './TruthfulnessNotice'
import { formatDateTime } from '../../utils/format'

function CopyButton({ text, label = 'Copy' }) {
  const [copied, setCopied] = useState(false)
  async function copy() {
    try {
      await navigator.clipboard.writeText(text)
      setCopied(true)
      setTimeout(() => setCopied(false), 1500)
    } catch {
      setCopied(false) // clipboard blocked (e.g. insecure context): the text is still selectable
    }
  }
  return (
    <Button size="sm" variant="ghost" leftIcon={copied ? Check : Copy} onClick={copy} aria-label={`${label}: ${text.slice(0, 40)}`}>
      {copied ? 'Copied' : label}
    </Button>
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

/*
  "Optimize resume" result: the candidate's OWN content, reworded for one job.
  Before/after pairs make every change reviewable; skills the job wants but the resume
  doesn't show are listed separately as things to learn, never inserted into the resume.
*/
export default function ResumeOptimization({ analysis, actions }) {
  const { result } = analysis
  const bullets = result.bullets ?? []

  return (
    <Card>
      <CardHeader
        title={analysis.title}
        description={`Optimized resume · from "${result.resume_title ?? 'deleted'}" · ${formatDateTime(analysis.created_at)}${analysis.cached ? ' · reused earlier result (no new AI call)' : ''}`}
        action={actions}
      />
      <CardBody className="space-y-6">
        <TruthfulnessNotice check={result.truthfulness} />

        {result.summary && (
          <Section title="Professional summary">
            <div className="flex items-start justify-between gap-3 rounded-lg bg-slate-50 p-4">
              <p className="text-sm leading-relaxed text-ink">{result.summary}</p>
              <CopyButton text={result.summary} />
            </div>
          </Section>
        )}

        <Section title={`Rewritten bullets (${bullets.length})`}>
          {bullets.length === 0 ? (
            <p className="text-sm text-muted">No rewrite passed our checks. Your resume may already use this job's wording, or try again.</p>
          ) : (
            <ol className="space-y-3">
              {bullets.map((bullet, index) => (
                <li key={`${index}-${bullet.original.slice(0, 20)}`} className="rounded-lg border border-slate-200 p-3">
                  <div className="grid gap-2 md:grid-cols-[1fr_auto_1fr] md:items-start">
                    <div>
                      <p className="text-[11px] font-semibold uppercase tracking-wider text-muted">Your resume</p>
                      <p className="mt-0.5 text-sm text-muted">{bullet.original}</p>
                    </div>
                    <ArrowRight className="hidden size-4 text-muted md:mt-5 md:block" aria-hidden="true" />
                    <div>
                      <p className="text-[11px] font-semibold uppercase tracking-wider text-primary-700">Optimized</p>
                      <p className="mt-0.5 text-sm text-ink">{bullet.improved}</p>
                    </div>
                  </div>
                  <div className="mt-2 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-2">
                    <p className="text-xs text-muted">Why: {bullet.reason}</p>
                    <CopyButton text={bullet.improved} />
                  </div>
                </li>
              ))}
            </ol>
          )}
          <p className="text-xs text-muted">Placeholders like [X%] mean: put your real number there, or leave the figure out.</p>
        </Section>

        <div className="grid gap-6 md:grid-cols-2">
          <Section title="Skills to put first (they're on your resume)">
            {result.skills_to_highlight?.length ? (
              <ul className="flex flex-wrap gap-1.5">{result.skills_to_highlight.map((skill) => <li key={skill}><Badge tone="success">{skill}</Badge></li>)}</ul>
            ) : <p className="text-sm text-muted">None identified.</p>}
          </Section>
          <Section title="Not on your resume: learn first, don't add">
            {result.missing_skills?.length ? (
              <>
                <ul className="flex flex-wrap gap-1.5">{result.missing_skills.map((skill) => <li key={skill}><Badge tone="warning"><BookOpen className="size-3" aria-hidden="true" />{skill}</Badge></li>)}</ul>
                <p className="text-xs text-muted">Add these only after you have real experience with them.</p>
              </>
            ) : <p className="text-sm text-muted">Your resume covers the skills this job lists.</p>}
          </Section>
        </div>

        {result.tips?.length > 0 && (
          <Section title="Structure tips">
            <ul className="space-y-2">
              {result.tips.map((tip) => (
                <li key={tip} className="flex gap-2 text-sm text-ink"><Lightbulb className="mt-0.5 size-4 shrink-0 text-secondary-600" aria-hidden="true" />{tip}</li>
              ))}
            </ul>
          </Section>
        )}

        <p className="border-t border-slate-100 pt-4 text-xs text-muted">
          Review every line before using it. ApplyMate only rewords what your resume already says; it never adds experience you don't have.
        </p>
      </CardBody>
    </Card>
  )
}
