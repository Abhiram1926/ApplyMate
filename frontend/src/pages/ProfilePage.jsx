import { useState } from 'react'
import { BriefcaseBusiness, GraduationCap, Plus, Target, Trash2, UserRound, X } from 'lucide-react'
import PageHeader from '../components/common/PageHeader'
import { Card, CardBody, CardHeader } from '../components/common/Card'
import Alert from '../components/common/Alert'
import Button from '../components/common/Button'
import Input from '../components/common/Input'
import Textarea from '../components/common/Textarea'
import Spinner from '../components/common/Spinner'
import { useApiQuery } from '../hooks/useApiQuery'
import { useAuth } from '../hooks/useAuth'
import { useToast } from '../hooks/useToast'
import { getProfile, saveProfile } from '../services/profileService'
import { getErrorMessage } from '../utils/apiError'
import { cn } from '../utils/cn'

const WORK_MODES = [
  { value: 'remote', label: 'Remote' },
  { value: 'hybrid', label: 'Hybrid' },
  { value: 'onsite', label: 'On-site' },
]
const JOB_TYPES = ['Full-time', 'Part-time', 'Internship', 'Contract', 'Freelance']
const EMPTY_EDUCATION = { school: '', degree: '', field: '', start_year: '', end_year: '', grade: '' }
const EMPTY_EXPERIENCE = { company: '', title: '', location: '', start: '', end: '', description: '' }

/*
  My Profile: the career details behind your job search (skills, education, experience,
  preferences). Private to you; administrators never see its contents.
*/
export default function ProfilePage() {
  const query = useApiQuery(getProfile, [])
  return (
    <>
      <PageHeader icon={UserRound} title="My profile" description="Your skills, education, experience and what you're looking for." />
      {query.loading && !query.data ? (
        <Spinner label="Loading your profile" />
      ) : query.error ? (
        <Alert>{getErrorMessage(query.error)}</Alert>
      ) : (
        <ProfileForm initial={query.data} onSaved={query.setData} />
      )}
    </>
  )
}

// Form state uses '' for empty fields; the API gets null / numbers.
function toForm(p) {
  const pref = p.preferences ?? {}
  return {
    headline: p.headline ?? '',
    location: p.location ?? '',
    phone: p.phone ?? '',
    linkedin_url: p.linkedin_url ?? '',
    portfolio_url: p.portfolio_url ?? '',
    summary: p.summary ?? '',
    skills: p.skills ?? [],
    education: (p.education ?? []).map((e) => ({ ...EMPTY_EDUCATION, ...nullsToEmpty(e) })),
    experience: (p.experience ?? []).map((e) => ({ ...EMPTY_EXPERIENCE, ...nullsToEmpty(e) })),
    preferences: {
      roles: pref.roles ?? [],
      locations: pref.locations ?? [],
      work_modes: pref.work_modes ?? [],
      job_types: pref.job_types ?? [],
      salary_min: pref.salary_min ?? '',
      salary_currency: pref.salary_currency ?? 'INR',
      notice_period: pref.notice_period ?? '',
      open_to_relocation: pref.open_to_relocation ?? false,
    },
  }
}

const nullsToEmpty = (obj) => Object.fromEntries(Object.entries(obj).map(([k, v]) => [k, v ?? '']))
const orNull = (value) => (typeof value === 'string' ? value.trim() || null : value)
const yearOrNull = (value) => (String(value).trim() === '' ? null : Number(value))

function toApi(f) {
  return {
    headline: orNull(f.headline),
    location: orNull(f.location),
    phone: orNull(f.phone),
    linkedin_url: orNull(f.linkedin_url),
    portfolio_url: orNull(f.portfolio_url),
    summary: orNull(f.summary),
    skills: f.skills,
    education: f.education
      .filter((e) => e.school.trim())
      .map((e) => ({ school: e.school.trim(), degree: orNull(e.degree), field: orNull(e.field), start_year: yearOrNull(e.start_year), end_year: yearOrNull(e.end_year), grade: orNull(e.grade) })),
    experience: f.experience
      .filter((e) => e.company.trim() && e.title.trim())
      .map((e) => ({ company: e.company.trim(), title: e.title.trim(), location: orNull(e.location), start: orNull(e.start), end: orNull(e.end), description: orNull(e.description) })),
    preferences: {
      ...f.preferences,
      salary_min: String(f.preferences.salary_min).trim() === '' ? null : Number(f.preferences.salary_min),
      salary_currency: orNull(f.preferences.salary_currency)?.toUpperCase() ?? null,
      notice_period: orNull(f.preferences.notice_period),
    },
  }
}

