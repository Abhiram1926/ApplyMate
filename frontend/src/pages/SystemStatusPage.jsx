import { useEffect, useState } from 'react'
import { CheckCircle2, XCircle, Loader2, RefreshCw, Server, Database, Monitor } from 'lucide-react'
import { getSystemHealth } from '../services/healthService'

/*
  Phase 1 page: proves the full chain works
      React (browser)  ->  FastAPI  ->  PostgreSQL
  It is replaced as the home page by the real dashboard in Phase 2,
  but kept at /status as a handy diagnostic page.
*/

function StatusRow({ icon: Icon, label, state, detail }) {
  const ok = state === 'ok'
  const loading = state === 'loading'

  return (
    <li className="flex items-center justify-between gap-4 py-4">
      <div className="flex items-center gap-3">
        <span className="grid size-10 place-items-center rounded-lg bg-primary-50 text-primary-700">
          <Icon className="size-5" aria-hidden="true" />
        </span>
        <div>
          <p className="font-medium">{label}</p>
          <p className="text-sm text-muted">{detail}</p>
        </div>
      </div>

      {loading ? (
        <Loader2 className="size-5 animate-spin text-muted" aria-label="Checking" />
      ) : ok ? (
        <span className="inline-flex items-center gap-1.5 rounded-full bg-accent-50 px-2.5 py-1 text-sm font-medium text-accent-600">
          <CheckCircle2 className="size-4" aria-hidden="true" /> Connected
        </span>
      ) : (
        <span className="inline-flex items-center gap-1.5 rounded-full bg-red-50 px-2.5 py-1 text-sm font-medium text-red-600">
          <XCircle className="size-4" aria-hidden="true" /> Unreachable
        </span>
      )}
    </li>
  )
}

export default function SystemStatusPage() {
  const [health, setHealth] = useState(null) // null = still loading

  async function loadHealth() {
    setHealth(null)
    const result = await getSystemHealth()
    setHealth(result)
  }

  // Run once when the page first appears.
  useEffect(() => {
    loadHealth()
  }, [])

  const loading = health === null
  const apiState = loading ? 'loading' : health.reachable ? 'ok' : 'error'
  const dbState = loading ? 'loading' : health.database === 'ok' ? 'ok' : 'error'

  return (
    <main className="mx-auto flex min-h-screen max-w-xl flex-col justify-center px-4 py-12">
      <header className="mb-6">
        <p className="text-sm font-semibold uppercase tracking-wide text-secondary-600">ApplyMate</p>
        <h1 className="mt-1 text-2xl font-semibold">System status</h1>
        <p className="mt-1 text-muted">Checks that every layer of the stack can talk to the next one.</p>
      </header>

      <section className="rounded-xl border border-slate-200 bg-surface px-5 shadow-sm">
        <ul className="divide-y divide-slate-100">
          <StatusRow icon={Monitor} label="Frontend" state="ok" detail="React + Vite is rendering this page" />
          <StatusRow icon={Server} label="Backend API" state={apiState} detail="FastAPI at /api/v1/health" />
          <StatusRow icon={Database} label="Database" state={dbState} detail="PostgreSQL via SQLAlchemy" />
        </ul>
      </section>

      <button
        type="button"
        onClick={loadHealth}
        disabled={loading}
        className="mt-4 inline-flex items-center justify-center gap-2 self-start rounded-lg bg-primary-800 px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-primary-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary-600 disabled:opacity-60"
      >
        <RefreshCw className={`size-4 ${loading ? 'animate-spin' : ''}`} aria-hidden="true" />
        Check again
      </button>
    </main>
  )
}
