import { useEffect, useState } from 'react'
import { Check, ChevronDown, Copy, FileText, Mail, MailCheck, RefreshCw, ShieldCheck, Sparkles } from 'lucide-react'
import { Card, CardBody, CardHeader } from '../common/Card'
import Modal from '../common/Modal'
import Button from '../common/Button'
import Input from '../common/Input'
import Textarea from '../common/Textarea'
import Alert from '../common/Alert'
import { writeDraft } from '../../services/aiService'
import { getCompany } from '../../services/companiesService'
import { getErrorMessage } from '../../utils/apiError'
import { cn } from '../../utils/cn'

/*
  "Write with AI" on an application: a cover letter, a follow-up email or a thank-you email.
  The draft is built only from the user's resume; the server removes sentences that claim skills
  or numbers the resume doesn't have and tells us which (shown as "Removed by the honesty check").
  Drafts aren't saved: edit them here, then copy or open them in the email app.
*/

export const DRAFT_KINDS = [
  { id: 'cover_letter', label: 'Cover letter', icon: FileText, hint: 'For your application: why this role, with real examples from your resume.' },
  { id: 'follow_up_email', label: 'Follow-up email', icon: Mail, hint: 'A polite check-in when you have not heard back.' },
  { id: 'thank_you_email', label: 'Thank-you email', icon: MailCheck, hint: 'Send within a day of an interview. Add a detail from the conversation.' },
]
const TONES = [['professional', 'Professional'], ['friendly', 'Friendly'], ['enthusiastic', 'Enthusiastic']]

export default function WritingDraftsCard({ application }) {
  const [kind, setKind] = useState(null)
  return (
    <Card>
      <CardHeader title="Write with AI" description="Drafts built only from your resume, never invented." />
      <CardBody className="space-y-2">
        {DRAFT_KINDS.map(({ id, label, icon: Icon, hint }) => (
          <button
            key={id}
            type="button"
            onClick={() => setKind(id)}
            className="focus-ring group flex w-full items-center gap-3 rounded-xl border border-line px-3 py-2.5 text-left transition-all hover:-translate-y-0.5 hover:border-primary-200 hover:bg-primary-50/40 hover:shadow-card"
          >
            <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-primary-50 text-primary-700 transition-colors group-hover:bg-primary-100">
              <Icon aria-hidden="true" />
            </span>
            <span className="min-w-0">
              <span className="block text-sm font-medium text-ink">{label}</span>
              <span className="block truncate text-xs text-muted">{hint}</span>
            </span>
          </button>
        ))}
      </CardBody>
      <WritingDraftModal application={application} kind={kind} onKind={setKind} onClose={() => setKind(null)} />
    </Card>
  )
}

function CopyButton({ text, label }) {
  const [copied, setCopied] = useState(false)
  async function copy() {
    try {
      await navigator.clipboard.writeText(text)
      setCopied(true)
      setTimeout(() => setCopied(false), 1800)
    } catch {
      setCopied(false)
    }
  }
  return (
    <Button size="sm" variant="outline" leftIcon={copied ? Check : Copy} onClick={copy} disabled={!text}>
      {copied ? 'Copied' : label}
    </Button>
  )
}

