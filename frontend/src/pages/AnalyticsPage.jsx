import PageHeader from '../components/common/PageHeader'
import Spinner from '../components/common/Spinner'
import Alert from '../components/common/Alert'
import { ApplicationsOverTimeChart, MonthlyActivityChart, StatusDistributionChart } from '../components/dashboard/Charts'
import { useApiQuery } from '../hooks/useApiQuery'
import { getDashboardAnalytics } from '../services/dashboardService'
import { getErrorMessage } from '../utils/apiError'
import { userTimeZone } from '../utils/datetime'

export default function AnalyticsPage() {
  const { data, loading, error } = useApiQuery(() => getDashboardAnalytics(), [])

  return (
    <>
      <PageHeader title="Analytics" description={`Trends calculated from your own data (timezone: ${userTimeZone}).`} />
      {loading && !data && <Spinner label="Loading analytics…" />}
      {error && <Alert title="Could not load analytics">{getErrorMessage(error)}</Alert>}
      {data && (
        <div className="grid gap-6 lg:grid-cols-2">
          <ApplicationsOverTimeChart className="lg:col-span-2" data={data.applications_over_time} />
          <StatusDistributionChart data={data.status_distribution} />
          <MonthlyActivityChart data={data.monthly_activity} />
        </div>
      )}
    </>
  )
}
