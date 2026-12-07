import apiClient from './apiClient'

// AI calls can take 10-40 seconds, so they get a longer timeout than normal requests.
const AI_TIMEOUT = 90000

/*
  A "lost response": the request left the browser but no readable answer came back. On Vercel this
  happens when the function is cut off or crashes: the platform's own error page has no CORS header,
  so the browser only sees a network error (or a bare 502/504 without our JSON error body).
  It does NOT mean the server is down, so we:
    1. retry once when it's safe (analyses and prep sets are cached by input, so a retry of a request
       that actually finished returns the stored result at no extra AI cost);
    2. if it still fails but /health answers, explain that the AI didn't finish, instead of
       "cannot reach the server".
*/
export function isLostResponse(error) {
  if (error?.code === 'ECONNABORTED') return false // our own timeout: has its own message
  if (error?.request && !error.response) return true
  return [502, 503, 504].includes(error?.response?.status) && !error.response?.data?.error
}

const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms))

export async function withAIResilience(request, { retry = false, retryDelayMs = 1500 } = {}) {
  try {
    return await request()
  } catch (error) {
    if (!isLostResponse(error)) throw error
    if (retry) {
      await wait(retryDelayMs)
      try {
        return await request()
      } catch (second) {
        if (!isLostResponse(second)) throw second
        error = second // eslint-disable-line no-ex-assign
      }
    }
    try {
      await apiClient.get('/health', { timeout: 8000 })
      error.userMessage = "The AI didn't finish this time (Google's AI service may be busy). Nothing is wrong with your input: please try again in a minute."
    } catch {
      // The API itself is unreachable: keep the normal "cannot reach the server" message.
    }
    throw error
  }
}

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
  const { data } = await withAIResilience(() => apiClient.post(path, analysisPayload(input), { timeout: AI_TIMEOUT }), { retry: true })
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
  const { data } = await withAIResilience(() => apiClient.post(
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
  ), { retry: false })
  return data
}

// 50+ questions from a saved analysis: three AI calls in parallel on the server, so allow extra time.
export async function createInterviewPrep({ analysisId, perLevel = 17, experienceLevel = 'junior', force = false }) {
  const { data } = await withAIResilience(() => apiClient.post(
    '/ai/interview-prep',
    { analysis_id: analysisId, per_level: perLevel, experience_level: experienceLevel, force },
    { timeout: 240000 },
  ), { retry: !force })
  return data
}

export async function saveInterviewProgress(id, { practiced, bookmarked }) {
  const { data } = await apiClient.put(`/ai/interview-prep/${id}/progress`, { practiced, bookmarked })
  return data
}

export async function evaluateAnswer({ question, answer, role, experienceLevel, category }) {
  const { data } = await withAIResilience(() => apiClient.post(
    '/ai/evaluate-answer',
    { question, answer, role, experience_level: experienceLevel, category },
    { timeout: AI_TIMEOUT },
  ), { retry: true })
  return data
}

// ---------- writing drafts ----------

// kind: cover_letter | follow_up_email | thank_you_email. Not stored on the server: the user edits and copies it.
export async function writeDraft({ applicationId, kind, tone = 'professional', recipientName, notes, resumeId }) {
  const { data } = await withAIResilience(() => apiClient.post(
    '/ai/writing-draft',
    {
      application_id: applicationId,
      kind,
      tone,
      recipient_name: recipientName?.trim() || null,
      notes: notes?.trim() || null,
      resume_id: resumeId || null,
    },
    { timeout: AI_TIMEOUT },
  ), { retry: false })
  return data // { kind, subject, body, removed: [{ item, reason }], resume_title, total_tokens }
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
  const { data } = await withAIResilience(() => apiClient.post(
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
  ), { retry: false })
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
  const { data } = await withAIResilience(() => apiClient.post('/ai/ask', { question, source_types: sourceTypes?.length ? sourceTypes : null }, { timeout: AI_TIMEOUT }), { retry: true })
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
