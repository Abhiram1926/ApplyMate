import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { vi } from 'vitest'
import ApplicationsPage from './ApplicationsPage'
import { TestProviders, chooseOption } from '../test/testUtils'
import * as applicationsService from '../services/applicationsService'
import * as companiesService from '../services/companiesService'

vi.mock('../services/applicationsService')
vi.mock('../services/companiesService')

const APP = {
  id: 'a1',
  company: { id: 'c1', name: 'Acme' },
  job_title: 'React Developer',
  status: 'applied',
  location: 'Pune',
  applied_on: '2026-11-20',
  follow_up_on: null,
}

function page(items) {
  return { items, total: items.length, page: 1, page_size: 20, pages: 1 }
}

function renderPage() {
  return render(
    <TestProviders>
      <MemoryRouter>
        <ApplicationsPage />
      </MemoryRouter>
    </TestProviders>,
  )
}

describe('ApplicationsPage', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    companiesService.listCompanies.mockResolvedValue(page([{ id: 'c1', name: 'Acme' }]))
  })

  it('shows the empty state when the user has no applications', async () => {
    applicationsService.listApplications.mockResolvedValue(page([]))
    renderPage()
    expect(await screen.findByText('No applications yet')).toBeInTheDocument()
  })

  it('lists applications with a link to the detail page', async () => {
    applicationsService.listApplications.mockResolvedValue(page([APP]))
    renderPage()
    const link = await screen.findByRole('link', { name: 'React Developer' })
    expect(link).toHaveAttribute('href', '/applications/a1')
    expect(within(screen.getByRole('table', { name: 'Job applications' })).getByText('Acme')).toBeInTheDocument()
  })

  it('sends the status filter and sort to the API', async () => {
    applicationsService.listApplications.mockResolvedValue(page([APP]))
    renderPage()
    await screen.findByText('React Developer')

    await chooseOption(userEvent, screen.getByLabelText('Filter by status'), 'interview')
    await waitFor(() =>
      expect(applicationsService.listApplications).toHaveBeenLastCalledWith(expect.objectContaining({ statuses: ['interview'], page: 1 })),
    )

    await userEvent.click(screen.getByRole('button', { name: /company/i }))
    await waitFor(() =>
      expect(applicationsService.listApplications).toHaveBeenLastCalledWith(expect.objectContaining({ sort: 'company', direction: 'asc' })),
    )
  })

  it('moves a card on the board and calls the API', async () => {
    applicationsService.listApplications.mockResolvedValue(page([APP]))
    applicationsService.updateApplicationStatus.mockResolvedValue({ ...APP, status: 'interview' })
    renderPage()
    await screen.findByText('React Developer')

    await userEvent.click(screen.getByRole('button', { name: /board/i }))
    const appliedColumn = await screen.findByRole('region', { name: 'Applied column' })
    await chooseOption(userEvent, within(appliedColumn).getByLabelText(/status for react developer/i), 'interview')

    expect(applicationsService.updateApplicationStatus).toHaveBeenCalledWith('a1', 'interview')
    const interviewColumn = screen.getByRole('region', { name: 'Interview column' })
    expect(within(interviewColumn).getByText('React Developer')).toBeInTheDocument()
  })

  it('drags a card to another column and announces the move', async () => {
    applicationsService.listApplications.mockResolvedValue(page([APP]))
    applicationsService.updateApplicationStatus.mockResolvedValue({ ...APP, status: 'offer' })
    renderPage()
    await screen.findByText('React Developer')
    await userEvent.click(screen.getByRole('button', { name: /board/i }))
    const offerColumn = await screen.findByRole('region', { name: 'Offer column' })
    // jsdom can't do layout: tell it the pointer is over the Offer column.
    document.elementFromPoint = () => offerColumn
    const card = within(screen.getByRole('region', { name: 'Applied column' })).getByText('React Developer').closest('li')

    fireEvent.pointerDown(card, { pointerId: 1, pointerType: 'mouse', button: 0, clientX: 10, clientY: 10 })
    fireEvent.pointerMove(window, { pointerId: 1, clientX: 60, clientY: 30 })
    expect(within(offerColumn).getByText('Drop here')).toBeInTheDocument()
    fireEvent.pointerUp(window, { pointerId: 1, clientX: 60, clientY: 30 })

    expect(applicationsService.updateApplicationStatus).toHaveBeenCalledWith('a1', 'offer')
    expect(within(offerColumn).getByText('React Developer')).toBeInTheDocument()
    expect(screen.getByRole('status')).toHaveTextContent('Moved React Developer at Acme to Offer.')
    delete document.elementFromPoint
  })

  it('Escape cancels a drag', async () => {
    applicationsService.listApplications.mockResolvedValue(page([APP]))
    renderPage()
    await screen.findByText('React Developer')
    await userEvent.click(screen.getByRole('button', { name: /board/i }))
    const offerColumn = await screen.findByRole('region', { name: 'Offer column' })
    document.elementFromPoint = () => offerColumn
    const card = within(screen.getByRole('region', { name: 'Applied column' })).getByText('React Developer').closest('li')
    fireEvent.pointerDown(card, { pointerId: 1, pointerType: 'mouse', button: 0, clientX: 10, clientY: 10 })
    fireEvent.pointerMove(window, { pointerId: 1, clientX: 60, clientY: 30 })
    fireEvent.keyDown(window, { key: 'Escape' })
    fireEvent.pointerUp(window, { pointerId: 1, clientX: 60, clientY: 30 })
    expect(applicationsService.updateApplicationStatus).not.toHaveBeenCalled()
    delete document.elementFromPoint
  })

  it('reverts the board move if the API fails', async () => {
    applicationsService.listApplications.mockResolvedValue(page([APP]))
    applicationsService.updateApplicationStatus.mockRejectedValue({ response: { data: { error: { message: 'Server down' } } } })
    renderPage()
    await screen.findByText('React Developer')
    await userEvent.click(screen.getByRole('button', { name: /board/i }))
    await chooseOption(userEvent, await screen.findByLabelText(/status for react developer/i), 'offer')

    expect(await screen.findByRole('alert')).toHaveTextContent('Server down')
    expect(within(screen.getByRole('region', { name: 'Applied column' })).getByText('React Developer')).toBeInTheDocument()
  })

  it('adds an application through the form', async () => {
    applicationsService.listApplications.mockResolvedValue(page([]))
    applicationsService.createApplication.mockResolvedValue({ ...APP, id: 'new' })
    renderPage()
    await userEvent.click((await screen.findAllByRole('button', { name: 'Add application' }))[0])

    const dialog = await screen.findByRole('dialog', { name: 'Add application' })
    await userEvent.click(within(dialog).getByRole('button', { name: 'Add application' }))
    expect(within(dialog).getByLabelText(/^company/i)).toHaveAccessibleDescription('Company is required')
    expect(applicationsService.createApplication).not.toHaveBeenCalled()

    await userEvent.type(within(dialog).getByLabelText(/^company/i), 'Acme')
    await userEvent.type(within(dialog).getByLabelText(/job title/i), 'React Developer')
    await userEvent.type(within(dialog).getByLabelText(/salary min/i), '500000')
    await userEvent.type(within(dialog).getByLabelText(/salary max/i), '100')
    await userEvent.click(within(dialog).getByRole('button', { name: 'Add application' }))
    expect(within(dialog).getByLabelText(/salary max/i)).toHaveAccessibleDescription('Max must be at least the minimum')

    await userEvent.clear(within(dialog).getByLabelText(/salary max/i))
    await userEvent.click(within(dialog).getByRole('button', { name: 'Add application' }))

    await waitFor(() => expect(applicationsService.createApplication).toHaveBeenCalledTimes(1))
    expect(applicationsService.createApplication.mock.calls[0][0]).toMatchObject({
      company_name: 'Acme',
      job_title: 'React Developer',
      status: 'applied',
      salary_min: 500000,
      salary_max: null,
      job_url: null,
    })
    expect(await screen.findByText('Application added')).toBeInTheDocument()
  })
})
