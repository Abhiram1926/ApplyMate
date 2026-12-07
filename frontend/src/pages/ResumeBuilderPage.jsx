import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { Link } from 'react-router-dom'
import { AlertCircle, ArrowRight, Check, ChevronDown, FilePenLine, Plus, Printer, RotateCcw, Save, Trash2 } from 'lucide-react'
import PageHeader from '../components/common/PageHeader'
import { Card, CardBody, CardHeader } from '../components/common/Card'
import Button from '../components/common/Button'
import Input from '../components/common/Input'
import Textarea from '../components/common/Textarea'
import ConfirmDialog from '../components/common/ConfirmDialog'
import ResumeDocument from '../components/resume/ResumeDocument'
import { useAuth } from '../hooks/useAuth'
import { useToast } from '../hooks/useToast'
import {
  REPEATABLE, SECTIONS, TEMPLATES, clearDraft, emptyResume, filledCount, isSectionFilled, loadDraft, newItem, normalizeDraft, pdfFileName, saveDraft, validateResume,
} from '../utils/resumeBuilder'
import { cn } from '../utils/cn'

/*
  Resume Builder: fill in a form section by section, watch the resume update live, switch between
  three templates and save it as a PDF (the browser's print dialog -> "Save as PDF").

  The draft is autosaved to localStorage, so it stays on this device. The PDF can then be uploaded
  on the Resumes page and checked with the AI Resume Analyzer.
*/

const PAGE_WIDTH_PX = 794 // 210mm at 96dpi

function useFitScale(ref) {
  const [scale, setScale] = useState(1)
  useEffect(() => {
    const element = ref.current
    if (!element || typeof ResizeObserver === 'undefined') return undefined
    const update = () => setScale(Math.min(1, element.clientWidth / PAGE_WIDTH_PX))
    update()
    const observer = new ResizeObserver(update)
    observer.observe(element)
    return () => observer.disconnect()
  }, [ref])
  return scale
}

