import { afterEach, describe, expect, it, vi } from 'vitest'
import { FEMALE_VOICE, MALE_VOICE, SPEECH_RATE, describeVoice, pickVoice, rankedVoices, toSpeakableText } from './useVoice'

const voice = (name, lang = 'en-US', localService = true) => ({ name, lang, localService })

afterEach(() => vi.restoreAllMocks())

describe('Buddy voice', () => {
  it('prefers a female voice, even when male voices come first', () => {
    const voices = [voice('Microsoft David - English (United States)'), voice('Microsoft Mark'), voice('Microsoft Zira - English (United States)')]
    expect(pickVoice(voices).name).toMatch(/Zira/)
  })

  it('reads "Female" and "Male" correctly in Google voice names', () => {
    const voices = [voice('Google UK English Male', 'en-GB'), voice('Google UK English Female', 'en-GB')]
    expect(pickVoice(voices).name).toBe('Google UK English Female')
  })

  it("prefers the user's accent and natural voices among female ones", () => {
    vi.spyOn(navigator, 'language', 'get').mockReturnValue('en-IN')
    const voices = [
      voice('Microsoft Aria Online (Natural) - English (United States)', 'en-US', false),
      voice('Microsoft Prabhat Online (Natural) - English (India)', 'en-IN', false),
      voice('Microsoft Neerja Online (Natural) - English (India)', 'en-IN', false),
    ]
    expect(pickVoice(voices).name).toMatch(/Neerja/)
  })

  it('falls back to any English voice when no female voice is installed', () => {
    const voices = [voice('Français', 'fr-FR'), voice('Microsoft David', 'en-US')]
    expect(pickVoice(voices).name).toBe('Microsoft David')
  })

  it('speaks a little slower than normal and reads text without Markdown', () => {
    expect(SPEECH_RATE).toBeLessThan(1)
    expect(toSpeakableText('**Acme** needs a follow-up [S1].\n- Send it today')).toBe('Acme needs a follow-up . Send it today')
  })

  // Real names from Edge (Windows, online voices) and Chrome on Windows: each must be recognised.
  it.each([
    ['female', ['Microsoft Natasha Online (Natural)', 'Microsoft Clara Online (Natural)', 'Microsoft Sonia Online (Natural)', 'Microsoft Libby Online (Natural)', 'Microsoft Maisie Online (Natural)', 'Microsoft Emily Online (Natural)', 'Microsoft Neerja Online (Natural) - English (India)', 'Microsoft Asilia Online (Natural)', 'Microsoft Ezinne Online (Natural)', 'Microsoft Molly Online (Natural)', 'Microsoft Rosa Online (Natural)', 'Microsoft Luna Online (Natural)', 'Microsoft Imani Online (Natural)', 'Microsoft Ava Multilingual Online (Natural)', 'Microsoft Emma Online (Natural)', 'Microsoft Jenny Online (Natural)', 'Microsoft Aria Online (Natural)', 'Microsoft Ana Online (Natural)', 'Microsoft Michelle Online (Natural)', 'Microsoft Leah Online (Natural)', 'Microsoft Zira - English (United States)', 'Microsoft Heera - English (India)', 'Google US English', 'Google UK English Female']],
    ['male', ['Microsoft William Multilingual Online (Natural)', 'Microsoft Liam Online (Natural)', 'Microsoft Ryan Online (Natural)', 'Microsoft Thomas Online (Natural)', 'Microsoft Sam Online (Natural)', 'Microsoft Connor Online (Natural)', 'Microsoft Prabhat Online (Natural)', 'Microsoft Chilemba Online (Natural)', 'Microsoft Abeo Online (Natural)', 'Microsoft Mitchell Online (Natural)', 'Microsoft James Online (Natural)', 'Microsoft Wayne Online (Natural)', 'Microsoft Elimu Online (Natural)', 'Microsoft Andrew Online (Natural)', 'Microsoft Brian Online (Natural)', 'Microsoft Guy Online (Natural)', 'Microsoft Christopher Online (Natural)', 'Microsoft Eric Online (Natural)', 'Microsoft Roger Online (Natural)', 'Microsoft Steffan Online (Natural)', 'Microsoft Luke Online (Natural)', 'Microsoft David - English (United States)', 'Microsoft Ravi - English (India)', 'Google UK English Male']],
  ])('recognises every %s voice', (gender, names) => {
    for (const name of names) {
      expect([name, FEMALE_VOICE.test(name)]).toEqual([name, gender === 'female'])
      expect([name, MALE_VOICE.test(name)]).toEqual([name, gender === 'male'])
    }
  })

  it('gives voices short, distinct names and lists female voices first', () => {
    expect(describeVoice(voice('Microsoft Neerja Online (Natural) - English (India)', 'en-IN'))).toEqual({ name: 'Neerja', accent: 'English (India)', gender: 'Female', natural: true })
    expect(describeVoice(voice('Microsoft Ava Multilingual Online (Natural) - English (United States)')).name).toBe('Ava Multilingual')
    const ranked = rankedVoices([voice('Microsoft Guy Online (Natural) - English (United States)'), voice('Microsoft Jenny Online (Natural) - English (United States)'), voice('Français', 'fr-FR')])
    expect(ranked.map((item) => item.name)).toEqual(['Microsoft Jenny Online (Natural) - English (United States)', 'Microsoft Guy Online (Natural) - English (United States)'])
  })
})
