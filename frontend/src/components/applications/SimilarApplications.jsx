import { Link } from 'react-router-dom'
import { Card, CardHeader } from '../common/Card'
import Spinner from '../common/Spinner'
import { StatusBadge } from '../common/Badge'
import { useApiQuery } from '../../hooks/useApiQuery'
import { getSimilarApplications } from '../../services/searchService'

// Other applications whose descriptions are closest in meaning (pgvector, stored vectors only).
export default function SimilarApplications({ applicationId }) {
  const { data, loading, error } = useApiQuery(() => getSimilarApplications(applicationId), [applicationId])

  return (
    <Card>
      <CardHeader title="Similar applications" description="Closest in meaning to this job's description" />
      {loading && !data ? (
        <div className="p-5"><Spinner /></div>
      ) : error ? (
        <p className="px-5 py-4 text-sm text-muted">Couldn't load similar applications.</p>
      ) : data.length === 0 ? (
        <p className="px-5 py-4 text-sm text-muted">Add a job description (and keep the search index up to date) to see similar applications.</p>
      ) : (
        <ol className="divide-y divide-slate-100">
          {data.map((item) => (
            <li key={item.id} className="flex items-center justify-between gap-3 px-5 py-3">
              <div className="min-w-0">
                <Link to={`/applications/${item.id}`} className="focus-ring block truncate rounded text-sm font-medium text-ink hover:text-primary-700">{item.job_title}</Link>
                <p className="truncate text-xs text-muted">{item.company_name} · similarity {item.score.toFixed(2)}</p>
              </div>
              <StatusBadge status={item.status} />
            </li>
          ))}
        </ol>
      )}
    </Card>
  )
}