export default function ResumeBuilderPage() {
  const { user } = useAuth()
  const { showToast } = useToast()
  const [resume, setResume] = useState(() => {
    const draft = loadDraft()
    return draft ? normalizeDraft(draft, user) : emptyResume(user)
  })
  const [openSection, setOpenSection] = useState('personal')
  const [confirmReset, setConfirmReset] = useState(false)
  const [savedAt, setSavedAt] = useState(null)
  const [storageOk, setStorageOk] = useState(true)
  const previewRef = useRef(null)
  const scale = useFitScale(previewRef)
  const firstRender = useRef(true)
  const issuesRef = useRef(null)
  // Red errors only appear after the first Download attempt, not while someone is still typing.
  const [showErrors, setShowErrors] = useState(false)

  // Autosave shortly after the last change.
  useEffect(() => {
    if (firstRender.current) {
      firstRender.current = false
      return undefined
    }
    const timer = setTimeout(() => {
      const ok = saveDraft(resume)
      setStorageOk(ok)
      if (ok) setSavedAt(new Date())
    }, 600)
    return () => clearTimeout(timer)
  }, [resume])

  const done = filledCount(resume)
  const validation = validateResume(resume)
  // Required parts: every required section plus "experience or projects" (counted once).
  const requiredParts = [
    ...SECTIONS.filter((section) => section.required).map((section) => isSectionFilled(resume, section.id)),
    isSectionFilled(resume, 'experience') || isSectionFilled(resume, 'projects'),
  ]
  const requiredDone = requiredParts.filter(Boolean).length
  const progress = Math.round((requiredDone / requiredParts.length) * 100)
  const errors = showErrors ? validation.fields : { personal: {}, items: {}, sections: {} }
  const sectionsWithIssues = new Set(showErrors ? validation.missing.map((issue) => issue.section) : [])

  function setPersonal(key, value) {
    setResume((current) => ({ ...current, personal: { ...current.personal, [key]: value } }))
  }
  function setField(key, value) {
    setResume((current) => ({ ...current, [key]: value }))
  }
  function setItem(section, id, key, value) {
    setResume((current) => ({ ...current, [section]: current[section].map((item) => (item.id === id ? { ...item, [key]: value } : item)) }))
  }
  function addItem(section) {
    setResume((current) => ({ ...current, [section]: [...current[section], newItem(section)] }))
  }
  function removeItem(section, id) {
    setResume((current) => ({ ...current, [section]: current[section].filter((item) => item.id !== id) }))
  }

  function saveNow() {
    const ok = saveDraft(resume)
    setStorageOk(ok)
    if (ok) {
      setSavedAt(new Date())
      showToast({ title: 'Draft saved', description: 'It stays on this device only.' })
    } else {
      showToast({ title: 'Could not save the draft', description: 'Your browser blocked storage. Download the PDF to keep your work.', tone: 'error' })
    }
  }

  function reset() {
    clearDraft()
    setResume(emptyResume(user))
    setSavedAt(null)
    setOpenSection('personal')
    showToast({ title: 'Resume cleared' })
  }

  // The saved PDF is named after document.title, so give it a good name for the print dialog.
  function downloadPdf() {
    if (!validation.ok) {
      setShowErrors(true)
      setOpenSection(validation.missing[0].section)
      showToast({ title: 'Some required details are missing', description: 'Fill in the highlighted fields, then download again.', tone: 'error' })
      requestAnimationFrame(() => issuesRef.current?.scrollIntoView?.({ behavior: 'smooth', block: 'start' }))
      return
    }
    const previousTitle = document.title
    document.title = pdfFileName(resume)
    const restore = () => {
      document.title = previousTitle
      window.removeEventListener('afterprint', restore)
    }
    window.addEventListener('afterprint', restore)
    window.print()
  }

  function goNext(id) {
    const index = SECTIONS.findIndex((section) => section.id === id)
    setOpenSection(SECTIONS[index + 1]?.id ?? null)
  }

  return (
    <>
      <PageHeader
        title="Resume Builder"
        icon={FilePenLine}
        description="Fill in each section, watch your resume update live and save it as a PDF. Everything stays on this device until you upload it."
        actions={
          <>
            <Button variant="outline" leftIcon={RotateCcw} onClick={() => setConfirmReset(true)}>Reset</Button>
            <Button variant="outline" leftIcon={Save} onClick={saveNow}>Save draft</Button>
            <Button leftIcon={Printer} onClick={downloadPdf}>Download PDF</Button>
          </>
        }
      />

      <div className="grid grid-cols-[minmax(0,1fr)] items-start gap-6 xl:grid-cols-2">
        <div className="space-y-3">
          <Card>
            <CardBody className="space-y-2">
              <div className="flex items-center justify-between gap-3 text-sm">
                <span className="font-semibold text-ink">Resume progress</span>
                <span className="text-muted">
                  {requiredDone} of {requiredParts.length} required done · {done} of {SECTIONS.length} sections filled
                </span>
              </div>
              <div role="progressbar" aria-label="Resume progress" aria-valuemin={0} aria-valuemax={100} aria-valuenow={progress} className="h-2 overflow-hidden rounded-full bg-slate-100">
                <div className="h-full rounded-full bg-gradient-to-r from-primary-500 to-secondary-500 transition-[width] duration-300" style={{ width: `${progress}%` }} />
              </div>
              <p className="text-xs text-muted" role="status">
                {!storageOk
                  ? 'Your browser blocked storage, so drafts cannot be saved. Download the PDF to keep your work.'
                  : savedAt
                    ? `Draft saved on this device at ${savedAt.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}.`
                    : 'Drafts are saved on this device as you type.'}
              </p>
            </CardBody>
          </Card>

          {showErrors && !validation.ok && (
            <div ref={issuesRef} role="alert" aria-labelledby="resume-issues-title" className="scroll-mt-24 rounded-2xl border border-red-200 bg-red-50/70 p-4 sm:p-5">
              <p id="resume-issues-title" className="flex items-center gap-2 text-sm font-semibold text-red-800">
                <AlertCircle aria-hidden="true" />
                Complete these before downloading
              </p>
              <ul className="mt-3 space-y-1.5">
                {validation.missing.map((issue) => (
                  <li key={`${issue.section}-${issue.message}`}>
                    <button
                      type="button"
                      onClick={() => setOpenSection(issue.section)}
                      className="focus-ring group flex w-full items-start gap-2 rounded-lg px-2 py-1 text-left text-sm text-red-900 transition-colors hover:bg-red-100/70"
                    >
                      <span className="min-w-0 flex-1">
                        <span className="font-medium">{SECTIONS.find((section) => section.id === issue.section).title}:</span> {issue.message}
                      </span>
                      <ArrowRight className="text-red-400 transition-transform group-hover:translate-x-0.5" aria-hidden="true" />
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          )}

          {SECTIONS.map((section, index) => (
            <SectionCard
              key={section.id}
              number={index + 1}
              section={section}
              open={openSection === section.id}
              filled={isSectionFilled(resume, section.id)}
              hasIssue={sectionsWithIssues.has(section.id) || Boolean(errors.sections[section.id])}
              sectionError={errors.sections[section.id]}
              onToggle={() => setOpenSection((current) => (current === section.id ? null : section.id))}
              onNext={index < SECTIONS.length - 1 ? () => goNext(section.id) : null}
            >
              {section.id === 'personal' && <PersonalFields personal={resume.personal} onChange={setPersonal} errors={errors.personal} />}
              {section.id === 'summary' && (
                <Textarea
                  label="Professional summary"
                  required
                  error={errors.sections.summary}
                  hint="2 to 3 lines: who you are, your strongest skills and what you are looking for."
                  rows={5}
                  maxLength={800}
                  value={resume.summary}
                  onChange={(event) => setField('summary', event.target.value)}
                />
              )}
              {section.id === 'skills' && (
                <Textarea
                  label="Skills"
                  required
                  error={errors.sections.skills}
                  hint="Separate with commas or new lines. Put the skills the job asks for first."
                  rows={3}
                  maxLength={1500}
                  value={resume.skills}
                  onChange={(event) => setField('skills', event.target.value)}
                />
              )}
              {REPEATABLE[section.id] && (
                <RepeatableFields section={section.id} items={resume[section.id]} onChange={setItem} onAdd={addItem} onRemove={removeItem} errors={errors.items} />
              )}
            </SectionCard>
          ))}
        </div>

        <Card className="xl:sticky xl:top-24">
          <CardHeader
            title="Live preview"
            description="Exactly what the PDF will look like."
            action={
              <div role="radiogroup" aria-label="Template" className="inline-flex rounded-lg border border-line bg-slate-50 p-0.5">
                {TEMPLATES.map((template) => (
                  <button
                    key={template.id}
                    type="button"
                    role="radio"
                    aria-checked={resume.template === template.id}
                    title={template.hint}
                    onClick={() => setField('template', template.id)}
                    className={cn(
                      'focus-ring rounded-md px-3 py-1 text-sm font-medium transition-colors',
                      resume.template === template.id ? 'bg-surface text-primary-700 shadow-card' : 'text-muted hover:text-ink',
                    )}
                  >
                    {template.label}
                  </button>
                ))}
              </div>
            }
          />
          <CardBody className="bg-slate-50/60">
            <div ref={previewRef} data-testid="resume-preview" className="w-full overflow-hidden rounded-lg border border-line bg-white shadow-card">
              <ResumeDocument resume={resume} className="origin-top-left" style={{ zoom: scale }} />
            </div>
            <p className="mt-3 text-xs text-muted">
              In the print dialog choose <strong>Save as PDF</strong>. Then <Link to="/resumes" className="font-medium text-primary-700 underline-offset-2 hover:underline">upload it on Resumes</Link> and run the{' '}
              <Link to="/ai/analyzer" className="font-medium text-primary-700 underline-offset-2 hover:underline">Resume Analyzer</Link> against a job.
            </p>
          </CardBody>
        </Card>
      </div>

      {/* Printed copy: hidden on screen, the only thing shown when printing (see index.css). */}
      {createPortal(
        <div className="resume-print-root" aria-hidden="true">
          <ResumeDocument resume={resume} />
        </div>,
        document.body,
      )}

      <ConfirmDialog
        open={confirmReset}
        onClose={() => setConfirmReset(false)}
        title="Clear this resume?"
        description="This removes everything you entered, including the saved draft on this device."
        confirmLabel="Clear resume"
        onConfirm={reset}
      />
    </>
  )
}

function requirementLabel(section) {
  if (section.required) return 'Required'
  if (section.oneOf) return `Required ${section.oneOfLabel}`
  return 'Optional'
}

function SectionCard({ number, section, open, filled, hasIssue, sectionError, onToggle, onNext, children }) {
  const mandatory = section.required || section.oneOf
  const panelId = `resume-section-${section.id}`
  return (
    <Card className={cn(hasIssue && !filled && 'border-red-300 ring-1 ring-red-200')}>
      <h2>
        <button
          type="button"
          onClick={onToggle}
          aria-expanded={open}
          aria-controls={panelId}
          className="focus-ring flex w-full items-center gap-3 rounded-2xl px-5 py-4 text-left sm:px-6"
        >
          <span
            className={cn(
              'grid size-7 shrink-0 place-items-center rounded-full text-xs font-semibold',
              filled ? 'bg-emerald-100 text-emerald-700' : hasIssue ? 'bg-red-100 text-red-700' : 'bg-slate-100 text-slate-600',
            )}
          >
            {filled ? <Check aria-hidden="true" /> : number}
          </span>
          <span className="min-w-0 flex-1 text-[15px] font-semibold text-ink">
            {section.title}
            {mandatory && <span className="ml-0.5 text-red-600" aria-hidden="true">*</span>}
          </span>
          <span
            className={cn(
              'hidden shrink-0 rounded-full px-2 py-0.5 text-[11px] font-medium sm:inline-block',
              hasIssue && !filled
                ? 'bg-red-100 text-red-700'
                : mandatory
                  ? filled ? 'bg-emerald-50 text-emerald-700' : 'bg-primary-50 text-primary-700'
                  : 'text-muted',
            )}
          >
            {hasIssue && !filled ? 'Needs attention' : requirementLabel(section)}
          </span>
          <span className="sr-only">{requirementLabel(section)}{filled ? ', complete' : ''}</span>
          <ChevronDown className={cn('size-4 shrink-0 text-muted transition-transform', open && 'rotate-180')} aria-hidden="true" />
        </button>
      </h2>
      {open && (
        <div id={panelId} className="space-y-4 border-t border-slate-100 px-5 py-5 sm:px-6">
          {section.oneOf && (
            <p className="text-xs text-muted">Add at least one entry here {section.oneOfLabel.replace('or ', 'or under ')}. Freshers can show projects instead of jobs.</p>
          )}
          {sectionError && !section.id.match(/summary|skills/) && (
            <p className="flex items-center gap-1.5 text-sm font-medium text-red-700"><AlertCircle aria-hidden="true" />{sectionError}</p>
          )}
          {children}
          {onNext && (
            <div className="flex justify-end">
              <Button variant="ghost" size="sm" onClick={onNext}>Next section</Button>
            </div>
          )}
        </div>
      )}
    </Card>
  )
}

function PersonalFields({ personal, onChange, errors = {} }) {
  const field = (key, label, extra = {}) => (
    <Input label={label} value={personal[key]} onChange={(event) => onChange(key, event.target.value)} maxLength={200} error={errors[key]} {...extra} />
  )
  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-4 sm:grid-cols-2">
      {field('fullName', 'Full name', { required: true, autoComplete: 'name' })}
      {field('title', 'Target role', { placeholder: 'AI Engineer' })}
      {field('email', 'Email', { required: true, type: 'email', autoComplete: 'email' })}
      {field('phone', 'Phone', { required: true, type: 'tel', autoComplete: 'tel', placeholder: '+91 98765 43210' })}
      {field('location', 'City, country', { required: true, placeholder: 'Hyderabad, India' })}
      {field('linkedin', 'LinkedIn URL')}
      {field('github', 'GitHub URL')}
      {field('website', 'Portfolio website')}
    </div>
  )
}

function RepeatableFields({ section, items, onChange, onAdd, onRemove, errors = {} }) {
  const { fields, noun, required = [] } = REPEATABLE[section]
  return (
    <div className="space-y-4">
      {items.length === 0 && <p className="text-sm text-muted">Nothing here yet.</p>}
      {items.map((item, index) => (
        <fieldset key={item.id} className="space-y-3 rounded-xl border border-line p-4">
          <div className="flex items-center justify-between gap-2">
            <legend className="text-sm font-semibold text-ink">{noun[0].toUpperCase() + noun.slice(1)} {index + 1}</legend>
            <Button variant="ghost" size="sm" leftIcon={Trash2} onClick={() => onRemove(section, item.id)} aria-label={`Remove ${noun} ${index + 1}`}>Remove</Button>
          </div>
          <div className="grid grid-cols-[minmax(0,1fr)] gap-3 sm:grid-cols-2">
            {fields.map((field) => {
              const props = {
                label: field.label,
                hint: field.hint,
                placeholder: field.placeholder,
                required: required.includes(field.key),
                error: errors[item.id]?.[field.key],
                value: item[field.key],
                onChange: (event) => onChange(section, item.id, field.key, event.target.value),
              }
              return field.multiline
                ? <div key={field.key} className="sm:col-span-2"><Textarea rows={4} maxLength={3000} {...props} /></div>
                : <Input key={field.key} maxLength={200} {...props} />
            })}
          </div>
        </fieldset>
      ))}
      <Button variant="outline" size="sm" leftIcon={Plus} onClick={() => onAdd(section)}>Add {noun}</Button>
    </div>
  )
}
