import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import ResumeBuilderPage from './ResumeBuilderPage'
import { TestProviders } from '../test/testUtils'
import { DRAFT_KEY } from '../utils/resumeBuilder'

function renderPage() {
  return render(
    <TestProviders>
      <MemoryRouter>
        <ResumeBuilderPage />
      </MemoryRouter>
    </TestProviders>,
  )
}
const preview = () => within(screen.getByTestId('resume-preview'))

describe('ResumeBuilderPage', () => {
  beforeEach(() => window.localStorage.clear())

  it('starts with the account details and a progress counter', () => {
    renderPage()
    expect(screen.getByText('1 of 7 sections filled')).toBeInTheDocument()
    expect(preview().getByRole('heading', { name: 'Alice Smith' })).toBeInTheDocument()
  })

  it('updates the live preview as you type and counts the finished section', async () => {
    const user = userEvent.setup()
    renderPage()

    await user.click(screen.getByRole('button', { name: /Professional summary/ }))
    await user.type(screen.getByLabelText('Professional summary'), 'I build AI apps.')

    expect(preview().getByText('I build AI apps.')).toBeInTheDocument()
    expect(screen.getByText('2 of 7 sections filled')).toBeInTheDocument()
  })

  it('adds an experience entry and shows its bullet points', async () => {
    const user = userEvent.setup()
    renderPage()

    await user.click(screen.getByRole('button', { name: /Work experience/ }))
    await user.type(screen.getByLabelText('Job title'), 'Developer')
    await user.type(screen.getByLabelText('Company'), 'Acme')
    await user.type(screen.getByLabelText('What you did'), '- Built a dashboard')

    expect(preview().getByText('Developer, Acme')).toBeInTheDocument()
    expect(preview().getByText('Built a dashboard')).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Add experience' }))
    expect(screen.getAllByLabelText('Job title')).toHaveLength(2)
    await user.click(screen.getByRole('button', { name: 'Remove experience 2' }))
    expect(screen.getAllByLabelText('Job title')).toHaveLength(1)
  })

  it('switches templates without losing content', async () => {
    const user = userEvent.setup()
    renderPage()

    await user.click(screen.getByRole('radio', { name: 'Modern' }))
    expect(screen.getByRole('radio', { name: 'Modern' })).toHaveAttribute('aria-checked', 'true')
    expect(preview().getByLabelText('Resume preview, modern template')).toBeInTheDocument()
    expect(preview().getByRole('heading', { name: 'Alice Smith' })).toBeInTheDocument()
  })

  it('saves the draft on this device and restores it', async () => {
    const user = userEvent.setup()
    const { unmount } = renderPage()

    await user.click(screen.getByRole('button', { name: /Professional summary/ }))
    await user.type(screen.getByLabelText('Professional summary'), 'Saved text')
    await user.click(screen.getByRole('button', { name: 'Save draft' }))
    expect(JSON.parse(window.localStorage.getItem(DRAFT_KEY)).summary).toBe('Saved text')
    unmount()

    renderPage()
    expect(preview().getByText('Saved text')).toBeInTheDocument()
  })

  it('clears everything after confirming a reset', async () => {
    const user = userEvent.setup()
    renderPage()

    await user.click(screen.getByRole('button', { name: /Professional summary/ }))
    await user.type(screen.getByLabelText('Professional summary'), 'Temporary')
    await user.click(screen.getByRole('button', { name: 'Reset' }))
    await user.click(screen.getByRole('button', { name: 'Clear resume' }))

    expect(preview().queryByText('Temporary')).not.toBeInTheDocument()
    expect(window.localStorage.getItem(DRAFT_KEY)).toBeNull()
  })

  it('opens the print dialog from Download PDF', async () => {
    const user = userEvent.setup()
    const print = vi.spyOn(window, 'print').mockImplementation(() => {})
    renderPage()
    await user.click(screen.getByRole('button', { name: 'Download PDF' }))
    expect(print).toHaveBeenCalledTimes(1)
  })
})
