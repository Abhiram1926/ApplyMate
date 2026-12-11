import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { LogIn, ShieldCheck, UserPlus } from 'lucide-react'
import Input from '../components/common/Input'
import PasswordInput from '../components/common/PasswordInput'
import Button from '../components/common/Button'
import Alert from '../components/common/Alert'
import RememberMe from '../components/auth/RememberMe'
import { homeFor } from '../components/auth/RouteGuards'
import { SESSION_EXPIRED_KEY } from '../context/AuthProvider'
import { useAuth } from '../hooks/useAuth'
import { useForm } from '../hooks/useForm'
import { getErrorCode } from '../utils/apiError'
import { rules } from '../utils/validation'

const SCHEMA = {
  email: [rules.required('Email is required'), rules.email('Enter a valid email address')],
  password: [rules.required('Password is required')],
}

function readExpired() {
  try {
    return window.sessionStorage.getItem(SESSION_EXPIRED_KEY) === '1'
  } catch {
    return false
  }
}

export default function LoginPage() {
  const { login } = useAuth()
  const navigate = useNavigate()
  const form = useForm({ email: '', password: '' }, SCHEMA)
  const [remember, setRemember] = useState(false)
  const [expired] = useState(readExpired)
  const [adminAccount, setAdminAccount] = useState(false)

  const onSubmit = form.handleSubmit(async (values) => {
    setAdminAccount(false)
    try {
      const user = await login({ email: values.email.trim(), password: values.password, remember })
      navigate(homeFor(user), { replace: true }) // always start on your dashboard
    } catch (error) {
      if (getErrorCode(error) === 'use_admin_login') setAdminAccount(true)
      throw error
    }
  })

  return (
    <>
      <span className="grid size-12 place-items-center rounded-2xl bg-gradient-to-br from-primary-500 to-secondary-600 text-white shadow-lg shadow-primary-600/25">
        <LogIn className="size-5" aria-hidden="true" />
      </span>
      <h1 className="mt-5 font-display text-2xl font-bold tracking-tight text-ink">Welcome back</h1>
      <p className="mt-1 text-sm text-muted">Log in to pick up your job search where you left off.</p>

      <form onSubmit={onSubmit} noValidate className="stagger mt-7 space-y-4">
        {expired && !form.formError && <Alert tone="info">Your session has expired. Please log in again.</Alert>}
        {adminAccount ? (
          <Alert tone="info" title="This is an administrator account">
            Administrators sign in on the admin portal.{' '}
            <Link to="/admin/login" className="font-medium underline underline-offset-2">Go to the admin login</Link>
          </Alert>
        ) : (
          form.formError && <Alert>{form.formError}</Alert>
        )}
        <Input label="Email" name="email" type="email" autoComplete="email" value={form.values.email} onChange={form.handleChange} error={form.errors.email} required />
        <PasswordInput label="Password" name="password" autoComplete="current-password" value={form.values.password} onChange={form.handleChange} error={form.errors.password} required />
        <div className="flex items-start justify-between gap-3">
          <RememberMe checked={remember} onChange={setRemember} hint="Stay signed in on this device for 30 days" />
          <Link to="/forgot-password" className="focus-ring shrink-0 rounded text-sm font-medium text-primary-700 hover:text-primary-900">
            Forgot password?
          </Link>
        </div>
        <Button type="submit" className="h-11 w-full text-[15px]" loading={form.submitting}>
          Log in
        </Button>
      </form>

      <div className="my-6 flex items-center gap-3 text-xs text-muted">
        <span className="h-px flex-1 bg-line" aria-hidden="true" /> New to ApplyMate? <span className="h-px flex-1 bg-line" aria-hidden="true" />
      </div>
      <Link
        to="/register"
        className="focus-ring flex h-11 w-full select-none items-center justify-center gap-2 rounded-lg border border-line bg-surface text-[15px] font-medium text-ink shadow-card transition-all hover:border-primary-200 hover:bg-primary-50/50 hover:text-primary-800 active:scale-[0.98]"
      >
        <UserPlus className="size-4" aria-hidden="true" />
        Create a free account
      </Link>
      <p className="mt-6 text-center text-xs text-muted">
        <Link to="/admin/login" className="focus-ring inline-flex items-center gap-1 rounded hover:text-ink">
          <ShieldCheck className="size-3.5" aria-hidden="true" /> Administrator? Sign in here
        </Link>
      </p>
    </>
  )
}
