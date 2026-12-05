import { useEffect, useRef, useState } from 'react'
import { BellRing, Bot, BookOpenCheck, Compass, FileSearch, GraduationCap, ListChecks, MessageSquarePlus, Send, Trash2, UserRound, Wrench } from 'lucide-react'
import PageHeader from '../components/common/PageHeader'
import { Card } from '../components/common/Card'
import Button from '../components/common/Button'
import Alert from '../components/common/Alert'
import ConfirmDialog from '../components/common/ConfirmDialog'
import AIStatusBanner from '../components/ai/AIStatusBanner'
import FormattedText from '../components/ai/FormattedText'
import Citations from '../components/ai/Citations'
import AgentActions from '../components/ai/AgentActions'
import { useApiQuery } from '../hooks/useApiQuery'
import { useToast } from '../hooks/useToast'
import { deleteChatSession, getChatSession, listChatSessions, sendChatMessage } from '../services/aiService'
import { getErrorMessage } from '../utils/apiError'
import { cn } from '../utils/cn'

const SUGGESTIONS = [
  { icon: BellRing, text: 'Remind me tomorrow at 10am to follow up on my latest application.' },
  { icon: Compass, text: 'Which skills should I learn next to become a stronger full stack developer?' },
  { icon: GraduationCap, text: 'Help me explain a project in an interview using the STAR method.' },
  { icon: ListChecks, text: 'Review my job search so far and suggest what to focus on this week.' },
]

// Compact on/off chips for the assistant's options. The real checkbox stays (keyboard + screen readers).
function OptionChip({ checked, onChange, icon: Icon, label, description }) {
  return (
    <label title={description} className={cn('inline-flex cursor-pointer items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-medium ring-1 ring-inset transition-colors has-[:focus-visible]:outline has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-primary-600', checked ? 'bg-primary-50 text-primary-700 ring-primary-200' : 'bg-surface text-muted ring-line hover:text-ink')}>
      <input type="checkbox" checked={checked} onChange={(event) => onChange(event.target.checked)} className="sr-only" aria-label={description} />
      <Icon className="size-3.5" aria-hidden="true" />
      {label}
    </label>
  )
}

function Avatar({ role }) {
  return role === 'user' ? (
    <span className="grid size-8 shrink-0 place-items-center rounded-full bg-slate-200 text-slate-600" aria-hidden="true"><UserRound className="size-4" /></span>
  ) : (
    <span className="grid size-8 shrink-0 place-items-center rounded-full bg-gradient-to-br from-primary-500 to-secondary-600 text-white shadow-sm" aria-hidden="true"><Bot className="size-4" /></span>
  )
}

