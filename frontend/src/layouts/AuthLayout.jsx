import { Link, Outlet } from 'react-router-dom'
import { ArrowLeft, Briefcase, KeyRound, MessagesSquare, ScanSearch, ShieldCheck } from 'lucide-react'
import { BrandMark } from './Sidebar'
import Spotlight from '../components/common/Spotlight'

const STEPS = [
  { icon: Briefcase, title: 'Track', text: 'Every application, interview and follow-up in one pipeline', color: 'text-sky-300' },
  { icon: ScanSearch, title: 'Tailor', text: 'Real skill coverage per job, suggestions that never invent skills', color: 'text-primary-300' },
  { icon: MessagesSquare, title: 'Prepare', text: '51 interview questions per job, from beginner to advanced', color: 'text-fuchsia-300' },
]

/*
  Split layout for login/register: brand panel (desktop) + form.
  On phones the brand panel is hidden, so a compact dark header with the logo takes its place.
*/
export default function AuthLayout() {
  return (
    <div className="grid min-h-screen bg-canvas lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
      <aside className="selection-on-dark relative isolate hidden flex-col justify-between overflow-hidden bg-sidebar p-12 text-white/80 lg:flex">
        <div aria-hidden="true" className="pointer-events-none absolute -right-24 -top-24 -z-10 size-[28rem] animate-drift rounded-full bg-primary-600/30 blur-3xl" />
        <div aria-hidden="true" className="pointer-events-none absolute -bottom-32 -left-16 -z-10 size-96 animate-drift rounded-full bg-secondary-600/25 blur-3xl [animation-delay:-8s]" />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 -z-10 opacity-[0.06]"
          style={{
            backgroundImage: 'linear-gradient(rgb(255 255 255) 1px, transparent 1px), linear-gradient(90deg, rgb(255 255 255) 1px, transparent 1px)',
            backgroundSize: '44px 44px',
            maskImage: 'radial-gradient(ellipse 80% 60% at 40% 50%, black, transparent)',
            WebkitMaskImage: 'radial-gradient(ellipse 80% 60% at 40% 50%, black, transparent)',
          }}
        />

        <Spotlight />
        <Link to="/welcome" className="focus-ring relative self-start rounded-xl animate-enter" aria-label="ApplyMate home">
          <BrandMark tagline />
        </Link>

        <div className="relative">
          <h2 className="max-w-md animate-enter [animation-delay:120ms] font-display text-4xl font-bold leading-tight tracking-tight text-white">
            Your whole job search,{' '}
            <span className="animate-shine bg-gradient-to-r from-primary-300 via-fuchsia-300 to-primary-300 bg-[length:200%_auto] bg-clip-text text-transparent">one calm place.</span>
          </h2>
          <ol className="mt-10 space-y-3">
            {STEPS.map(({ icon: Icon, title, text, color }, index) => (
              <li key={title} style={{ animationDelay: `${260 + index * 120}ms` }} className="flex animate-enter items-center gap-4 rounded-2xl border border-white/[0.08] bg-white/[0.04] p-4 backdrop-blur-sm transition-colors duration-300 hover:border-white/20 hover:bg-white/[0.08]">
                <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-white/[0.08] ring-1 ring-white/10">
                  <Icon className={`size-5 ${color}`} aria-hidden="true" />
                </span>
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-white">
                    <span className="mr-2 text-white/35">0{index + 1}</span>{title}
                  </p>
                  <p className="text-sm text-white/60">{text}</p>
                </div>
              </li>
            ))}
          </ol>
        </div>

        <ul className="relative flex animate-enter flex-wrap gap-x-6 gap-y-2 text-xs text-white/45 [animation-delay:700ms]">
          <li className="flex items-center gap-1.5"><ShieldCheck className="size-3.5 text-emerald-300/80" aria-hidden="true" /> Never invents skills</li>
          <li className="flex items-center gap-1.5"><KeyRound className="size-3.5 text-emerald-300/80" aria-hidden="true" /> AI key stays on the server</li>
        </ul>
      </aside>

      <main className="flex min-w-0 flex-col">
        <div className="selection-on-dark flex items-center justify-between bg-sidebar px-4 py-4 lg:hidden">
          <Link to="/welcome" className="focus-ring rounded-xl" aria-label="ApplyMate home">
            <BrandMark tagline />
          </Link>
        </div>
        <div className="px-4 pt-6 sm:px-8">
          <Link to="/welcome" className="focus-ring inline-flex items-center gap-1.5 rounded-lg px-2 py-1 text-sm font-medium text-muted transition-colors hover:bg-slate-100 hover:text-ink">
            <ArrowLeft className="size-4" aria-hidden="true" />
            Back to welcome
          </Link>
        </div>
        <div className="flex flex-1 items-center justify-center px-4 py-10 sm:px-8">
          <div className="relative isolate w-full max-w-md">
            <div aria-hidden="true" className="absolute -inset-4 -z-10 animate-drift rounded-[2.5rem] bg-gradient-to-br from-primary-200/50 via-transparent to-secondary-200/50 blur-2xl" />
            <div className="animate-enter rounded-3xl border border-line bg-surface/95 p-7 shadow-raised backdrop-blur sm:p-10">
              <div className="stagger">
                <Outlet />
              </div>
            </div>
          </div>
        </div>
      </main>
    </div>
  )
}