export function WritingDraftModal({ application, kind, onKind, onClose }) {
  const [tone, setTone] = useState('professional')
  const [recipient, setRecipient] = useState('')
  const [notes, setNotes] = useState('')
  const [draft, setDraft] = useState(null)
  const [subject, setSubject] = useState('')
  const [body, setBody] = useState('')
  const [working, setWorking] = useState(false)
  const [error, setError] = useState('')
  const [recruiterEmail, setRecruiterEmail] = useState('')
  const open = Boolean(kind)
  const meta = DRAFT_KINDS.find((item) => item.id === kind) ?? DRAFT_KINDS[0]
  const isEmail = kind !== 'cover_letter'

  // A fresh start for each kind; the recruiter's saved email (Company page) fills "To" in the email app.
  useEffect(() => {
    if (!open) return
    setDraft(null)
    setError('')
    getCompany(application.company.id)
      .then((company) => {
        setRecruiterEmail(company.recruiter_email ?? '')
        setRecipient((current) => current || company.recruiter_name || '')
      })
      .catch(() => {})
  }, [open, kind, application.company.id])

  async function generate() {
    setError('')
    setWorking(true)
    try {
      const result = await writeDraft({ applicationId: application.id, kind, tone, recipientName: recipient, notes })
      setDraft(result)
      setSubject(result.subject)
      setBody(result.body)
    } catch (err) {
      setError(getErrorMessage(err))
    } finally {
      setWorking(false)
    }
  }

  const mailto = `mailto:${encodeURIComponent(recruiterEmail)}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`

  return (
    <Modal
      open={open}
      onClose={onClose}
      size="lg"
      title={`${meta.label}: ${application.job_title} at ${application.company.name}`}
      footer={
        draft ? (
          <>
            <Button variant="ghost" leftIcon={RefreshCw} onClick={generate} loading={working}>Write another version</Button>
            <CopyButton text={isEmail ? `Subject: ${subject}\n\n${body}` : body} label={isEmail ? 'Copy email' : 'Copy letter'} />
            {isEmail && (
              <a href={mailto} className="focus-ring inline-flex h-10 items-center gap-2 rounded-lg bg-primary-600 px-4 text-sm font-medium text-white shadow-sm hover:bg-primary-700">
                <Mail aria-hidden="true" /> Open in email app
              </a>
            )}
          </>
        ) : (
          <>
            <Button variant="outline" onClick={onClose}>Cancel</Button>
            <Button leftIcon={Sparkles} loading={working} onClick={generate}>{working ? 'Writing…' : `Write ${meta.label.toLowerCase()}`}</Button>
          </>
        )
      }
    >
      <div className="space-y-5">
        <div role="tablist" aria-label="What to write" className="grid grid-cols-3 gap-1 rounded-xl bg-slate-100 p-1">
          {DRAFT_KINDS.map(({ id, label }) => (
            <button
              key={id}
              type="button"
              role="tab"
              aria-selected={kind === id}
              onClick={() => onKind(id)}
              className={cn('focus-ring truncate rounded-lg px-2 py-2 text-sm font-medium transition-colors', kind === id ? 'bg-surface text-primary-700 shadow-card' : 'text-muted hover:text-ink')}
            >
              {label}
            </button>
          ))}
        </div>

        {!draft ? (
          <>
            <p className="text-sm text-muted">{meta.hint}</p>
            <fieldset>
              <legend className="mb-2 text-sm font-medium text-ink">Tone</legend>
              <div className="flex flex-wrap gap-2">
                {TONES.map(([value, label]) => (
                  <button
                    key={value}
                    type="button"
                    aria-pressed={tone === value}
                    onClick={() => setTone(value)}
                    className={cn('focus-ring rounded-full border px-4 py-1.5 text-sm font-medium transition-colors', tone === value ? 'border-primary-300 bg-primary-600 text-white' : 'border-line text-ink hover:border-slate-300')}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </fieldset>
            <div className="grid grid-cols-[minmax(0,1fr)] gap-4 sm:grid-cols-2">
              <Input label={isEmail ? 'To (name)' : 'Addressed to'} placeholder={kind === 'thank_you_email' ? 'Your interviewer, e.g. Priya' : 'Hiring manager'} value={recipient} onChange={(event) => setRecipient(event.target.value)} maxLength={120} />
              <div className="sm:col-span-2">
                <Textarea
                  label={kind === 'thank_you_email' ? 'What did you talk about? (optional)' : 'Anything to mention? (optional)'}
                  hint={kind === 'thank_you_email' ? 'One real detail makes a thank-you memorable, e.g. "discussed the API design".' : 'A referral, why you like the company, or anything true you want included.'}
                  rows={3}
                  maxLength={1000}
                  value={notes}
                  onChange={(event) => setNotes(event.target.value)}
                />
              </div>
            </div>
            <p className="flex items-start gap-2 rounded-xl bg-emerald-50/70 p-3 text-xs text-emerald-900 ring-1 ring-inset ring-emerald-100">
              <ShieldCheck className="mt-px shrink-0 text-emerald-600" aria-hidden="true" />
              Uses only facts from your default resume. Any sentence claiming a skill or number that isn&apos;t on your resume is removed before you see it.
            </p>
            {error && <Alert>{error}</Alert>}
            {working && (
              <div className="space-y-2" aria-label="Writing your draft">
                {[100, 92, 96, 70].map((width, index) => <div key={index} className="skeleton h-3" style={{ width: `${width}%` }} />)}
              </div>
            )}
          </>
        ) : (
          <div className="animate-rise space-y-4">
            {isEmail && <Input label="Subject" value={subject} onChange={(event) => setSubject(event.target.value)} maxLength={200} />}
            <Textarea
              label={isEmail ? 'Email' : 'Cover letter'}
              hint={`From "${draft.resume_title}". Edit anything: replace the [placeholders] with real details before sending.`}
              rows={14}
              value={body}
              onChange={(event) => setBody(event.target.value)}
              className="font-[inherit] leading-relaxed"
            />
            {draft.removed.length > 0 ? (
              <details className="group rounded-xl border border-amber-200 bg-amber-50/60 p-3 text-sm">
                <summary className="flex cursor-pointer list-none items-center gap-2 font-medium text-amber-900">
                  <ShieldCheck className="text-amber-600" aria-hidden="true" />
                  The honesty check removed {draft.removed.length} {draft.removed.length === 1 ? 'sentence' : 'sentences'}
                  <ChevronDown className="ml-auto text-amber-500 transition-transform group-open:rotate-180" aria-hidden="true" />
                </summary>
                <ul className="mt-2 space-y-2 text-amber-950">
                  {draft.removed.map((item) => (
                    <li key={item.item} className="rounded-lg bg-white/70 p-2">
                      <span className="line-through decoration-amber-400">{item.item}</span>
                      <span className="mt-0.5 block text-xs text-amber-800">{item.reason}</span>
                    </li>
                  ))}
                </ul>
              </details>
            ) : (
              <p className="flex items-center gap-2 text-xs text-emerald-800">
                <ShieldCheck className="text-emerald-600" aria-hidden="true" /> Checked against your resume: nothing had to be removed.
              </p>
            )}
            {error && <Alert>{error}</Alert>}
          </div>
        )}
      </div>
    </Modal>
  )
}
