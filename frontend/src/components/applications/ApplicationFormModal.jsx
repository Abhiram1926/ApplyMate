import { useEffect, useId, useState } from 'react'
import Modal from '../common/Modal'
import Input from '../common/Input'
import Select from '../common/Select'
import Textarea from '../common/Textarea'
import Button from '../common/Button'
import Alert from '../common/Alert'
import { useForm } from '../../hooks/useForm'
import { APPLICATION_STATUSES, WORK_MODES } from '../../utils/applicationStatus'
import { rules } from '../../utils/validation'
import { todayISO } from '../../utils/format'
import { createApplication, updateApplication } from '../../services/applicationsService'
import { listCompanies } from '../../services/companiesService'

const EMPTY = {
  companyName: '',
  jobTitle: '',
  status: 'applied',
  workMode: '',
  location: '',
  appliedOn: '',
  followUpOn: '',
  salaryMin: '',
  salaryMax: '',
  salaryCurrency: 'INR',
  jobUrl: '',
  jobDescription: '',
  notes: '',
}

const SCHEMA = {
  companyName: [rules.required('Company is required')],
  jobTitle: [rules.required('Job title is required'), rules.maxLength(200, 'Keep it under 200 characters')],
  salaryMax: [[(value, all) => !value || !all.salaryMin || Number(all.salaryMin) <= Number(value), 'Max must be at least the minimum']],
  salaryCurrency: [[(value) => !value || /^[A-Za-z]{3}$/.test(value), 'Use a 3-letter code, e.g. INR']],
}

// API (snake_case) -> form (camelCase)
function toFormValues(application) {
  if (!application) return { ...EMPTY, appliedOn: todayISO() }
  return {
    companyName: application.company.name,
    jobTitle: application.job_title,
    status: application.status,
    workMode: application.work_mode ?? '',
    location: application.location ?? '',
    appliedOn: application.applied_on ?? '',
    followUpOn: application.follow_up_on ?? '',
    salaryMin: application.salary_min ?? '',
    salaryMax: application.salary_max ?? '',
    salaryCurrency: application.salary_currency ?? '',
    jobUrl: application.job_url ?? '',
    jobDescription: application.job_description ?? '',
    notes: application.notes ?? '',
  }
}

// form -> API payload. Empty strings become null so optional fields are cleared.
function toPayload(values) {
  const orNull = (value) => (value === '' || value == null ? null : value)
  const numberOrNull = (value) => (value === '' || value == null ? null : Number(value))
  return {
    company_name: values.companyName.trim(),
    job_title: values.jobTitle.trim(),
    status: values.status,
    work_mode: orNull(values.workMode),
    location: orNull(values.location),
    applied_on: orNull(values.appliedOn),
    follow_up_on: orNull(values.followUpOn),
    salary_min: numberOrNull(values.salaryMin),
    salary_max: numberOrNull(values.salaryMax),
    salary_currency: orNull(values.salaryCurrency),
    job_url: orNull(values.jobUrl),
    job_description: orNull(values.jobDescription),
    notes: orNull(values.notes),
  }
}

const FIELD_MAP = {
  company_name: 'companyName',
  job_title: 'jobTitle',
  job_url: 'jobUrl',
  salary_min: 'salaryMin',
  salary_max: 'salaryMax',
  salary_currency: 'salaryCurrency',
  job_description: 'jobDescription',
  applied_on: 'appliedOn',
  follow_up_on: 'followUpOn',
  work_mode: 'workMode',
}

/*
  One modal for both "Add" and "Edit". Pass `application` to edit.
  The company field suggests existing companies (native <datalist>); typing a new name
  creates the company on the backend automatically.
*/
export default function ApplicationFormModal({ open, onClose, application = null, onSaved }) {
  const form = useForm(toFormValues(application), SCHEMA)
  const [companyNames, setCompanyNames] = useState([])
  const datalistId = useId()
  const { reset } = form

  // Refill the form whenever the modal opens (fresh for "Add", current values for "Edit").
  useEffect(() => {
    if (!open) return
    reset(toFormValues(application))
    listCompanies({ pageSize: 100 })
      .then((page) => setCompanyNames(page.items.map((company) => company.name)))
      .catch(() => setCompanyNames([])) // suggestions are optional
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, application])

  const submit = form.handleSubmit(
    async (values) => {
      const payload = toPayload(values)
      const saved = application ? await updateApplication(application.id, payload) : await createApplication(payload)
      onSaved(saved)
      onClose()
    },
    { fieldMap: FIELD_MAP },
  )

  const field = (name) => ({ name, value: form.values[name], onChange: form.handleChange, error: form.errors[name] })

  return (
    <Modal
      open={open}
      onClose={onClose}
      size="lg"
      title={application ? 'Edit application' : 'Add application'}
      description="Only company and job title are required. You can fill in the rest later."
      footer={
        <>
          <Button variant="outline" onClick={onClose} disabled={form.submitting}>Cancel</Button>
          <Button type="submit" form="application-form" loading={form.submitting}>
            {application ? 'Save changes' : 'Add application'}
          </Button>
        </>
      }
    >
      <form id="application-form" onSubmit={submit} noValidate className="grid gap-4 sm:grid-cols-2">
        {form.formError && <Alert className="sm:col-span-2">{form.formError}</Alert>}
        <Input label="Company" required list={datalistId} autoComplete="off" placeholder="e.g. Google" {...field('companyName')} />
        <datalist id={datalistId}>
          {companyNames.map((name) => <option key={name} value={name} />)}
        </datalist>
        <Input label="Job title" required {...field('jobTitle')} />
        <Select label="Status" options={APPLICATION_STATUSES} {...field('status')} />
        <Select label="Work mode" placeholder="Not specified" options={WORK_MODES} {...field('workMode')} />
        <Input label="Location" placeholder="e.g. Bengaluru" {...field('location')} />
        <Input label="Job posting URL" placeholder="https://…" {...field('jobUrl')} />
        <Input label="Applied on" type="date" {...field('appliedOn')} />
        <Input label="Follow up on" type="date" hint="Shows up in your calendar." {...field('followUpOn')} />
        <div className="grid grid-cols-[1fr_1fr_5rem] gap-2 sm:col-span-2">
          <Input label="Salary min" type="number" min="0" inputMode="numeric" {...field('salaryMin')} />
          <Input label="Salary max" type="number" min="0" inputMode="numeric" {...field('salaryMax')} />
          <Input label="Currency" maxLength={3} {...field('salaryCurrency')} />
        </div>
        <div className="sm:col-span-2">
          <Textarea label="Job description" rows={6} hint="Paste the full description. The AI analyzer uses it." {...field('jobDescription')} />
        </div>
        <div className="sm:col-span-2">
          <Textarea label="Notes" rows={3} {...field('notes')} />
        </div>
      </form>
    </Modal>
  )
}
