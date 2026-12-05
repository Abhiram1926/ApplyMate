import { Outlet } from 'react-router-dom'
import { BarChart3, ScanSearch, MessagesSquare } from 'lucide-react'
import { BrandMark } from './Sidebar'

const HIGHLIGHTS = [
  { icon: BarChart3, text: 'Track: every application, interview and follow-up in one place' },
  { icon: ScanSearch, text: 'Tailor: real skill coverage per job, suggestions that never invent skills' },
  { icon: MessagesSquare, text: 'Prepare: 51 questions per job, from beginner to advanced' },
]

// Split layout for login/register: brand panel (desktop only) + form.
export default function AuthLayout() {
  return (
    <div className="grid min-h-screen lg:grid-cols-2">
      <aside className="relative hidden flex-col justify-between overflow-hidden bg-sidebar p-12 text-white/80 lg:flex">
        <div aria-hidden="true" className="pointer-events-none absolute -right-24 -top-24 size-96 rounded-full bg-primary-600/30 blur-3xl" />
        <div aria-hidden="true" className="pointer-events-none absolute -bottom-32 -left-16 size-96 rounded-full bg-secondary-600/20 blur-3xl" />
        <BrandMark className="relative" tagline />
        <div className="relative">
          <h2 className="max-w-md text-3xl font-bold leading-tight tracking-tight text-white">
            Track every application. Tailor your resume honestly. Prepare for the interview.
          </h2>
          <ul className="mt-8 space-y-4">
            {HIGHLIGHTS.map(({ icon: Icon, text }) => (
              <li key={text} className="flex items-center gap-3 text-sm">
                <span className="grid size-10 place-items-center rounded-xl bg-white/10 ring-1 ring-white/10">
                  <Icon className="size-5 text-primary-300" aria-hidden="true" />
                </span>
                {text}
              </li>
            ))}
          </ul>
        </div>
        <p className="relative text-xs text-white/40">© ApplyMate · Track · Tailor · Prepare</p>
      </aside>

      <main className="flex items-center justify-center px-4 py-12 sm:px-8">
        <div className="w-full max-w-sm">
          <Outlet />
        </div>
      </main>
    </div>
  )
}
