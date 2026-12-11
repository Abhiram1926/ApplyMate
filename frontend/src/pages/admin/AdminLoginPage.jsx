import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { ArrowLeft, Lock, ShieldCheck } from 'lucide-react'
import Input from '../../components/common/Input'
import PasswordInput from '../../components/common/PasswordInput'
import Button from '../../components/common/Button'
import Alert from '../../components/common/Alert'
import RememberMe from '../../components/auth/RememberMe'
import { BrandMark } from '../../layouts/Sidebar'
import { SESSION_EXPIRED_KEY } from '../../context/AuthProvider'
import { useAuth } from '../../hooks/useAuth'
import { useForm } from '../../hooks/useForm'
import { rules } from '../../utils/validation'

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

/*
  /admin/login: the administrator portal's own sign-in. There is no registration here:
  administrator accounts are created with the `create_admin` command on the server.
  The server answers job-seeker accounts with the same "incorrect" message as a wrong password.
*/
export default function AdminLoginPage() {
  const { login } = useAuth()
  const navigate = useNavigate()
  const form = useForm({ email: '', password: '' }, SCHEMA)
  const [remember, setRemember] = useState(false)
  const [expired] = useState(readExpired)

  const onSubmit = form.handleSubmit(async (values) => {
    await login({ email: values.email.trim(), password: values.password, remember }, { portal: 'admin' })
    navigate('/admin/dashboard', { replace: true })
  })

  return (
    <div className="selection-on-dark relative isolate grid min-h-screen place-items-center overflow-hidden bg-[#0b1020] px-4 py-10">
      <div aria-hidden="true" className="pointer-events-none absolute -top-40 left-1/2 -z-10 size-[36rem] -translate-x-1/2 rounded-full bg-primary-700/25 blur-3xl" />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 -z-10 opacity-[0.05]"
        style={{
          backgroundImage: 'linear-gradient(rgb(255 255 255) 1px, transparent 1px), linear-gradient(90deg, rgb(255 255 255) 1px, transparent 1px)',
          backgroundSize: '40px 40px',
          maskImage: 'radial-gradient(ellipse 60% 50% at 50% 40%, black, transparent)',
          WebkitMaskImage: 'radial-gradient(ellipse 60% 50% at 50% 40%, black, transparent)',
        }}
      />

      <div className="w-full max-w-md animate-enter">
        <div className="mb-6 flex items-center justify-between">
          <BrandMark />
          <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-300/30 bg-amber-300/10 px-3 py-1 text-xs font-semibold uppercase tracking-wider text-amber-200">
            <ShieldCheck className="size-3.5" aria-hidden="true" /> Admin portal
          </span>
        </div>

        <div className="rounded-2xl border border-white/10 bg-surface p-7 shadow-overlay sm:p-8">
          <span className="grid size-12 place-items-center rounded-2xl bg-slate-900 text-amber-300 ring-1 ring-slate-700">
            <Lock className="size-5" aria-hidden="true" />
          </span>
          <h1 className="mt-5 font-display text-2xl font-bold tracking-tight text-ink">Administrator sign in</h1>
          <p className="mt-1 text-sm text-muted">Restricted area. Only authorized administrator accounts can sign in.</p>

          <form onSubmit={onSubmit} noValidate className="stagger mt-7 space-y-4">
            {expired && !form.formError && <Alert tone="info">Your admin session has expired. Please sign in again.</Alert>}
            {form.formError && <Alert>{form.formError}</Alert>}
            <Input label="Email" name="email" type="email" autoComplete="username" value={form.values.email} onChange={form.handleChange} error={form.errors.email} required />
            <PasswordInput label="Password" name="password" autoComplete="current-password" value={form.values.password} onChange={form.handleChange} error={form.errors.password} required />
            <div className="flex items-start justify-between gap-3">
              <RememberMe checked={remember} onChange={setRemember} hint="Stay signed in for 8 hours" />
              <Link to="/forgot-password" className="focus-ring shrink-0 rounded text-sm font-medium text-primary-700 hover:text-primary-900">
                Forgot password?
              </Link>
            </div>
            <Button type="submit" className="h-11 w-full bg-slate-900 text-[15px] hover:bg-slate-800" loading={form.submitting}>
              Sign in to admin portal
            </Button>
          </form>
        </div>

        <p className="mt-6 text-center text-sm text-white/60">
          <Link to="/login" className="focus-ring inline-flex items-center gap-1.5 rounded hover:text-white">
            <ArrowLeft className="size-4" aria-hidden="true" /> Back to the ApplyMate user login
          </Link>
        </p>
      </div>
    </div>
  )
}
