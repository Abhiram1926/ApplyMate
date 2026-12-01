import apiClient from './apiClient'
import { userTimeZone } from '../utils/datetime'

// The timezone makes "this month" / "this week" match the user's own calendar.
export async function getDashboardSummary() {
  const { data } = await apiClient.get('/dashboard/summary', { params: { tz: userTimeZone } })
  return data
}

export async function getDashboardAnalytics() {
  const { data } = await apiClient.get('/dashboard/analytics', { params: { tz: userTimeZone } })
  return data
}
