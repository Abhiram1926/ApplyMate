import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import {
  ArrowRight,
  BarChart3,
  Bot,
  CalendarDays,
  Check,
  FileText,
  KeyRound,
  LogIn,
  MessagesSquare,
  ScanSearch,
  ShieldCheck,
  Sparkles,
  Briefcase,
  UserPlus,
} from 'lucide-react'
import { BrandMark } from '../layouts/Sidebar'
import Reveal from '../components/common/Reveal'
import Spotlight from '../components/common/Spotlight'
import { cn } from '../utils/cn'

/*
  The front door for visitors who are not logged in: "Welcome to ApplyMate", what the app does
  (Track -> Tailor -> Prepare) and two clear ways in: Log in or Create an account.
  Everything described here is a real feature; the hero picture is an illustration (aria-hidden).
*/

const cta = 'focus-ring select-none inline-flex items-center justify-center gap-2 rounded-xl font-semibold transition-all duration-150 active:scale-[0.98]'

const STEPS = [
  {
    step: '01',
    icon: Briefcase,
    title: 'Track',
    text: 'Every application, company, resume version and interview in one pipeline, from Wishlist to Offer, with reminders on your calendar.',
    tone: 'from-sky-400 to-primary-500',
  },
  {
    step: '02',
    icon: ScanSearch,
    title: 'Tailor',
    text: 'Paste a job description and see real keyword and skill coverage. Suggestions are checked against your resume, so they never invent skills.',
    tone: 'from-primary-400 to-secondary-500',
  },
  {
    step: '03',
    icon: MessagesSquare,
    title: 'Prepare',
    text: 'Turn that analysis into 51 interview questions in three levels, with model answers, the JD line each one comes from and progress tracking.',
    tone: 'from-secondary-400 to-fuchsia-500',
  },
]

const FEATURES = [
  { icon: Sparkles, title: 'Smart Search', text: 'Search your applications and documents by meaning, not exact words.' },
  { icon: Bot, title: 'Career Assistant', text: 'Ask questions about your own job search and let it act, with your confirmation.' },
  { icon: BarChart3, title: 'Analytics', text: 'Response, interview and offer rates calculated from your own data.' },
  { icon: CalendarDays, title: 'Calendar', text: 'Interviews, deadlines and follow-ups in one place, in your timezone.' },
]

const PROMISES = [
  { icon: ShieldCheck, text: 'Never invents skills' },
  { icon: KeyRound, text: 'AI key stays on the server' },
  { icon: FileText, text: 'Your data, only for you' },
]

const INTRO_KEY = 'applymate.introSeen'
const INTRO_MS = 1150

// The logo intro plays once per browser session (and never for reduced-motion users).
function shouldPlayIntro() {
  try {
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return false
    return !window.sessionStorage.getItem(INTRO_KEY)
  } catch {
    return false
  }
}

