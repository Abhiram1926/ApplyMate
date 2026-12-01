import { Link, useLocation, useNavigate } from 'react-router-dom'
import Input from '../components/common/Input'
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
      <h1 className="text-2xl font-semibold tracking-tight">Welcome back</h1>
      <p className="mt-1 text-sm text-muted">Log in to continue your job search.</p>

      <form onSubmit={onSubmit} noValidate className="mt-8 space-y-4">
        {form.formError && <Alert>{form.formError}</Alert>}
        <Input label="Email" name="email" type="email" autoComplete="email" value={form.values.email} onChange={form.handleChange} error={form.errors.email} required />
        <Input label="Password" name="password" type="password" autoComplete="current-password" value={form.values.password} onChange={form.handleChange} error={form.errors.password} required />
        <Button type="submit" className="w-full" loading={form.submitting}>
          Log in
        </Button>
      </form>

      <p className="mt-6 text-center text-sm text-muted">
        New to ApplyMate?{' '}
        <Link to="/register" className="focus-ring rounded font-medium text-primary-700 hover:text-primary-900">
          Create an account
        </Link>
      </p>
    </>
  )
}
