import { useCallback, useEffect, useRef, useState } from 'react'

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

export function useSpeechSynthesis() {
  const supported = Boolean(synth() && typeof window.SpeechSynthesisUtterance !== 'undefined')
  const [speaking, setSpeaking] = useState(false)
  const voiceRef = useRef(null)

  useEffect(() => {
    if (!supported) return undefined
    const speech = synth() // keep this instance for the cleanup
    const load = () => {
      voiceRef.current = pickVoice(speech.getVoices())
    }
    load()
    speech.addEventListener?.('voiceschanged', load)
    return () => {
      speech.removeEventListener?.('voiceschanged', load)
      speech.cancel()
    }
  }, [supported])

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
      utterance.rate = SPEECH_RATE
      utterance.pitch = SPEECH_PITCH
      utterance.onstart = () => setSpeaking(true)
      utterance.onend = () => setSpeaking(false)
      utterance.onerror = () => setSpeaking(false)
      synth().speak(utterance)
    },
    [supported],
  )

  return { supported, speaking, speak, stop }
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
