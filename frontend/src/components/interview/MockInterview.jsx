import { useEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { ArrowRight, CheckCircle2, Clock, Keyboard, Mic, Play, RotateCcw, SkipForward, Square, Trophy, Volume2, VolumeX, X } from 'lucide-react'
import BuddyCharacter from '../buddy/BuddyCharacter'
import Button from '../common/Button'
import Alert from '../common/Alert'
import Badge from '../common/Badge'
import { evaluateAnswer } from '../../services/aiService'
import { useSpeechRecognition, useSpeechSynthesis } from '../../hooks/useVoice'
import { getErrorMessage } from '../../utils/apiError'
import { cn } from '../../utils/cn'

/*
  Mock interview: Buddy plays the interviewer for questions from one prep set.

    setup     -> how many questions, which level, voice on/off
    question  -> Buddy reads it aloud; answer by speaking (continuous speech-to-text) or typing
    feedback  -> the same AI answer feedback as the prep page (score, strengths, improvements,
                 improved answer); the question is marked as practised in the prep set
    summary   -> average score and every question's result

  Questions you haven't practised come first. Everything runs in the browser except the feedback
  call (POST /ai/evaluate-answer), so a session costs one AI call per answered question.
*/

const LEVEL_LABEL = { beginner: 'Beginner', intermediate: 'Intermediate', advanced: 'Advanced' }
const LEVEL_TONE = { beginner: 'success', intermediate: 'warning', advanced: 'danger' }
const COUNTS = [5, 8, 10]
const MIN_ANSWER = 10

function shuffle(items) {
  const copy = [...items]
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1))
    ;[copy[i], copy[j]] = [copy[j], copy[i]]
  }
  return copy
}

// Unpractised first, then a gentle ramp: beginner -> intermediate -> advanced.
export function pickQuestions(questions, { count, level, practiced }) {
  const pool = questions.filter((q) => level === 'all' || q.level === level)
  const fresh = shuffle(pool.filter((q) => !practiced.has(q.id)))
  const seen = shuffle(pool.filter((q) => practiced.has(q.id)))
  const order = { beginner: 0, intermediate: 1, advanced: 2 }
  return [...fresh, ...seen].slice(0, count).sort((a, b) => (order[a.level] ?? 1) - (order[b.level] ?? 1))
}

function formatSeconds(total) {
  const minutes = Math.floor(total / 60)
  return `${minutes}:${String(total % 60).padStart(2, '0')}`
}

