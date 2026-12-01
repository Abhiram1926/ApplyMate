import apiClient from './apiClient'

/*
  Axios turns `params` into a query string:
    { status: ['applied', 'interview'], page: 1 }  ->  ?status=applied&status=interview&page=1
  `paramsSerializer.indexes: null` produces repeated keys (status=a&status=b), which is what FastAPI expects.
*/
const repeatArrays = { indexes: null }

export async function listApplications({ search, statuses, companyId, sort, direction, page = 1, pageSize = 20 } = {}) {
  const { data } = await apiClient.get('/applications', {
    params: {
      search: search || undefined,
      status: statuses?.length ? statuses : undefined,
      company_id: companyId || undefined,
      sort,
      direction,
      page,
      page_size: pageSize,
    },
    paramsSerializer: repeatArrays,
  })
  return data // { items, total, page, page_size, pages }
}

export async function getApplication(id) {
  const { data } = await apiClient.get(`/applications/${id}`)
  return data
}

export async function createApplication(payload) {
  const { data } = await apiClient.post('/applications', payload)
  return data
}

export async function updateApplication(id, payload) {
  const { data } = await apiClient.put(`/applications/${id}`, payload)
  return data
}

export async function updateApplicationStatus(id, status) {
  const { data } = await apiClient.patch(`/applications/${id}/status`, { status })
  return data
}

export async function deleteApplication(id) {
  await apiClient.delete(`/applications/${id}`)
}
