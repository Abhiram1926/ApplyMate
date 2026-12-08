import { useCallback, useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { Link, useLocation } from 'react-router-dom'
import { ChevronRight, Hand, History, Maximize2, MessageSquarePlus, Mic, Send, Undo2, Volume2, VolumeX, X } from 'lucide-react'
import BuddyCharacter from './BuddyCharacter'
import FormattedText from '../ai/FormattedText'
import AgentActions, { isProposal } from '../ai/AgentActions'
import BuddyMessageFooter from './BuddyMessageFooter'
import useBuddyPosition, { placeNear } from './useBuddyPosition'
import BuddyVoiceSettings from './BuddyVoiceSettings'
import Button from '../common/Button'
import Alert from '../common/Alert'
import { useAuth } from '../../hooks/useAuth'
import { useSpeechRecognition, useSpeechSynthesis } from '../../hooks/useVoice'
import { getChatSession, listChatSessions, sendChatMessage } from '../../services/aiService'
import { getErrorMessage } from '../../utils/apiError'
import { cn } from '../../utils/cn'

/*
  Buddy: an animated helper that floats in the corner of every page.
  Clicking it opens a small chat that uses the same AI as the Career Assistant
  (POST /ai/chat with the user's applications, documents and agent tools), so anything
  Buddy proposes still needs the user's confirmation.

  Buddy's moods: waves hello, follows the mouse with its eyes, thinks while the AI answers,
  smiles when it's done and dozes off after a minute without activity.

  Voice (hooks/useVoice): Buddy reads its answers aloud (mouth moves while it talks; the
  speaker button in the header mutes it) and listens when you press the microphone, then sends
  what you said. Both use the browser's built-in speech features and hide when unsupported.
*/

const SESSION_KEY = 'applymate.buddySession'
const VOICE_KEY = 'applymate.buddyVoice'
const GREETED_KEY = 'applymate.buddyGreeted'
const SAID_HELLO_KEY = 'applymate.buddySaidHello'
const SLEEP_AFTER_MS = 60_000

// "good morning" before noon, "good afternoon" until 5 pm, "good evening" after that (the user's own clock).
export function timeOfDay(date = new Date()) {
  const hour = date.getHours()
  if (hour >= 5 && hour < 12) return 'morning'
  if (hour >= 12 && hour < 17) return 'afternoon'
  return 'evening'
}

const SUGGESTIONS = [
  { match: '/dashboard', items: ['What should I focus on this week?', 'Summarize my job search so far.'] },
  { match: '/applications', items: ['Which applications need a follow-up?', 'Remind me tomorrow at 10am to follow up on my latest application.'] },
  { match: '/companies', items: ['Which companies have I applied to most?', 'How should I research a company before an interview?'] },
  { match: '/resumes', items: ['How can I make my resume stronger?', 'Which resume should I use for a backend role?'] },
  { match: '/calendar', items: ["What's coming up this week?", 'Schedule a follow-up reminder for Friday at 9am.'] },
  { match: '/ai/analyzer', items: ['How do I improve my keyword coverage honestly?', 'What do recruiters look for in a resume?'] },
  { match: '/ai/interview-prep', items: ['Help me answer with the STAR method.', 'How do I explain a project I built?'] },
  { match: '/analytics', items: ['How can I improve my response rate?', 'Is my interview rate good?'] },
]
const DEFAULT_SUGGESTIONS = ['What can you help me with?', 'Which skills should I learn next?']

const read = (key) => {
  try {
    return window.sessionStorage.getItem(key)
  } catch {
    return null
  }
}
const write = (key, value) => {
  try {
    if (value == null) window.sessionStorage.removeItem(key)
    else window.sessionStorage.setItem(key, value)
  } catch {
    /* storage blocked: Buddy just forgets between reloads */
  }
}
function readVoicePreference() {
  try {
    return window.localStorage.getItem(VOICE_KEY) !== 'off'
  } catch {
    return true
  }
}

const prefersReducedMotion = () => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false

export default function Buddy() {
  const { user } = useAuth()
  const { pathname } = useLocation()
  const [open, setOpen] = useState(false)
  const [greeting, setGreeting] = useState(false)
  const [mood, setMood] = useState('idle')
  const [look, setLook] = useState({ x: 0, y: 0 })
  const [hop, setHop] = useState(false)
  const [sessionId, setSessionId] = useState(() => read(SESSION_KEY))
  const [messages, setMessages] = useState([])
  const [loadedSession, setLoadedSession] = useState(false)
  const [view, setView] = useState('chat') // 'chat' | 'history' | 'voice'
  const [pastChats, setPastChats] = useState({ loading: false, items: null, error: '' })
  const [draft, setDraft] = useState('')
  const [sending, setSending] = useState(false)
  const [error, setError] = useState('')
  const buddyRef = useRef(null)
  const launcherRef = useRef(null)
  const drag = useBuddyPosition(launcherRef) // Buddy can be dragged anywhere on the screen
  const inputRef = useRef(null)
  const endRef = useRef(null)
  const panelRef = useRef(null)
  const lastActivity = useRef(Date.now())
  const moodTimer = useRef(null)
  const [voiceOn, setVoiceOn] = useState(readVoicePreference)
  const [speakingId, setSpeakingId] = useState(null) // which answer is being read aloud
  const tts = useSpeechSynthesis()
  const stt = useSpeechRecognition({ onFinal: (text) => send(text) })
  const shownMood = drag.dragging ? 'happy' : stt.listening ? 'listening' : tts.speaking ? 'talking' : mood

  const firstName = user?.full_name?.split(' ')[0] ?? 'there'
  const suggestions = SUGGESTIONS.find((entry) => pathname.startsWith(entry.match))?.items ?? DEFAULT_SUGGESTIONS
  // The full Career Assistant page already is a chat: no second one on top of it.
  const hidden = pathname.startsWith('/ai/assistant')

  // A short mood (wave, smile) that returns to idle by itself.
  const flashMood = useCallback((next, ms) => {
    clearTimeout(moodTimer.current)
    setMood(next)
    moodTimer.current = setTimeout(() => setMood('idle'), ms)
  }, [])

  // Say hello once after each login (logging out resets it).
  useEffect(() => {
    if (hidden || read(GREETED_KEY)) return undefined
    const show = setTimeout(() => {
      write(GREETED_KEY, '1')
      setGreeting(true)
      flashMood('waving', 1900)
    }, 1500)
    const hide = setTimeout(() => setGreeting(false), 9500)
    return () => {
      clearTimeout(show)
      clearTimeout(hide)
    }
  }, [hidden, flashMood])

  // Eyes follow the mouse; any activity wakes Buddy up.
  useEffect(() => {
    if (hidden) return undefined
    let frame = 0
    function onMove(event) {
      lastActivity.current = Date.now()
      setMood((current) => (current === 'sleeping' ? 'idle' : current))
      if (frame || prefersReducedMotion()) return
      frame = requestAnimationFrame(() => {
        frame = 0
        const rect = buddyRef.current?.getBoundingClientRect()
        if (!rect) return
        const dx = event.clientX - (rect.left + rect.width / 2)
        const dy = event.clientY - (rect.top + rect.height / 2)
        const distance = Math.max(Math.hypot(dx, dy), 1)
        const strength = Math.min(distance / 300, 1)
        setLook({ x: (dx / distance) * strength, y: (dy / distance) * strength })
      })
    }
    function onActivity() {
      lastActivity.current = Date.now()
      setMood((current) => (current === 'sleeping' ? 'idle' : current))
    }
    window.addEventListener('pointermove', onMove)
    window.addEventListener('keydown', onActivity)
    return () => {
      window.removeEventListener('pointermove', onMove)
      window.removeEventListener('keydown', onActivity)
      cancelAnimationFrame(frame)
    }
  }, [hidden])

  // Doze off after a minute of no activity; hop now and then while idle and closed.
  useEffect(() => {
    if (hidden) return undefined
    const interval = setInterval(() => {
      if (open || sending) return
      if (Date.now() - lastActivity.current > SLEEP_AFTER_MS) {
        setMood((current) => (current === 'idle' ? 'sleeping' : current))
      } else if (!prefersReducedMotion() && Math.random() < 0.35) {
        setHop(true)
      }
    }, 9000)
    return () => clearInterval(interval)
  }, [hidden, open, sending])

  useEffect(() => () => clearTimeout(moodTimer.current), [])

  // Reopen the conversation from earlier in this session.
  useEffect(() => {
    if (!open || loadedSession) return
    setLoadedSession(true)
    if (!sessionId) return
    getChatSession(sessionId)
      .then((session) => setMessages(session.messages ?? []))
      .catch(() => {
        setSessionId(null)
        write(SESSION_KEY, null)
      })
  }, [open, loadedSession, sessionId])

  useEffect(() => {
    if (!open) return undefined
    const launcher = launcherRef.current
    requestAnimationFrame(() => inputRef.current?.focus())
    function onKeyDown(event) {
      if (event.key === 'Escape') setOpen(false)
    }
    document.addEventListener('keydown', onKeyDown)
    return () => {
      document.removeEventListener('keydown', onKeyDown)
      launcher?.focus()
    }
  }, [open])

  /*
    Scrolling inside Buddy must not scroll the page behind it.
    - Mouse wheel / trackpad: if nothing inside the panel can scroll further in that direction,
      the wheel event is cancelled instead of passing to the page (needs a non-passive listener).
    - Phones: the panel covers most of the screen, so the page is locked while it is open.
  */
  useEffect(() => {
    const panel = panelRef.current
    if (!open || !panel) return undefined
    function canScroll(element, deltaY) {
      for (let node = element; node && node !== panel.parentNode; node = node.parentElement) {
        const style = window.getComputedStyle(node)
        if (!/(auto|scroll)/.test(style.overflowY) || node.scrollHeight <= node.clientHeight) continue
        if (deltaY < 0 && node.scrollTop > 0) return true
        if (deltaY > 0 && Math.ceil(node.scrollTop + node.clientHeight) < node.scrollHeight) return true
      }
      return false
    }
    function onWheel(event) {
      if (!canScroll(event.target, event.deltaY)) event.preventDefault()
    }
    panel.addEventListener('wheel', onWheel, { passive: false })

    const smallScreen = window.matchMedia?.('(max-width: 639px)').matches
    const previousOverflow = document.documentElement.style.overflow
    if (smallScreen) document.documentElement.style.overflow = 'hidden'
    return () => {
      panel.removeEventListener('wheel', onWheel)
      if (smallScreen) document.documentElement.style.overflow = previousOverflow
    }
  }, [open])

  // Closing Buddy (or leaving the page) silences it and stops listening.
  const { stop: stopSpeaking } = tts
  const { stop: stopListening } = stt
  useEffect(() => {
    if (open) return
    stopSpeaking()
    stopListening()
  }, [open, stopSpeaking, stopListening])

  useEffect(() => {
    endRef.current?.scrollIntoView?.({ behavior: 'smooth', block: 'end' })
  }, [messages, sending, open])

  if (hidden || !user) return null

  function toggle() {
    if (drag.consumeDrag()) return // that "click" was the end of a drag
    setGreeting(false)
    lastActivity.current = Date.now()
    if (!open) {
      flashMood('happy', 1200)
      // The first time Buddy is opened after logging in, he says hello out loud (if his voice is on).
      // It must start here, inside the click: browsers block speech a page starts by itself.
      if (voiceOn && tts.supported && !read(SAID_HELLO_KEY)) {
        write(SAID_HELLO_KEY, '1')
        tts.speak(`Hi ${firstName}, good ${timeOfDay()}! I'm Buddy. How can I help you today?`)
      }
    }
    setOpen(!open)
  }

  function speakMessage(message) {
    setSpeakingId(message.id)
    tts.speak(message.content)
  }

  function toggleVoice() {
    setVoiceOn((value) => {
      try {
        window.localStorage.setItem(VOICE_KEY, value ? 'off' : 'on')
      } catch {
        /* not remembered: fine */
      }
      if (value) tts.stop()
      return !value
    })
  }

  // Past conversations (shared with the Career Assistant page), newest first.
  async function showHistory() {
    if (view === 'history') return setView('chat')
    setView('history')
    setPastChats((current) => ({ ...current, loading: true, error: '' }))
    try {
      setPastChats({ loading: false, items: await listChatSessions(), error: '' })
    } catch (err) {
      setPastChats({ loading: false, items: null, error: getErrorMessage(err) })
    }
  }

  async function openPastChat(id) {
    tts.stop()
    try {
      const session = await getChatSession(id)
      setSessionId(id)
      write(SESSION_KEY, id)
      setMessages(session.messages ?? [])
      setError('')
      setView('chat')
    } catch (err) {
      setPastChats((current) => ({ ...current, error: getErrorMessage(err) }))
    }
  }

  function newChat() {
    setView('chat')
    tts.stop()
    setSessionId(null)
    write(SESSION_KEY, null)
    setMessages([])
    setError('')
    inputRef.current?.focus()
  }

  async function send(text) {
    const message = text.trim()
    if (!message || sending) return
    setError('')
    setSending(true)
    tts.stop()
    clearTimeout(moodTimer.current)
    setMood('thinking')
    const pending = { id: `pending-${Date.now()}`, role: 'user', content: message, pending: true }
    setMessages((current) => [...current, pending])
    setDraft('')
    try {
      const response = await sendChatMessage({ sessionId, message, includeContext: true, useDocuments: true, useTools: true })
      setSessionId(response.session.id)
      write(SESSION_KEY, response.session.id)
      setMessages((current) => [...current.filter((item) => item.id !== pending.id), response.user_message, response.assistant_message])
      flashMood('happy', 2200)
      if (voiceOn) speakMessage(response.assistant_message)
    } catch (err) {
      setMessages((current) => current.filter((item) => item.id !== pending.id))
      setDraft(message)
      setError(getErrorMessage(err))
      setMood('idle')
    } finally {
      setSending(false)
    }
  }

  function updateAction(updated) {
    setMessages((current) =>
      current.map((message) =>
        message.actions?.some((action) => action.id === updated.id)
          ? { ...message, actions: message.actions.map((action) => (action.id === updated.id ? updated : action)) }
          : message,
      ),
    )
  }

  return createPortal(
    <>
      {open && (
        <section
          ref={panelRef}
          role="dialog"
          aria-label="Buddy, your job search assistant"
          style={drag.position ? placeNear(drag.position, drag.size(), { width: 400, height: 576 }) : undefined}
          className={cn(
            'fixed z-40 flex animate-pop flex-col overflow-hidden rounded-3xl border border-line bg-surface shadow-overlay',
            !drag.position && 'inset-x-2 bottom-24 h-[min(36rem,calc(100dvh-8rem))] sm:inset-x-auto sm:right-6 sm:w-[25rem]',
          )}
        >
          <header className="selection-on-dark relative flex items-center gap-3 overflow-hidden bg-sidebar px-4 py-3 text-white">
            <div aria-hidden="true" className="absolute -right-10 -top-16 size-40 animate-drift rounded-full bg-primary-600/40 blur-2xl" />
            <BuddyCharacter mood={shownMood} look={look} className="relative size-11 shrink-0" />
            <div className="relative min-w-0 flex-1">
              <p className="font-display text-base font-bold leading-tight">Buddy</p>
              <p className="flex min-w-0 items-center gap-1.5 text-xs text-white/60">
                <span className={cn('size-1.5 rounded-full', sending ? 'animate-pulse bg-amber-300' : 'bg-emerald-400')} aria-hidden="true" />
                <span className="truncate">{stt.listening ? 'Listening…' : sending ? 'Thinking…' : tts.speaking ? 'Speaking…' : 'Your job search buddy'}</span>
              </p>
            </div>
            <div className="relative flex items-center gap-0.5">
              {tts.supported && (
                <button
                  type="button"
                  onClick={() => setView((current) => (current === 'voice' ? 'chat' : 'voice'))}
                  aria-pressed={view === 'voice'}
                  aria-label="Voice settings"
                  title={voiceOn ? 'Voice settings (voice on)' : 'Voice settings (muted)'}
                  className={cn('focus-ring grid size-8 place-items-center rounded-lg transition-colors hover:bg-white/10 hover:text-white', view === 'voice' ? 'bg-white/15 text-white' : voiceOn ? 'text-white/80' : 'text-white/45')}
                >
                  {voiceOn ? <Volume2 aria-hidden="true" /> : <VolumeX aria-hidden="true" />}
                </button>
              )}
              {drag.position && (
                <button type="button" onClick={drag.reset} aria-label="Move Buddy back to the corner" title="Move Buddy back to the corner" className="focus-ring grid size-8 place-items-center rounded-lg text-white/60 transition-colors hover:bg-white/10 hover:text-white">
                  <Undo2 aria-hidden="true" />
                </button>
              )}
              <button
                type="button"
                onClick={showHistory}
                aria-pressed={view === 'history'}
                aria-label="Past conversations"
                title="Past conversations"
                className={cn('focus-ring grid size-8 place-items-center rounded-lg transition-colors hover:bg-white/10 hover:text-white', view === 'history' ? 'bg-white/15 text-white' : 'text-white/60')}
              >
                <History aria-hidden="true" />
              </button>
              <button type="button" onClick={newChat} aria-label="New conversation" title="New conversation" className="focus-ring grid size-8 place-items-center rounded-lg text-white/60 transition-colors hover:bg-white/10 hover:text-white">
                <MessageSquarePlus className="size-4" aria-hidden="true" />
              </button>
              <Link to="/ai/assistant" onClick={() => setOpen(false)} aria-label="Open the full Career Assistant" title="Open the full Career Assistant" className="focus-ring grid size-8 place-items-center rounded-lg text-white/60 transition-colors hover:bg-white/10 hover:text-white">
                <Maximize2 className="size-4" aria-hidden="true" />
              </Link>
              <button type="button" onClick={() => setOpen(false)} aria-label="Close Buddy" className="focus-ring grid size-8 place-items-center rounded-lg text-white/60 transition-colors hover:bg-white/10 hover:text-white">
                <X className="size-4" aria-hidden="true" />
              </button>
            </div>
          </header>

          {view === 'voice' ? (
            <BuddyVoiceSettings tts={tts} voiceOn={voiceOn} onToggleVoice={toggleVoice} firstName={firstName} />
          ) : view === 'history' ? (
            <PastConversations state={pastChats} activeId={sessionId} onOpen={openPastChat} onNew={newChat} />
          ) : (
          <>
          <div className="flex-1 space-y-4 overflow-y-auto overflow-x-hidden overscroll-contain bg-canvas/60 p-4" aria-live="polite">
            {messages.length === 0 && !sending ? (
              <div className="stagger flex flex-col items-center pt-2 text-center">
                <BuddyCharacter mood={shownMood === 'idle' ? 'happy' : shownMood} look={look} className="size-24" />
                <h2 className="mt-2 font-display text-lg font-bold text-ink">Hi {firstName}, good {timeOfDay()}!</h2>
                <p className="text-sm font-medium text-primary-700">I&apos;m Buddy, your job-search helper.</p>
                <p className="mt-1 max-w-xs text-sm text-muted">
                  Ask me about your applications, resume, interviews or next steps. {stt.supported ? 'Type or tap the microphone and talk to me. ' : ''}If I suggest a change, you confirm it first.
                </p>
                <div className="mt-4 flex w-full flex-col gap-2">
                  {suggestions.map((text) => (
                    <button
                      key={text}
                      type="button"
                      onClick={() => send(text)}
                      className="focus-ring rounded-xl border border-line bg-surface px-3.5 py-2.5 text-left text-sm text-ink transition-all hover:-translate-y-0.5 hover:border-primary-200 hover:bg-primary-50/50 hover:shadow-card"
                    >
                      {text}
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              messages.map((message) => {
                const proposals = (message.actions ?? []).filter(isProposal)
                return message.role === 'user' ? (
                  <div key={message.id} className="flex animate-rise justify-end">
                    <p className={cn('max-w-[85%] whitespace-pre-wrap break-words rounded-2xl rounded-br-md bg-primary-600 px-3.5 py-2.5 text-sm leading-relaxed text-white shadow-sm shadow-primary-600/20', message.pending && 'opacity-70')}>
                      <span className="sr-only">You said: </span>
                      {message.content}
                    </p>
                  </div>
                ) : (
                  <div key={message.id} className="flex animate-rise items-start gap-2">
                    <span className="mt-0.5 grid size-7 shrink-0 place-items-center rounded-full bg-sidebar ring-2 ring-primary-100" aria-hidden="true">
                      <BuddyCharacter mood={speakingId === message.id && tts.speaking ? 'talking' : 'idle'} className="size-6" />
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="w-fit max-w-full break-words rounded-2xl rounded-tl-md border border-line bg-surface px-3.5 py-2.5 text-sm leading-relaxed text-ink shadow-card">
                        <span className="sr-only">Buddy said: </span>
                        <FormattedText text={message.content} />
                        {proposals.length > 0 && <AgentActions actions={proposals} onChange={updateAction} />}
                      </div>
                      <BuddyMessageFooter
                        message={message}
                        canSpeak={tts.supported}
                        speaking={tts.speaking && speakingId === message.id}
                        onSpeak={() => speakMessage(message)}
                        onStop={tts.stop}
                      />
                    </div>
                  </div>
                )
              })
            )}
            {sending && (
              <div className="flex animate-rise items-center gap-2" role="status">
                <span className="sr-only">Buddy is thinking…</span>
                <div className="flex items-center gap-1 rounded-2xl rounded-bl-md border border-line bg-surface px-3.5 py-3 shadow-card">
                  {[0, 150, 300].map((delay) => <span key={delay} className="size-1.5 animate-bounce rounded-full bg-primary-400" style={{ animationDelay: `${delay}ms` }} aria-hidden="true" />)}
                </div>
              </div>
            )}
            <div ref={endRef} />
          </div>

          <form onSubmit={(event) => { event.preventDefault(); send(draft) }} className="space-y-2 border-t border-line bg-surface p-3">
            {error && <Alert>{error}</Alert>}
            {stt.error && <p className="px-1 text-xs text-amber-800" role="status">{stt.error}</p>}
            <div className="flex items-end gap-2 rounded-2xl border border-line bg-surface p-1.5 transition-colors focus-within:border-primary-300 focus-within:ring-3 focus-within:ring-primary-600/10">
              <label htmlFor="buddy-input" className="sr-only">Message Buddy</label>
              <textarea
                id="buddy-input"
                ref={inputRef}
                rows={1}
                value={stt.listening ? stt.transcript : draft}
                readOnly={stt.listening}
                maxLength={4000}
                onChange={(event) => setDraft(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === 'Enter' && !event.shiftKey) {
                    event.preventDefault()
                    send(draft)
                  }
                }}
                placeholder={stt.listening ? 'Listening… speak now' : 'Ask Buddy anything…'}
                className="block max-h-28 min-h-9 w-full resize-none overscroll-contain bg-transparent px-2 py-2 text-sm outline-none placeholder:text-slate-400 focus:shadow-none"
              />
              {stt.supported && (
                <button
                  type="button"
                  onClick={() => (stt.listening ? stt.stop() : (tts.stop(), stt.start()))}
                  disabled={sending}
                  aria-pressed={stt.listening}
                  aria-label={stt.listening ? 'Stop listening' : 'Speak to Buddy'}
                  title={stt.listening ? 'Stop listening' : 'Speak to Buddy (your browser turns speech into text)'}
                  className={cn(
                    'focus-ring relative grid size-9 shrink-0 place-items-center rounded-xl transition-colors disabled:opacity-50',
                    stt.listening ? 'bg-red-500 text-white' : 'text-muted hover:bg-primary-50 hover:text-primary-700',
                  )}
                >
                  {stt.listening && <span className="absolute inset-0 animate-ping rounded-xl bg-red-400/50" aria-hidden="true" />}
                  <Mic className="relative" aria-hidden="true" />
                </button>
              )}
              <Button type="submit" size="icon" aria-label="Send message" loading={sending} disabled={!draft.trim()} className="size-9 rounded-xl">
                {!sending && <Send className="size-4" aria-hidden="true" />}
              </Button>
            </div>
          </form>
          </>
          )}
        </section>
      )}

      {/* greeting bubble */}
      {greeting && !open && !drag.dragging && (
        <div
          role="status"
          style={drag.position ? placeNear(drag.position, drag.size(), { width: 240, gap: 8 }) : undefined}
          className={cn('fixed z-40 max-w-[15rem] animate-pop rounded-2xl border border-line bg-surface px-4 py-3 text-sm text-ink shadow-overlay', !drag.position && 'bottom-[6.5rem] right-5 rounded-br-md sm:right-7')}
        >
          <button type="button" onClick={() => setGreeting(false)} aria-label="Dismiss" className="focus-ring absolute -right-2 -top-2 grid size-6 place-items-center rounded-full border border-line bg-surface text-muted shadow-card hover:text-ink">
            <X className="size-3" aria-hidden="true" />
          </button>
          <p className="flex items-center gap-1.5 font-semibold">Hi {firstName}, good {timeOfDay()}! <Hand className="buddy-wave-hand text-amber-500" aria-hidden="true" /></p>
          <p className="mt-0.5 text-muted">I&apos;m Buddy. Ask me anything about your job search.</p>
          <p className="mt-1.5 text-xs text-muted/80">Tip: drag me anywhere on the screen.</p>
        </div>
      )}

      {/* the launcher: Buddy himself */}
      <button
        ref={launcherRef}
        type="button"
        onClick={toggle}
        {...drag.handlers}
        style={drag.style}
        onMouseEnter={() => mood === 'idle' && !drag.dragging && flashMood('waving', 1900)}
        aria-label={open ? 'Close Buddy' : 'Open Buddy, your job search assistant'}
        aria-description="Drag to move Buddy anywhere. With the keyboard: Alt plus arrow keys, Alt plus Home to reset."
        aria-expanded={open}
        title="Click to chat · drag to move"
        className={cn(
          'focus-ring group fixed z-40 touch-none select-none rounded-full',
          drag.dragging ? 'cursor-grabbing' : 'cursor-grab',
          !drag.position && 'bottom-3 right-3 sm:bottom-5 sm:right-5',
        )}
      >
        <span ref={buddyRef} className={cn('block size-[4.5rem] transition-transform duration-200 sm:size-20', drag.dragging ? 'rotate-[-8deg] scale-110' : 'group-hover:scale-110 group-active:scale-95', hop && !drag.dragging && 'buddy-hop')} onAnimationEnd={(event) => event.target === event.currentTarget && setHop(false)}>
          <BuddyCharacter mood={shownMood} look={look} className="size-full drop-shadow-[0_10px_18px_rgb(81_69_205/0.35)]" />
        </span>
        {open && (
          <span className="absolute right-1 top-1 grid size-6 place-items-center rounded-full bg-ink text-white shadow-raised" aria-hidden="true">
            <X className="size-3.5" />
          </span>
        )}
      </button>
    </>,
    document.body,
  )
}

function relativeTime(value) {
  const date = new Date(value)
  const days = Math.floor((Date.now() - date.getTime()) / 86_400_000)
  if (days < 1 && new Date().toDateString() === date.toDateString()) return `Today, ${date.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}`
  if (days < 2) return 'Yesterday'
  if (days < 7) return date.toLocaleDateString([], { weekday: 'long' })
  return date.toLocaleDateString([], { day: 'numeric', month: 'short', year: date.getFullYear() === new Date().getFullYear() ? undefined : 'numeric' })
}

// The history view inside Buddy: past conversations, newest first. Clicking one continues it.
function PastConversations({ state, activeId, onOpen, onNew }) {
  return (
    <div className="flex min-h-0 flex-1 flex-col bg-canvas/60">
      <div className="flex items-center justify-between gap-2 border-b border-line bg-surface px-4 py-3">
        <p className="text-sm font-semibold text-ink">Past conversations</p>
        <button type="button" onClick={onNew} className="focus-ring inline-flex items-center gap-1.5 rounded-lg px-2 py-1 text-xs font-medium text-primary-700 hover:bg-primary-50">
          <MessageSquarePlus aria-hidden="true" /> New
        </button>
      </div>
      <div className="flex-1 overflow-y-auto overscroll-contain p-2">
        {state.error && <Alert className="m-2">{state.error}</Alert>}
        {state.loading && !state.items ? (
          <div className="space-y-2 p-2" aria-label="Loading conversations">
            {[0, 1, 2, 3].map((index) => <div key={index} className="skeleton h-12 w-full" />)}
          </div>
        ) : state.items?.length === 0 ? (
          <p className="px-4 py-10 text-center text-sm text-muted">No conversations yet. Ask me something and it will show up here.</p>
        ) : (
          <ul className="space-y-1" aria-label="Past conversations">
            {(state.items ?? []).map((session) => (
              <li key={session.id}>
                <button
                  type="button"
                  onClick={() => onOpen(session.id)}
                  aria-current={session.id === activeId ? 'true' : undefined}
                  className={cn(
                    'focus-ring group flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left transition-colors hover:bg-surface hover:shadow-card',
                    session.id === activeId && 'bg-surface shadow-card ring-1 ring-primary-200',
                  )}
                >
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-medium text-ink">{session.title}</span>
                    <span className="block text-xs text-muted">{relativeTime(session.updated_at ?? session.created_at)}</span>
                  </span>
                  <ChevronRight className="text-slate-300 transition-transform group-hover:translate-x-0.5 group-hover:text-primary-500" aria-hidden="true" />
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  )
}
