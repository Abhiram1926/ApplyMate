import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react'

/*
  Buddy's voice, using the browser's built-in Web Speech API (free, no API key):

    useSpeechSynthesis()   -> speak(text), stop(), speaking, supported
    useSpeechRecognition() -> start(), stop(), listening, transcript, supported

  Speaking works in all modern browsers. Listening works in Chrome, Edge and Safari
  (not Firefox); there the browser sends the audio to its own speech service, which the UI says.
  When a browser lacks either feature, `supported` is false and the buttons are not shown.
*/

const synth = () => (typeof window !== 'undefined' ? window.speechSynthesis : undefined)
const Recognition = () => (typeof window !== 'undefined' ? window.SpeechRecognition || window.webkitSpeechRecognition : undefined)

// Turn the assistant's Markdown into something pleasant to listen to.
export function toSpeakableText(markdown = '') {
  return markdown
    .replace(/```[\s\S]*?```/g, ' ') // code blocks are not read aloud
    .replace(/\[S\d+\]/g, '') // citation markers
    .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1') // links -> their text
    .replace(/[*_`#>]+/g, '')
    .replace(/^\s*[-•]\s+/gm, '')
    .replace(/^\s*\d+\.\s+/gm, '')
    .replace(/\s+/g, ' ')
    .trim()
}

/*
  Buddy speaks with a calm, natural FEMALE English voice.
  Browsers don't say which voices are female, so we recognise the well-known names on each
  platform (Windows / Edge, Chrome, macOS / iOS, Android), prefer the user's own accent (en-IN
  in India: Neerja, Heera, Veena) and the high-quality "Natural / Online" voices, and avoid
  known male voices. If none is installed, the best remaining English voice is used.
*/
// \b = whole words only, so "male" never matches inside "female".
export const FEMALE_VOICE = /\b(female|woman|aria|jenny|michelle|emma|ava|sonia|libby|natasha|clara|neerja|heera|veena|kalpana|swara|zira|hazel|susan|catherine|linda|heather|samantha|karen|moira|tessa|fiona|victoria|serena|allison|kate|nicky|zoe|maisie|emily|ana|leah|luna|molly|rosa|imani|asilia|ezinne|google us english)\b/i
export const MALE_VOICE = /\b(male|man|guy|david|mark|george|ryan|eric|christopher|andrew|brian|roger|steffan|thomas|william|prabhat|ravi|hemant|daniel|alex|fred|oliver|arthur|aaron|gordon|rishi|tom|liam|sam|connor|chilemba|abeo|mitchell|james|wayne|elimu|luke)\b/i

export const SPEECH_RATE = 0.9 // a little slower than normal: calm and easy to follow
export const SPEECH_PITCH = 1.05

export function pickVoice(voices) {
  const language = (navigator.language || 'en-US').toLowerCase()
  const english = voices.filter((voice) => voice.lang?.toLowerCase().startsWith('en'))
  const score = (voice) => {
    const name = voice.name ?? ''
    // Google's Chrome voices name their gender explicitly ("Google UK English Female" / "... Male").
    return (FEMALE_VOICE.test(name) ? 20 : 0) - (MALE_VOICE.test(name) ? 20 : 0)
      + (voice.lang?.toLowerCase() === language ? 4 : 0)
      + (/natural|online|neural/i.test(name) ? 3 : 0)
      + (/google/i.test(name) ? 1 : 0)
  }
  return [...english].sort((a, b) => score(b) - score(a))[0] ?? voices[0] ?? null
}

// ---------- the user's chosen voice and speed (shared by Buddy and the mock interview) ----------

const SETTINGS_KEY = 'applymate.buddyVoiceSettings'
export const SPEEDS = [
  { value: 0.8, label: 'Slow' },
  { value: 0.9, label: 'Calm' },
  { value: 1, label: 'Normal' },
]

function loadSettings() {
  try {
    const saved = JSON.parse(window.localStorage.getItem(SETTINGS_KEY))
    return { voiceName: saved?.voiceName ?? null, rate: SPEEDS.some((speed) => speed.value === saved?.rate) ? saved.rate : SPEECH_RATE }
  } catch {
    return { voiceName: null, rate: SPEECH_RATE }
  }
}

let settings = typeof window === 'undefined' ? { voiceName: null, rate: SPEECH_RATE } : loadSettings()
const listeners = new Set()

export function setVoiceSettings(partial) {
  settings = { ...settings, ...partial }
  try {
    window.localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings))
  } catch {
    /* not remembered: fine */
  }
  listeners.forEach((listener) => listener())
}

export function useVoiceSettings() {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener)
      return () => listeners.delete(listener)
    },
    () => settings,
  )
}

// "Microsoft Neerja Online (Natural) - English (India)" -> { name: 'Neerja', accent: 'English (India)', gender: 'Female' }
export function describeVoice(voice) {
  const full = voice.name ?? ''
  const [base, accent] = full.split(' - ')
  const name = base.replace(/^(Microsoft|Google|Apple)\s+/i, '').replace(/\s*Online\s*\(Natural\)/i, '').trim()
  const gender = FEMALE_VOICE.test(full) ? 'Female' : MALE_VOICE.test(full) ? 'Male' : null
  return { name: name || full, accent: accent ?? voice.lang, gender, natural: /natural|online|neural/i.test(full) }
}

// English voices, best first: female, the user's accent, natural-sounding.
export function rankedVoices(voices) {
  const best = pickVoice(voices)
  const english = voices.filter((voice) => voice.lang?.toLowerCase().startsWith('en'))
  const language = (typeof navigator !== 'undefined' && navigator.language || 'en-US').toLowerCase()
  const score = (voice) => (voice === best ? 100 : 0) + (FEMALE_VOICE.test(voice.name) ? 20 : 0) - (MALE_VOICE.test(voice.name) ? 20 : 0)
    + (voice.lang?.toLowerCase() === language ? 4 : 0) + (/natural|online|neural/i.test(voice.name) ? 3 : 0)
  return [...english].sort((a, b) => score(b) - score(a) || a.name.localeCompare(b.name))
}

export function useSpeechSynthesis() {
  const supported = Boolean(synth() && typeof window.SpeechSynthesisUtterance !== 'undefined')
  const [speaking, setSpeaking] = useState(false)
  const [voices, setVoices] = useState([])
  const voiceRef = useRef(null)
  const chosen = useVoiceSettings()

  useEffect(() => {
    if (!supported) return undefined
    const speech = synth() // keep this instance for the cleanup
    const load = () => setVoices(rankedVoices(speech.getVoices()))
    load()
    speech.addEventListener?.('voiceschanged', load)
    return () => {
      speech.removeEventListener?.('voiceschanged', load)
      speech.cancel()
    }
  }, [supported])

  // The voice the user picked (if this browser has it), otherwise the best female voice.
  voiceRef.current = voices.find((voice) => voice.name === chosen.voiceName) ?? voices[0] ?? null

  const stop = useCallback(() => {
    if (!supported) return
    synth().cancel()
    setSpeaking(false)
  }, [supported])

  const speak = useCallback(
    (text) => {
      const words = toSpeakableText(text)
      if (!supported || !words) return
      synth().cancel()
      const utterance = new window.SpeechSynthesisUtterance(words)
      if (voiceRef.current) utterance.voice = voiceRef.current
      utterance.rate = settings.rate
      utterance.pitch = SPEECH_PITCH
      utterance.onstart = () => setSpeaking(true)
      utterance.onend = () => setSpeaking(false)
      utterance.onerror = () => setSpeaking(false)
      synth().speak(utterance)
    },
    [supported],
  )

  return { supported, speaking, speak, stop, voices, voice: voiceRef.current, rate: chosen.rate }
}

// continuous: keep listening through pauses until stop() is called (for long answers, e.g. the mock
// interview). Otherwise the browser stops by itself after the first sentence (good for chat).
export function useSpeechRecognition({ onFinal, continuous = false } = {}) {
  const supported = Boolean(Recognition())
  const [listening, setListening] = useState(false)
  const [transcript, setTranscript] = useState('')
  const [error, setError] = useState('')
  const recognitionRef = useRef(null)
  const finalRef = useRef('')
  const onFinalRef = useRef(onFinal)
  onFinalRef.current = onFinal

  useEffect(() => () => recognitionRef.current?.abort?.(), [])

  const stop = useCallback(() => recognitionRef.current?.stop(), [])

  const start = useCallback(() => {
    if (!supported || recognitionRef.current) return
    const SpeechRecognition = Recognition()
    const recognition = new SpeechRecognition()
    recognition.lang = navigator.language || 'en-IN'
    recognition.interimResults = true
    recognition.continuous = continuous
    finalRef.current = ''
    setTranscript('')
    setError('')

    recognition.onresult = (event) => {
      let interim = ''
      for (let index = event.resultIndex; index < event.results.length; index += 1) {
        const result = event.results[index]
        if (result.isFinal) finalRef.current += result[0].transcript
        else interim += result[0].transcript
      }
      setTranscript((finalRef.current + interim).trim())
    }
    recognition.onerror = (event) => {
      if (event.error === 'not-allowed' || event.error === 'service-not-allowed') setError('Microphone access is blocked. Allow it in the browser’s site settings.')
      else if (event.error === 'no-speech') setError("I didn't catch that. Try again?")
      else if (event.error !== 'aborted') setError('Voice input stopped. Please try again.')
    }
    recognition.onend = () => {
      recognitionRef.current = null
      setListening(false)
      const text = finalRef.current.trim()
      if (text) onFinalRef.current?.(text)
    }

    recognitionRef.current = recognition
    setListening(true)
    try {
      recognition.start()
    } catch {
      recognitionRef.current = null
      setListening(false)
    }
  }, [supported, continuous])

  return { supported, listening, transcript, error, start, stop }
}
