import { Play, Square, Volume2, VolumeX } from 'lucide-react'
import Dropdown from '../common/Dropdown'
import Button from '../common/Button'
import { SPEEDS, describeVoice, setVoiceSettings } from '../../hooks/useVoice'
import { cn } from '../../utils/cn'

/*
  Buddy's voice settings (speaker button in Buddy's header):
    - read answers aloud on/off
    - which voice: every English voice this browser has, female + your accent first, with a sample
    - speed: Slow / Calm / Normal
  Saved in this browser and shared with the mock interview.
*/
export default function BuddyVoiceSettings({ tts, voiceOn, onToggleVoice, firstName }) {
  const sample = `Hi ${firstName}! I'm Buddy. Let's get you ready for your next interview.`
  const current = tts.voice

  function choose(name) {
    setVoiceSettings({ voiceName: name })
    // Speak with the new voice right away, once the hook has picked it up.
    setTimeout(() => tts.speak(sample), 60)
  }

  const options = tts.voices.map((voice) => {
    const info = describeVoice(voice)
    return {
      value: voice.name,
      label: `${info.name} · ${info.accent}`,
      description: [info.gender, info.natural ? 'natural-sounding' : 'basic'].filter(Boolean).join(' · '),
    }
  })

  return (
    <div className="flex min-h-0 flex-1 flex-col bg-canvas/60">
      <div className="border-b border-line bg-surface px-4 py-3">
        <p className="text-sm font-semibold text-ink">Buddy&apos;s voice</p>
      </div>
      <div className="flex-1 space-y-5 overflow-y-auto overscroll-contain p-4">
        <button
          type="button"
          role="switch"
          aria-checked={voiceOn}
          onClick={onToggleVoice}
          className="focus-ring flex w-full items-center gap-3 rounded-xl border border-line bg-surface p-3 text-left"
        >
          <span className={cn('grid size-9 place-items-center rounded-lg', voiceOn ? 'bg-primary-50 text-primary-700' : 'bg-slate-100 text-muted')}>
            {voiceOn ? <Volume2 aria-hidden="true" /> : <VolumeX aria-hidden="true" />}
          </span>
          <span className="min-w-0 flex-1">
            <span className="block text-sm font-medium text-ink">Read answers aloud</span>
            <span className="block text-xs text-muted">{voiceOn ? 'On: Buddy speaks every answer' : 'Off: Buddy stays quiet'}</span>
          </span>
          <span aria-hidden="true" className={cn('relative h-6 w-11 shrink-0 rounded-full transition-colors', voiceOn ? 'bg-primary-600' : 'bg-slate-300')}>
            <span className={cn('absolute top-0.5 size-5 rounded-full bg-white shadow transition-transform', voiceOn ? 'translate-x-5' : 'translate-x-0.5')} />
          </span>
        </button>

        {tts.voices.length === 0 ? (
          <p className="text-sm text-muted">Your browser hasn&apos;t loaded any English voices yet. Try again in a moment, or use Microsoft Edge, which has the most natural voices.</p>
        ) : (
          <div className="space-y-2">
            <label htmlFor="buddy-voice" className="text-sm font-medium text-ink">Voice</label>
            <Dropdown id="buddy-voice" aria-label="Voice" value={current?.name ?? ''} onChange={choose} options={options} menuClassName="max-w-[22rem]" />
            <p className="text-xs text-muted">
              {tts.voices.length} English voices in this browser, best matches first. Picking one plays a sample. Microsoft Edge has the most natural-sounding voices.
            </p>
          </div>
        )}

        <fieldset>
          <legend className="mb-2 text-sm font-medium text-ink">Speed</legend>
          <div className="grid grid-cols-3 gap-1 rounded-xl bg-slate-100 p-1">
            {SPEEDS.map((speed) => (
              <button
                key={speed.value}
                type="button"
                aria-pressed={tts.rate === speed.value}
                onClick={() => {
                  setVoiceSettings({ rate: speed.value })
                  setTimeout(() => tts.speak(sample), 60)
                }}
                className={cn('focus-ring rounded-lg py-2 text-sm font-medium transition-colors', tts.rate === speed.value ? 'bg-surface text-primary-700 shadow-card' : 'text-muted hover:text-ink')}
              >
                {speed.label}
              </button>
            ))}
          </div>
        </fieldset>

        <Button variant="outline" className="w-full" leftIcon={tts.speaking ? Square : Play} onClick={() => (tts.speaking ? tts.stop() : tts.speak(sample))} disabled={!tts.voices.length}>
          {tts.speaking ? 'Stop' : 'Play a sample'}
        </Button>
      </div>
    </div>
  )
}
