/*
  Small, dependency-free form validation helpers.
  Reused by every form (UI kit now, login/register in Phase 5, application form in Phase 6).

  Usage:
    const errors = validate(values, {
      email: [rules.required('Email is required'), rules.email('Enter a valid email')],
    })
    // -> {}                                   when valid
    // -> { email: 'Email is required' }       when invalid (first failing rule wins)

  Frontend validation is for user experience only. The backend ALWAYS validates again,
  because anyone can bypass the browser and call the API directly.
*/

export function isBlank(value) {
  return value === null || value === undefined || String(value).trim() === ''
}

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

export function isValidEmail(value) {
  return EMAIL_PATTERN.test(String(value).trim())
}

// Each rule is a pair: [checkFunction, errorMessage]. checkFunction returns true when the value is OK.
export const rules = {
  required: (message) => [(value) => !isBlank(value), message],
  email: (message) => [(value) => isBlank(value) || isValidEmail(value), message],
  minLength: (length, message) => [(value) => isBlank(value) || String(value).trim().length >= length, message],
  maxLength: (length, message) => [(value) => isBlank(value) || String(value).trim().length <= length, message],
}

export function validate(values, schema) {
  const errors = {}
  for (const [field, fieldRules] of Object.entries(schema)) {
    for (const [isValid, message] of fieldRules) {
      if (!isValid(values[field], values)) {
        errors[field] = message
        break // show only the first problem per field
      }
    }
  }
  return errors
}
