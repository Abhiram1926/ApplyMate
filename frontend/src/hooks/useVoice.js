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

// A natural-sounding English voice: the user's own locale first, "Natural/Online/Google" voices preferred.
function pickVoice(voices) {
  const language = (navigator.language || 'en-US').toLowerCase()
  const english = voices.filter((voice) => voice.lang?.toLowerCase().startsWith('en'))
  const score = (voice) =>
    (voice.lang?.toLowerCase() === language ? 4 : 0) + (/natural|online|neural/i.test(voice.name) ? 3 : 0) + (/google/i.test(voice.name) ? 2 : 0) + (voice.localService ? 0 : 1)
  return english.sort((a, b) => score(b) - score(a))[0] ?? voices[0] ?? null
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
      utterance.rate = 1.02
      utterance.pitch = 1.08 // a touch brighter: Buddy is cheerful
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
