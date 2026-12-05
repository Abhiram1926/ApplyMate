import { useState } from 'react'
import { Inbox, Plus, Save, Trash2 } from 'lucide-react'
import PageHeader from '../components/common/PageHeader'
import { Card, CardBody, CardHeader } from '../components/common/Card'
import Button from '../components/common/Button'
import Input from '../components/common/Input'
import Select from '../components/common/Select'
import Textarea from '../components/common/Textarea'
import Badge, { StatusBadge } from '../components/common/Badge'
import Modal from '../components/common/Modal'
import DataTable from '../components/common/DataTable'
import EmptyState from '../components/common/EmptyState'
import Spinner from '../components/common/Spinner'
import { useToast } from '../hooks/useToast'
import { APPLICATION_STATUSES } from '../utils/applicationStatus'
import { rules, validate } from '../utils/validation'
import { sortRows } from '../utils/sorting'

/*
  Development-only showcase of the design system (route exists only when import.meta.env.DEV).
  Every control here really works, so you can see and test each component in isolation.
  The table rows are clearly labelled SAMPLE data; real applications arrive in Phase 6.
*/

const COLOR_SWATCHES = [
  { name: 'Primary 950', className: 'bg-primary-950', usage: 'Sidebar' },
  { name: 'Primary 800', className: 'bg-primary-600', usage: 'Main buttons' },
  { name: 'Primary 50', className: 'bg-primary-50', usage: 'Tinted backgrounds' },
  { name: 'Secondary 600', className: 'bg-secondary-600', usage: 'AI features' },
  { name: 'Accent 500', className: 'bg-accent-500', usage: 'Active indicators' },
  { name: 'Canvas', className: 'bg-canvas', usage: 'Page background' },
  { name: 'Ink', className: 'bg-ink', usage: 'Body text' },
  { name: 'Muted', className: 'bg-muted', usage: 'Secondary text' },
]

const SAMPLE_ROWS = [
  { id: 1, company: 'Northwind Labs', role: 'Frontend Developer', status: 'interview', appliedOn: '2026-11-18' },
  { id: 2, company: 'Acme Analytics', role: 'Full Stack Engineer', status: 'applied', appliedOn: '2026-11-24' },
  { id: 3, company: 'Blue Harbor', role: 'React Developer', status: 'offer', appliedOn: '2026-10-30' },
  { id: 4, company: 'Contoso Cloud', role: 'Python Developer', status: 'rejected', appliedOn: '2026-11-05' },
  { id: 5, company: 'Fabrikam', role: 'Junior Software Engineer', status: 'wishlist', appliedOn: '2026-11-28' },
]

const TABLE_COLUMNS = [
  { key: 'company', header: 'Company', sortable: true, className: 'font-medium' },
  { key: 'role', header: 'Role', sortable: true },
  { key: 'status', header: 'Status', render: (row) => <StatusBadge status={row.status} /> },
  { key: 'appliedOn', header: 'Applied', sortable: true, className: 'text-muted' },
]

const EMPTY_FORM = { name: '', email: '', status: '', notes: '' }

const FORM_SCHEMA = {
  name: [rules.required('Name is required'), rules.minLength(2, 'Name must be at least 2 characters')],
  email: [rules.required('Email is required'), rules.email('Enter a valid email address')],
  status: [rules.required('Choose a status')],
  notes: [rules.maxLength(200, 'Notes must be 200 characters or fewer')],
}

function Section({ title, description, children }) {
  return (
    <Card>
      <CardHeader title={title} description={description} />
      <CardBody>{children}</CardBody>
    </Card>
  )
}

