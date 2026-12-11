import { useState } from 'react'
import { SlidersHorizontal } from 'lucide-react'
import PageHeader from '../../components/common/PageHeader'
import { Card, CardBody, CardHeader } from '../../components/common/Card'
import Alert from '../../components/common/Alert'
import Button from '../../components/common/Button'
import Input from '../../components/common/Input'
import Textarea from '../../components/common/Textarea'
import { QueryState, number } from '../../components/admin/AdminUI'
import { useApiQuery } from '../../hooks/useApiQuery'
import { useToast } from '../../hooks/useToast'
import { getPlatformSettings, updatePlatformSettings } from '../../services/adminService'
import { getErrorMessage } from '../../utils/apiError'
import { cn } from '../../utils/cn'

/*
  Platform settings are enforced by the SERVER (registration, AI switch, AI limits), so
  changing them here takes effect for every user immediately.
*/
export default function AdminSettingsPage() {
  const query = useApiQuery(getPlatformSettings, [])
  return (
    <>
      <PageHeader icon={SlidersHorizontal} eyebrow="Admin portal" title="Platform settings" description="Switches that apply to every job seeker, enforced by the server." />
      <QueryState query={query} skeletons={2}>
        {(data) => <SettingsForm key={JSON.stringify(data.settings)} view={data} onSaved={(next) => query.setData(next)} />}
      </QueryState>
    </>
  )
}

function SettingsForm({ view, onSaved }) {
  const { showToast } = useToast()
  const { settings, configuration: config } = view
  const [registration, setRegistration] = useState(settings.registration_open)
  const [aiEnabled, setAiEnabled] = useState(settings.ai_features_enabled)
  const [limit, setLimit] = useState(settings.ai_daily_token_limit_per_user ?? '')
  const [announcement, setAnnouncement] = useState(settings.user_announcement ?? '')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')

  const limitInvalid = limit !== '' && (!/^\d+$/.test(String(limit)) || Number(limit) > 10_000_000)

  async function save(event) {
    event.preventDefault()
    if (limitInvalid) return
    setSaving(true)
    setError('')
    try {
      const changes = { registration_open: registration, ai_features_enabled: aiEnabled, user_announcement: announcement.trim() }
      if (limit === '') changes.reset_ai_daily_token_limit = true
      else changes.ai_daily_token_limit_per_user = Number(limit)
      onSaved(await updatePlatformSettings(changes))
      showToast({ title: 'Settings saved', description: 'They apply to every user right away.' })
    } catch (err) {
      setError(getErrorMessage(err))
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="grid grid-cols-1 gap-6 xl:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
      <form onSubmit={save} noValidate className="space-y-6">
        <Card>
          <CardHeader title="Access and features" />
          <CardBody className="space-y-5">
            <Switch
              label="Allow new registrations"
              description="When off, the Register page refuses new accounts. Existing users can still sign in."
              checked={registration}
              onChange={setRegistration}
            />
            <Switch
              label="AI features enabled"
              description="When off, every AI feature (analyzer, assistant, interview prep, smart search) is paused for all users with a maintenance message."
              checked={aiEnabled}
              onChange={setAiEnabled}
            />
            <Input
              label="Daily AI token limit per user"
              name="limit"
              inputMode="numeric"
              value={limit}
              onChange={(e) => setLimit(e.target.value.trim())}
              error={limitInvalid ? 'Enter a whole number up to 10,000,000, or leave empty' : undefined}
              hint={`Leave empty to use the server default (${config.default_daily_token_limit ? number(config.default_daily_token_limit) : 'no limit'}). 0 means no limit.`}
            />
          </CardBody>
        </Card>
        <Card>
          <CardHeader title="Announcement" description="Shown as a banner at the top of every job seeker page. Leave empty to hide it." />
          <CardBody>
            <Textarea label="Message" name="announcement" rows={3} maxLength={500} value={announcement} onChange={(e) => setAnnouncement(e.target.value)} hint={`${announcement.length}/500`} />
          </CardBody>
        </Card>
        {error && <Alert>{error}</Alert>}
        <Button type="submit" loading={saving} disabled={limitInvalid}>Save settings</Button>
      </form>

      <Card className="h-fit">
        <CardHeader title="Server configuration" description="Read-only. Changed in the server's environment variables." />
        <CardBody>
          <dl className="divide-y divide-slate-100 text-sm">
            <Row label="Environment" value={config.environment} />
            <Row label="AI provider" value={config.ai_configured ? 'Configured' : 'Not configured'} />
            <Row label="AI model" value={<span className="font-mono text-xs">{config.ai_model}</span>} />
            <Row label="Backup model" value={<span className="font-mono text-xs">{config.ai_backup_model}</span>} />
            <Row label="Embedding model" value={<span className="font-mono text-xs">{config.embedding_model}</span>} />
            <Row label="AI requests per minute" value={config.ai_rate_limit_per_minute} />
            <Row label="Password-reset e-mail" value={config.email_configured ? 'On' : 'Off (admins create reset links)'} />
            <Row label="User session" value={`${config.user_session_minutes} min (remember me: ${config.remember_me_days} days)`} />
            <Row label="Admin session" value={`${config.admin_session_minutes} min`} />
            <Row label="Log retention" value={`${config.log_retention_days} days`} />
          </dl>
        </CardBody>
      </Card>
    </div>
  )
}

function Row({ label, value }) {
  return (
    <div className="flex items-start justify-between gap-4 py-2.5">
      <dt className="text-muted">{label}</dt>
      <dd className="text-right font-medium text-ink">{value}</dd>
    </div>
  )
}

function Switch({ label, description, checked, onChange }) {
  return (
    <label className="flex cursor-pointer items-start justify-between gap-4">
      <span>
        <span className="block text-sm font-medium text-ink">{label}</span>
        <span className="mt-0.5 block text-xs text-muted">{description}</span>
      </span>
      <span className="relative mt-0.5 inline-flex shrink-0">
        <input type="checkbox" role="switch" checked={checked} onChange={(e) => onChange(e.target.checked)} className="peer sr-only" />
        <span
          aria-hidden="true"
          className={cn(
            'h-6 w-11 rounded-full transition-colors peer-focus-visible:ring-2 peer-focus-visible:ring-primary-500 peer-focus-visible:ring-offset-2',
            checked ? 'bg-primary-600' : 'bg-slate-300',
          )}
        />
        <span aria-hidden="true" className={cn('absolute left-0.5 top-0.5 size-5 rounded-full bg-white shadow transition-transform', checked && 'translate-x-5')} />
      </span>
    </label>
  )
}
