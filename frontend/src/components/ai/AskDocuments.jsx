import { useState } from 'react'
import { ChevronDown, MessageSquareQuote, Send } from 'lucide-react'
import { Card, CardBody } from '../common/Card'
import Button from '../common/Button'
import Badge from '../common/Badge'
import Alert from '../common/Alert'
import Spinner from '../common/Spinner'
import EmptyState from '../common/EmptyState'
import FormattedText from './FormattedText'
import Citations from './Citations'
import { askDocuments } from '../../services/aiService'
import { getErrorMessage } from '../../utils/apiError'
import { cn } from '../../utils/cn'

const EXAMPLES = [
  'Which of my saved jobs fits my project experience best?',
  'What testing experience does my resume show?',
  'Which jobs mention cloud or deployment skills?',
]

/*
  RAG in the UI: the answer is generated ONLY from retrieved passages of your documents.
  [S1] markers in the text match the source chips below; "Not found in your documents"
  appears when the answer has no supporting source.
*/
export default function AskDocuments({ sourceTypes }) {
  const [question, setQuestion] = useState('')
  const [result, setResult] = useState(null)
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)
  const [showSources, setShowSources] = useState(false)

  async function ask(text = question) {
    const trimmed = text.trim()
    if (trimmed.length < 3) return setError('Type a question (at least 3 characters).')
    setError('')
    setLoading(true)
    setShowSources(false)
    try {
      setResult(await askDocuments({ question: trimmed, sourceTypes }))
    } catch (err) {
      setError(getErrorMessage(err))
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="space-y-4">
      <Card>
        <CardBody className="space-y-3">
          <form onSubmit={(event) => { event.preventDefault(); ask() }} className="space-y-2">
            <label htmlFor="ask-question" className="block text-sm font-medium">Question</label>
            <textarea
              id="ask-question"
              rows={2}
              maxLength={1000}
              value={question}
              onChange={(event) => setQuestion(event.target.value)}
              onKeyDown={(event) => { if (event.key === 'Enter' && !event.shiftKey) { event.preventDefault(); ask() } }}
              placeholder="Ask about your resumes and saved job descriptions…"
              className="focus-ring block w-full resize-none rounded-lg border border-slate-300 bg-surface px-3 py-2 text-sm placeholder:text-slate-400"
            />
            <Button type="submit" leftIcon={Send} loading={loading}>Ask</Button>
          </form>
          {error && <Alert>{error}</Alert>}
        </CardBody>
      </Card>

      {loading ? (
        <Card><CardBody className="py-10 text-center"><Spinner label="Reading your documents…" /></CardBody></Card>
      ) : !result ? (
        <Card>
          <EmptyState
            icon={MessageSquareQuote}
            title="Answers with sources"
            description="The answer is written only from the most relevant passages of your own documents, and every claim points to its source."
            action={
              <div className="flex flex-wrap justify-center gap-2">
                {EXAMPLES.map((example) => (
                  <button key={example} type="button" onClick={() => { setQuestion(example); ask(example) }} className="focus-ring rounded-lg border border-slate-200 px-3 py-1.5 text-xs hover:border-primary-300 hover:bg-primary-50/40">
                    {example}
                  </button>
                ))}
              </div>
            }
          />
        </Card>
      ) : (
        <Card>
          <CardBody className="space-y-2" aria-live="polite">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-sm font-semibold">Answer</h2>
              {result.grounded ? <Badge tone="success" dot>Grounded in your documents</Badge> : <Badge tone="warning" dot>Not found in your documents</Badge>}
            </div>
            <FormattedText text={result.answer} className="text-sm leading-relaxed text-ink" />
            <Citations citations={result.citations} label="Cited sources" />
            {result.sources.length > 0 && (
              <div>
                <button type="button" aria-expanded={showSources} onClick={() => setShowSources((value) => !value)} className="focus-ring mt-2 inline-flex items-center gap-1 rounded text-xs font-medium text-muted hover:text-ink">
                  <ChevronDown className={cn('size-3.5 transition-transform', showSources && 'rotate-180')} aria-hidden="true" />
                  {showSources ? 'Hide' : 'Show'} all {result.sources.length} retrieved passages
                </button>
                {showSources && (
                  <ol className="mt-2 space-y-2">
                    {result.sources.map((source) => (
                      <li key={source.label} className="rounded-lg bg-slate-50 p-3 text-xs">
                        <p className="font-medium text-ink">{source.label} · {source.source_title}{source.section ? ` · ${source.section}` : ''} <span className="font-normal text-muted">(similarity {source.score.toFixed(2)})</span></p>
                        <p className="mt-1 whitespace-pre-wrap text-muted">{source.snippet}</p>
                      </li>
                    ))}
                  </ol>
                )}
              </div>
            )}
          </CardBody>
        </Card>
      )}
    </div>
  )
}