export default function UiKitPage() {
  const { showToast } = useToast()

  return (
    <>
      <PageHeader title="UI kit" description="ApplyMate's design system. Development only." />
      <div className="space-y-6">
        <Section title="Colors" description="Defined once as tokens in src/index.css.">
          <ul className="grid grid-cols-2 gap-4 sm:grid-cols-4">
            {COLOR_SWATCHES.map((swatch) => (
              <li key={swatch.name}>
                <div className={`h-14 rounded-lg ring-1 ring-inset ring-slate-900/10 ${swatch.className}`} />
                <p className="mt-2 text-sm font-medium">{swatch.name}</p>
                <p className="text-xs text-muted">{swatch.usage}</p>
              </li>
            ))}
          </ul>
        </Section>

        <Section title="Typography" description="Inter. A small, consistent scale.">
          <div className="space-y-2">
            <p className="text-2xl font-semibold tracking-tight">Page title: text-2xl semibold</p>
            <p className="text-base font-semibold">Card title: text-base semibold</p>
            <p className="text-sm">Body: text-sm. Most UI text uses this size.</p>
            <p className="text-sm text-muted">Muted: descriptions and helper text.</p>
            <p className="text-xs font-semibold uppercase tracking-wider text-muted">Label: text-xs uppercase</p>
          </div>
        </Section>

        <ButtonsDemo onToast={showToast} />
        <FormDemo onToast={showToast} />

        <Section title="Badges" description="Every application status, always color plus text.">
          <div className="flex flex-wrap gap-2">
            {APPLICATION_STATUSES.map((status) => (
              <StatusBadge key={status.value} status={status.value} />
            ))}
          </div>
        </Section>

        <TableDemo />
        <ModalDemo onToast={showToast} />

        <Section title="Toasts" description="Short feedback after an action. They disappear after 4 seconds.">
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" onClick={() => showToast({ title: 'Application saved', tone: 'success' })}>Success</Button>
            <Button variant="outline" onClick={() => showToast({ title: 'Could not reach the server', description: 'Check your connection and try again.', tone: 'error' })}>Error</Button>
            <Button variant="outline" onClick={() => showToast({ title: 'Follow-up due tomorrow', tone: 'warning' })}>Warning</Button>
            <Button variant="outline" onClick={() => showToast({ title: 'AI analysis takes ~10 seconds', tone: 'info' })}>Info</Button>
          </div>
        </Section>

        <Section title="Empty state & spinner" description="Used whenever a list has no data or is loading.">
          <div className="grid grid-cols-[minmax(0,1fr)] gap-6 md:grid-cols-2">
            <div className="rounded-lg border border-dashed border-slate-300">
              <EmptyState icon={Inbox} title="No resumes yet" description="Upload a PDF resume to get started." />
            </div>
            <div className="grid place-items-center rounded-lg border border-dashed border-slate-300 py-12">
              <Spinner label="Loading example" />
            </div>
          </div>
        </Section>
      </div>
    </>
  )
}

function ButtonsDemo({ onToast }) {
  const [saving, setSaving] = useState(false)

  function simulateSave() {
    setSaving(true)
    setTimeout(() => {
      setSaving(false)
      onToast({ title: 'Simulated save finished', tone: 'success' })
    }, 1500)
  }

  return (
    <Section title="Buttons" description="Variants, sizes and the loading state.">
      <div className="flex flex-wrap items-center gap-2">
        <Button leftIcon={Plus} onClick={() => onToast({ title: 'Primary clicked', tone: 'info' })}>Primary</Button>
        <Button variant="secondary" onClick={() => onToast({ title: 'Secondary clicked', tone: 'info' })}>Secondary</Button>
        <Button variant="outline" onClick={() => onToast({ title: 'Outline clicked', tone: 'info' })}>Outline</Button>
        <Button variant="ghost" onClick={() => onToast({ title: 'Ghost clicked', tone: 'info' })}>Ghost</Button>
        <Button variant="danger" leftIcon={Trash2} onClick={() => onToast({ title: 'Danger clicked', tone: 'warning' })}>Danger</Button>
        <Button size="sm" variant="outline" onClick={() => onToast({ title: 'Small clicked', tone: 'info' })}>Small</Button>
        <Button disabled>Disabled</Button>
        <Button leftIcon={Save} loading={saving} onClick={simulateSave}>
          {saving ? 'Saving…' : 'Simulate save'}
        </Button>
      </div>
    </Section>
  )
}

