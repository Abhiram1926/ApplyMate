import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { Activity, ArrowLeft, BarChart3, Lock, ShieldCheck, Users } from 'lucide-react'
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
    <div className="selection-on-dark relative isolate min-h-screen overflow-hidden bg-[#070b18] lg:grid lg:grid-cols-[minmax(0,1fr)_minmax(0,560px)]">
      <Backdrop />

      {/* Left: what this portal is (large screens only) */}
      <aside className="relative hidden flex-col justify-between border-r border-white/[0.06] px-12 py-10 text-white lg:flex xl:px-16">
        <BrandMark tagline />
        <div className="max-w-lg animate-enter">
          <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-300/25 bg-amber-300/10 px-3 py-1 text-xs font-semibold uppercase tracking-wider text-amber-200">
            <ShieldCheck className="size-3.5" aria-hidden="true" /> Admin console
          </span>
          <p className="mt-6 font-display text-4xl font-bold leading-[1.15] tracking-tight xl:text-[44px]">
            Run ApplyMate with{' '}
            <span className="bg-gradient-to-r from-amber-200 via-amber-300 to-primary-300 bg-clip-text text-transparent">clarity and control.</span>
          </p>
          <p className="mt-4 text-[15px] leading-relaxed text-white/60">
            Live platform numbers, user accounts, AI usage and system health in one secure place.
          </p>
          <ul className="mt-10 space-y-4">
            {FEATURES.map(({ icon: Icon, title, text }) => (
              <li key={title} className="flex items-start gap-4">
                <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-white/[0.06] text-amber-200 ring-1 ring-white/10">
                  <Icon className="size-[18px]" aria-hidden="true" />
                </span>
                <span>
                  <span className="block text-sm font-semibold text-white">{title}</span>
                  <span className="block text-sm text-white/50">{text}</span>
                </span>
              </li>
            ))}
          </ul>
        </div>
        <p className="flex items-center gap-2 text-xs text-white/40">
          <Lock className="size-3.5" aria-hidden="true" /> Every sign-in is checked by the server and recorded in the admin logs.
        </p>
      </aside>

      {/* Right: the sign-in form */}
      <main className="relative flex min-h-screen flex-col items-center justify-center px-4 py-10 sm:px-8">
        <div className="w-full max-w-[420px] animate-enter">
          <div className="mb-6 flex items-center justify-between lg:hidden">
            <BrandMark />
            <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-300/30 bg-amber-300/10 px-3 py-1 text-xs font-semibold uppercase tracking-wider text-amber-200">
              <ShieldCheck className="size-3.5" aria-hidden="true" /> Admin portal
            </span>
          </div>

          <div className="relative rounded-3xl border border-white/10 bg-surface p-7 shadow-[0_30px_80px_-20px_rgba(0,0,0,0.6)] sm:p-9">
            <div aria-hidden="true" className="absolute inset-x-10 -top-px h-px bg-gradient-to-r from-transparent via-amber-300/70 to-transparent" />
            <span className="grid size-12 place-items-center rounded-2xl bg-gradient-to-br from-slate-800 to-slate-950 text-amber-300 shadow-lg shadow-slate-900/30 ring-1 ring-slate-700">
              <Lock className="size-5" aria-hidden="true" />
            </span>
            <h1 className="mt-5 font-display text-[26px] font-bold tracking-tight text-ink">Administrator sign in</h1>
            <p className="mt-1.5 text-sm text-muted">Restricted area. Only authorized administrator accounts can sign in.</p>

            <form onSubmit={onSubmit} noValidate className="stagger mt-7 space-y-4">
              {expired && !form.formError && <Alert tone="info">Your admin session has expired. Please sign in again.</Alert>}
              {form.formError && <Alert>{form.formError}</Alert>}
              <Input label="Email" name="email" type="email" autoComplete="username" placeholder="admin@yourdomain.com" value={form.values.email} onChange={form.handleChange} error={form.errors.email} required />
              <PasswordInput label="Password" name="password" autoComplete="current-password" value={form.values.password} onChange={form.handleChange} error={form.errors.password} required />
              <div className="flex items-start justify-between gap-3">
                <RememberMe checked={remember} onChange={setRemember} hint="Stay signed in for 8 hours" />
                <Link to="/forgot-password" className="focus-ring shrink-0 rounded text-sm font-medium text-primary-700 hover:text-primary-900">
                  Forgot password?
                </Link>
              </div>
              <Button type="submit" className="h-11 w-full bg-slate-900 text-[15px] shadow-lg shadow-slate-900/20 hover:bg-slate-800" loading={form.submitting}>
                Sign in to admin portal
              </Button>
            </form>
          </div>

          <p className="mt-6 text-center text-sm text-white/55">
            <Link to="/login" className="focus-ring inline-flex items-center gap-1.5 rounded hover:text-white">
              <ArrowLeft className="size-4" aria-hidden="true" /> Back to the ApplyMate user login
            </Link>
          </p>
        </div>
      </main>
    </div>
  )
}

const FEATURES = [
  { icon: Users, title: 'User management', text: 'Accounts, activation and one-time reset links.' },
  { icon: Activity, title: 'Live monitoring', text: 'System status, API traffic, database and error logs.' },
  { icon: BarChart3, title: 'Reports and AI usage', text: 'Trends, CSV exports and token consumption.' },
]

function Backdrop() {
  return (
    <>
      <div aria-hidden="true" className="pointer-events-none absolute -left-40 -top-40 -z-10 size-[40rem] rounded-full bg-primary-700/25 blur-3xl" />
      <div aria-hidden="true" className="pointer-events-none absolute -bottom-48 right-0 -z-10 size-[34rem] rounded-full bg-amber-500/10 blur-3xl" />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 -z-10 opacity-[0.05]"
        style={{
          backgroundImage: 'linear-gradient(rgb(255 255 255) 1px, transparent 1px), linear-gradient(90deg, rgb(255 255 255) 1px, transparent 1px)',
          backgroundSize: '44px 44px',
          maskImage: 'radial-gradient(ellipse 70% 60% at 35% 40%, black, transparent)',
          WebkitMaskImage: 'radial-gradient(ellipse 70% 60% at 35% 40%, black, transparent)',
        }}
      />
    </>
  )
}
