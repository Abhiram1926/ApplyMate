import { useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { CheckCircle2, LockKeyhole } from 'lucide-react'
import PasswordInput from '../components/common/PasswordInput'
import Button from '../components/common/Button'
import Alert from '../components/common/Alert'
import { resetPassword } from '../services/authService'
import { useAuth } from '../hooks/useAuth'
import { useForm } from '../hooks/useForm'
import { rules } from '../utils/validation'

const hasLetterAndNumber = [(value) => /[A-Za-z]/.test(value) && /\d/.test(value), 'Use at least one letter and one number']
const SCHEMA = {
  password: [rules.required('Choose a new password'), rules.minLength(8, 'Use at least 8 characters'), hasLetterAndNumber],
  confirmPassword: [rules.required('Please confirm your password'), [(value, all) => value === all.password, 'Passwords do not match']],
}

// Opened from a reset link: /reset-password?token=...
export default function ResetPasswordPage() {
  const [params] = useSearchParams()
  const token = params.get('token') ?? ''
  const form = useForm({ password: '', confirmPassword: '' }, SCHEMA)
  const [done, setDone] = useState(false)
  const { status, logout } = useAuth()

  const onSubmit = form.handleSubmit(async (values) => {
    await resetPassword({ token, newPassword: values.password })
    setDone(true)
    if (status === 'authenticated') await logout() // that session was just revoked on the server
  })

  return (
    <>
      <span className="grid size-12 place-items-center rounded-2xl bg-gradient-to-br from-primary-500 to-secondary-600 text-white shadow-lg shadow-primary-600/25">
        {done ? <CheckCircle2 className="size-5" aria-hidden="true" /> : <LockKeyhole className="size-5" aria-hidden="true" />}
      </span>
      <h1 className="mt-5 font-display text-2xl font-bold tracking-tight text-ink">{done ? 'Password changed' : 'Choose a new password'}</h1>
      <p className="mt-1 text-sm text-muted">{done ? 'You were signed out on every device. Log in with your new password.' : 'This link works once.'}</p>

      {done ? (
        <Link to="/login" className="focus-ring mt-7 flex h-11 w-full items-center justify-center rounded-lg bg-primary-600 text-[15px] font-medium text-white shadow-sm hover:bg-primary-700">
          Log in
        </Link>
      ) : !token ? (
        <Alert className="mt-7">This reset link is incomplete. Open the full link from your e-mail, or ask for a new one.</Alert>
      ) : (
        <form onSubmit={onSubmit} noValidate className="stagger mt-7 space-y-4">
          {form.formError && <Alert>{form.formError}</Alert>}
          <PasswordInput label="New password" name="password" autoComplete="new-password" hint="At least 8 characters, with a letter and a number." value={form.values.password} onChange={form.handleChange} error={form.errors.password} required />
          <PasswordInput label="Confirm new password" name="confirmPassword" autoComplete="new-password" value={form.values.confirmPassword} onChange={form.handleChange} error={form.errors.confirmPassword} required />
          <Button type="submit" className="h-11 w-full text-[15px]" loading={form.submitting}>
            Save new password
          </Button>
        </form>
      )}
      {!done && (
        <p className="mt-6 text-center text-sm text-muted">
          Link expired? <Link to="/forgot-password" className="focus-ring rounded font-medium text-primary-700 hover:text-primary-900">Ask for a new one</Link>
        </p>
      )}
    </>
  )
}
