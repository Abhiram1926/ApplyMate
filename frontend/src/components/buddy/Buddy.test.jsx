import { act, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { vi } from 'vitest'
import Buddy from './Buddy'
import { TestProviders } from '../../test/testUtils'
import * as aiService from '../../services/aiService'

vi.mock('../../services/aiService')

const REPLY = {
  session: { id: 'session-1', title: 'Follow-ups' },
  user_message: { id: 'm1', role: 'user', content: 'Which applications need a follow-up?' },
  assistant_message: { id: 'm2', role: 'assistant', content: 'Acme has had no reply for 10 days.', citations: [], actions: [] },
}

function renderAt(path) {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <TestProviders>
        <Buddy />
      </TestProviders>
    </MemoryRouter>,
  )
}

beforeEach(() => {
  vi.clearAllMocks()
  window.sessionStorage.clear()
  window.sessionStorage.setItem('applymate.buddyGreeted', '1') // no greeting timers in tests
})

describe('Buddy', () => {
  it('opens a chat with suggestions for the current page and sends one', async () => {
    aiService.sendChatMessage.mockResolvedValue(REPLY)
    renderAt('/applications')

    await userEvent.click(screen.getByRole('button', { name: /open buddy/i }))
    const dialog = screen.getByRole('dialog', { name: /buddy/i })
    expect(within(dialog).getByText(/hi alice/i)).toBeInTheDocument()

    await userEvent.click(within(dialog).getByRole('button', { name: 'Which applications need a follow-up?' }))
    expect(await within(dialog).findByText('Acme has had no reply for 10 days.')).toBeInTheDocument()
    expect(aiService.sendChatMessage).toHaveBeenCalledWith(expect.objectContaining({ sessionId: null, message: 'Which applications need a follow-up?', useTools: true }))
    expect(window.sessionStorage.getItem('applymate.buddySession')).toBe('session-1')
  })

  it('keeps the typed message when sending fails', async () => {
    aiService.sendChatMessage.mockRejectedValue({ response: { status: 503, data: { error: { code: 'ai_unavailable', message: 'The AI service is busy.' } } } })
    renderAt('/dashboard')
    await userEvent.click(screen.getByRole('button', { name: /open buddy/i }))
    const input = screen.getByLabelText('Message Buddy')
    await userEvent.type(input, 'Hello{Enter}')
    expect(await screen.findByRole('alert')).toHaveTextContent('The AI service is busy.')
    expect(input).toHaveValue('Hello')
  })

  it('closes with Escape', async () => {
    renderAt('/dashboard')
    await userEvent.click(screen.getByRole('button', { name: /open buddy/i }))
    expect(screen.getByRole('dialog')).toBeInTheDocument()
    await userEvent.keyboard('{Escape}')
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })

  it('has no voice buttons when the browser cannot speak or listen', async () => {
    renderAt('/dashboard')
    await userEvent.click(screen.getByRole('button', { name: /open buddy/i }))
    expect(screen.queryByRole('button', { name: /speak to buddy/i })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /buddy.s voice/i })).not.toBeInTheDocument()
  })

  describe('with voice support', () => {
    let spoken
    let recognition
    beforeEach(() => {
      spoken = []
      window.SpeechSynthesisUtterance = function Utterance(text) { this.text = text }
      window.speechSynthesis = {
        speak: vi.fn((utterance) => { spoken.push(utterance.text); utterance.onstart?.() }),
        cancel: vi.fn(),
        getVoices: () => [],
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
      }
      window.SpeechRecognition = function FakeRecognition() {
        recognition = this
        this.start = vi.fn()
        this.stop = vi.fn(() => this.onend?.())
        this.abort = vi.fn()
      }
    })
    afterEach(() => {
      delete window.SpeechSynthesisUtterance
      delete window.speechSynthesis
      delete window.SpeechRecognition
      window.localStorage.clear()
    })

    it('reads the answer aloud, without Markdown, and can be muted', async () => {
      aiService.sendChatMessage.mockResolvedValue({ ...REPLY, assistant_message: { ...REPLY.assistant_message, content: '**Acme** needs a follow-up [S1].' } })
      renderAt('/dashboard')
      await userEvent.click(screen.getByRole('button', { name: /open buddy/i }))
      await userEvent.type(screen.getByLabelText('Message Buddy'), 'Hi{Enter}')
      await screen.findByText(/needs a follow-up/)
      expect(spoken).toEqual(['Acme needs a follow-up .'])

      await userEvent.click(screen.getByRole('button', { name: /mute buddy.s voice/i }))
      expect(window.localStorage.getItem('applymate.buddyVoice')).toBe('off')
      expect(screen.getByRole('button', { name: /turn on buddy.s voice/i })).toHaveAttribute('aria-pressed', 'false')
    })

    it('listens to the microphone and sends what was said', async () => {
      aiService.sendChatMessage.mockResolvedValue(REPLY)
      renderAt('/dashboard')
      await userEvent.click(screen.getByRole('button', { name: /open buddy/i }))
      await userEvent.click(screen.getByRole('button', { name: /speak to buddy/i }))
      expect(recognition.start).toHaveBeenCalled()
      expect(screen.getByRole('button', { name: /stop listening/i })).toHaveAttribute('aria-pressed', 'true')

      act(() => {
        recognition.onresult({ resultIndex: 0, results: [Object.assign([{ transcript: 'Which applications need a follow-up?' }], { isFinal: true })] })
        recognition.onend()
      })
      expect(await screen.findByText('Acme has had no reply for 10 days.')).toBeInTheDocument()
      expect(aiService.sendChatMessage).toHaveBeenCalledWith(expect.objectContaining({ message: 'Which applications need a follow-up?' }))
    })
  })

  it('stays out of the way on the full Career Assistant page', () => {
    renderAt('/ai/assistant')
    expect(screen.queryByRole('button', { name: /open buddy/i })).not.toBeInTheDocument()
  })
})
