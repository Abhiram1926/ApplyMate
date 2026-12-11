import apiClient from './apiClient'

/*
  The admin portal's API calls (/api/v1/admin/*). Every one of them is refused by the
  server (403) unless the token came from the admin login AND the account is an admin.
*/
const get = async (url, params) => (await apiClient.get(url, { params })).data

export const getAdminDashboard = () => get('/admin/dashboard')

// ---------- users ----------

export function listUsers({ search, status, role, registeredFrom, registeredTo, page = 1, pageSize = 20 } = {}) {
  return get('/admin/users', {
    search: search || undefined,
    status: status || undefined,
    role: role || undefined,
    registered_from: registeredFrom || undefined,
    registered_to: registeredTo || undefined,
    page,
    page_size: pageSize,
  })
}

export const getUserDetail = (id) => get(`/admin/users/${id}`)

export async function setUserActive(id, isActive) {
  const { data } = await apiClient.patch(`/admin/users/${id}/status`, { is_active: isActive })
  return data
}

export async function createResetLink(id) {
  const { data } = await apiClient.post(`/admin/users/${id}/reset-link`)
  return data // { reset_url, expires_at }
}

export async function deleteUser(id, confirmEmail) {
  await apiClient.delete(`/admin/users/${id}`, { data: { confirm_email: confirmEmail } })
}

// ---------- overviews and monitoring ----------

export const getApplicationsOverview = () => get('/admin/applications')
export const getResumesOverview = () => get('/admin/resumes')
export const getAIUsageOverview = ({ days = 30 } = {}) => get('/admin/ai-usage', { days })
export const getSystemStatus = () => get('/admin/system-status')
export const getApiMonitoring = ({ hours = 24 } = {}) => get('/admin/api-monitoring', { hours })
export const getDatabaseMonitoring = () => get('/admin/database')

export function getLogs({ category, level, search, page = 1, pageSize = 25 } = {}) {
  return get('/admin/logs', { category: category || undefined, level: level || undefined, search: search || undefined, page, page_size: pageSize })
}

// ---------- reports ----------

export const getReports = ({ days = 30 } = {}) => get('/admin/reports', { days })

// Downloads a CSV through the authenticated client (a plain <a href> would not send the token).
export async function downloadReport(kind) {
  const response = await apiClient.get('/admin/reports/export', { params: { kind }, responseType: 'blob' })
  const disposition = response.headers?.['content-disposition'] ?? ''
  const filename = /filename="?([^";]+)"?/.exec(disposition)?.[1] ?? `applymate-${kind}.csv`
  const url = URL.createObjectURL(response.data)
  const link = document.createElement('a')
  link.href = url
  link.download = filename
  document.body.appendChild(link)
  link.click()
  link.remove()
  URL.revokeObjectURL(url)
  return filename
}

// ---------- platform settings ----------

export const getPlatformSettings = () => get('/admin/settings')

export async function updatePlatformSettings(changes) {
  const { data } = await apiClient.put('/admin/settings', changes)
  return data
}
