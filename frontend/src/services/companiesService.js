import apiClient from './apiClient'

export async function listCompanies({ search, page = 1, pageSize = 20 } = {}) {
  const { data } = await apiClient.get('/companies', { params: { search: search || undefined, page, page_size: pageSize } })
  return data
}

export async function getCompany(id) {
  const { data } = await apiClient.get(`/companies/${id}`)
  return data
}

export async function createCompany(payload) {
  const { data } = await apiClient.post('/companies', payload)
  return data
}

export async function updateCompany(id, payload) {
  const { data } = await apiClient.put(`/companies/${id}`, payload)
  return data
}

export async function deleteCompany(id) {
  await apiClient.delete(`/companies/${id}`)
}
