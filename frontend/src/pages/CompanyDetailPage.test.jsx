import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { vi } from 'vitest'
import CompanyDetailPage from './CompanyDetailPage'
import { TestProviders } from '../test/testUtils'
import * as companiesService from '../services/companiesService'

vi.mock('../services/companiesService')

const AMAZON = {
  id: 'c1',
  name: 'Amazon',
  website: null,
  industry: null,
  location: null,
  recruiter_name: null,
  recruiter_email: null,
  recruiter_phone: null,
  notes: null,
  created_at: '2026-12-03T10:00:00Z',
  application_count: 1,
  applications: [{ id: 'a1', job_title: 'software developer', status: 'applied', applied_on: '2026-12-03' }],
}

function renderPage() {
  return render(
    <TestProviders>
      <MemoryRouter initialEntries={['/companies/c1']}>
        <Routes>
          <Route path="/companies/:id" element={<CompanyDetailPage />} />
          <Route path="/companies" element={<h1>All companies page</h1>} />
        </Routes>
      </MemoryRouter>
    </TestProviders>,
  )
}

beforeEach(() => vi.clearAllMocks())

describe('CompanyDetailPage', () => {
  it('lists the applications at this company with links to them', async () => {
    companiesService.getCompany.mockResolvedValue(AMAZON)
    renderPage()

    expect(await screen.findByRole('heading', { level: 1, name: 'Amazon' })).toBeInTheDocument()
    expect(screen.getByText('1 at this company')).toBeInTheDocument()
    const table = screen.getByRole('table', { name: 'Applications at Amazon' })
    expect(within(table).getByRole('link', { name: 'software developer' })).toHaveAttribute('href', '/applications/a1')
    expect(within(table).getAllByRole('cell').some((cell) => cell.textContent === 'Applied')).toBe(true)
  })

  it('invites you to add recruiter details and saves them through Edit', async () => {
    const user = userEvent.setup()
    companiesService.getCompany.mockResolvedValueOnce(AMAZON)
    const updated = { ...AMAZON, recruiter_name: 'Priya Sharma', recruiter_email: 'priya@amazon.com', website: 'https://amazon.jobs' }
    companiesService.updateCompany.mockResolvedValue(updated)
    companiesService.getCompany.mockResolvedValue(updated)
    renderPage()

    await user.click(await screen.findByRole('button', { name: 'Add recruiter' }))
    const dialog = screen.getByRole('dialog', { name: 'Edit company' })
    await user.type(within(dialog).getByLabelText('Recruiter name'), 'Priya Sharma')
    await user.type(within(dialog).getByLabelText('Recruiter email'), 'priya@amazon.com')
    await user.type(within(dialog).getByLabelText('Website'), 'amazon.jobs')
    await user.click(within(dialog).getByRole('button', { name: 'Save changes' }))

    expect(companiesService.updateCompany).toHaveBeenCalledWith('c1', expect.objectContaining({
      name: 'Amazon', recruiter_name: 'Priya Sharma', recruiter_email: 'priya@amazon.com', website: 'amazon.jobs', notes: null,
    }))
    expect(await screen.findByText('Priya Sharma')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'priya@amazon.com' })).toHaveAttribute('href', 'mailto:priya@amazon.com')
    expect(screen.getByRole('link', { name: /amazon\.jobs/ })).toHaveAttribute('href', 'https://amazon.jobs')
  })

  it('explains why a company with applications cannot be deleted', async () => {
    const user = userEvent.setup()
    companiesService.getCompany.mockResolvedValue(AMAZON)
    renderPage()

    await user.click(await screen.findByRole('button', { name: 'Delete' }))
    const dialog = screen.getByRole('dialog', { name: "Amazon can't be deleted yet" })
    expect(dialog).toHaveTextContent('It still has 1 application')
    expect(within(dialog).getByRole('button', { name: 'Delete' })).toBeDisabled()
    expect(companiesService.deleteCompany).not.toHaveBeenCalled()
  })

  it('deletes a company without applications and goes back to the list', async () => {
    const user = userEvent.setup()
    companiesService.getCompany.mockResolvedValue({ ...AMAZON, application_count: 0, applications: [] })
    companiesService.deleteCompany.mockResolvedValue()
    renderPage()

    expect(await screen.findByText('No applications here yet')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Delete' }))
    await user.click(within(screen.getByRole('dialog', { name: 'Delete Amazon?' })).getByRole('button', { name: 'Delete' }))

    expect(companiesService.deleteCompany).toHaveBeenCalledWith('c1')
    expect(await screen.findByRole('heading', { name: 'All companies page' })).toBeInTheDocument()
  })

  it('shows an error with a way back when the company does not exist', async () => {
    companiesService.getCompany.mockRejectedValue({ response: { status: 404, data: { error: { code: 'not_found', message: 'Company not found' } } } })
    renderPage()
    expect(await screen.findByText(/Company not found/)).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Back to companies' })).toHaveAttribute('href', '/companies')
  })
})
