import { useEffect, useState } from 'react'
import Modal from '../common/Modal'
import Input from '../common/Input'
import Select from '../common/Select'
import Textarea from '../common/Textarea'
import Button from '../common/Button'
import Alert from '../common/Alert'
import { useForm } from '../../hooks/useForm'
import { rules } from '../../utils/validation'
import { fromDateTimeLocalValue, toDateTimeLocalValue, userTimeZone } from '../../utils/datetime'
import { createInterview, updateInterview } from '../../services/schedulingService'
import { listApplications } from '../../services/applicationsService'

export const INTERVIEW_MODES = [
  { value: 'video', label: 'Video call' },
  { value: 'phone', label: 'Phone' },
  { value: 'onsite', label: 'On-site' },
]
export const INTERVIEW_STATUSES = [
  { value: 'scheduled', label: 'Scheduled' },
  { value: 'completed', label: 'Completed' },
  { value: 'cancelled', label: 'Cancelled' },
]

const SCHEMA = {
  applicationId: [rules.required('Choose the application')],
  roundName: [rules.required('Name the round, e.g. Technical 1')],
  scheduledAt: [rules.required('Pick a date and time')],
  durationMinutes: [[(value) => Number(value) >= 5 && Number(value) <= 600, 'Between 5 and 600 minutes']],
  interviewerEmail: [rules.email('Enter a valid email address')],
}

function toValues(interview, applicationId, defaultStart) {
  return {
    applicationId: interview?.application.id ?? applicationId ?? '',
    roundName: interview?.round_name ?? '',
    scheduledAt: interview ? toDateTimeLocalValue(interview.scheduled_at) : defaultStart ?? '',
    durationMinutes: String(interview?.duration_minutes ?? 60),
    mode: interview?.mode ?? 'video',
    meetingLink: interview?.meeting_link ?? '',
    location: interview?.location ?? '',
    interviewerName: interview?.interviewer_name ?? '',
    interviewerEmail: interview?.interviewer_email ?? '',
    status: interview?.status ?? 'scheduled',
    notes: interview?.notes ?? '',
  }
}

const FIELD_MAP = { meeting_link: 'meetingLink', interviewer_email: 'interviewerEmail', scheduled_at: 'scheduledAt', round_name: 'roundName' }

/*
  Add/edit an interview. Pass `applicationId` to lock it to one application
  (detail page), or leave it out to choose (calendar page).
*/
export default function InterviewFormModal({ open, onClose, interview = null, applicationId = null, defaultStart = null, onSaved }) {
  const form = useForm(toValues(interview, applicationId, defaultStart), SCHEMA)
  const [applications, setApplications] = useState([])
  const { reset } = form

  useEffect(() => {
    if (!open) return
    reset(toValues(interview, applicationId, defaultStart))
    if (!applicationId) {
      listApplications({ pageSize: 100 }).then((page) => setApplications(page.items)).catch(() => setApplications([]))
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, interview, applicationId, defaultStart])

  const submit = form.handleSubmit(async (values) => {
    const orNull = (value) => (value?.trim() ? value.trim() : null)
    const payload = {
      application_id: values.applicationId,
      round_name: values.roundName.trim(),
      scheduled_at: fromDateTimeLocalValue(values.scheduledAt),
      duration_minutes: Number(values.durationMinutes),
      mode: values.mode,
      meeting_link: orNull(values.meetingLink),
      location: orNull(values.location),
      interviewer_name: orNull(values.interviewerName),
      interviewer_email: orNull(values.interviewerEmail),
      status: values.status,
      notes: orNull(values.notes),
    }
    const saved = interview ? await updateInterview(interview.id, payload) : await createInterview(payload)
    onSaved(saved)
    onClose()
  }, { fieldMap: FIELD_MAP })

  const field = (name) => ({ name, value: form.values[name], onChange: form.handleChange, error: form.errors[name] })

  return (
    <Modal
      open={open}
      onClose={onClose}
      size="lg"
      title={interview ? 'Edit interview' : 'Schedule interview'}
      description={`Times are in your timezone (${userTimeZone}).`}
      footer={
        <>
          <Button variant="outline" onClick={onClose} disabled={form.submitting}>Cancel</Button>
          <Button type="submit" form="interview-form" loading={form.submitting}>{interview ? 'Save changes' : 'Schedule'}</Button>
        </>
      }
    >
      <form id="interview-form" onSubmit={submit} noValidate className="grid gap-4 sm:grid-cols-2">
        {form.formError && <Alert className="sm:col-span-2">{form.formError}</Alert>}
        {!applicationId && (
          <div className="sm:col-span-2">
            <Select label="Application" required placeholder="Choose an application" options={applications.map((item) => ({ value: item.id, label: `${item.job_title} @ ${item.company.name}` }))} {...field('applicationId')} />
          </div>
        )}
        <Input label="Round" placeholder="e.g. Technical 1, HR" required {...field('roundName')} />
        <Input label="Date & time" type="datetime-local" required {...field('scheduledAt')} />
        <Input label="Duration (minutes)" type="number" min="5" max="600" {...field('durationMinutes')} />
        <Select label="Mode" options={INTERVIEW_MODES} {...field('mode')} />
        <Input label="Meeting link" placeholder="https://…" {...field('meetingLink')} />
        <Input label="Location" {...field('location')} />
        <Input label="Interviewer name" {...field('interviewerName')} />
        <Input label="Interviewer email" type="email" {...field('interviewerEmail')} />
        {interview && <Select label="Status" options={INTERVIEW_STATUSES} {...field('status')} />}
        <div className="sm:col-span-2"><Textarea label="Notes" rows={3} {...field('notes')} /></div>
      </form>
    </Modal>
  )
}
