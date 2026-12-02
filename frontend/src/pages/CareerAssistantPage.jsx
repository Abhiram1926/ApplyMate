import { useEffect, useRef, useState } from 'react'
import { Bot, MessageSquarePlus, Send, Trash2 } from 'lucide-react'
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
  'Remind me tomorrow at 10am to follow up on my latest application.',
  'Which skills should I learn next to become a stronger full stack developer?',
  'Help me explain a project in an interview using the STAR method.',
  'Review my job search so far and suggest what to focus on this week.',
]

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
      <PageHeader title="Career Assistant" description="Ask about resumes, job descriptions, interviews, skills or follow-ups." />
      <AIStatusBanner />

      <div className="grid gap-6 lg:grid-cols-[260px_1fr]">
        <Card className="h-fit overflow-hidden">
          <div className="border-b border-slate-100 p-3">
            <Button className="w-full" variant="outline" leftIcon={MessageSquarePlus} onClick={newChat}>New conversation</Button>
          </div>
          <nav aria-label="Conversations">
            <ul className="max-h-[50vh] divide-y divide-slate-100 overflow-y-auto">
              {(sessions.data ?? []).map((session) => (
                <li key={session.id} className={cn('group flex items-center', activeId === session.id && 'bg-primary-50/70')}>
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

        <Card className="flex min-h-[60vh] flex-col">
          <div className="flex-1 space-y-4 overflow-y-auto p-4 sm:p-6" aria-live="polite">
            {messages.length === 0 && !sending ? (
              <div className="py-8 text-center">
                <span className="mx-auto grid size-12 place-items-center rounded-xl bg-secondary-50 text-secondary-600"><Bot className="size-6" aria-hidden="true" /></span>
                <h2 className="mt-3 font-semibold">How can I help with your job search?</h2>
                <div className="mx-auto mt-5 grid max-w-2xl gap-2 sm:grid-cols-2">
                  {SUGGESTIONS.map((suggestion) => (
                    <button key={suggestion} type="button" onClick={() => send(suggestion)} className="focus-ring rounded-lg border border-slate-200 p-3 text-left text-sm text-ink hover:border-primary-300 hover:bg-primary-50/40">
                      {suggestion}
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              messages.map((message) => (
                <div key={message.id} className={cn('flex', message.role === 'user' ? 'justify-end' : 'justify-start')}>
                  <div className={cn('max-w-[85%] rounded-2xl px-4 py-3 text-sm leading-relaxed', message.role === 'user' ? 'bg-primary-800 text-white' : 'bg-slate-100 text-ink', message.pending && 'opacity-70')}>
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
              <div className="flex justify-start">
                <div className="rounded-2xl bg-slate-100 px-4 py-3 text-sm text-muted" role="status">Thinking…</div>
              </div>
            )}
            <div ref={endRef} />
          </div>

          <form onSubmit={(event) => { event.preventDefault(); send(draft) }} className="space-y-2 border-t border-slate-100 p-4">
            {error && <Alert>{error}</Alert>}
            <div className="flex items-end gap-2">
              <label htmlFor="chat-input" className="sr-only">Message</label>
              <textarea
                id="chat-input"
                rows={2}
                value={draft}
                maxLength={4000}
                onChange={(event) => setDraft(event.target.value)}
                onKeyDown={handleKeyDown}
                placeholder="Ask anything… (Enter to send, Shift+Enter for a new line)"
                className="focus-ring block w-full resize-none rounded-lg border border-slate-300 bg-surface px-3 py-2 text-sm placeholder:text-slate-400"
              />
              <Button type="submit" size="icon" aria-label="Send message" loading={sending} disabled={!draft.trim()}>
                {!sending && <Send className="size-4" aria-hidden="true" />}
              </Button>
            </div>
            <label className="flex items-center gap-2 text-xs text-muted">
              <input type="checkbox" checked={useContext} onChange={(event) => setUseContext(event.target.checked)} className="size-4 rounded border-slate-300 accent-primary-700" />
              Let the assistant see a summary of my applications (titles, companies, statuses only)
            </label>
            <label className="flex items-center gap-2 text-xs text-muted">
              <input type="checkbox" checked={useTools} onChange={(event) => setUseTools(event.target.checked)} className="size-4 rounded border-slate-300 accent-primary-700" />
              Agent mode: look up my applications and propose reminders, interviews and status changes (I confirm every change)
            </label>
            <label className="flex items-center gap-2 text-xs text-muted">
              <input type="checkbox" checked={useDocuments} onChange={(event) => setUseDocuments(event.target.checked)} className="size-4 rounded border-slate-300 accent-primary-700" />
              Answer from my resumes and job descriptions, with sources
            </label>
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
