import apiClient from './apiClient'

export async function semanticSearch({ query, sourceTypes, limit = 8 }) {
  const { data } = await apiClient.post(
    '/search',
    { query, source_types: sourceTypes?.length ? sourceTypes : null, limit },
    { timeout: 30000 },
  )
  return data // { query, results: [{ source_type, source_id, source_title, section, content, score }] }
}

export async function getIndexStatus() {
  const { data } = await apiClient.get('/search/status')
  return data
}

export async function reindexDocuments() {
  const { data } = await apiClient.post('/search/reindex', null, { timeout: 120000 })
  return data
}

export async function getSimilarApplications(applicationId) {
  const { data } = await apiClient.get(`/search/similar-applications/${applicationId}`)
  return data
}