function ProfileForm({ initial, onSaved }) {
  const { user } = useAuth()
  const { showToast } = useToast()
  const [form, setForm] = useState(() => toForm(initial))
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')

  const set = (key) => (event) => setForm((f) => ({ ...f, [key]: event.target.value }))
  const setPref = (key, value) => setForm((f) => ({ ...f, preferences: { ...f.preferences, [key]: value } }))
  const setItem = (list, index, key, value) => setForm((f) => ({ ...f, [list]: f[list].map((item, i) => (i === index ? { ...item, [key]: value } : item)) }))
  const addItem = (list, empty) => setForm((f) => ({ ...f, [list]: [...f[list], { ...empty }] }))
  const removeItem = (list, index) => setForm((f) => ({ ...f, [list]: f[list].filter((_, i) => i !== index) }))

  const salaryInvalid = String(form.preferences.salary_min).trim() !== '' && !/^\d+$/.test(String(form.preferences.salary_min).trim())
  const yearInvalid = form.education.some((e) => [e.start_year, e.end_year].some((y) => String(y).trim() !== '' && !/^(19[5-9]\d|20\d\d|2100)$/.test(String(y).trim())))

  async function submit(event) {
    event.preventDefault()
    if (salaryInvalid || yearInvalid) {
      setError('Please fix the highlighted fields.')
      return
    }
    setSaving(true)
    setError('')
    try {
      const saved = await saveProfile(toApi(form))
      onSaved(saved)
      setForm(toForm(saved))
      showToast({ title: 'Profile saved' })
    } catch (err) {
      setError(getErrorMessage(err))
    } finally {
      setSaving(false)
    }
  }

  return (
    <form onSubmit={submit} noValidate className="grid grid-cols-[minmax(0,1fr)] gap-6 xl:grid-cols-2">
      <Card className="xl:col-span-2">
        <CardHeader title="About you" description={`${user.full_name} · ${user.email}`} />
        <CardBody className="grid grid-cols-1 gap-4 md:grid-cols-2">
          <div className="md:col-span-2"><Input label="Headline" name="headline" maxLength={160} placeholder="e.g. Full stack developer, React and FastAPI" value={form.headline} onChange={set('headline')} /></div>
          <Input label="Location" name="location" maxLength={120} placeholder="e.g. Hyderabad, India" value={form.location} onChange={set('location')} />
          <Input label="Phone" name="phone" type="tel" maxLength={40} autoComplete="tel" value={form.phone} onChange={set('phone')} />
          <Input label="LinkedIn" name="linkedin_url" maxLength={300} placeholder="linkedin.com/in/you" value={form.linkedin_url} onChange={set('linkedin_url')} />
          <Input label="Portfolio or GitHub" name="portfolio_url" maxLength={300} placeholder="github.com/you" value={form.portfolio_url} onChange={set('portfolio_url')} />
          <div className="md:col-span-2"><Textarea label="Summary" name="summary" rows={4} maxLength={3000} placeholder="A few lines about you and what you're looking for." value={form.summary} onChange={set('summary')} /></div>
        </CardBody>
      </Card>

      <Card className="xl:col-span-2">
        <CardHeader title="Skills" description="Press Enter or comma to add. Up to 60." />
        <CardBody>
          <TagInput label="Skills" values={form.skills} onChange={(skills) => setForm((f) => ({ ...f, skills }))} max={60} placeholder="e.g. React" />
        </CardBody>
      </Card>

      <Card>
        <CardHeader title="Education" action={<Button type="button" size="sm" variant="outline" leftIcon={Plus} onClick={() => addItem('education', EMPTY_EDUCATION)} disabled={form.education.length >= 10}>Add</Button>} />
        <CardBody className="space-y-4">
          {form.education.length === 0 && <Empty icon={GraduationCap} text="No education added yet." />}
          {form.education.map((e, i) => {
            const label = `Education ${i + 1}`
            const badYear = (y) => String(y).trim() !== '' && !/^(19[5-9]\d|20\d\d|2100)$/.test(String(y).trim())
            return (
              <fieldset key={i} className="relative space-y-3 rounded-xl border border-line p-4">
                <legend className="sr-only">{label}</legend>
                <RemoveButton label={`Remove ${label}`} onClick={() => removeItem('education', i)} />
                <Input label="School or university" name={`edu-school-${i}`} required maxLength={160} value={e.school} onChange={(ev) => setItem('education', i, 'school', ev.target.value)} />
                <div className="grid grid-cols-2 gap-3">
                  <Input label="Degree" name={`edu-degree-${i}`} maxLength={160} placeholder="B.Tech" value={e.degree} onChange={(ev) => setItem('education', i, 'degree', ev.target.value)} />
                  <Input label="Field" name={`edu-field-${i}`} maxLength={160} placeholder="Computer Science" value={e.field} onChange={(ev) => setItem('education', i, 'field', ev.target.value)} />
                  <Input label="Start year" name={`edu-start-${i}`} inputMode="numeric" maxLength={4} value={e.start_year} onChange={(ev) => setItem('education', i, 'start_year', ev.target.value)} error={badYear(e.start_year) ? 'Enter a year like 2020' : undefined} />
                  <Input label="End year" name={`edu-end-${i}`} inputMode="numeric" maxLength={4} value={e.end_year} onChange={(ev) => setItem('education', i, 'end_year', ev.target.value)} error={badYear(e.end_year) ? 'Enter a year like 2024' : undefined} />
                  <Input label="Grade" name={`edu-grade-${i}`} maxLength={40} placeholder="8.5 CGPA" value={e.grade} onChange={(ev) => setItem('education', i, 'grade', ev.target.value)} />
                </div>
              </fieldset>
            )
          })}
        </CardBody>
      </Card>

      <Card>
        <CardHeader title="Experience" action={<Button type="button" size="sm" variant="outline" leftIcon={Plus} onClick={() => addItem('experience', EMPTY_EXPERIENCE)} disabled={form.experience.length >= 20}>Add</Button>} />
        <CardBody className="space-y-4">
          {form.experience.length === 0 && <Empty icon={BriefcaseBusiness} text="No experience added yet. Internships and projects count too." />}
          {form.experience.map((e, i) => {
            const label = `Experience ${i + 1}`
            return (
              <fieldset key={i} className="relative space-y-3 rounded-xl border border-line p-4">
                <legend className="sr-only">{label}</legend>
                <RemoveButton label={`Remove ${label}`} onClick={() => removeItem('experience', i)} />
                <div className="grid grid-cols-2 gap-3">
                  <Input label="Job title" name={`exp-title-${i}`} required maxLength={160} value={e.title} onChange={(ev) => setItem('experience', i, 'title', ev.target.value)} />
                  <Input label="Company" name={`exp-company-${i}`} required maxLength={160} value={e.company} onChange={(ev) => setItem('experience', i, 'company', ev.target.value)} />
                  <Input label="Start" name={`exp-start-${i}`} maxLength={20} placeholder="Jun 2024" value={e.start} onChange={(ev) => setItem('experience', i, 'start', ev.target.value)} />
                  <Input label="End" name={`exp-end-${i}`} maxLength={20} placeholder="Empty = current" value={e.end} onChange={(ev) => setItem('experience', i, 'end', ev.target.value)} />
                  <div className="col-span-2"><Input label="Location" name={`exp-location-${i}`} maxLength={120} value={e.location} onChange={(ev) => setItem('experience', i, 'location', ev.target.value)} /></div>
                </div>
                <Textarea label="What you did" name={`exp-desc-${i}`} rows={3} maxLength={2000} value={e.description} onChange={(ev) => setItem('experience', i, 'description', ev.target.value)} />
              </fieldset>
            )
          })}
        </CardBody>
      </Card>

      <Card className="xl:col-span-2">
        <CardHeader title="Career preferences" description="What you're looking for next." />
        <CardBody className="grid grid-cols-1 gap-5 md:grid-cols-2">
          <TagInput label="Target roles" values={form.preferences.roles} onChange={(v) => setPref('roles', v)} max={10} placeholder="e.g. Frontend Developer" />
          <TagInput label="Preferred locations" values={form.preferences.locations} onChange={(v) => setPref('locations', v)} max={10} placeholder="e.g. Bengaluru" />
          <Choices label="Work mode" options={WORK_MODES} values={form.preferences.work_modes} onChange={(v) => setPref('work_modes', v)} />
          <Choices label="Job type" options={JOB_TYPES.map((t) => ({ value: t, label: t }))} values={form.preferences.job_types} onChange={(v) => setPref('job_types', v)} />
          <div className="grid grid-cols-[minmax(0,1fr)_6rem] gap-3">
            <Input label="Minimum salary (per year)" name="salary_min" inputMode="numeric" value={form.preferences.salary_min} onChange={(e) => setPref('salary_min', e.target.value)} error={salaryInvalid ? 'Numbers only' : undefined} />
            <Input label="Currency" name="salary_currency" maxLength={3} value={form.preferences.salary_currency} onChange={(e) => setPref('salary_currency', e.target.value.toUpperCase())} />
          </div>
          <Input label="Notice period" name="notice_period" maxLength={60} placeholder="e.g. Immediate, 30 days" value={form.preferences.notice_period} onChange={(e) => setPref('notice_period', e.target.value)} />
          <label className="flex items-center gap-2.5 text-sm text-ink md:col-span-2">
            <input type="checkbox" checked={form.preferences.open_to_relocation} onChange={(e) => setPref('open_to_relocation', e.target.checked)} className="size-4 rounded border-line text-primary-600 focus:ring-primary-500" />
            Open to relocation
          </label>
        </CardBody>
      </Card>

      <div className="flex flex-wrap items-center gap-3 xl:col-span-2">
        {error && <Alert className="w-full">{error}</Alert>}
        <Button type="submit" loading={saving} leftIcon={Target}>Save profile</Button>
        {initial.updated_at && <p className="text-xs text-muted">Last saved {new Date(initial.updated_at).toLocaleString()}</p>}
      </div>
    </form>
  )
}

