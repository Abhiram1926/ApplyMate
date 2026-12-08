import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { vi } from 'vitest'
import Buddy, { timeOfDay } from './Buddy'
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
  window.sessionStorage.setItem('applymate.buddySaidHello', '1') // the spoken hello has its own test
})

describe('Buddy', () => {
  it('says good morning, afternoon or evening by the clock', () => {
    const at = (hour) => timeOfDay(new Date(2026, 11, 8, hour, 30))
    expect([at(5), at(11), at(12), at(16), at(17), at(23), at(2)]).toEqual(['morning', 'morning', 'afternoon', 'afternoon', 'evening', 'evening', 'evening'])
  })

  it('greets once after login with the time of day, then not again', () => {
    vi.useFakeTimers()
    try {
      window.sessionStorage.removeItem('applymate.buddyGreeted')
      const { unmount } = renderAt('/dashboard')
      act(() => vi.advanceTimersByTime(1600))
      expect(screen.getByRole('status')).toHaveTextContent(new RegExp(`Hi Alice, good ${timeOfDay()}!`))
      unmount()
      renderAt('/applications') // another page, same login: no second greeting
      act(() => vi.advanceTimersByTime(1600))
      expect(screen.queryByRole('status')).not.toBeInTheDocument()
    } finally {
      vi.useRealTimers()
    }
  })

  it('opens a chat with suggestions for the current page and sends one', async () => {
    aiService.sendChatMessage.mockResolvedValue(REPLY)
    renderAt('/applications')

    await userEvent.click(screen.getByRole('button', { name: /open buddy/i }))
    const dialog = screen.getByRole('dialog', { name: /buddy/i })
    expect(within(dialog).getByText(/hi alice, good (morning|afternoon|evening)!/i)).toBeInTheDocument()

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
    let voicesUsed
    let recognition
    beforeEach(() => {
      spoken = []
      voicesUsed = []
      window.SpeechSynthesisUtterance = function Utterance(text) { this.text = text }
      window.speechSynthesis = {
        speak: vi.fn((utterance) => { spoken.push(utterance.text); voicesUsed.push({ voice: utterance.voice?.name, rate: utterance.rate }); utterance.onstart?.() }),
        cancel: vi.fn(),
        getVoices: () => [
          { name: 'Microsoft Ravi - English (India)', lang: 'en-IN' },
          { name: 'Microsoft Zira - English (United States)', lang: 'en-US' },
          { name: 'Google UK English Female', lang: 'en-GB' },
        ],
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

    it('says hello out loud the first time Buddy is opened after login, and only then', async () => {
      window.sessionStorage.removeItem('applymate.buddySaidHello')
      renderAt('/dashboard')
      await userEvent.click(screen.getByRole('button', { name: /open buddy/i }))
      expect(spoken).toEqual([expect.stringMatching(/^Hi Alice, good (morning|afternoon|evening)! I'm Buddy\./)])

      await userEvent.keyboard('{Escape}')
      await userEvent.click(screen.getByRole('button', { name: /open buddy/i }))
      expect(spoken).toHaveLength(1) // not again until the next login
    })

    it('stays quiet on first open when the voice is muted', async () => {
      window.sessionStorage.removeItem('applymate.buddySaidHello')
      window.localStorage.setItem('applymate.buddyVoice', 'off')
      renderAt('/dashboard')
      await userEvent.click(screen.getByRole('button', { name: /open buddy/i }))
      expect(spoken).toEqual([])
    })

    it('reads the answer aloud, without Markdown, and can be muted', async () => {
      aiService.sendChatMessage.mockResolvedValue({ ...REPLY, assistant_message: { ...REPLY.assistant_message, content: '**Acme** needs a follow-up [S1].' } })
      renderAt('/dashboard')
      await userEvent.click(screen.getByRole('button', { name: /open buddy/i }))
      await userEvent.type(screen.getByLabelText('Message Buddy'), 'Hi{Enter}')
      await screen.findByText(/needs a follow-up/)
      expect(spoken).toEqual(['Acme needs a follow-up .'])

      expect(voicesUsed[0].voice).not.toMatch(/Ravi/) // a female voice by default

      await userEvent.click(screen.getByRole('button', { name: 'Voice settings' }))
      const readAloud = screen.getByRole('switch', { name: /read answers aloud/i })
      await userEvent.click(readAloud)
      expect(window.localStorage.getItem('applymate.buddyVoice')).toBe('off')
      expect(readAloud).toHaveAttribute('aria-checked', 'false')
    })

    it('lets you pick another voice and speed, plays a sample, and remembers them', async () => {
      renderAt('/dashboard')
      await userEvent.click(screen.getByRole('button', { name: /open buddy/i }))
      await userEvent.click(screen.getByRole('button', { name: 'Voice settings' }))

      await userEvent.click(screen.getByRole('combobox', { name: 'Voice' }))
      await userEvent.click(screen.getByRole('option', { name: /Female · English \(United Kingdom\)|UK English Female/ }))
      await userEvent.click(screen.getByRole('button', { name: 'Slow' }))
      await waitFor(() => expect(voicesUsed.at(-1)).toEqual({ voice: 'Google UK English Female', rate: 0.8 }))
      expect(spoken.at(-1)).toMatch(/I'm Buddy/)
      expect(JSON.parse(window.localStorage.getItem('applymate.buddyVoiceSettings'))).toEqual({ voiceName: 'Google UK English Female', rate: 0.8 })
      expect(screen.getByRole('button', { name: 'Slow' })).toHaveAttribute('aria-pressed', 'true')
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

  describe('moving Buddy', () => {
    // jsdom has no PointerEvent: a MouseEvent with a pointerId is enough for our handlers.
    beforeAll(() => {
      if (!window.PointerEvent) {
        window.PointerEvent = class PointerEvent extends MouseEvent {
          constructor(type, init = {}) {
            super(type, init)
            this.pointerId = init.pointerId ?? 1
            this.pointerType = init.pointerType ?? 'mouse'
          }
        }
      }
    })
    afterEach(() => window.localStorage.clear())

    function dragBy(button, dx, dy) {
      fireEvent.pointerDown(button, { clientX: 100, clientY: 100, button: 0, pointerId: 1, pointerType: 'mouse' })
      fireEvent.pointerMove(button, { clientX: 100 + dx / 2, clientY: 100 + dy / 2, pointerId: 1 })
      fireEvent.pointerMove(button, { clientX: 100 + dx, clientY: 100 + dy, pointerId: 1 })
      fireEvent.pointerUp(button, { clientX: 100 + dx, clientY: 100 + dy, pointerId: 1 })
      fireEvent.click(button) // browsers send a click after the release
    }

    it('drags anywhere, remembers the spot, and the release does not open the chat', () => {
      renderAt('/dashboard')
      const buddy = screen.getByRole('button', { name: /open buddy/i })
      dragBy(buddy, 200, 150) // jsdom places Buddy at 0,0, so it lands at 200,150

      expect(buddy.style.left).toBe('200px')
      expect(buddy.style.top).toBe('150px')
      expect(JSON.parse(window.localStorage.getItem('applymate.buddyPosition'))).toEqual({ x: 200, y: 150 })
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    })

    it('a small wobble is still a click that opens the chat, next to where Buddy is', async () => {
      window.localStorage.setItem('applymate.buddyPosition', JSON.stringify({ x: 40, y: 40 }))
      renderAt('/dashboard')
      const buddy = screen.getByRole('button', { name: /open buddy/i })
      expect(buddy.style.left).toBe('40px') // restored from last time
      dragBy(buddy, 2, 1)

      const dialog = screen.getByRole('dialog')
      expect(dialog.style.top).not.toBe('') // Buddy is near the top, so the chat opens below it
      await userEvent.click(within(dialog).getByRole('button', { name: 'Move Buddy back to the corner' }))
      expect(buddy.style.left).toBe('')
      expect(window.localStorage.getItem('applymate.buddyPosition')).toBeNull()
    })

    it('moves with Alt + arrow keys and goes home with Alt + Home', () => {
      renderAt('/dashboard')
      const buddy = screen.getByRole('button', { name: /open buddy/i })
      fireEvent.keyDown(buddy, { key: 'ArrowRight', altKey: true })
      fireEvent.keyDown(buddy, { key: 'ArrowDown', altKey: true })
      expect(buddy.style.left).toBe('24px')
      expect(buddy.style.top).toBe('32px') // kept 8px from the screen edge, then one 24px step down
      fireEvent.keyDown(buddy, { key: 'Home', altKey: true })
      expect(buddy.style.left).toBe('')
    })
  })

  it('shows past conversations and continues one', async () => {
    aiService.listChatSessions.mockResolvedValue([
      { id: 's2', title: 'STAR answer practice', created_at: '2026-12-06T09:00:00Z', updated_at: '2026-12-06T09:30:00Z' },
      { id: 's1', title: 'Resume tips for React roles', created_at: '2026-12-01T09:00:00Z', updated_at: '2026-12-01T09:30:00Z' },
    ])
    aiService.getChatSession.mockResolvedValue({ id: 's1', title: 'Resume tips for React roles', messages: [
      { id: 'm1', role: 'user', content: 'How do I tailor my resume?' },
      { id: 'm2', role: 'assistant', content: 'Lead with the React work you did.', citations: [], actions: [] },
    ] })
    aiService.sendChatMessage.mockResolvedValue(REPLY)
    renderAt('/dashboard')
    await userEvent.click(screen.getByRole('button', { name: /open buddy/i }))

    await userEvent.click(screen.getByRole('button', { name: 'Past conversations' }))
    const list = await screen.findByRole('list', { name: 'Past conversations' })
    expect(within(list).getAllByRole('button').map((button) => button.textContent)).toEqual([
      expect.stringContaining('STAR answer practice'),
      expect.stringContaining('Resume tips for React roles'),
    ])

    await userEvent.click(within(list).getByRole('button', { name: /Resume tips for React roles/ }))
    expect(await screen.findByText('Lead with the React work you did.')).toBeInTheDocument()
    expect(window.sessionStorage.getItem('applymate.buddySession')).toBe('s1')

    // A new message continues THAT conversation.
    await userEvent.type(screen.getByLabelText('Message Buddy'), 'And for backend roles?{Enter}')
    expect(aiService.sendChatMessage).toHaveBeenCalledWith(expect.objectContaining({ sessionId: 's1' }))
  })

  it('stays out of the way on the full Career Assistant page', () => {
    renderAt('/ai/assistant')
    expect(screen.queryByRole('button', { name: /open buddy/i })).not.toBeInTheDocument()
  })
})
