import { useEffect, useState } from 'react'
import Modal from '../common/Modal'
import Input from '../common/Input'
import Select from '../common/Select'
import Textarea from '../common/Textarea'
import Button from '../common/Button'
import Alert from '../common/Alert'
import { useForm } from '../../hooks/useForm'
import { rules } from '../../utils/validation'
import { fromDateTimeLocalValue, userTimeZone } from '../../utils/datetime'
import { createReminder } from '../../services/schedulingService'
import { listApplications } from '../../services/applicationsService'

const SCHEMA = {
  title: [rules.required('What should we remind you about?'), rules.maxLength(200, 'Keep it under 200 characters')],
  dueAt: [rules.required('Pick a date and time')],
}

export default function ReminderFormModal({ open, onClose, defaultDue = '', onSaved }) {
  const empty = { title: '', dueAt: defaultDue, applicationId: '', notes: '' }
  const form = useForm(empty, SCHEMA)
  const [applications, setApplications] = useState([])
  const { reset } = form

  useEffect(() => {
    if (!open) return
    reset({ title: '', dueAt: defaultDue, applicationId: '', notes: '' })
    listApplications({ pageSize: 100 }).then((page) => setApplications(page.items)).catch(() => setApplications([]))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, defaultDue])

  const submit = form.handleSubmit(async (values) => {
    const saved = await createReminder({
      title: values.title.trim(),
      due_at: fromDateTimeLocalValue(values.dueAt),
      application_id: values.applicationId || null,
      notes: values.notes.trim() || null,
    })
    onSaved(saved)
    onClose()
  })

  const field = (name) => ({ name, value: form.values[name], onChange: form.handleChange, error: form.errors[name] })

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Add reminder"
      description={`For follow-ups, thank-you emails or deadlines. Times are in ${userTimeZone}.`}
      footer={
        <>
          <Button variant="outline" onClick={onClose} disabled={form.submitting}>Cancel</Button>
          <Button type="submit" form="reminder-form" loading={form.submitting}>Add reminder</Button>
        </>
      }
    >
      <form id="reminder-form" onSubmit={submit} noValidate className="space-y-4">
        {form.formError && <Alert>{form.formError}</Alert>}
        <Input label="Title" placeholder="e.g. Email the recruiter" required {...field('title')} />
        <Input label="Due" type="datetime-local" required {...field('dueAt')} />
        <Select label="Related application (optional)" placeholder="None" options={applications.map((item) => ({ value: item.id, label: `${item.job_title} @ ${item.company.name}` }))} {...field('applicationId')} />
        <Textarea label="Notes" rows={2} {...field('notes')} />
      </form>
    </Modal>
  )
}