export default function CareerAssistantPage() {
  const { showToast } = useToast()
  const sessions = useApiQuery(() => listChatSessions(), [])
  const [activeId, setActiveId] = useState(null)
  const [messages, setMessages] = useState([])
  const [draft, setDraft] = useState('')
  const [sending, setSending] = useState(false)
  const [error, setError] = useState('')
  const [useContext, setUseContext] = useState(true)
  const [useDocuments, setUseDocuments] = useState(true) // RAG over resumes + job descriptions
  const [useTools, setUseTools] = useState(true) // agent mode: look things up, propose changes
  const [deleteTarget, setDeleteTarget] = useState(null)
  const endRef = useRef(null)

  // Keep the newest message in view. (jsdom has no scrollIntoView, hence the ?.)
  useEffect(() => {
    endRef.current?.scrollIntoView?.({ behavior: 'smooth', block: 'end' })
  }, [messages, sending])

  async function openSession(id) {
    setError('')
    try {
      const session = await getChatSession(id)
      setActiveId(id)
      setMessages(session.messages)
    } catch (err) {
      showToast({ title: 'Could not open conversation', description: getErrorMessage(err), tone: 'error' })
    }
  }

  function newChat() {
    setActiveId(null)
    setMessages([])
    setError('')
  }

  async function send(text) {
    const message = text.trim()
    if (!message || sending) return
    setError('')
    setSending(true)
    // Show the user's message immediately with a temporary id.
    const pending = { id: `pending-${Date.now()}`, role: 'user', content: message, pending: true }
    setMessages((current) => [...current, pending])
    setDraft('')
    try {
      const response = await sendChatMessage({ sessionId: activeId, message, includeContext: useContext, useDocuments, useTools })
      setActiveId(response.session.id)
      setMessages((current) => [...current.filter((item) => item.id !== pending.id), response.user_message, response.assistant_message])
      sessions.reload({ silent: true })
    } catch (err) {
      // Remove the pending bubble and give the text back so nothing the user typed is lost.
      setMessages((current) => current.filter((item) => item.id !== pending.id))
      setDraft(message)
      setError(getErrorMessage(err))
    } finally {
      setSending(false)
    }
  }

  // A confirmed/cancelled action comes back from the API: put it into its message.
  function updateAction(updated) {
    setMessages((current) =>
      current.map((message) =>
        message.actions?.some((action) => action.id === updated.id)
          ? { ...message, actions: message.actions.map((action) => (action.id === updated.id ? updated : action)) }
          : message,
      ),
    )
  }

  function handleKeyDown(event) {
    // Enter sends; Shift+Enter adds a new line.
    if (event.key === 'Enter' && !event.shiftKey) {
      event.preventDefault()
      send(draft)
    }
  }

  return (
    <>
      <PageHeader title="Career Assistant" icon={Bot} description="Ask about resumes, job descriptions, interviews, skills or follow-ups." />
      <AIStatusBanner />

      <div className="grid grid-cols-[minmax(0,1fr)] gap-6 lg:grid-cols-[260px_minmax(0,1fr)]">
        <Card className="h-fit overflow-hidden">
          <div className="border-b border-slate-100 p-3">
            <Button className="w-full" leftIcon={MessageSquarePlus} onClick={newChat}>New conversation</Button>
          </div>
          <nav aria-label="Conversations">
            <ul className="max-h-[50vh] divide-y divide-slate-100 overflow-y-auto">
              {(sessions.data ?? []).map((session) => (
                <li key={session.id} className={cn('group flex items-center transition-colors hover:bg-slate-50', activeId === session.id && 'bg-primary-50/70 hover:bg-primary-50')}>
                  <button type="button" onClick={() => openSession(session.id)} aria-current={activeId === session.id ? 'true' : undefined} className="focus-ring min-w-0 flex-1 truncate px-4 py-3 text-left text-sm">
                    {session.title}
                  </button>
                  <button type="button" onClick={() => setDeleteTarget(session)} aria-label={`Delete conversation ${session.title}`} className="focus-ring mr-2 rounded p-1.5 text-muted opacity-60 hover:bg-red-50 hover:text-red-700 group-hover:opacity-100">
                    <Trash2 className="size-4" aria-hidden="true" />
                  </button>
                </li>
              ))}
              {sessions.data?.length === 0 && <li className="px-4 py-3 text-sm text-muted">No conversations yet.</li>}
            </ul>
          </nav>
        </Card>

        <Card className="flex h-[calc(100dvh-13rem)] min-h-[28rem] flex-col overflow-hidden">
          <div className="flex-1 space-y-4 overflow-y-auto p-4 sm:p-6" aria-live="polite">
            {messages.length === 0 && !sending ? (
              <div className="flex h-full flex-col items-center justify-center py-6 text-center">
                <span className="grid size-14 place-items-center rounded-2xl bg-gradient-to-br from-primary-500 to-secondary-600 text-white shadow-lg shadow-primary-600/25"><Bot className="size-7" aria-hidden="true" /></span>
                <h2 className="mt-4 text-xl font-bold tracking-tight">How can I help with your job search?</h2>
                <p className="mt-1 max-w-md text-sm text-muted">I can read your applications and documents, explain things and propose reminders or updates. You confirm every change.</p>
                <div className="mt-6 grid w-full max-w-2xl gap-2.5 sm:grid-cols-2">
                  {SUGGESTIONS.map(({ icon: Icon, text }) => (
                    <button key={text} type="button" onClick={() => send(text)} className="focus-ring group flex items-start gap-3 rounded-xl border border-line bg-surface p-3.5 text-left text-sm text-ink transition-all hover:-translate-y-0.5 hover:border-primary-200 hover:shadow-raised">
                      <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-primary-50 text-primary-600 transition-colors group-hover:bg-primary-100"><Icon className="size-4" aria-hidden="true" /></span>
                      <span>{text}</span>
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              messages.map((message) => (
                <div key={message.id} className={cn('flex animate-rise items-end gap-2.5', message.role === 'user' ? 'flex-row-reverse' : 'flex-row')}>
                  <Avatar role={message.role} />
                  <div className={cn('max-w-[85%] rounded-2xl px-4 py-3 text-sm leading-relaxed', message.role === 'user' ? 'rounded-br-md bg-primary-600 text-white' : 'rounded-bl-md border border-line bg-slate-50 text-ink', message.pending && 'opacity-70')}>
                    <span className="sr-only">{message.role === 'user' ? 'You said:' : 'Assistant said:'}</span>
                    {message.role === 'user' ? (
                      <p className="whitespace-pre-wrap">{message.content}</p>
                    ) : (
                      <>
                        <FormattedText text={message.content} />
                        <Citations citations={message.citations} />
                        <AgentActions actions={message.actions} onChange={updateAction} />
                      </>
                    )}
                  </div>
                </div>
              ))
            )}
            {sending && (
              <div className="flex animate-rise items-end gap-2.5">
                <Avatar role="assistant" />
                <div className="flex items-center gap-1 rounded-2xl rounded-bl-md border border-line bg-slate-50 px-4 py-3.5" role="status">
                  <span className="sr-only">Thinking…</span>
                  {[0, 150, 300].map((delay) => <span key={delay} className="size-1.5 animate-bounce rounded-full bg-primary-400" style={{ animationDelay: `${delay}ms` }} aria-hidden="true" />)}
                </div>
              </div>
            )}
            <div ref={endRef} />
          </div>

          <form onSubmit={(event) => { event.preventDefault(); send(draft) }} className="space-y-3 border-t border-slate-100 bg-slate-50/50 p-3 sm:p-4">
            {error && <Alert>{error}</Alert>}
            <div className="flex items-end gap-2 rounded-2xl border border-line bg-surface p-2 shadow-card transition-colors focus-within:border-primary-300">
              <label htmlFor="chat-input" className="sr-only">Message</label>
              <textarea
                id="chat-input"
                rows={2}
                value={draft}
                maxLength={4000}
                onChange={(event) => setDraft(event.target.value)}
                onKeyDown={handleKeyDown}
                placeholder="Ask anything about your job search…"
                className="block max-h-40 w-full resize-none bg-transparent px-2 py-1.5 text-sm outline-none placeholder:text-slate-400"
              />
              <Button type="submit" size="icon" aria-label="Send message" loading={sending} disabled={!draft.trim()}>
                {!sending && <Send className="size-4" aria-hidden="true" />}
              </Button>
            </div>
            <div className="flex flex-wrap gap-2" role="group" aria-label="Assistant options">
              <OptionChip checked={useContext} onChange={setUseContext} icon={ListChecks} label="My applications" description="Let the assistant see a summary of my applications (titles, companies, statuses only)" />
              <OptionChip checked={useTools} onChange={setUseTools} icon={Wrench} label="Agent mode" description="Agent mode: look up my applications and propose reminders, interviews and status changes (I confirm every change)" />
              <OptionChip checked={useDocuments} onChange={setUseDocuments} icon={FileSearch} label="My documents" description="Answer from my resumes and job descriptions, with sources" />
              <span className="ml-auto hidden items-center gap-1 text-[11px] text-muted sm:flex"><BookOpenCheck className="size-3.5" aria-hidden="true" />Enter to send · Shift+Enter for a new line</span>
            </div>
          </form>
        </Card>
      </div>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        title="Delete this conversation?"
        description={deleteTarget?.title}
        onConfirm={async () => {
          await deleteChatSession(deleteTarget.id)
          if (activeId === deleteTarget.id) newChat()
          sessions.reload({ silent: true })
        }}
      />
    </>
  )
}
