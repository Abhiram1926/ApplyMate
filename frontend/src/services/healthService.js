import apiClient from './apiClient'

/*
  Calls GET /api/v1/health and always returns a plain object,
  so components never have to deal with Axios errors directly.

  Three possible outcomes:
    1. 200  -> API ok, database ok
    2. 503  -> API ok, database unreachable (backend still answers with JSON)
    3. no response at all -> API is not running / CORS blocked / network error
*/
export async function getSystemHealth() {
  try {
    const response = await apiClient.get('/health')
    return { reachable: true, ...response.data }
  } catch (error) {
    if (error.response) {
      return { reachable: true, ...error.response.data }
    }
    return { reachable: false, api: 'unreachable', database: 'unknown', status: 'down' }
  }
}
