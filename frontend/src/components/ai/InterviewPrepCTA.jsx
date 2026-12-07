import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { ArrowRight, GraduationCap, Layers, ShieldCheck, Target } from 'lucide-react'
import Button from '../common/Button'
import Alert from '../common/Alert'
import { createInterviewPrep } from '../../services/aiService'
import { getErrorMessage } from '../../utils/apiError'

export const PREP_PER_LEVEL = 17 // x 3 levels = 51 questions

const POINTS = [
  { icon: Layers, text: 'Beginner, Intermediate & Advanced' },
  { icon: Target, text: 'Every question quotes this job description' },
  { icon: ShieldCheck, text: 'Your skill gaps flagged to study first' },
]

/*
  The bridge from "how well does my resume fit?" to "am I ready for the interview?".
  One click turns the analysis on screen (its JD, its strengths, its gaps) into a full prep set.
*/
export default function InterviewPrepCTA({ analysis }) {
  const navigate = useNavigate()
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')

  async function start() {
    setError('')
    setLoading(true)
    try {
      const prep = await createInterviewPrep({ analysisId: analysis.id, perLevel: PREP_PER_LEVEL })
      navigate(`/ai/interview-prep?set=${prep.id}`)
    } catch (err) {
      setError(getErrorMessage(err))
      setLoading(false)
    }
  }

  return (
    <section
      aria-labelledby="prep-cta-title"
      className="selection-on-dark relative overflow-hidden rounded-xl bg-gradient-to-br from-primary-800 via-primary-700 to-secondary-700 p-5 text-white shadow-sm sm:p-6"
    >
      <div aria-hidden="true" className="pointer-events-none absolute -right-10 -top-10 size-40 rounded-full bg-white/10 blur-2xl" />
      <div className="relative flex flex-col gap-5 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex gap-4">
          <span className="grid size-12 shrink-0 place-items-center rounded-xl bg-white/15 ring-1 ring-white/25">
            <GraduationCap className="size-6" aria-hidden="true" />
          </span>
          <div className="min-w-0">
            <p className="text-xs font-semibold uppercase tracking-wider text-white/70">Next step</p>
            <h2 id="prep-cta-title" className="text-lg font-semibold leading-snug">Prepare for this interview: {PREP_PER_LEVEL * 3} questions</h2>
            <ul className="mt-2 flex flex-wrap gap-x-4 gap-y-1.5 text-sm text-white/85">
              {POINTS.map(({ icon: Icon, text }) => (
                <li key={text} className="flex items-center gap-1.5"><Icon className="size-4 text-white/70" aria-hidden="true" />{text}</li>
              ))}
            </ul>
          </div>
        </div>
        <Button
          onClick={start}
          loading={loading}
          variant="light"
          className="w-full sm:w-auto"
        >
          {loading ? 'Writing your questions… (up to a minute)' : <>Generate interview prep <ArrowRight className="size-4" aria-hidden="true" /></>}
        </Button>
      </div>
      {error && <Alert className="relative mt-4">{error}</Alert>}
    </section>
  )
}
