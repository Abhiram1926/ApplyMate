import { Outlet } from 'react-router-dom'
import { BarChart3, ScanSearch, MessagesSquare } from 'lucide-react'
import { BrandMark } from './Sidebar'

const HIGHLIGHTS = [
  { icon: BarChart3, text: 'Track every application and see your real progress' },
  { icon: ScanSearch, text: 'Compare your resume with any job description using AI' },
  { icon: MessagesSquare, text: 'Practice interview questions and get feedback' },
]

// Split layout for login/register: brand panel (desktop only) + form.
export default function AuthLayout() {
  return (
    <div className="grid min-h-screen lg:grid-cols-2">
      <aside className="hidden flex-col justify-between bg-primary-950 p-12 text-primary-100 lg:flex">
        <BrandMark />
        <div>
          <h2 className="max-w-md text-3xl font-semibold leading-tight tracking-tight text-white">
            Your AI-powered job search companion.
          </h2>
          <ul className="mt-8 space-y-4">
            {HIGHLIGHTS.map(({ icon: Icon, text }) => (
              <li key={text} className="flex items-center gap-3 text-sm">
                <span className="grid size-9 place-items-center rounded-lg bg-white/10">
                  <Icon className="size-5 text-accent-400" aria-hidden="true" />
                </span>
                {text}
              </li>
            ))}
          </ul>
        </div>
        <p className="text-xs text-primary-300/70">© ApplyMate</p>
      </aside>

      <main className="flex items-center justify-center px-4 py-12 sm:px-8">
        <div className="w-full max-w-sm">
          <Outlet />
        </div>
      </main>
    </div>
  )
}