export default function WelcomePage() {
  const [intro, setIntro] = useState(shouldPlayIntro)

  useEffect(() => {
    if (!intro) return undefined
    try {
      window.sessionStorage.setItem(INTRO_KEY, '1')
    } catch {
      /* private mode: the intro just plays again next time */
    }
    const timer = setTimeout(() => setIntro(false), INTRO_MS)
    return () => clearTimeout(timer)
  }, [intro])

  return (
    <div className="min-h-screen bg-canvas">
      {intro && <IntroSplash />}

      {/* ---------- Hero ---------- */}
      <section className="selection-on-dark relative isolate overflow-hidden bg-sidebar text-white">
        <HeroBackdrop />
        <Spotlight />

        <header className={cn('relative mx-auto flex max-w-7xl items-center justify-between gap-4 px-4 py-5 sm:px-6 lg:px-8', intro ? 'opacity-0' : 'animate-enter')}>
          <BrandMark tagline />
          <nav aria-label="Account" className="flex items-center gap-2 whitespace-nowrap">
            <Link to="/login" className="focus-ring inline-flex select-none h-10 items-center rounded-xl px-4 text-sm font-semibold text-white/80 transition-colors hover:bg-white/10 hover:text-white">
              Log in
            </Link>
            <Link to="/register" className="focus-ring hidden select-none h-10 items-center rounded-xl bg-white px-4 text-sm font-semibold text-primary-800 shadow-lg shadow-primary-950/30 transition-colors hover:bg-primary-50 sm:inline-flex">
              Create account
            </Link>
          </nav>
        </header>

        <div className="relative mx-auto grid max-w-7xl items-center gap-14 px-4 pb-20 pt-10 sm:px-6 sm:pt-16 lg:grid-cols-[minmax(0,1.05fr)_minmax(0,1fr)] lg:px-8 lg:pb-28">
          <div className={intro ? 'opacity-0' : 'stagger'}>
            <p className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/[0.06] px-3 py-1 text-xs font-medium text-white/80 backdrop-blur">
              <Sparkles className="size-3.5 text-primary-300" aria-hidden="true" />
              Your AI-powered job search workspace
            </p>
            <h1 className="mt-6 font-display text-4xl font-extrabold leading-[1.05] tracking-tight sm:text-6xl">
              Welcome to{' '}
              <span className="animate-shine bg-gradient-to-r from-primary-300 via-fuchsia-300 to-primary-300 bg-[length:200%_auto] bg-clip-text text-transparent">ApplyMate</span>
            </h1>
            <p className="mt-5 max-w-xl text-base leading-relaxed text-white/70 sm:text-lg">
              Track every application, tailor your resume honestly to each job, and walk into the interview prepared. One calm place for your whole job search.
            </p>

            <div className="mt-9 flex flex-col gap-3 sm:flex-row">
              <Link
                to="/login"
                className={cn(cta, 'group relative h-12 overflow-hidden bg-gradient-to-r from-primary-500 to-secondary-600 px-6 text-base text-white shadow-[0_10px_40px_-10px_rgb(124_58_237/0.8)] ring-1 ring-white/15 hover:-translate-y-0.5 hover:shadow-[0_16px_50px_-10px_rgb(124_58_237/0.9)]')}
              >
                <span aria-hidden="true" className="absolute inset-y-0 -left-1/2 w-1/3 -skew-x-12 bg-white/25 blur-md transition-transform duration-700 group-hover:translate-x-[420%]" />
                <LogIn className="size-5" aria-hidden="true" />
                Log in to ApplyMate
                <ArrowRight className="size-4 transition-transform group-hover:translate-x-0.5" aria-hidden="true" />
              </Link>
              <Link to="/register" className={cn(cta, 'h-12 border border-white/20 bg-white/[0.06] px-6 text-base text-white backdrop-blur hover:bg-white/[0.12]')}>
                <UserPlus className="size-5" aria-hidden="true" />
                Create a free account
              </Link>
            </div>

            <ul className="mt-8 flex flex-wrap gap-x-6 gap-y-2 text-sm text-white/60">
              {PROMISES.map(({ icon: Icon, text }) => (
                <li key={text} className="flex items-center gap-2">
                  <Icon className="size-4 text-emerald-300" aria-hidden="true" />
                  {text}
                </li>
              ))}
            </ul>
          </div>

          <HeroIllustration hidden={intro} />
        </div>
      </section>

      {/* ---------- How it works ---------- */}
      <section aria-labelledby="how-title" className="mx-auto max-w-7xl px-4 py-20 sm:px-6 lg:px-8">
        <Reveal className="mx-auto max-w-2xl text-center">
          <p className="text-xs font-semibold uppercase tracking-[0.14em] text-primary-600">How it works</p>
          <h2 id="how-title" className="mt-3 font-display text-3xl font-bold tracking-tight text-ink sm:text-4xl">Track · Tailor · Prepare</h2>
          <p className="mt-4 text-muted">Three steps that follow how a job search really goes, each one feeding the next.</p>
        </Reveal>

        <ol className="relative mt-14 grid gap-6 md:grid-cols-3">
          <span aria-hidden="true" className="absolute left-[16%] right-[16%] top-11 hidden h-px bg-gradient-to-r from-sky-300 via-primary-300 to-fuchsia-300 md:block" />
          {STEPS.map(({ step, icon: Icon, title, text, tone }, index) => (
            <Reveal as="li" key={title} delay={index * 140}>
            <div className="group relative h-full rounded-3xl border border-line bg-surface p-7 shadow-card transition-all duration-200 hover:-translate-y-1 hover:shadow-raised">
              <div className="flex items-center justify-between">
                <span className={cn('relative grid size-14 place-items-center rounded-2xl bg-gradient-to-br text-white shadow-lg shadow-primary-900/15', tone)}>
                  <Icon className="size-6" aria-hidden="true" />
                </span>
                <span className="font-display text-4xl font-extrabold text-slate-100 transition-colors group-hover:text-primary-100" aria-hidden="true">{step}</span>
              </div>
              <h3 className="mt-6 font-display text-xl font-bold text-ink">{title}</h3>
              <p className="mt-2 text-sm leading-relaxed text-muted">{text}</p>
            </div>
            </Reveal>
          ))}
        </ol>
      </section>

      {/* ---------- More tools ---------- */}
      <section aria-labelledby="tools-title" className="border-y border-line bg-surface">
        <div className="mx-auto grid max-w-7xl gap-10 px-4 py-20 sm:px-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,2fr)] lg:px-8">
          <Reveal>
            <p className="text-xs font-semibold uppercase tracking-[0.14em] text-primary-600">Also inside</p>
            <h2 id="tools-title" className="mt-3 font-display text-3xl font-bold tracking-tight text-ink">Tools that work on your own data</h2>
            <p className="mt-4 text-muted">No sample numbers and no guesses: every chart, search result and answer comes from what you have tracked.</p>
          </Reveal>
          <ul className="grid gap-4 sm:grid-cols-2">
            {FEATURES.map(({ icon: Icon, title, text }, index) => (
              <Reveal as="li" key={title} delay={index * 100} className="flex gap-4 rounded-2xl border border-line bg-canvas/60 p-5 hover:border-primary-200 hover:bg-primary-50/40">
                <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-primary-50 text-primary-700 ring-1 ring-inset ring-primary-100">
                  <Icon className="size-5" aria-hidden="true" />
                </span>
                <div>
                  <h3 className="font-semibold text-ink">{title}</h3>
                  <p className="mt-1 text-sm leading-relaxed text-muted">{text}</p>
                </div>
              </Reveal>
            ))}
          </ul>
        </div>
      </section>

      {/* ---------- Final call to action ---------- */}
      <section className="mx-auto max-w-7xl px-4 py-20 sm:px-6 lg:px-8">
        <Reveal className="selection-on-dark relative isolate overflow-hidden rounded-3xl bg-gradient-to-br from-primary-600 via-primary-700 to-secondary-700 px-6 py-14 text-center text-white shadow-overlay sm:px-12">
          <div aria-hidden="true" className="absolute -right-20 -top-24 -z-10 size-72 animate-drift rounded-full bg-white/10 blur-3xl" />
          <div aria-hidden="true" className="absolute -bottom-24 -left-16 -z-10 size-72 rounded-full bg-fuchsia-400/20 blur-3xl" />
          <h2 className="font-display text-3xl font-bold tracking-tight sm:text-4xl">Ready for your next application?</h2>
          <p className="mx-auto mt-3 max-w-xl text-white/75">Log in to pick up where you left off, or create an account in under a minute.</p>
          <div className="mt-8 flex flex-col justify-center gap-3 sm:flex-row">
            <Link to="/login" className={cn(cta, 'h-12 bg-white px-6 text-base text-primary-800 shadow-lg hover:bg-primary-50')}>
              <LogIn className="size-5" aria-hidden="true" />
              Log in
            </Link>
            <Link to="/register" className={cn(cta, 'h-12 border border-white/30 bg-white/10 px-6 text-base text-white hover:bg-white/20')}>
              Create account
              <ArrowRight className="size-4" aria-hidden="true" />
            </Link>
          </div>
        </Reveal>
      </section>

      <footer className="border-t border-line">
        <div className="mx-auto flex max-w-7xl flex-col items-center justify-between gap-2 px-4 py-6 text-xs text-muted sm:flex-row sm:px-6 lg:px-8">
          <span>© {new Date().getFullYear()} ApplyMate</span>
          <span>Track · Tailor · Prepare</span>
        </div>
      </footer>
    </div>
  )
}

