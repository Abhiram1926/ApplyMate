/*
  Timezone-aware helpers.

  <input type="datetime-local"> gives "2026-12-05T10:30" with NO timezone: it means
  10:30 on the user's own clock. new Date("2026-12-05T10:30") interprets it as LOCAL time,
  and .toISOString() converts that exact moment to UTC ("2026-12-05T05:00:00.000Z" in India).
  The backend stores that instant; when we read it back, the browser shows it in local time again.
*/
export const userTimeZone = Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC'

const pad = (n) => String(n).padStart(2, '0')

// ISO instant from the API -> value for <input type="datetime-local"> (local clock time)
export function toDateTimeLocalValue(iso) {
  if (!iso) return ''
  const d = new Date(iso)
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`
}

// <input type="datetime-local"> value -> ISO instant with timezone (what the API requires)
export function fromDateTimeLocalValue(value) {
  return value ? new Date(value).toISOString() : null
}

// Local calendar day key "YYYY-MM-DD" for a Date (used to group events by day)
export function localDayKey(date) {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`
}

export function formatTime(iso) {
  return new Intl.DateTimeFormat(undefined, { hour: 'numeric', minute: '2-digit' }).format(new Date(iso))
}

// Monday-first 6x7 grid of Date objects covering the month of `monthDate`.
export function monthGrid(monthDate) {
  const first = new Date(monthDate.getFullYear(), monthDate.getMonth(), 1)
  const offset = (first.getDay() + 6) % 7 // Monday = 0
  const start = new Date(first.getFullYear(), first.getMonth(), 1 - offset)
  return Array.from({ length: 42 }, (_, i) => new Date(start.getFullYear(), start.getMonth(), start.getDate() + i))
}

// Default time for "new interview on <day>": that day at 10:00 local.
export function dayAtTen(dayKey) {
  return `${dayKey}T10:00`
}
