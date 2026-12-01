import apiClient from './apiClient'

// ---------- interviews ----------
export async function listInterviews({ applicationId, status, start, end, page = 1, pageSize = 50 } = {}) {
  const { data } = await apiClient.get('/interviews', {
    params: { application_id: applicationId || undefined, status: status || undefined, start, end, page, page_size: pageSize },
  })
  return data
}
export async function createInterview(payload) {
  const { data } = await apiClient.post('/interviews', payload)
  return data
}
export async function updateInterview(id, payload) {
  const { data } = await apiClient.put(`/interviews/${id}`, payload)
  return data
}
export async function setInterviewStatus(id, status) {
  const { data } = await apiClient.patch(`/interviews/${id}/status`, { status })
  return data
}
export async function deleteInterview(id) {
  await apiClient.delete(`/interviews/${id}`)
}

// ---------- reminders ----------
export async function listReminders({ isDone, start, end, page = 1, pageSize = 50 } = {}) {
  const { data } = await apiClient.get('/reminders', { params: { is_done: isDone, start, end, page, page_size: pageSize } })
  return data
}
export async function createReminder(payload) {
  const { data } = await apiClient.post('/reminders', payload)
  return data
}
export async function updateReminder(id, payload) {
  const { data } = await apiClient.put(`/reminders/${id}`, payload)
  return data
}
export async function setReminderDone(id, isDone) {
  const { data } = await apiClient.patch(`/reminders/${id}/done`, { is_done: isDone })
  return data
}
export async function deleteReminder(id) {
  await apiClient.delete(`/reminders/${id}`)
}

// ---------- calendar ----------
export async function getCalendarEvents(start, end) {
  const { data } = await apiClient.get('/calendar/events', { params: { start: start.toISOString(), end: end.toISOString() } })
  return data
}
