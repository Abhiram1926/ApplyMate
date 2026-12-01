import { useEffect } from 'react'
import Modal from '../common/Modal'
import Input from '../common/Input'
import Textarea from '../common/Textarea'
import Button from '../common/Button'
import Alert from '../common/Alert'
import { useForm } from '../../hooks/useForm'
import { rules } from '../../utils/validation'
import { createCompany, updateCompany } from '../../services/companiesService'

const FIELDS = ['name', 'website', 'industry', 'location', 'recruiter_name', 'recruiter_email', 'recruiter_phone', 'notes']

const SCHEMA = {
  name: [rules.required('Company name is required'), rules.maxLength(200, 'Keep it under 200 characters')],
  recruiter_email: [rules.email('Enter a valid email address')],
}

// The API uses the same snake_case names as the form here, so no field mapping is needed.
function toFormValues(company) {
  return Object.fromEntries(FIELDS.map((field) => [field, company?.[field] ?? '']))
}

function toPayload(values) {
  return Object.fromEntries(FIELDS.map((field) => [field, values[field]?.trim() ? values[field].trim() : null]))
}

export default function CompanyFormModal({ open, onClose, company = null, onSaved }) {
  const form = useForm(toFormValues(company), SCHEMA)
  const { reset } = form

  useEffect(() => {
    if (open) reset(toFormValues(company))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, company])

  const submit = form.handleSubmit(async (values) => {
    const payload = toPayload(values)
    const saved = company ? await updateCompany(company.id, payload) : await createCompany(payload)
    onSaved(saved)
    onClose()
  })

  const field = (name) => ({ name, value: form.values[name], onChange: form.handleChange, error: form.errors[name] })

  return (
    <Modal
      open={open}
      onClose={onClose}
      size="lg"
      title={company ? 'Edit company' : 'Add company'}
      footer={
        <>
          <Button variant="outline" onClick={onClose} disabled={form.submitting}>Cancel</Button>
          <Button type="submit" form="company-form" loading={form.submitting}>{company ? 'Save changes' : 'Add company'}</Button>
        </>
      }
    >
      <form id="company-form" onSubmit={submit} noValidate className="grid gap-4 sm:grid-cols-2">
        {form.formError && <Alert className="sm:col-span-2">{form.formError}</Alert>}
        <Input label="Company name" required {...field('name')} />
        <Input label="Website" placeholder="https://…" {...field('website')} />
        <Input label="Industry" {...field('industry')} />
        <Input label="Location" {...field('location')} />
        <p className="text-xs font-semibold uppercase tracking-wider text-muted sm:col-span-2">Recruiter contact</p>
        <Input label="Recruiter name" {...field('recruiter_name')} />
        <Input label="Recruiter email" type="email" {...field('recruiter_email')} />
        <Input label="Recruiter phone" type="tel" {...field('recruiter_phone')} />
        <div className="sm:col-span-2">
          <Textarea label="Notes" rows={3} {...field('notes')} />
        </div>
      </form>
    </Modal>
  )
}
