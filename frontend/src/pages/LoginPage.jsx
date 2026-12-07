import { Link, useLocation, useNavigate } from 'react-router-dom'
import { LogIn, UserPlus } from 'lucide-react'
import Input from '../components/common/Input'
import PasswordInput from '../components/common/PasswordInput'
import Button from '../components/common/Button'
import Alert from '../components/common/Alert'
import { useAuth } from '../hooks/useAuth'
import { useForm } from '../hooks/useForm'
import { rules } from '../utils/validation'

const SCHEMA = {
  email: [rules.required('Email is required'), rules.email('Enter a valid email address')],
  password: [rules.required('Password is required')],
}

export default function LoginPage() {
  const { login } = useAuth()
  const navigate = useNavigate()
  const location = useLocation()
  const form = useForm({ email: '', password: '' }, SCHEMA)

  // Go back to the page the user originally wanted (set by ProtectedRoute), or the dashboard.
  const redirectTo = location.state?.from?.pathname ?? '/dashboard'

  const onSubmit = form.handleSubmit(async (values) => {
    await login({ email: values.email.trim(), password: values.password })
    navigate(redirectTo, { replace: true })
  })

  return (
    <>
      <span className="grid size-12 place-items-center rounded-2xl bg-gradient-to-br from-primary-500 to-secondary-600 text-white shadow-lg shadow-primary-600/25">
        <LogIn className="size-5" aria-hidden="true" />
      </span>
      <h1 className="mt-5 font-display text-2xl font-bold tracking-tight text-ink">Welcome back</h1>
      <p className="mt-1 text-sm text-muted">Log in to pick up your job search where you left off.</p>

      <form onSubmit={onSubmit} noValidate className="stagger mt-7 space-y-4">
        {form.formError && <Alert>{form.formError}</Alert>}
        <Input label="Email" name="email" type="email" autoComplete="email" value={form.values.email} onChange={form.handleChange} error={form.errors.email} required />
        <PasswordInput label="Password" name="password" autoComplete="current-password" value={form.values.password} onChange={form.handleChange} error={form.errors.password} required />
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
    </>
  )
}