function IntroSplash() {
  return (
    <div aria-hidden="true" className="selection-on-dark pointer-events-none fixed inset-0 z-50 grid animate-intro place-items-center bg-sidebar">
      <div className="absolute size-80 animate-pulse rounded-full bg-primary-600/30 blur-3xl" />
      <div className="relative flex flex-col items-center gap-5">
        <span className="grid size-20 animate-logo-in place-items-center rounded-3xl bg-gradient-to-br from-primary-500 to-secondary-600 shadow-[0_0_60px_-5px_rgb(124_58_237/0.8)] ring-1 ring-white/20">
          <img src="/favicon.svg" alt="" className="size-12" />
        </span>
        <span className="animate-enter text-center [animation-delay:250ms]">
          <span className="block font-display text-2xl font-bold tracking-tight text-white">ApplyMate</span>
          <span className="mt-1 block text-xs font-medium uppercase tracking-[0.3em] text-white/50">Track · Tailor · Prepare</span>
        </span>
      </div>
    </div>
  )
}

function HeroBackdrop() {
  return (
    <div aria-hidden="true" className="pointer-events-none absolute inset-0 -z-0">
      <div className="absolute -right-32 -top-40 size-[34rem] animate-drift rounded-full bg-primary-600/30 blur-3xl" />
      <div className="absolute -bottom-48 left-[-8rem] size-[30rem] animate-drift rounded-full bg-secondary-600/25 blur-3xl [animation-delay:-6s]" />
      <div className="absolute left-[45%] top-1/3 size-72 animate-drift rounded-full bg-fuchsia-500/10 blur-3xl [animation-delay:-12s]" />
      {/* faint grid, fading out towards the edges */}
      <div
        className="absolute inset-0 opacity-[0.07]"
        style={{
          backgroundImage: 'linear-gradient(rgb(255 255 255) 1px, transparent 1px), linear-gradient(90deg, rgb(255 255 255) 1px, transparent 1px)',
          backgroundSize: '44px 44px',
          maskImage: 'radial-gradient(ellipse 70% 60% at 50% 40%, black, transparent)',
          WebkitMaskImage: 'radial-gradient(ellipse 70% 60% at 50% 40%, black, transparent)',
        }}
      />
    </div>
  )
}

