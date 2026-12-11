/*
  Readable names for AI monitoring data (admin AI Usage Analytics).
*/

// Route template -> a name people understand.
const FEATURES = {
  'POST /ai/chat': 'Career Assistant',
  'POST /ai/resume-analysis': 'Resume analysis',
  'POST /ai/job-match': 'Job match',
  'POST /ai/interview-questions': 'Interview questions',
  'POST /ai/interview-prep': 'Interview prep',
  'POST /ai/optimize-resume': 'Optimize resume',
  'POST /ai/writing-draft': 'Writing drafts',
  'POST /ai/agent/actions/{action_id}/confirm': 'Career Assistant (action)',
  'POST /ai/evaluate-answer': 'Answer feedback',
  'POST /ai/ask': 'Ask my documents',
  'POST /search': 'Smart Search',
  'POST /search/reindex': 'Reindex documents',
  'POST /applications': 'Indexing (new application)',
  'PUT /applications/{application_id}': 'Indexing (edited application)',
  'POST /resumes': 'Indexing (resume upload)',
}

// Error class -> what actually happened. The raw code is still shown next to it.
const ERRORS = {
  AIUnavailableError: 'Google AI was busy or unreachable',
  AITimeoutError: 'Google AI took too long',
  AIRateLimitedError: 'Google AI quota reached',
  AIInvalidResponseError: 'AI answer could not be read',
  AINotConfiguredError: 'AI key not configured',
  AIBudgetExceededError: 'Daily AI budget used up',
}
export const errorName = (code = '') => ERRORS[String(code).split(':')[0]] ?? 'AI call failed'

export const featureName = (endpoint) => FEATURES[endpoint] ?? endpoint
