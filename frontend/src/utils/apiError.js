/*
  Turn any Axios error into something a user can read.
  The backend always answers errors as: { error: { code, message, details } }
*/
export function getErrorMessage(error, fallback = 'Something went wrong. Please try again.') {
  if (error?.userMessage) return error.userMessage // set by withAIResilience (services/aiService.js)
  if (error?.response?.data?.error?.message) return error.response.data.error.message
  if (error?.code === 'ECONNABORTED') return 'The server took too long to respond. Please try again.'
  if (error?.request && !error.response) return 'Cannot reach the server. Check that the backend is running.'
  return fallback
}

export function getErrorCode(error) {
  return error?.response?.data?.error?.code ?? null
}

// Validation details -> { email: 'value is not a valid email address', ... } for showing under inputs.
export function getFieldErrors(error) {
  const details = error?.response?.data?.error?.details
  if (!Array.isArray(details)) return {}
  return Object.fromEntries(
    details
      .filter((detail) => detail.field)
      .map((detail) => [detail.field, detail.message.replace(/^Value error, /, '')]),
  )
}
