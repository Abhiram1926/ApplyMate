import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import AppLayout from './AppLayout'
import { NAV_SECTIONS } from './navigation'
import { TestProviders } from '../test/testUtils'

vi.mock('../services/profileService', () => ({ getPlatformNotice: vi.fn().mockResolvedValue({ announcement: null }) }))

// MemoryRouter = a router that keeps the URL in memory, perfect for tests.
function renderAt(path) {
  return render(
    <TestProviders>
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route element={<AppLayout />}>
          <Route path="dashboard" element={<p>Dashboard content</p>} />
          <Route path="profile" element={<p>Profile content</p>} />
        </Route>
      </Routes>
    </MemoryRouter>
    </TestProviders>,
  )
}

describe('AppLayout', () => {
  it('renders the current page inside the layout and marks its nav link active', () => {
    renderAt('/dashboard')
    expect(screen.getByText('Dashboard content')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Dashboard' })).toHaveAttribute('aria-current', 'page')
  })

  it('navigates between pages with sidebar links', async () => {
    renderAt('/dashboard')
    await userEvent.click(screen.getByRole('link', { name: 'My Profile' }))
    expect(screen.getByText('Profile content')).toBeInTheDocument()
  })

  it('renders planned modules (if any remain) as disabled items, not links', () => {
    renderAt('/dashboard')
    const planned = NAV_SECTIONS.flatMap((section) => section.items).filter((item) => !item.to)
    for (const item of planned) {
      expect(screen.queryByRole('link', { name: item.label })).not.toBeInTheDocument()
      expect(screen.getByText(item.label).closest('[aria-disabled="true"]')).toHaveAttribute('title', `Coming in Phase ${item.phase}`)
    }
  })

  it('opens the mobile drawer and closes it with Escape, returning focus', async () => {
    renderAt('/dashboard')
    const menuButton = screen.getByRole('button', { name: 'Open navigation menu' })
    await userEvent.click(menuButton)

    const drawer = screen.getByRole('dialog', { name: 'Navigation menu' })
    expect(within(drawer).getByRole('button', { name: 'Close navigation menu' })).toHaveFocus()

    await userEvent.keyboard('{Escape}')
    expect(screen.queryByRole('dialog', { name: 'Navigation menu' })).not.toBeInTheDocument()
    expect(menuButton).toHaveFocus()
  })

  it('closes the mobile drawer after choosing a page', async () => {
    renderAt('/dashboard')
    await userEvent.click(screen.getByRole('button', { name: 'Open navigation menu' }))
    const drawer = screen.getByRole('dialog', { name: 'Navigation menu' })
    await userEvent.click(within(drawer).getByRole('link', { name: 'My Profile' }))
    expect(screen.queryByRole('dialog', { name: 'Navigation menu' })).not.toBeInTheDocument()
    expect(screen.getByText('Profile content')).toBeInTheDocument()
  })

  it('has no system status or admin pages in the job seeker menu', () => {
    renderAt('/dashboard')
    expect(screen.queryByRole('link', { name: /system status/i })).not.toBeInTheDocument()
    expect(screen.queryByRole('link', { name: /api monitoring|database|error logs|user management/i })).not.toBeInTheDocument()
  })
})