export default function MockInterview({ open, onClose, questions, meta, practiced, onPracticed }) {
  const [phase, setPhase] = useState('setup') // setup | question | summary
  const [count, setCount] = useState(5)
  const [level, setLevel] = useState('all')
  const [voiceOn, setVoiceOn] = useState(true)
  const [queue, setQueue] = useState([])
  const [index, setIndex] = useState(0)
  const [answer, setAnswer] = useState('')
  const [feedback, setFeedback] = useState(null)
  const [results, setResults] = useState([]) // { question, score, skipped }
  const [evaluating, setEvaluating] = useState(false)
  const [error, setError] = useState('')
  const [seconds, setSeconds] = useState(0)
  const dialogRef = useRef(null)
  const answerRef = useRef(null)

  const tts = useSpeechSynthesis()
  const stt = useSpeechRecognition({
    continuous: true,
    onFinal: (text) => setAnswer((current) => (current.trim() ? `${current.trim()} ${text}` : text)),
  })

  const levelCounts = useMemo(() => {
    const counts = { all: questions.length }
    for (const q of questions) counts[q.level] = (counts[q.level] ?? 0) + 1
    return counts
  }, [questions])

  const current = queue[index]
  const role = meta.role || 'Candidate'

  // Reset when opened.
  useEffect(() => {
    if (!open) return
    setPhase('setup')
    setResults([])
    setError('')
  }, [open])

  // Read each new question aloud.
  const { speak, stop: stopSpeaking } = tts
  const { stop: stopListening } = stt
  useEffect(() => {
    if (phase !== 'question' || !current || feedback) return
    if (voiceOn) speak(`Question ${index + 1}. ${current.question}`)
    answerRef.current?.focus()
  }, [phase, current, index, feedback, voiceOn, speak])

  // Answer timer (paused while feedback is shown).
  useEffect(() => {
    if (phase !== 'question' || feedback) return undefined
    const timer = setInterval(() => setSeconds((value) => value + 1), 1000)
    return () => clearInterval(timer)
  }, [phase, feedback, index])

  // Esc ends the session; leaving silences Buddy.
  useEffect(() => {
    if (!open) return undefined
    function onKey(event) {
      if (event.key === 'Escape') finish()
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  })
  useEffect(() => {
    if (open) return
    stopSpeaking()
    stopListening()
  }, [open, stopSpeaking, stopListening])

  if (!open) return null

  function start() {
    const picked = pickQuestions(questions, { count, level, practiced })
    setQueue(picked)
    setIndex(0)
    setAnswer('')
    setFeedback(null)
    setResults([])
    setSeconds(0)
    setError('')
    setPhase('question')
  }

  async function submit() {
    const text = answer.trim()
    if (stt.listening) stt.stop()
    if (text.length < MIN_ANSWER) return setError('Say or type a little more first (at least a sentence).')
    setError('')
    tts.stop()
    setEvaluating(true)
    try {
      const response = await evaluateAnswer({
        question: current.question,
        answer: text,
        role,
        experienceLevel: meta.experience_level ?? 'junior',
        category: meta.category ?? 'job_description',
      })
      setFeedback(response.result)
      setResults((list) => [...list, { question: current, score: response.result.score, verdict: response.result.verdict, seconds }])
      onPracticed?.(current.id)
      if (voiceOn) speak(`${response.result.score} out of 10. ${response.result.verdict}`)
    } catch (err) {
      setError(getErrorMessage(err))
    } finally {
      setEvaluating(false)
    }
  }

  function next(skipped = false) {
    tts.stop()
    if (stt.listening) stt.stop()
    if (skipped) setResults((list) => [...list, { question: current, score: null, skipped: true, seconds }])
    if (index + 1 >= queue.length) {
      setPhase('summary')
      return
    }
    setIndex((value) => value + 1)
    setAnswer('')
    setFeedback(null)
    setSeconds(0)
    setError('')
  }

  function finish() {
    tts.stop()
    if (stt.listening) stt.stop()
    if (phase === 'question' && results.length > 0) setPhase('summary')
    else onClose()
  }

  const mood = evaluating ? 'thinking' : stt.listening ? 'listening' : tts.speaking ? 'talking' : feedback ? (feedback.score >= 7 ? 'happy' : 'idle') : 'idle'
  const shownAnswer = stt.listening && stt.transcript ? `${answer.trim()} ${stt.transcript}`.trim() : answer

  return createPortal(
    <div className="fixed inset-0 z-[60] flex animate-fade-in items-stretch justify-center bg-slate-950/60 p-0 backdrop-blur-sm sm:items-center sm:p-6">
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-label="Mock interview with Buddy"
        className="flex max-h-full w-full max-w-3xl animate-pop flex-col overflow-hidden bg-surface shadow-overlay sm:max-h-[92vh] sm:rounded-3xl"
      >
        {/* header */}
        <header className="selection-on-dark relative flex items-center gap-3 overflow-hidden bg-sidebar px-5 py-4 text-white">
          <div aria-hidden="true" className="absolute -right-12 -top-20 size-56 animate-drift rounded-full bg-primary-600/40 blur-3xl" />
          <div className="relative min-w-0 flex-1">
            <p className="text-xs font-semibold uppercase tracking-wider text-primary-200">Mock interview</p>
            <p className="truncate font-display text-lg font-bold">{role}</p>
          </div>
          {phase === 'question' && (
            <span className="relative rounded-full bg-white/10 px-3 py-1 text-sm font-semibold tabular-nums">
              {index + 1} / {queue.length}
            </span>
          )}
          {tts.supported && (
            <button
              type="button"
              onClick={() => { if (voiceOn) tts.stop(); setVoiceOn((value) => !value) }}
              aria-pressed={voiceOn}
              aria-label={voiceOn ? 'Mute Buddy' : 'Let Buddy read questions aloud'}
              className="focus-ring relative grid size-9 place-items-center rounded-lg text-white/70 hover:bg-white/10 hover:text-white"
            >
              {voiceOn ? <Volume2 aria-hidden="true" /> : <VolumeX aria-hidden="true" />}
            </button>
          )}
          <button type="button" onClick={finish} aria-label="End mock interview" className="focus-ring relative grid size-9 place-items-center rounded-lg text-white/70 hover:bg-white/10 hover:text-white">
            <X aria-hidden="true" />
          </button>
        </header>
        {phase === 'question' && (
          <div className="h-1 bg-slate-100" aria-hidden="true">
            <div className="h-full bg-gradient-to-r from-primary-500 to-secondary-500 transition-[width] duration-500" style={{ width: `${((index + (feedback ? 1 : 0)) / queue.length) * 100}%` }} />
          </div>
        )}

        <div className="flex-1 overflow-y-auto overscroll-contain">
          {phase === 'setup' && (
            <Setup
              count={count}
              setCount={setCount}
              level={level}
              setLevel={setLevel}
              levelCounts={levelCounts}
              voice={{ supported: tts.supported, on: voiceOn, toggle: () => setVoiceOn((value) => !value) }}
              micSupported={stt.supported}
              onStart={start}
            />
          )}

          {phase === 'question' && current && (
            <div className="space-y-5 p-5 sm:p-7">
              <div className="flex items-start gap-4">
                <BuddyCharacter mood={mood} className="size-20 shrink-0 sm:size-24" />
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge tone={LEVEL_TONE[current.level] ?? 'neutral'}>{LEVEL_LABEL[current.level] ?? 'Question'}</Badge>
                    {current.topic && <Badge tone="neutral">{current.topic}</Badge>}
                    <span className="ml-auto inline-flex items-center gap-1 text-xs tabular-nums text-muted"><Clock aria-hidden="true" />{formatSeconds(seconds)}</span>
                  </div>
                  <div className="relative mt-3 rounded-2xl rounded-tl-md border border-line bg-slate-50 px-4 py-3">
                    <p className="font-display text-lg font-semibold leading-snug text-ink" aria-live="polite">{current.question}</p>
                    {tts.supported && voiceOn && (
                      <button type="button" onClick={() => tts.speak(current.question)} className="focus-ring mt-2 inline-flex items-center gap-1.5 rounded-lg text-xs font-medium text-primary-700 hover:text-primary-900">
                        <RotateCcw aria-hidden="true" /> Repeat question
                      </button>
                    )}
                  </div>
                </div>
              </div>

              {!feedback ? (
                <div className="space-y-3">
                  <label htmlFor="mock-answer" className="text-sm font-semibold text-ink">Your answer</label>
                  <div className={cn('rounded-2xl border bg-surface p-2 transition-colors', stt.listening ? 'border-red-300 ring-3 ring-red-500/10' : 'border-line focus-within:border-primary-300')}>
                    <textarea
                      id="mock-answer"
                      ref={answerRef}
                      rows={6}
                      value={shownAnswer}
                      readOnly={stt.listening}
                      onChange={(event) => setAnswer(event.target.value)}
                      maxLength={6000}
                      placeholder={stt.supported ? 'Tap the microphone and answer out loud, or type here…' : 'Type your answer here…'}
                      className="block w-full resize-none bg-transparent px-2 py-1.5 text-[15px] leading-relaxed outline-none placeholder:text-slate-400 focus:shadow-none"
                    />
                    <div className="flex flex-wrap items-center gap-2 border-t border-slate-100 px-1 pt-2">
                      {stt.supported && (
                        <button
                          type="button"
                          onClick={() => (stt.listening ? stt.stop() : (tts.stop(), stt.start()))}
                          aria-pressed={stt.listening}
                          className={cn(
                            'focus-ring relative inline-flex h-10 items-center gap-2 rounded-full px-4 text-sm font-semibold transition-colors',
                            stt.listening ? 'bg-red-500 text-white hover:bg-red-600' : 'bg-primary-50 text-primary-700 hover:bg-primary-100',
                          )}
                        >
                          {stt.listening && <span className="absolute inset-0 animate-ping rounded-full bg-red-400/40" aria-hidden="true" />}
                          {stt.listening ? <Square className="relative" aria-hidden="true" /> : <Mic className="relative" aria-hidden="true" />}
                          <span className="relative">{stt.listening ? 'Stop recording' : 'Answer by voice'}</span>
                        </button>
                      )}
                      <span className="text-xs text-muted">{stt.listening ? 'Listening… pause as long as you like, then press stop.' : `${answer.trim().length} characters`}</span>
                    </div>
                  </div>
                  {stt.error && <p className="text-xs text-amber-800" role="status">{stt.error}</p>}
                  {error && <Alert>{error}</Alert>}
                  <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-between">
                    <Button variant="ghost" leftIcon={SkipForward} onClick={() => next(true)} disabled={evaluating}>Skip question</Button>
                    <Button leftIcon={CheckCircle2} loading={evaluating} onClick={submit} className="sm:min-w-44">
                      {evaluating ? 'Buddy is reviewing…' : 'Submit answer'}
                    </Button>
                  </div>
                </div>
              ) : (
                <FeedbackPanel
                  feedback={feedback}
                  answer={answer}
                  isLast={index + 1 >= queue.length}
                  onNext={() => next(false)}
                />
              )}
            </div>
          )}

          {phase === 'summary' && <Summary results={results} onAgain={() => setPhase('setup')} onClose={onClose} />}
        </div>
      </div>
    </div>,
    document.body,
  )
}

function Setup({ count, setCount, level, setLevel, levelCounts, voice, micSupported, onStart }) {
  const levels = [['all', 'Mixed'], ['beginner', 'Beginner'], ['intermediate', 'Intermediate'], ['advanced', 'Advanced']]
  const available = levelCounts[level] ?? 0
  return (
    <div className="space-y-7 p-5 sm:p-8">
      <div className="flex flex-col items-center text-center">
        <BuddyCharacter mood="waving" className="size-28" />
        <h2 className="mt-2 font-display text-2xl font-bold text-ink">Ready for a practice round?</h2>
        <p className="mt-1 max-w-md text-sm text-muted">
          I&apos;ll ask one question at a time{voice.supported ? ' and read it out loud' : ''}. Answer {micSupported ? 'by speaking or typing' : 'by typing'}, just like a real interview, and I&apos;ll give you honest feedback after each one.
        </p>
      </div>

      <fieldset>
        <legend className="mb-2 text-sm font-semibold text-ink">Number of questions</legend>
        <div className="grid grid-cols-3 gap-2">
          {COUNTS.map((value) => (
            <button
              key={value}
              type="button"
              onClick={() => setCount(value)}
              aria-pressed={count === value}
              className={cn('focus-ring rounded-xl border px-3 py-3 text-center transition-colors', count === value ? 'border-primary-300 bg-primary-50 text-primary-800 ring-1 ring-primary-200' : 'border-line text-ink hover:border-slate-300')}
            >
              <span className="block font-display text-xl font-bold">{value}</span>
              <span className="text-xs text-muted">about {value * 2}–{value * 3} min</span>
            </button>
          ))}
        </div>
      </fieldset>

      <fieldset>
        <legend className="mb-2 text-sm font-semibold text-ink">Difficulty</legend>
        <div className="flex flex-wrap gap-2">
          {levels.map(([value, label]) => (
            <button
              key={value}
              type="button"
              onClick={() => setLevel(value)}
              aria-pressed={level === value}
              disabled={!levelCounts[value]}
              className={cn('focus-ring rounded-full border px-4 py-2 text-sm font-medium transition-colors disabled:opacity-40', level === value ? 'border-primary-300 bg-primary-600 text-white' : 'border-line text-ink hover:border-slate-300')}
            >
              {label} <span className={cn('tabular-nums', level === value ? 'text-white/70' : 'text-muted')}>{levelCounts[value] ?? 0}</span>
            </button>
          ))}
        </div>
        {available < count && <p className="mt-2 text-xs text-muted">Only {available} questions at this level, so the round will be shorter.</p>}
      </fieldset>

      <div className="flex flex-wrap gap-3 rounded-2xl bg-slate-50 p-4 text-sm text-muted">
        <span className="inline-flex items-center gap-2">{micSupported ? <Mic className="text-primary-600" aria-hidden="true" /> : <Keyboard className="text-primary-600" aria-hidden="true" />}{micSupported ? 'Speak or type your answers' : 'Type your answers (voice input needs Chrome, Edge or Safari)'}</span>
        {voice.supported && (
          <button type="button" onClick={voice.toggle} aria-pressed={voice.on} className="focus-ring inline-flex items-center gap-2 rounded-lg text-primary-700 hover:text-primary-900">
            {voice.on ? <Volume2 aria-hidden="true" /> : <VolumeX aria-hidden="true" />}
            {voice.on ? 'Buddy reads questions aloud' : 'Buddy stays quiet'}
          </button>
        )}
      </div>

      <Button className="h-12 w-full text-base" leftIcon={Play} onClick={onStart} disabled={!available}>Start mock interview</Button>
    </div>
  )
}

function ScoreRing({ score, size = 'lg' }) {
  const tone = score >= 8 ? 'text-emerald-500' : score >= 5 ? 'text-amber-500' : 'text-rose-500'
  const big = size === 'lg'
  return (
    <span className={cn('relative grid shrink-0 place-items-center', big ? 'size-20' : 'size-11')} role="img" aria-label={`Score ${score} out of 10`}>
      <svg viewBox="0 0 36 36" className="absolute inset-0 -rotate-90" aria-hidden="true">
        <circle cx="18" cy="18" r="15.5" fill="none" stroke="currentColor" strokeWidth="3.5" className="text-slate-100" />
        <circle cx="18" cy="18" r="15.5" fill="none" stroke="currentColor" strokeWidth="3.5" strokeLinecap="round" strokeDasharray="97.4" strokeDashoffset={97.4 - (97.4 * score) / 10} className={cn(tone, 'transition-[stroke-dashoffset] duration-700')} />
      </svg>
      <span className={cn('font-display font-bold tabular-nums text-ink', big ? 'text-2xl' : 'text-sm')}>{score}</span>
    </span>
  )
}

function FeedbackPanel({ feedback, answer, isLast, onNext }) {
  const [showAnswer, setShowAnswer] = useState(false)
  return (
    <div className="animate-rise space-y-4" aria-live="polite">
      <div className="flex items-center gap-4 rounded-2xl border border-line bg-gradient-to-r from-primary-50/70 to-surface p-4">
        <ScoreRing score={feedback.score} />
        <div className="min-w-0">
          <p className="text-xs font-semibold uppercase tracking-wider text-primary-700">Buddy&apos;s feedback · {feedback.score}/10</p>
          <p className="mt-0.5 font-medium text-ink">{feedback.verdict}</p>
        </div>
      </div>
      <div className="grid grid-cols-[minmax(0,1fr)] gap-3 md:grid-cols-2">
        <div className="rounded-2xl border border-emerald-100 bg-emerald-50/50 p-4">
          <p className="text-xs font-semibold uppercase tracking-wider text-emerald-700">What went well</p>
          <ul className="mt-2 space-y-1.5 text-sm text-ink">{feedback.strengths.map((item) => <li key={item} className="flex gap-2"><CheckCircle2 className="mt-0.5 text-emerald-500" aria-hidden="true" />{item}</li>)}</ul>
        </div>
        <div className="rounded-2xl border border-amber-100 bg-amber-50/50 p-4">
          <p className="text-xs font-semibold uppercase tracking-wider text-amber-800">To improve</p>
          <ul className="mt-2 space-y-1.5 text-sm text-ink">{feedback.improvements.map((item) => <li key={item} className="flex gap-2"><ArrowRight className="mt-0.5 text-amber-500" aria-hidden="true" />{item}</li>)}</ul>
        </div>
      </div>
      <div className="rounded-2xl border border-line p-4">
        <p className="text-xs font-semibold uppercase tracking-wider text-muted">A stronger answer</p>
        <p className="mt-2 whitespace-pre-wrap text-sm leading-relaxed text-ink">{feedback.improved_answer}</p>
        <button type="button" onClick={() => setShowAnswer((value) => !value)} className="focus-ring mt-3 rounded text-xs font-medium text-primary-700 hover:text-primary-900">
          {showAnswer ? 'Hide my answer' : 'Compare with my answer'}
        </button>
        {showAnswer && <p className="mt-2 whitespace-pre-wrap rounded-xl bg-slate-50 p-3 text-sm text-muted">{answer}</p>}
      </div>
      <div className="flex justify-end">
        <Button onClick={onNext} className="sm:min-w-44">
          {isLast ? 'See my results' : 'Next question'} <ArrowRight aria-hidden="true" />
        </Button>
      </div>
    </div>
  )
}

function Summary({ results, onAgain, onClose }) {
  const scored = results.filter((item) => item.score != null)
  const average = scored.length ? Math.round((scored.reduce((sum, item) => sum + item.score, 0) / scored.length) * 10) / 10 : null
  const message = average == null ? 'No answers scored this time.' : average >= 8 ? 'Excellent, you are interview-ready on these.' : average >= 6 ? 'Solid. Polish the weaker answers and go again.' : 'Good practice. Study the stronger answers, then try again.'
  return (
    <div className="space-y-6 p-5 sm:p-8">
      <div className="flex flex-col items-center text-center">
        <BuddyCharacter mood={average != null && average >= 6 ? 'happy' : 'idle'} className="size-24" />
        <p className="mt-2 inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-primary-700"><Trophy aria-hidden="true" />Round complete</p>
        <h2 className="mt-1 font-display text-3xl font-bold text-ink">{average == null ? '–' : `${average}/10`}</h2>
        <p className="mt-1 text-sm text-muted">{message}</p>
        <p className="mt-1 text-xs text-muted">{scored.length} answered · {results.length - scored.length} skipped · answered questions are marked as practised</p>
      </div>
      <ol className="divide-y divide-slate-100 rounded-2xl border border-line">
        {results.map((item, position) => (
          <li key={`${item.question.id}-${position}`} className="flex items-center gap-3 px-4 py-3">
            {item.score != null ? <ScoreRing score={item.score} size="sm" /> : <span className="grid size-11 shrink-0 place-items-center rounded-full bg-slate-100 text-xs font-medium text-muted">Skip</span>}
            <div className="min-w-0 flex-1">
              <p className="line-clamp-2 text-sm font-medium text-ink">{item.question.question}</p>
              {item.verdict && <p className="truncate text-xs text-muted">{item.verdict}</p>}
            </div>
            <span className="shrink-0 text-xs tabular-nums text-muted">{formatSeconds(item.seconds ?? 0)}</span>
          </li>
        ))}
      </ol>
      <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
        <Button variant="outline" onClick={onClose}>Done</Button>
        <Button leftIcon={RotateCcw} onClick={onAgain}>Practice another round</Button>
      </div>
    </div>
  )
}