function Empty({ icon: Icon, text }) {
  return (
    <p className="flex items-center gap-2 rounded-xl bg-slate-50 px-4 py-5 text-sm text-muted">
      <Icon className="size-4" aria-hidden="true" /> {text}
    </p>
  )
}

function RemoveButton({ label, onClick }) {
  return (
    <button type="button" onClick={onClick} aria-label={label} className="focus-ring absolute right-2 top-2 grid size-8 place-items-center rounded-lg text-muted hover:bg-red-50 hover:text-red-700">
      <Trash2 className="size-4" aria-hidden="true" />
    </button>
  )
}

// Free-text tags: Enter or comma adds, Backspace on an empty box removes the last one.
function TagInput({ label, values, onChange, max, placeholder }) {
  const [draft, setDraft] = useState('')
  const id = `tags-${label.replace(/\W/g, '').toLowerCase()}`

  function add(raw) {
    const items = raw.split(',').map((s) => s.trim()).filter(Boolean)
    const next = [...values]
    for (const item of items) {
      if (next.length >= max) break
      if (!next.some((v) => v.toLowerCase() === item.toLowerCase())) next.push(item.slice(0, 80))
    }
    onChange(next)
    setDraft('')
  }

  return (
    <div>
      <label htmlFor={id} className="mb-1.5 block text-sm font-medium text-ink">{label}</label>
      <div className="flex min-h-11 flex-wrap items-center gap-1.5 rounded-lg border border-line bg-surface px-2 py-1.5 focus-within:ring-2 focus-within:ring-primary-500">
        {values.map((value) => (
          <span key={value} className="inline-flex items-center gap-1 rounded-md bg-primary-50 py-0.5 pl-2 pr-1 text-sm text-primary-800 ring-1 ring-inset ring-primary-100">
            {value}
            <button type="button" onClick={() => onChange(values.filter((v) => v !== value))} aria-label={`Remove ${value}`} className="rounded p-0.5 hover:bg-primary-100">
              <X className="size-3" aria-hidden="true" />
            </button>
          </span>
        ))}
        <input
          id={id}
          value={draft}
          disabled={values.length >= max}
          placeholder={values.length ? '' : placeholder}
          onChange={(e) => (e.target.value.includes(',') ? add(e.target.value) : setDraft(e.target.value))}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault()
              if (draft.trim()) add(draft)
            } else if (e.key === 'Backspace' && !draft && values.length) {
              onChange(values.slice(0, -1))
            }
          }}
          onBlur={() => draft.trim() && add(draft)}
          className="min-w-[8rem] flex-1 border-0 bg-transparent px-1 py-1 text-sm outline-none placeholder:text-slate-400"
        />
      </div>
    </div>
  )
}

function Choices({ label, options, values, onChange }) {
  return (
    <fieldset>
      <legend className="mb-1.5 text-sm font-medium text-ink">{label}</legend>
      <div className="flex flex-wrap gap-2">
        {options.map((o) => {
          const on = values.includes(o.value)
          return (
            <button
              key={o.value}
              type="button"
              aria-pressed={on}
              onClick={() => onChange(on ? values.filter((v) => v !== o.value) : [...values, o.value])}
              className={cn('focus-ring rounded-full px-3 py-1.5 text-sm ring-1 ring-inset transition-colors', on ? 'bg-primary-600 text-white ring-primary-600' : 'bg-surface text-ink ring-line hover:bg-slate-50')}
            >
              {o.label}
            </button>
          )
        })}
      </div>
    </fieldset>
  )
}
