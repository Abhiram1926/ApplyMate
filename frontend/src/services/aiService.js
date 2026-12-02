import apiClient from './apiClient'

// AI calls can take 10-40 seconds, so they get a longer timeout than normal requests.
const AI_TIMEOUT = 90000

export async function getAIStatus() {
  const { data } = await apiClient.get('/ai/status')
  return data // { configured, model }
}

// ---------- resume analysis & job match ----------

function analysisPayload({ resumeId, applicationId, jobDescription, force }) {
  return {
    resume_id: resumeId || null,
    application_id: applicationId || null,
    job_description: jobDescription?.trim() || null,
    force: Boolean(force),
  }
}

export async function runAnalysis(mode, input) {
  const paths = { job_match: '/ai/job-match', resume_optimization: '/ai/optimize-resume', resume_analysis: '/ai/resume-analysis' }
  const path = paths[mode] ?? paths.resume_analysis
  const { data } = await apiClient.post(path, analysisPayload(input), { timeout: AI_TIMEOUT })
  return data
}

export async function listAnalyses({ types, applicationId, page = 1, pageSize = 20 } = {}) {
  const { data } = await apiClient.get('/ai/analyses', {
    params: { type: types, application_id: applicationId || undefined, page, page_size: pageSize },
    paramsSerializer: { indexes: null },
  })
  return data
}

export async function getAnalysis(id) {
  const { data } = await apiClient.get(`/ai/analyses/${id}`)
  return data
}

export async function deleteAnalysis(id) {
  await apiClient.delete(`/ai/analyses/${id}`)
}

// ---------- interview preparation ----------

export async function generateQuestions({ role, experienceLevel, category, count, applicationId, jobDescription, projectDescription }) {
  const { data } = await apiClient.post(
    '/ai/interview-questions',
    {
      role,
      experience_level: experienceLevel,
      category,
      count: Number(count),
      application_id: applicationId || null,
      job_description: jobDescription?.trim() || null,
      project_description: projectDescription?.trim() || null,
    },
    { timeout: AI_TIMEOUT },
  )
  return data
}

// 50+ questions from a saved analysis: three AI calls in parallel on the server, so allow extra time.
export async function createInterviewPrep({ analysisId, perLevel = 17, experienceLevel = 'junior', force = false }) {
  const { data } = await apiClient.post(
    '/ai/interview-prep',
    { analysis_id: analysisId, per_level: perLevel, experience_level: experienceLevel, force },
    { timeout: 240000 },
  )
  return data
}

export async function saveInterviewProgress(id, { practiced, bookmarked }) {
  const { data } = await apiClient.put(`/ai/interview-prep/${id}/progress`, { practiced, bookmarked })
  return data
}

export async function evaluateAnswer({ question, answer, role, experienceLevel, category }) {
  const { data } = await apiClient.post(
    '/ai/evaluate-answer',
    { question, answer, role, experience_level: experienceLevel, category },
    { timeout: AI_TIMEOUT },
  )
  return data
}

// ---------- career assistant chat ----------

// The browser's IANA timezone ("Asia/Kolkata"), so the agent writes dates in the user's local time.
export function browserTimezone() {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || null
  } catch {
    return null
  }
}

export async function sendChatMessage({ sessionId, message, includeContext = true, useDocuments = true, useTools = false }) {
  const { data } = await apiClient.post(
    '/ai/chat',
    {
      session_id: sessionId || null,
      message,
      include_job_search_context: includeContext,
      use_documents: useDocuments,
      use_tools: useTools,
      timezone: useTools ? browserTimezone() : null,
    },
    { timeout: AI_TIMEOUT },
  )
  return data // { session, user_message, assistant_message (with citations and actions) }
}

// ---------- agent: proposed changes and the tool-call log ----------

export async function confirmAgentAction(id) {
  const { data } = await apiClient.post(`/ai/agent/actions/${id}/confirm`)
  return data // the updated action: status "completed" or "failed"
}

export async function cancelAgentAction(id) {
  const { data } = await apiClient.post(`/ai/agent/actions/${id}/cancel`)
  return data
}

export async function listAgentActions({ sessionId, limit = 50 } = {}) {
  const { data } = await apiClient.get('/ai/agent/actions', { params: { session_id: sessionId || undefined, limit } })
  return data
}

// RAG: answer a question from the user's own documents, with citations.
export async function askDocuments({ question, sourceTypes }) {
  const { data } = await apiClient.post('/ai/ask', { question, source_types: sourceTypes?.length ? sourceTypes : null }, { timeout: AI_TIMEOUT })
  return data // { answer, grounded, citations, sources, total_tokens }
}

export async function listChatSessions() {
  const { data } = await apiClient.get('/ai/chat/sessions')
  return data
}

export async function getChatSession(id) {
  const { data } = await apiClient.get(`/ai/chat/sessions/${id}`)
  return data
}

export async function renameChatSession(id, title) {
  const { data } = await apiClient.put(`/ai/chat/sessions/${id}`, { title })
  return data
}

export async function deleteChatSession(id) {
  await apiClient.delete(`/ai/chat/sessions/${id}`)
}

// ---------- monitoring ----------

export async function getAIUsage({ days = 30 } = {}) {
  const { data } = await apiClient.get('/ai/usage', { params: { days } })
  return data // { totals, by_endpoint, by_operation, daily, recent_errors, tokens_today, daily_token_limit }
}
