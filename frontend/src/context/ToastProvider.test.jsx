import { act, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { vi } from 'vitest'
import ToastProvider from './ToastProvider'
import { useToast } from '../hooks/useToast'

function Trigger({ tone = 'success', duration }) {
  const { showToast } = useToast()
  return (
    <button type="button" onClick={() => showToast({ title: 'Saved!', tone, duration })}>
      Notify
    </button>
  )
}

describe('ToastProvider', () => {
  afterEach(() => vi.useRealTimers())

  it('shows a toast and lets the user dismiss it', async () => {
    render(<ToastProvider><Trigger /></ToastProvider>)
    await userEvent.click(screen.getByRole('button', { name: 'Notify' }))
    expect(screen.getByRole('status')).toHaveTextContent('Saved!')

    await userEvent.click(screen.getByRole('button', { name: 'Dismiss notification' }))
    expect(screen.queryByText('Saved!')).not.toBeInTheDocument()
  })

  it('auto-dismisses after the duration', () => {
    vi.useFakeTimers() // control time instead of really waiting 4 seconds
    render(<ToastProvider><Trigger /></ToastProvider>)
    act(() => screen.getByRole('button', { name: 'Notify' }).click())
    expect(screen.getByText('Saved!')).toBeInTheDocument()

    act(() => vi.advanceTimersByTime(4000))
    expect(screen.queryByText('Saved!')).not.toBeInTheDocument()
  })

  it('announces error toasts as alerts', async () => {
    render(<ToastProvider><Trigger tone="error" /></ToastProvider>)
    await userEvent.click(screen.getByRole('button', { name: 'Notify' }))
    expect(screen.getByRole('alert')).toHaveTextContent('Saved!')
  })

  it('throws a helpful error when used outside the provider', () => {
    vi.spyOn(console, 'error').mockImplementation(() => {}) // keep test output clean
    expect(() => render(<Trigger />)).toThrow('useToast must be used inside <ToastProvider>')
    console.error.mockRestore()
  })
})
