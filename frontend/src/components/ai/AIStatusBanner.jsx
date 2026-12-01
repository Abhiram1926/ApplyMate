import Alert from '../common/Alert'
import { useApiQuery } from '../../hooks/useApiQuery'
import { getAIStatus } from '../../services/aiService'

// Explains clearly what to do when the backend has no Gemini key, instead of failing mysteriously.
export default function AIStatusBanner() {
  const { data } = useApiQuery(() => getAIStatus(), [])
  if (!data || data.configured) return null
  return (
    <Alert tone="warning" title="AI features are not configured yet" className="mb-6">
      Add <code className="rounded bg-amber-100 px-1">GEMINI_API_KEY=…</code> to <code className="rounded bg-amber-100 px-1">backend/.env</code> and
      restart the backend. You can create a key in Google AI Studio. Your past results stay viewable.
    </Alert>
  )
}
