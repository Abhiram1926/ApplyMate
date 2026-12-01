/*
  The 7 application statuses, in pipeline order, with the Badge tone used to display each.
  The `value` strings will match the backend enum created in Phase 3.
*/
export const APPLICATION_STATUSES = [
  { value: 'wishlist', label: 'Wishlist', tone: 'neutral' },
  { value: 'applied', label: 'Applied', tone: 'info' },
  { value: 'assessment', label: 'Assessment', tone: 'secondary' },
  { value: 'interview', label: 'Interview', tone: 'primary' },
  { value: 'offer', label: 'Offer', tone: 'success' },
  { value: 'rejected', label: 'Rejected', tone: 'danger' },
  { value: 'withdrawn', label: 'Withdrawn', tone: 'warning' },
]

export const WORK_MODES = [
  { value: 'onsite', label: 'On-site' },
  { value: 'remote', label: 'Remote' },
  { value: 'hybrid', label: 'Hybrid' },
]

export function workModeLabel(value) {
  return WORK_MODES.find((mode) => mode.value === value)?.label ?? '-'
}

export function getStatusMeta(value) {
  return APPLICATION_STATUSES.find((status) => status.value === value) ?? { value, label: value, tone: 'neutral' }
}