/*
  Decorative picture of the workflow: a pipeline card, a skill-coverage card and an
  interview-prep card. It is an illustration (labelled "Example"), not anyone's data.
*/
function HeroIllustration({ hidden }) {
  return (
    <div aria-hidden="true" className={cn('relative mx-auto w-full max-w-md select-none lg:max-w-none', hidden ? 'opacity-0' : 'animate-enter [animation-delay:250ms]')}>
      <div className="absolute inset-6 -z-10 rounded-[2rem] bg-gradient-to-br from-primary-500/30 to-secondary-600/30 blur-2xl" />

      {/* Track */}
      <div className="animate-float rounded-2xl border border-white/10 bg-white/[0.07] p-5 shadow-2xl shadow-black/30 backdrop-blur-md">
        <div className="flex items-center justify-between">
          <p className="flex items-center gap-2 text-sm font-semibold"><Briefcase className="size-4 text-sky-300" /> Application pipeline</p>
          <span className="rounded-full bg-white/10 px-2 py-0.5 text-[10px] font-medium uppercase tracking-wider text-white/60">Example</span>
        </div>
        <div className="mt-4 grid grid-cols-4 gap-2 text-[11px]">
          {[
            ['Wishlist', 'bg-slate-300', 'w-2/3'],
            ['Applied', 'bg-sky-300', 'w-full'],
            ['Interview', 'bg-violet-300', 'w-1/2'],
            ['Offer', 'bg-emerald-300', 'w-1/4'],
          ].map(([label, color, width]) => (
            <div key={label}>
              <p className="text-white/60">{label}</p>
              <span className="mt-1.5 block h-1.5 rounded-full bg-white/10"><span className={cn('block h-full rounded-full', color, width)} /></span>
            </div>
          ))}
        </div>
      </div>

      <div className="mt-4 grid gap-4 sm:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)]">
        {/* Tailor */}
        <div className="animate-float rounded-2xl border border-white/10 bg-white/[0.07] p-5 shadow-2xl shadow-black/30 backdrop-blur-md [animation-delay:-2s]">
          <p className="flex items-center gap-2 text-sm font-semibold"><ScanSearch className="size-4 text-primary-300" /> Skill coverage</p>
          <div className="mt-4 flex items-center gap-4">
            <svg viewBox="0 0 36 36" className="size-16 -rotate-90">
              <circle cx="18" cy="18" r="15.5" fill="none" stroke="rgb(255 255 255 / 0.12)" strokeWidth="4" />
              <circle cx="18" cy="18" r="15.5" fill="none" stroke="url(#welcome-ring)" strokeWidth="4" strokeLinecap="round" strokeDasharray="97.4" strokeDashoffset="29" />
              <defs>
                <linearGradient id="welcome-ring" x1="0" x2="1">
                  <stop offset="0" stopColor="#a5b4fc" />
                  <stop offset="1" stopColor="#e879f9" />
                </linearGradient>
              </defs>
            </svg>
            <ul className="space-y-1.5 text-xs">
              {[['React', true], ['FastAPI', true], ['Docker', false]].map(([skill, found]) => (
                <li key={skill} className="flex items-center gap-1.5">
                  <span className={cn('grid size-4 place-items-center rounded-full', found ? 'bg-emerald-400/20 text-emerald-300' : 'bg-amber-400/20 text-amber-300')}>
                    {found ? <Check className="size-3" /> : <span className="text-[10px] font-bold">!</span>}
                  </span>
                  <span className={found ? 'text-white/85' : 'text-white/55'}>{skill}</span>
                </li>
              ))}
            </ul>
          </div>
        </div>

        {/* Prepare */}
        <div className="animate-float rounded-2xl border border-white/10 bg-white/[0.07] p-5 shadow-2xl shadow-black/30 backdrop-blur-md [animation-delay:-4s]">
          <p className="flex items-center gap-2 text-sm font-semibold"><MessagesSquare className="size-4 text-fuchsia-300" /> Interview prep</p>
          <div className="mt-4 space-y-2 text-xs">
            {[
              ['Beginner', 'bg-emerald-300/80', 'w-full'],
              ['Intermediate', 'bg-sky-300/80', 'w-3/5'],
              ['Advanced', 'bg-fuchsia-300/80', 'w-1/4'],
            ].map(([level, color, width]) => (
              <div key={level}>
                <p className="text-white/60">{level}</p>
                <span className="mt-1 block h-1.5 rounded-full bg-white/10"><span className={cn('block h-full rounded-full', color, width)} /></span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  )
}