function FormDemo({ onToast }) {
  const [values, setValues] = useState(EMPTY_FORM)
  const [errors, setErrors] = useState({})

  // One handler for every field: the input's `name` says which value to update.
  function handleChange(event) {
    const { name, value } = event.target
    setValues((current) => ({ ...current, [name]: value }))
    if (errors[name]) setErrors((current) => ({ ...current, [name]: undefined }))
  }

  function handleSubmit(event) {
    event.preventDefault() // stop the browser's default full-page form submit
    const foundErrors = validate(values, FORM_SCHEMA)
    setErrors(foundErrors)
    if (Object.keys(foundErrors).length > 0) return
    onToast({ title: 'Form is valid', description: `Hello, ${values.name.trim()}!`, tone: 'success' })
    setValues(EMPTY_FORM)
  }

  return (
    <Section title="Form controls" description="Labels, hints, required markers and validation errors. Submit it empty to see errors.">
      <form onSubmit={handleSubmit} noValidate className="grid grid-cols-[minmax(0,1fr)] gap-4 sm:grid-cols-2">
        <Input label="Full name" name="name" value={values.name} onChange={handleChange} error={errors.name} required autoComplete="name" />
        <Input label="Email" name="email" type="email" value={values.email} onChange={handleChange} error={errors.email} required hint="We never share your email." autoComplete="email" />
        <Select label="Status" name="status" value={values.status} onChange={handleChange} error={errors.status} required placeholder="Choose a status" options={APPLICATION_STATUSES} />
        <Input label="Disabled field" value="Read only" disabled readOnly />
        <div className="sm:col-span-2">
          <Textarea label="Notes" name="notes" value={values.notes} onChange={handleChange} error={errors.notes} hint={`${values.notes.length}/200 characters`} />
        </div>
        <div className="flex gap-2 sm:col-span-2">
          <Button type="submit">Validate form</Button>
          <Button variant="ghost" onClick={() => { setValues(EMPTY_FORM); setErrors({}) }}>Reset</Button>
        </div>
      </form>
    </Section>
  )
}

function TableDemo() {
  const [sort, setSort] = useState({ key: 'appliedOn', direction: 'desc' })
  const [showEmpty, setShowEmpty] = useState(false)
  const rows = showEmpty ? [] : sortRows(SAMPLE_ROWS, sort)

  return (
    <Card className="overflow-hidden">
      <CardHeader
        title="Data table"
        description="Click Company, Role or Applied to sort. SAMPLE rows, UI kit only."
        action={
          <Button size="sm" variant="outline" onClick={() => setShowEmpty((value) => !value)}>
            {showEmpty ? 'Show rows' : 'Show empty state'}
          </Button>
        }
      />
      <DataTable
        caption="Sample applications"
        columns={TABLE_COLUMNS}
        rows={rows}
        sort={sort}
        onSortChange={setSort}
        emptyState={<EmptyState icon={Inbox} title="No applications" description="Nothing matches yet." />}
      />
    </Card>
  )
}

function ModalDemo({ onToast }) {
  const [open, setOpen] = useState(false)
  const [company, setCompany] = useState('')
  const [error, setError] = useState('')

  function close() {
    setOpen(false)
    setCompany('')
    setError('')
  }

  function save() {
    const found = validate({ company }, { company: [rules.required('Company name is required')] })
    if (found.company) {
      setError(found.company)
      return
    }
    onToast({ title: `"${company.trim()}" saved (demo)`, tone: 'success' })
    close()
  }

  return (
    <Section title="Modal" description="Focus moves inside, Tab is trapped, Escape or backdrop closes, focus returns afterwards.">
      <Badge tone="secondary" className="mb-3">Try it with the keyboard only</Badge>
      <div>
        <Button leftIcon={Plus} onClick={() => setOpen(true)}>Open modal</Button>
      </div>
      <Modal
        open={open}
        onClose={close}
        title="Add company"
        description="Demo only. Nothing is saved to the database yet."
        footer={
          <>
            <Button variant="outline" onClick={close}>Cancel</Button>
            <Button onClick={save}>Save company</Button>
          </>
        }
      >
        <Input label="Company name" value={company} onChange={(event) => { setCompany(event.target.value); setError('') }} error={error} required />
      </Modal>
    </Section>
  )
}
