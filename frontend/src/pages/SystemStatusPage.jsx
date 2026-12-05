import { Activity, Boxes, CheckCircle2, Database, MinusCircle, Monitor, RefreshCw, Server, Sparkles, XCircle } from 'lucide-react'
import PageHeader from '../components/common/PageHeader'
import { Card } from '../components/common/Card'
import Button from '../components/common/Button'
import Badge from '../components/common/Badge'
import Spinner from '../components/common/Spinner'
import { useSystemHealth } from '../hooks/useSystemHealth'
import AIUsageCard from '../components/ai/AIUsageCard'

/*
  Diagnostic page: proves the chain  React -> FastAPI -> PostgreSQL  works.
  Data loading now lives in the useSystemHealth hook; this component only displays it.
*/

function StatusRow({ icon: Icon, label, state, detail }) {
  return (
    <li className="flex items-center justify-between gap-4 px-5 py-4">
      <div className="flex items-center gap-3">
        <span className="grid size-10 place-items-center rounded-lg bg-primary-50 text-primary-700">
          <Icon className="size-5" aria-hidden="true" />
        </span>
        <div>
          <p className="font-medium">{label}</p>
          <p className="text-sm text-muted">{detail}</p>
        </div>
      </div>

      {state === 'loading' ? (
        <Spinner label={`Checking ${label}`} />
      ) : state === 'ok' ? (
        <Badge tone="success">
          <CheckCircle2 className="size-3.5" aria-hidden="true" /> Connected
        </Badge>
      ) : (
        <Badge tone="danger">
          <XCircle className="size-3.5" aria-hidden="true" /> Unreachable
        </Badge>
      )}
    </li>
  )
}

// Optional features: "available / not available" rather than connected/unreachable.
function FeatureRow({ icon: Icon, label, detail, available, availableText, missingText, loading }) {
  return (
    <li className="flex items-center justify-between gap-4 px-5 py-4">
      <div className="flex items-center gap-3">
        <span className="grid size-10 place-items-center rounded-lg bg-secondary-50 text-secondary-700">
          <Icon className="size-5" aria-hidden="true" />
        </span>
        <div>
          <p className="font-medium">{label}</p>
          <p className="text-sm text-muted">{detail}</p>
        </div>
      </div>
      {loading ? null : available ? (
        <Badge tone="success"><CheckCircle2 className="size-3.5" aria-hidden="true" /> {availableText}</Badge>
      ) : (
        <Badge tone="warning"><MinusCircle className="size-3.5" aria-hidden="true" /> {missingText}</Badge>
      )}
    </li>
  )
}

export default function SystemStatusPage() {
  const { health, loading, refresh } = useSystemHealth()

  const apiState = loading ? 'loading' : health.reachable ? 'ok' : 'error'
  const dbState = loading ? 'loading' : health.database === 'ok' ? 'ok' : 'error'

  return (
    <div className="max-w-2xl">
      <PageHeader icon={Activity}
        title="System status"
        description="Checks that every layer of the stack can talk to the next one."
        actions={
          <Button variant="outline" leftIcon={RefreshCw} onClick={refresh} disabled={loading}>
            Check again
          </Button>
        }
      />

      <Card>
        <ul className="divide-y divide-slate-100">
          <StatusRow icon={Monitor} label="Frontend" state="ok" detail="React + Vite is rendering this page" />
          <StatusRow icon={Server} label="Backend API" state={apiState} detail="FastAPI at /api/v1/health" />
          <StatusRow icon={Database} label="Database" state={dbState} detail="PostgreSQL via SQLAlchemy" />
          {health?.pgvector && (
            <FeatureRow
              icon={Boxes} label="Vector search" detail="pgvector: semantic search and RAG" loading={loading}
              available={health.pgvector !== 'missing'} availableText={`pgvector ${health.pgvector}`} missingText="Not installed"
            />
          )}
          {health?.ai && (
            <FeatureRow
              icon={Sparkles} label="AI provider" detail="Google Gemini (key stays on the server)" loading={loading}
              available={health.ai === 'configured'} availableText="Configured" missingText="Not configured"
            />
          )}
        </ul>
      </Card>

      <div className="mt-6">
        <AIUsageCard />
      </div>
    </div>
  )
}
