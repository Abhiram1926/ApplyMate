import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { vi } from 'vitest'
import DashboardPage from './DashboardPage'
import CalendarPage from './CalendarPage'
import { TestProviders } from '../test/testUtils'
import { fromDateTimeLocalValue, localDayKey, monthGrid, toDateTimeLocalValue } from '../utils/datetime'
import * as dashboardService from '../services/dashboardService'
import * as schedulingService from '../services/schedulingService'

vi.mock('../services/dashboardService')
vi.mock('../services/schedulingService')

function renderPage(ui) {
  return render(
    <TestProviders>
      <MemoryRouter>{ui}</MemoryRouter>
    </TestProviders>,
  )
}

describe('datetime helpers', () => {
  it('round-trips datetime-local values through ISO instants', () => {
    const iso = fromDateTimeLocalValue('2030-01-15T10:30')
    expect(iso).toMatch(/Z$/) // always sent to the API with a timezone (UTC)
    expect(toDateTimeLocalValue(iso)).toBe('2030-01-15T10:30')
  })

  it('builds a Monday-first 6-week grid', () => {
    const grid = monthGrid(new Date(2026, 11, 1)) // December 2026 starts on a Tuesday
    expect(grid).toHaveLength(42)
    expect(grid[0].getDay()).toBe(1) // Monday
    expect(localDayKey(grid[1])).toBe('2026-12-01')
  })
})

const SUMMARY = {
  total_applications: 12,
  applications_this_month: 4,
  shortlisted: 3,
  rejected: 2,
  interviews_scheduled: 1,
  offers: 1,
  response_rate: 50,
  response_rate_explained: '5 of 10 submitted applications got a response.',
  upcoming: [{ type: 'interview', id: 'i1', title: 'Technical 1', at: '2030-01-15T05:00:00Z', all_day: false, application: { job_title: 'Frontend Dev', company_name: 'Acme' } }],
  recent_applications: [{ id: 'a1', job_title: 'Frontend Dev', company_name: 'Acme', status: 'interview', applied_on: '2026-11-20' }],
}

const ANALYTICS = {
  applications_over_time: [{ week_start: '2026-11-23', applications: 3 }],
  status_distribution: [{ status: 'applied', count: 6 }, { status: 'offer', count: 1 }],
  monthly_activity: [{ month: '2026-11-01', applications: 5, interviews: 2, ai_sessions: 1 }],
}

describe('DashboardPage', () => {
  it('shows stats computed by the API, upcoming events and recent applications', async () => {
    dashboardService.getDashboardSummary.mockResolvedValue(SUMMARY)
    dashboardService.getDashboardAnalytics.mockResolvedValue(ANALYTICS)
    renderPage(<DashboardPage />)

    const stats = await screen.findByRole('region', { name: 'Key numbers' })
    expect(within(stats).getByText('12')).toBeInTheDocument()
    expect(within(stats).getByText('50%')).toBeInTheDocument()
    expect(within(stats).getByText(SUMMARY.response_rate_explained)).toBeInTheDocument()
    expect(screen.getByText(/Technical 1/)).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Frontend Dev' })).toHaveAttribute('href', '/applications/a1')
  })

  it('offers a table view of every chart', async () => {
    dashboardService.getDashboardSummary.mockResolvedValue(SUMMARY)
    dashboardService.getDashboardAnalytics.mockResolvedValue(ANALYTICS)
    renderPage(<DashboardPage />)
    await screen.findByText('Applications over time')
    const [toggle] = screen.getAllByRole('button', { name: 'View as table' })
    await userEvent.click(toggle)
    const table = screen.getByRole('table', { name: 'Applications over time' })
    expect(within(table).getByText('3')).toBeInTheDocument()
  })

  it('shows the getting-started state when there is no data', async () => {
    dashboardService.getDashboardSummary.mockResolvedValue({ ...SUMMARY, total_applications: 0 })
    dashboardService.getDashboardAnalytics.mockResolvedValue(ANALYTICS)
    renderPage(<DashboardPage />)
    expect(await screen.findByText('No applications tracked yet')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: /upload your resume/i })).toHaveAttribute('href', '/resumes')
  })
})

describe('CalendarPage', () => {
  it("lists the selected day's events and marks a reminder done", async () => {
    const todayKey = localDayKey(new Date())
    schedulingService.getCalendarEvents.mockResolvedValue([
      { id: 'reminder:r1', type: 'reminder', title: 'Email recruiter', start: new Date().toISOString(), status: 'open' },
      { id: 'follow_up:a1', type: 'follow_up', title: 'Follow up: Dev @ Acme', date: todayKey, status: 'applied', application_id: 'a1' },
    ])
    schedulingService.setReminderDone.mockResolvedValue({})
    renderPage(<CalendarPage />)

    expect(await screen.findByRole('gridcell', { name: /2 events/ })).toHaveAttribute('aria-selected', 'true')
    expect(screen.getAllByText('Email recruiter').length).toBeGreaterThan(0)
    expect(screen.getByRole('link', { name: 'Open application' })).toHaveAttribute('href', '/applications/a1')

    await userEvent.click(screen.getByRole('button', { name: 'Done' }))
    expect(schedulingService.setReminderDone).toHaveBeenCalledWith('r1', true)
    await waitFor(() => expect(schedulingService.getCalendarEvents).toHaveBeenCalledTimes(2)) // refreshed
  })

  it('navigates months and requests the new range', async () => {
    schedulingService.getCalendarEvents.mockResolvedValue([])
    renderPage(<CalendarPage />)
    await waitFor(() => expect(schedulingService.getCalendarEvents).toHaveBeenCalledTimes(1))
    await userEvent.click(screen.getByRole('button', { name: 'Next month' }))
    await waitFor(() => expect(schedulingService.getCalendarEvents).toHaveBeenCalledTimes(2))
    const [start, end] = schedulingService.getCalendarEvents.mock.calls[1]
    expect((end - start) / 86400000).toBe(42) // six full weeks
  })
})
