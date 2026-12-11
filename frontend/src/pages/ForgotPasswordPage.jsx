import { useState } from 'react'
import { Link } from 'react-router-dom'
import { ArrowLeft, KeyRound, MailCheck } from 'lucide-react'
import Input from '../components/common/Input'
import Button from '../components/common/Button'
import Alert from '../components/common/Alert'
import { forgotPassword } from '../services/authService'
import { useForm } from '../hooks/useForm'
import { rules } from '../utils/validation'

const SCHEMA = { email: [rules.required('Email is required'), rules.email('Enter a valid email address')] }

/*
  Asks for a reset link. The answer is the same whether or not the account exists, so this page
  can't be used to find out who has an account. Without e-mail set up, an admin sends the link.
*/
export default function ForgotPasswordPage() {
  const form = useForm({ email: '' }, SCHEMA)
  const [sentMessage, setSentMessage] = useState('')

  const onSubmit = form.handleSubmit(async (values) => {
    const { message } = await forgotPassword(values.email.trim())
    setSentMessage(message)
  })

  return (
    <>
      <span className="grid size-12 place-items-center rounded-2xl bg-gradient-to-br from-primary-500 to-secondary-600 text-white shadow-lg shadow-primary-600/25">
        {sentMessage ? <MailCheck className="size-5" aria-hidden="true" /> : <KeyRound className="size-5" aria-hidden="true" />}
      </span>
      <h1 className="mt-5 font-display text-2xl font-bold tracking-tight text-ink">{sentMessage ? 'Check your inbox' : 'Forgot your password?'}</h1>
      <p className="mt-1 text-sm text-muted">
        {sentMessage ? 'The link works once and expires after 30 minutes.' : "Enter your account's email and we'll send you a link to choose a new password."}
      </p>

      {sentMessage ? (
        <Alert tone="success" className="mt-7">{sentMessage}</Alert>
      ) : (
        <form onSubmit={onSubmit} noValidate className="stagger mt-7 space-y-4">
          {form.formError && <Alert>{form.formError}</Alert>}
          <Input label="Email" name="email" type="email" autoComplete="email" value={form.values.email} onChange={form.handleChange} error={form.errors.email} required />
          <Button type="submit" className="h-11 w-full text-[15px]" loading={form.submitting}>
            Send reset link
          </Button>
        </form>
      )}

      <p className="mt-6 text-center text-sm">
        <Link to="/login" className="focus-ring inline-flex items-center gap-1.5 rounded font-medium text-primary-700 hover:text-primary-900">
          <ArrowLeft className="size-4" aria-hidden="true" /> Back to log in
        </Link>
      </p>
    </>
  )
}
