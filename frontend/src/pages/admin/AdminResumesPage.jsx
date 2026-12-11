import { FileText } from 'lucide-react'
import PageHeader from '../../components/common/PageHeader'
import { CategoryChart, MiniStat, QueryState, RefreshButton, TrendChart, bytes, number } from '../../components/admin/AdminUI'
import { useApiQuery } from '../../hooks/useApiQuery'
import { getResumesOverview } from '../../services/adminService'

const TYPE_NAMES = {
  'application/pdf': 'PDF',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document': 'Word (.docx)',
  'text/plain': 'Text',
}

// Resume uploads as totals: never file names or resume text.
export default function AdminResumesPage() {
  const query = useApiQuery(getResumesOverview, [])
  return (
    <>
      <PageHeader icon={FileText} eyebrow="Admin portal" title="Resume overview" description="Uploads, storage and AI indexing across the platform (no file contents)." actions={<RefreshButton query={query} />} />
      <QueryState query={query}>
        {(data) => (
          <div className="space-y-6">
            <dl className="grid grid-cols-2 gap-4 lg:grid-cols-3 xl:grid-cols-6">
              <MiniStat label="Resumes" value={number(data.total)} />
              <MiniStat label="Users with a resume" value={number(data.users_with_resumes)} />
              <MiniStat label="Per user" value={data.average_per_user} detail="average, among users with one" />
              <MiniStat label="Storage used" value={bytes(data.total_storage_bytes)} />
              <MiniStat label="Average length" value={data.average_pages == null ? '-' : `${data.average_pages} pages`} />
              <MiniStat label="Indexed for AI" value={number(data.indexed_for_ai)} detail="searchable by Smart Search" />
            </dl>
            <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
              <TrendChart title="Uploads per week" description="Last 12 weeks" data={data.weekly_uploads} x="week" y="count" name="Uploads" xLabel="Week of" />
              <CategoryChart
                title="By file type"
                data={data.by_type.map((r) => ({ ...r, label: TYPE_NAMES[r.content_type] ?? r.content_type }))}
                labelKey="label"
                labelHeader="File type"
                name="Resumes"
              />
            </div>
          </div>
        )}
      </QueryState>
    </>
  )
}
