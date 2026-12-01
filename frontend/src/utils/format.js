/*
  Display helpers.

  DATE-ONLY values from the API look like "2026-11-20" (no time, no timezone).
  `new Date("2026-11-20")` would treat that as midnight UTC, which in India (UTC+5:30) is fine,
  but in the USA it becomes the PREVIOUS day. So we build the date from its parts in LOCAL time.
*/
export function parseDateOnly(value) {
  if (!value) return null
  const [year, month, day] = value.split('-').map(Number)
  return new Date(year, month - 1, day)
}

export function formatDate(value, options = { day: 'numeric', month: 'short', year: 'numeric' }) {
  const date = typeof value === 'string' && value.length === 10 ? parseDateOnly(value) : value ? new Date(value) : null
  return date ? new Intl.DateTimeFormat(undefined, options).format(date) : '-'
}

// Timestamps (timestamptz) include a timezone, so new Date() is correct; shown in the user's local time.
export function formatDateTime(value) {
  if (!value) return '-'
  return new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(value))
}

export function todayISO() {
  const now = new Date()
  const pad = (n) => String(n).padStart(2, '0')
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`
}

export function formatMoney(amount, currency) {
  if (amount == null) return null
  if (!currency) return new Intl.NumberFormat().format(amount)
  try {
    return new Intl.NumberFormat(undefined, { style: 'currency', currency, maximumFractionDigits: 0 }).format(amount)
  } catch {
    return `${currency} ${new Intl.NumberFormat().format(amount)}`
  }
}

export function formatSalaryRange(min, max, currency) {
  const low = formatMoney(min, currency)
  const high = formatMoney(max, currency)
  if (low && high) return `${low} – ${high}`
  return low ? `From ${low}` : high ? `Up to ${high}` : '-'
}

export function formatFileSize(bytes) {
  if (bytes == null) return '-'
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
}
