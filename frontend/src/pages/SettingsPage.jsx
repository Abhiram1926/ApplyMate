import { useState } from 'react'
import { Trash2 } from 'lucide-react'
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

export default function SettingsPage() {
  return (
    <div className="max-w-2xl space-y-6">
      <PageHeader title="Settings" description="Manage your profile and account security." />
      <ProfileCard />
      <PasswordCard />
      <DangerZone />
    </div>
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
      <CardHeader title="Profile" description={user.email} />
      <CardBody>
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

function PasswordCard() {
  const { showToast } = useToast()
  const form = useForm({ currentPassword: '', newPassword: '' }, PASSWORD_SCHEMA)

  const onSubmit = form.handleSubmit(async (values) => {
    await authService.changePassword(values)
    form.reset({ currentPassword: '', newPassword: '' })
    showToast({ title: 'Password changed' })
  })

  return (
    <Card>
      <CardHeader title="Change password" />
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
    <Card className="border-red-200">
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
