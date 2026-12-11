import { useState } from 'react'
import { KeyRound, Settings, ShieldAlert, Trash2, UserRound } from 'lucide-react'
import PageHeader from '../components/common/PageHeader'
import { Card, CardBody, CardHeader } from '../components/common/Card'
import Input from '../components/common/Input'
import Button from '../components/common/Button'
import Alert from '../components/common/Alert'
import ConfirmDialog from '../components/common/ConfirmDialog'
import { useAuth } from '../hooks/useAuth'
import { useForm } from '../hooks/useForm'
import { useToast } from '../hooks/useToast'
import * as authService from '../services/authService'
import { rules } from '../utils/validation'

const PROFILE_SCHEMA = {
  fullName: [rules.required('Name is required'), rules.minLength(2, 'Name must be at least 2 characters')],
  targetRole: [rules.maxLength(120, 'Keep it under 120 characters')],
}

const PASSWORD_SCHEMA = {
  currentPassword: [rules.required('Enter your current password')],
  newPassword: [
    rules.required('Enter a new password'),
    rules.minLength(8, 'Use at least 8 characters'),
    [(value) => /[A-Za-z]/.test(value) && /\d/.test(value), 'Use at least one letter and one number'],
  ],
}

const SECTIONS = [
  { id: 'profile', label: 'Profile', icon: UserRound },
  { id: 'password', label: 'Password', icon: KeyRound },
  { id: 'danger', label: 'Delete account', icon: ShieldAlert },
]

export default function SettingsPage() {
  return (
    <>
      <PageHeader title="Settings" icon={Settings} description="Manage your profile and account security." />
      <div className="grid grid-cols-[minmax(0,1fr)] gap-6 lg:grid-cols-[220px_minmax(0,1fr)]">
        <nav aria-label="Settings sections" className="lg:sticky lg:top-24 lg:h-fit">
          <ul className="flex gap-1 overflow-x-auto rounded-2xl border border-line bg-surface p-1.5 shadow-card lg:flex-col">
            {SECTIONS.map(({ id, label, icon: Icon }) => (
              <li key={id} className="shrink-0">
                <a href={`#${id}`} className="focus-ring flex items-center gap-2.5 rounded-lg px-3 py-2 text-sm font-medium text-muted transition-colors hover:bg-slate-50 hover:text-ink">
                  <Icon className="size-4" aria-hidden="true" />{label}
                </a>
              </li>
            ))}
          </ul>
        </nav>
        <div className="max-w-2xl space-y-6">
          <section id="profile" className="scroll-mt-24"><ProfileCard /></section>
          <section id="password" className="scroll-mt-24"><PasswordCard /></section>
          <section id="danger" className="scroll-mt-24"><DangerZone /></section>
        </div>
      </div>
    </>
  )
}

function ProfileCard() {
  const { user, setUser } = useAuth()
  const { showToast } = useToast()
  const form = useForm({ fullName: user.full_name, targetRole: user.target_role ?? '' }, PROFILE_SCHEMA)

  const onSubmit = form.handleSubmit(
    async (values) => {
      const updated = await authService.updateProfile(values)
      setUser(updated)
      showToast({ title: 'Profile updated' })
    },
    { fieldMap: { full_name: 'fullName', target_role: 'targetRole' } },
  )

  return (
    <Card>
      <CardHeader title="Profile" description="Your name and the role you're aiming for" />
      <CardBody>
        <div className="mb-6 flex items-center gap-4 rounded-xl bg-slate-50 p-4">
          <span className="grid size-12 shrink-0 place-items-center rounded-full bg-gradient-to-br from-primary-500 to-secondary-600 text-base font-semibold text-white" aria-hidden="true">
            {user.full_name.split(' ').filter(Boolean).slice(0, 2).map((part) => part[0].toUpperCase()).join('')}
          </span>
          <div className="min-w-0">
            <p className="truncate font-semibold text-ink">{user.full_name}</p>
            <p className="truncate text-sm text-muted">{user.email}</p>
          </div>
        </div>
        <form onSubmit={onSubmit} noValidate className="space-y-4">
          {form.formError && <Alert>{form.formError}</Alert>}
          <Input label="Full name" name="fullName" value={form.values.fullName} onChange={form.handleChange} error={form.errors.fullName} required />
          <Input label="Target role" name="targetRole" placeholder="e.g. Full Stack Developer" hint="Used to tailor AI interview questions and advice." value={form.values.targetRole} onChange={form.handleChange} error={form.errors.targetRole} />
          <Button type="submit" loading={form.submitting}>Save profile</Button>
        </form>
      </CardBody>
    </Card>
  )
}

// Changing the password signs out every OTHER device; the server returns a new token for this one.
export function PasswordCard() {
  const { refreshSession } = useAuth()
  const { showToast } = useToast()
  const form = useForm({ currentPassword: '', newPassword: '' }, PASSWORD_SCHEMA)

  const onSubmit = form.handleSubmit(async (values) => {
    refreshSession(await authService.changePassword(values))
    form.reset({ currentPassword: '', newPassword: '' })
    showToast({ title: 'Password changed', description: 'Other devices have been signed out.' })
  })

  return (
    <Card>
      <CardHeader title="Change password" description="Use at least 8 characters, with a letter and a number" />
      <CardBody>
        <form onSubmit={onSubmit} noValidate className="space-y-4">
          {form.formError && <Alert>{form.formError}</Alert>}
          <Input label="Current password" name="currentPassword" type="password" autoComplete="current-password" value={form.values.currentPassword} onChange={form.handleChange} error={form.errors.currentPassword} required />
          <Input label="New password" name="newPassword" type="password" autoComplete="new-password" value={form.values.newPassword} onChange={form.handleChange} error={form.errors.newPassword} required />
          <Button type="submit" variant="outline" loading={form.submitting}>Change password</Button>
        </form>
      </CardBody>
    </Card>
  )
}

function DangerZone() {
  const { logout } = useAuth()
  const [confirmOpen, setConfirmOpen] = useState(false)

  return (
    <Card className="border-red-200 bg-red-50/20">
      <CardHeader title="Delete account" description="Permanently delete your account and all of your data: applications, resumes, AI history and chats." />
      <CardBody>
        <Button variant="danger" leftIcon={Trash2} onClick={() => setConfirmOpen(true)}>Delete my account</Button>
      </CardBody>
      <ConfirmDialog
        open={confirmOpen}
        onClose={() => setConfirmOpen(false)}
        title="Delete your account?"
        description="This permanently removes all your data. It cannot be undone."
        confirmLabel="Delete everything"
        onConfirm={async () => {
          await authService.deleteAccount()
          logout()
        }}
      />
    </Card>
  )
}
