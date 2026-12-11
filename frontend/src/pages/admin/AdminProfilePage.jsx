import { ShieldCheck, UserCog } from 'lucide-react'
import PageHeader from '../../components/common/PageHeader'
import { Card, CardBody, CardHeader } from '../../components/common/Card'
import Input from '../../components/common/Input'
import Button from '../../components/common/Button'
import Alert from '../../components/common/Alert'
import { PasswordCard } from '../SettingsPage'
import { dateTime } from '../../components/admin/AdminUI'
import { useAuth } from '../../hooks/useAuth'
import { useForm } from '../../hooks/useForm'
import { useToast } from '../../hooks/useToast'
import * as authService from '../../services/authService'
import { rules } from '../../utils/validation'

const SCHEMA = { fullName: [rules.required('Name is required'), rules.minLength(2, 'Name must be at least 2 characters')] }

// The administrator's own account: display name and password. Admin accounts can't be deleted here.
export default function AdminProfilePage() {
  const { user, setUser } = useAuth()
  const { showToast } = useToast()
  const form = useForm({ fullName: user.full_name }, SCHEMA)

  const onSubmit = form.handleSubmit(
    async (values) => {
      setUser(await authService.updateProfile({ fullName: values.fullName, targetRole: null }))
      showToast({ title: 'Profile updated' })
    },
    { fieldMap: { full_name: 'fullName' } },
  )

  return (
    <>
      <PageHeader icon={UserCog} eyebrow="Admin portal" title="Admin profile" description="Your administrator account." />
      <div className="max-w-2xl space-y-6">
        <Card>
          <CardHeader title="Account" />
          <CardBody>
            <div className="mb-6 flex items-center gap-4 rounded-xl bg-slate-900 p-4 text-white">
              <span className="grid size-12 shrink-0 place-items-center rounded-full bg-amber-300/20 text-amber-200">
                <ShieldCheck className="size-6" aria-hidden="true" />
              </span>
              <div className="min-w-0">
                <p className="truncate font-semibold">{user.full_name}</p>
                <p className="truncate text-sm text-white/60">{user.email} · Administrator since {dateTime(user.created_at)}</p>
              </div>
            </div>
            <form onSubmit={onSubmit} noValidate className="space-y-4">
              {form.formError && <Alert>{form.formError}</Alert>}
              <Input label="Display name" name="fullName" value={form.values.fullName} onChange={form.handleChange} error={form.errors.fullName} required />
              <Button type="submit" loading={form.submitting}>Save</Button>
            </form>
          </CardBody>
        </Card>
        <PasswordCard />
        <p className="text-xs text-muted">
          The admin e-mail can only be changed on the server. New administrators are created with <code className="font-mono">python -m app.scripts.create_admin</code>.
        </p>
      </div>
    </>
  )
}
