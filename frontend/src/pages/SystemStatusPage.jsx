import { Activity, Boxes, CheckCircle2, Database, MinusCircle, Monitor, RefreshCw, Server, Sparkles, XCircle } from 'lucide-react'
import PageHeader from '../components/common/PageHeader'
import Button from '../components/common/Button'
import Badge from '../components/common/Badge'
import Spinner from '../components/common/Spinner'
import { useSystemHealth } from '../hooks/useSystemHealth'
import AIUsageCard from '../components/ai/AIUsageCard'
import { cn } from '../utils/cn'

/*
  Diagnostic page: proves the chain  React -> FastAPI -> PostgreSQL  works.
  Data loading now lives in the useSystemHealth hook; this component only displays it.
*/

const TILE = 'flex items-start gap-3 rounded-2xl border border-line bg-surface p-4 shadow-card'

/*
  Column spans so the tiles always fill their rows (3 or 5 tiles, depending on what the API reports):
  2 columns on tablets (a lone last tile goes full width), 6 on laptops (3 + 2 wider ones),
  one row of 5 on very wide screens.
*/
function tileSpan(index, count) {
  return [
    count % 2 === 1 && index === count - 1 && 'sm:col-span-2',
    (count === 5 && index >= 3) || count === 4 ? 'xl:col-span-3' : 'xl:col-span-2',
    count === 5 && '2xl:col-span-1',
  ].filter(Boolean).join(' ')
}

function StatusRow({ icon: Icon, label, state, detail, className }) {
  return (
    <li className={cn(TILE, className)}>
      <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-primary-50 text-primary-700">
        <Icon className="size-5" aria-hidden="true" />
      </span>
      <div className="min-w-0 flex-1">
        <p className="font-medium text-ink">{label}</p>
        <p className="mt-0.5 text-xs text-muted">{detail}</p>
        <div className="mt-2.5">
          {state === 'loading' ? (
            <Spinner label={`Checking ${label}`} />
          ) : state === 'ok' ? (
            <Badge tone="success"><CheckCircle2 className="size-3.5" aria-hidden="true" /> Connected</Badge>
          ) : (
            <Badge tone="danger"><XCircle className="size-3.5" aria-hidden="true" /> Unreachable</Badge>
          )}
        </div>
      </div>
    </li>
  )
}

// Optional features: "available / not available" rather than connected/unreachable.
function FeatureRow({ icon: Icon, label, detail, available, availableText, missingText, loading, className }) {
  return (
    <li className={cn(TILE, className)}>
      <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-secondary-50 text-secondary-700">
        <Icon className="size-5" aria-hidden="true" />
      </span>
      <div className="min-w-0 flex-1">
        <p className="font-medium text-ink">{label}</p>
        <p className="mt-0.5 text-xs text-muted">{detail}</p>
        <div className="mt-2.5">
          {loading ? null : available ? (
            <Badge tone="success"><CheckCircle2 className="size-3.5" aria-hidden="true" /> {availableText}</Badge>
          ) : (
            <Badge tone="warning"><MinusCircle className="size-3.5" aria-hidden="true" /> {missingText}</Badge>
          )}
        </div>
      </div>
    </li>
  )
}

export default function SystemStatusPage() {
  const { health, loading, refresh } = useSystemHealth()

  const apiState = loading ? 'loading' : health.reachable ? 'ok' : 'error'
  const dbState = loading ? 'loading' : health.database === 'ok' ? 'ok' : 'error'
  const count = 3 + (health?.pgvector ? 1 : 0) + (health?.ai ? 1 : 0)

  return (
    <>
      <PageHeader icon={Activity}
        title="System status"
        description="Checks that every layer of the stack can talk to the next one."
        actions={
          <Button variant="outline" leftIcon={RefreshCw} onClick={refresh} disabled={loading}>
            Check again
          </Button>
        }
      />

      <section aria-label="Stack health">
        <ul className={cn('grid grid-cols-[minmax(0,1fr)] gap-4 sm:grid-cols-2 xl:grid-cols-6', count === 5 && '2xl:grid-cols-5')}>
          <StatusRow className={tileSpan(0, count)} icon={Monitor} label="Frontend" state="ok" detail="React + Vite is rendering this page" />
          <StatusRow className={tileSpan(1, count)} icon={Server} label="Backend API" state={apiState} detail="FastAPI at /api/v1/health" />
          <StatusRow className={tileSpan(2, count)} icon={Database} label="Database" state={dbState} detail="PostgreSQL via SQLAlchemy" />
          {health?.pgvector && (
            <FeatureRow
              className={tileSpan(3, count)} icon={Boxes} label="Vector search" detail="pgvector: semantic search and RAG" loading={loading}
              available={health.pgvector !== 'missing'} availableText={`pgvector ${health.pgvector}`} missingText="Not installed"
            />
          )}
          {health?.ai && (
            <FeatureRow
              className={tileSpan(health.pgvector ? 4 : 3, count)} icon={Sparkles} label="AI provider" detail="Google Gemini (key stays on the server)" loading={loading}
              available={health.ai === 'configured'} availableText="Configured" missingText="Not configured"
            />
          )}
        </ul>
      </section>

      <div className="mt-6">
        <AIUsageCard />
      </div>
    </>
  )
}
