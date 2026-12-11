import Alert from '../common/Alert'
import { useApiQuery } from '../../hooks/useApiQuery'
import { getAIStatus } from '../../services/aiService'

// Job seekers only see a friendly notice; the technical reason is on the admin System Status page.
export default function AIStatusBanner() {
  const { data } = useApiQuery(() => getAIStatus(), [])
  if (!data || data.configured) return null
  return (
    <Alert tone="warning" title="AI features aren't available right now" className="mb-6">
      Please try again later. Your past results stay viewable.
    </Alert>
  )
}
