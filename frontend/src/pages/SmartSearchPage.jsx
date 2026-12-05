import { useState } from 'react'
import { Link } from 'react-router-dom'
import { Briefcase, Database, FileText, RefreshCw, Search, Sparkles } from 'lucide-react'
import PageHeader from '../components/common/PageHeader'
import { Card, CardBody, CardHeader } from '../components/common/Card'
import Button from '../components/common/Button'
import Badge from '../components/common/Badge'
import Alert from '../components/common/Alert'
import EmptyState from '../components/common/EmptyState'
import Spinner from '../components/common/Spinner'
import AskDocuments from '../components/ai/AskDocuments'
import { useApiQuery } from '../hooks/useApiQuery'
import { useToast } from '../hooks/useToast'
import { getIndexStatus, reindexDocuments, semanticSearch } from '../services/searchService'
import { getErrorMessage } from '../utils/apiError'
import { cn } from '../utils/cn'

const FILTERS = [
  { id: 'all', label: 'Everything', types: null },
  { id: 'application', label: 'Job descriptions', types: ['application'] },
  { id: 'resume', label: 'Resumes', types: ['resume'] },
]

const EXAMPLES = ['jobs that need cloud deployment experience', 'my experience with testing', 'roles focused on accessibility']

/*
  Search by MEANING: the query is embedded into a vector and compared with the vectors of
  your resume and job-description chunks (pgvector, cosine similarity). It finds
  "server-side API development" in a JD that only says "REST APIs with FastAPI".

  Scores are shown as a RELATIVE bar: the top result fills the bar and the others are
  scaled against it. Raw cosine similarity isn't a percentage match, and unrelated texts
  still score around 0.75, so showing "81%" would mislead.
*/
export default function SmartSearchPage() {
  const { showToast } = useToast()
  const status = useApiQuery(() => getIndexStatus(), [])
  const [query, setQuery] = useState('')
  const [mode, setMode] = useState('search') // 'search' (ranked passages) | 'ask' (RAG answer)
  const [filter, setFilter] = useState('all')
  const [results, setResults] = useState(null)
  const [error, setError] = useState('')
  const [searching, setSearching] = useState(false)
  const [reindexing, setReindexing] = useState(false)

  async function runSearch(text = query) {
    const trimmed = text.trim()
    if (trimmed.length < 2) return setError('Type at least 2 characters.')
    setError('')
    setSearching(true)
    try {
      const response = await semanticSearch({ query: trimmed, sourceTypes: FILTERS.find((f) => f.id === filter).types })
      setResults(response.results)
    } catch (err) {
      setError(getErrorMessage(err))
    } finally {
      setSearching(false)
    }
  }

  async function reindex() {
    setReindexing(true)
    try {
      const result = await reindexDocuments()
      showToast({ title: 'Index updated', description: `${result.sources} documents checked, ${result.chunks_embedded} chunks embedded.` })
      status.reload({ silent: true })
    } catch (err) {
      showToast({ title: 'Reindex failed', description: getErrorMessage(err), tone: 'error' })
    } finally {
      setReindexing(false)
    }
  }

  const s = status.data
  const top = results?.[0]?.score ?? 1

  return (
    <>
      <PageHeader icon={Sparkles} title="Smart Search" description="Search your resumes and job descriptions by meaning, or ask a question and get an answer with sources." />

      <div className="grid grid-cols-[minmax(0,1fr)] gap-6 xl:grid-cols-[minmax(0,1fr)_300px]">
        <div className="space-y-4">
          <div role="tablist" aria-label="Mode" className="inline-flex rounded-lg bg-slate-100 p-1">
            {[
              { id: 'search', label: 'Search' },
              { id: 'ask', label: 'Ask my documents' },
            ].map((tab) => (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={mode === tab.id}
                onClick={() => setMode(tab.id)}
                className={cn('focus-ring rounded-md px-3 py-1.5 text-sm font-medium', mode === tab.id ? 'bg-surface text-primary-800 shadow-sm' : 'text-muted hover:text-ink')}
              >
                {tab.label}
              </button>
            ))}
          </div>

          {mode === 'ask' ? (
            <AskDocuments />
          ) : (
          <>
          <Card>
            <CardBody className="space-y-3">
              <form onSubmit={(event) => { event.preventDefault(); runSearch() }} className="flex gap-2">
                <div className="relative flex-1">
                  <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted" aria-hidden="true" />
                  <input
                    type="search"
                    aria-label="Search query"
                    value={query}
                    onChange={(event) => setQuery(event.target.value)}
                    placeholder="e.g. roles that need TypeScript and testing"
                    maxLength={500}
                    className="focus-ring h-10 w-full rounded-lg border border-line bg-surface pl-9 pr-3 text-sm placeholder:text-slate-400"
                  />
                </div>
                <Button type="submit" leftIcon={Sparkles} loading={searching}>Search</Button>
              </form>
              <div role="radiogroup" aria-label="Search in" className="flex flex-wrap gap-2">
                {FILTERS.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    role="radio"
                    aria-checked={filter === item.id}
                    onClick={() => setFilter(item.id)}
                    className={cn('focus-ring rounded-full border px-3 py-1 text-xs font-medium', filter === item.id ? 'border-primary-600 bg-primary-50 text-primary-800' : 'border-slate-300 text-muted hover:text-ink')}
                  >
                    {item.label}
                  </button>
                ))}
              </div>
              {error && <Alert>{error}</Alert>}
            </CardBody>
          </Card>

          {searching ? (
            <Card><CardBody className="py-10 text-center"><Spinner label="Searching…" /></CardBody></Card>
          ) : results === null ? (
            <Card>
              <EmptyState
                icon={Sparkles}
                title="Ask in your own words"
                description="Results come from your own resumes and job descriptions, ranked by how close their meaning is to your question."
                action={
                  <div className="flex flex-wrap justify-center gap-2">
                    {EXAMPLES.map((example) => (
                      <button key={example} type="button" onClick={() => { setQuery(example); runSearch(example) }} className="focus-ring rounded-lg border border-slate-200 px-3 py-1.5 text-xs text-ink hover:border-primary-300 hover:bg-primary-50/40">
                        {example}
                      </button>
                    ))}
                  </div>
                }
              />
            </Card>
          ) : results.length === 0 ? (
            <Card><EmptyState icon={Search} title="No matches" description="Nothing is indexed yet for this filter. Add job descriptions or upload a resume, then try again." /></Card>
          ) : (
            <ol className="space-y-3" aria-label="Search results">
              {results.map((result, index) => {
                const isJob = result.source_type === 'application'
                const Icon = isJob ? Briefcase : FileText
                const relative = Math.round((result.score / top) * 100)
                return (
                  <li key={result.chunk_id}>
                    <Card>
                      <CardBody className="space-y-2">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <Link to={isJob ? `/applications/${result.source_id}` : '/resumes'} className="focus-ring inline-flex items-center gap-2 rounded text-sm font-medium text-ink hover:text-primary-700">
                            <Icon className="size-4 text-muted" aria-hidden="true" />
                            {index + 1}. {result.source_title}
                          </Link>
                          <span className="flex items-center gap-2">
                            {result.section && <Badge>{result.section}</Badge>}
                            <span className="flex items-center gap-1.5 text-xs text-muted" title={`Cosine similarity ${result.score.toFixed(3)}`}>
                              <span className="h-1.5 w-16 overflow-hidden rounded-full bg-slate-100" aria-hidden="true">
                                <span className="block h-full rounded-full bg-primary-600" style={{ width: `${relative}%` }} />
                              </span>
                              <span className="sr-only">Relevance {relative} out of 100 relative to the top result.</span>
                              {result.score.toFixed(2)}
                            </span>
                          </span>
                        </div>
                        <p className="line-clamp-4 whitespace-pre-wrap text-sm text-muted">{result.content}</p>
                      </CardBody>
                    </Card>
                  </li>
                )
              })}
            </ol>
          )}
          </>
          )}
        </div>

        <Card className="h-fit">
          <CardHeader title="Search index" action={<Database className="size-4 text-muted" aria-hidden="true" />} />
          <CardBody className="space-y-3 text-sm">
            {status.loading && !s ? (
              <Spinner />
            ) : s ? (
              <>
                {!s.configured && <Alert tone="warning">AI is not configured, so new documents can't be indexed.</Alert>}
                <dl className="grid grid-cols-2 gap-3">
                  <div><dt className="text-xs text-muted">Indexed documents</dt><dd className="text-lg font-semibold tabular-nums">{s.indexed_sources} / {s.searchable_sources}</dd></div>
                  <div><dt className="text-xs text-muted">Chunks</dt><dd className="text-lg font-semibold tabular-nums">{s.total_chunks}</dd></div>
                </dl>
                {s.stale_sources > 0 ? (
                  <Badge tone="warning">{s.stale_sources} document(s) need indexing</Badge>
                ) : (
                  <Badge tone="success" dot>Up to date</Badge>
                )}
                <p className="text-xs text-muted">Model: {s.embedding_model}. Unchanged documents are skipped, so reindexing is cheap.</p>
                <Button variant="outline" size="sm" leftIcon={RefreshCw} loading={reindexing} disabled={!s.configured} onClick={reindex}>Reindex</Button>
              </>
            ) : (
              <Alert>{getErrorMessage(status.error)}</Alert>
            )}
          </CardBody>
        </Card>
      </div>
    </>
  )
}
