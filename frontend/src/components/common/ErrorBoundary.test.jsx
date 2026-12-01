import { render, screen } from '@testing-library/react'
import { vi } from 'vitest'
import ErrorBoundary from './ErrorBoundary'

function Broken() {
  throw new Error('boom')
}

describe('ErrorBoundary', () => {
  it('shows a friendly fallback instead of a blank page when a child crashes', () => {
    const spy = vi.spyOn(console, 'error').mockImplementation(() => {}) // React logs caught errors
    render(<ErrorBoundary><Broken /></ErrorBoundary>)
    expect(screen.getByRole('alert')).toHaveTextContent('This page ran into a problem')
    expect(screen.getByRole('button', { name: 'Reload page' })).toBeInTheDocument()
    spy.mockRestore()
  })

  it('renders children normally when nothing fails', () => {
    render(<ErrorBoundary><p>All good</p></ErrorBoundary>)
    expect(screen.getByText('All good')).toBeInTheDocument()
  })
})
