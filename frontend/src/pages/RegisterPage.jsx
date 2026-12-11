import { Link, useNavigate } from 'react-router-dom'
import { UserPlus } from 'lucide-react'
import Input from '../components/common/Input'
import PasswordInput from '../components/common/PasswordInput'
import Button from '../components/common/Button'
import Alert from '../components/common/Alert'
import { useAuth } from '../hooks/useAuth'
import { useForm } from '../hooks/useForm'
import { rules } from '../utils/validation'

// Same rules as the backend (the backend still re-checks everything).
const hasLetterAndNumber = [(value) => /[A-Za-z]/.test(value) && /\d/.test(value), 'Use at least one letter and one number']

const SCHEMA = {
  fullName: [rules.required('Name is required'), rules.minLength(2, 'Name must be at least 2 characters')],
  email: [rules.required('Email is required'), rules.email('Enter a valid email address')],
  password: [rules.required('Password is required'), rules.minLength(8, 'Use at least 8 characters'), hasLetterAndNumber],
  confirmPassword: [rules.required('Please confirm your password'), [(value, all) => value === all.password, 'Passwords do not match']],
}

export default function RegisterPage() {
  const { register } = useAuth()
  const navigate = useNavigate()
  const form = useForm({ fullName: '', email: '', password: '', confirmPassword: '' }, SCHEMA)

  const onSubmit = form.handleSubmit(
    async (values) => {
      await register({ fullName: values.fullName.trim(), email: values.email.trim(), password: values.password, confirmPassword: values.confirmPassword })
      navigate('/dashboard', { replace: true })
    },
    { fieldMap: { full_name: 'fullName' } },
  )

  return (
    <>
      <span className="grid size-12 place-items-center rounded-2xl bg-gradient-to-br from-primary-500 to-secondary-600 text-white shadow-lg shadow-primary-600/25">
        <UserPlus className="size-5" aria-hidden="true" />
      </span>
      <h1 className="mt-5 font-display text-2xl font-bold tracking-tight text-ink">Create your account</h1>
      <p className="mt-1 text-sm text-muted">Start organizing your job search in minutes.</p>

      <form onSubmit={onSubmit} noValidate className="stagger mt-7 space-y-4">
        {form.formError && <Alert>{form.formError}</Alert>}
        <Input label="Full name" name="fullName" autoComplete="name" value={form.values.fullName} onChange={form.handleChange} error={form.errors.fullName} required />
        <Input label="Email" name="email" type="email" autoComplete="email" value={form.values.email} onChange={form.handleChange} error={form.errors.email} required />
        <PasswordInput label="Password" name="password" autoComplete="new-password" hint="At least 8 characters, with a letter and a number." value={form.values.password} onChange={form.handleChange} error={form.errors.password} required />
        <PasswordInput label="Confirm password" name="confirmPassword" autoComplete="new-password" value={form.values.confirmPassword} onChange={form.handleChange} error={form.errors.confirmPassword} required />
        <Button type="submit" className="h-11 w-full text-[15px]" loading={form.submitting}>
          Create account
        </Button>
      </form>

      <p className="mt-6 text-center text-sm text-muted">
        Already have an account?{' '}
        <Link to="/login" className="focus-ring rounded font-medium text-primary-700 hover:text-primary-900">
          Log in
        </Link>
      </p>
    </>
  )
}
