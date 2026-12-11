import { Briefcase } from 'lucide-react'
import PageHeader from '../../components/common/PageHeader'
import { CategoryChart, MiniStat, QueryState, RefreshButton, TrendChart, number, percent } from '../../components/admin/AdminUI'
import { useApiQuery } from '../../hooks/useApiQuery'
import { getApplicationsOverview } from '../../services/adminService'
import { getStatusMeta, workModeLabel } from '../../utils/applicationStatus'

/*
  Platform-wide applications, as aggregates only: no one's notes, job descriptions or company
  contacts are shown here.
*/
export default function AdminApplicationsPage() {
  const query = useApiQuery(getApplicationsOverview, [])
  return (
    <>
      <PageHeader icon={Briefcase} eyebrow="Admin portal" title="Applications overview" description="How job seekers use the tracker, across the whole platform (totals only, no personal details)." actions={<RefreshButton query={query} />} />
      <QueryState query={query}>
        {(data) => {
          const e = data.engagement
          return (
            <div className="space-y-6">
              <dl className="grid grid-cols-2 gap-4 lg:grid-cols-3 xl:grid-cols-6">
                <MiniStat label="Applications" value={number(data.total)} />
                <MiniStat label="Users tracking" value={number(e.users_with_applications)} detail={`${percent(e.share_of_users_tracking)} of ${number(e.job_seekers)} job seekers`} />
                <MiniStat label="Per tracking user" value={e.average_per_tracking_user} detail="average applications" />
                <MiniStat label="Interviews logged" value={number(e.interviews_logged)} />
                <MiniStat label="Interview rate" value={percent(e.interview_rate, 1)} detail="reached Interview or Offer" />
                <MiniStat label="Offer rate" value={percent(e.offer_rate, 1)} />
              </dl>
              <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
                <CategoryChart title="By status" data={data.by_status.map((r) => ({ ...r, label: getStatusMeta(r.status).label }))} labelKey="label" labelHeader="Status" name="Applications" />
                <TrendChart title="New applications per week" description="Last 12 weeks" data={data.weekly} x="week" y="count" name="Applications" xLabel="Week of" />
                <CategoryChart
                  title="Most tracked job titles"
                  description="Top 10, grouped case-insensitively"
                  data={data.top_job_titles}
                  labelKey="title"
                  labelHeader="Job title"
                  name="Applications"
                  labelWidth={160}
                  chartClassName="h-80"
                />
                <CategoryChart title="By work mode" data={data.by_work_mode.map((r) => ({ ...r, label: r.work_mode === 'not_specified' ? 'Not specified' : workModeLabel(r.work_mode) }))} labelKey="label" labelHeader="Work mode" name="Applications" />
              </div>
            </div>
          )
        }}
      </QueryState>
    </>
  )
}
