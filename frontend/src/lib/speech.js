// O'zbekcha matnni ovoz chiqarib o'qish.
// 1) Backend /api/tts (edge-tts, o'zbek neyron ovozi uz-UZ-MadinaNeural)
// 2) Zaxira: brauzerning Web Speech API (agar o'zbek ovozi o'rnatilgan bo'lsa)
import { api } from '../api/client'

let current = null

export function stopSpeaking() {
  if (current) {
    current.pause()
    current = null
  }
  if ('speechSynthesis' in window) window.speechSynthesis.cancel()
}

function browserSpeak(text) {
  return new Promise((resolve, reject) => {
    if (!('speechSynthesis' in window)) return reject(new Error('Brauzer ovozli o‘qishni qo‘llab-quvvatlamaydi'))
    const u = new SpeechSynthesisUtterance(text)
    u.lang = 'uz-UZ'
    const voices = window.speechSynthesis.getVoices()
    const uz = voices.find((v) => v.lang?.toLowerCase().startsWith('uz'))
    if (uz) u.voice = uz
    u.rate = 0.95
    u.onend = () => resolve({ engine: 'browser', uzVoice: !!uz })
    u.onerror = (e) => reject(new Error(e.error || 'Ovoz xatosi'))
    window.speechSynthesis.speak(u)
  })
}

/**
 * @param {string} text
 * @param {{voice?: 'ayol'|'erkak'}} [opts]
 * @returns {Promise<{engine: string, uzVoice?: boolean}>}
 */
export async function speak(text, opts = {}) {
  const clean = (text || '').trim()
  if (!clean) return { engine: 'none' }
  stopSpeaking()
  try {
    const res = await fetch(api.ttsUrl(clean, opts.voice))
    if (!res.ok) throw new Error(`TTS ${res.status}`)
    const blob = await res.blob()
    const url = URL.createObjectURL(blob)
    const audio = new Audio(url)
    current = audio
    await audio.play()
    await new Promise((resolve) => {
      audio.onended = resolve
      audio.onpause = resolve
    })
    URL.revokeObjectURL(url)
    return { engine: 'server' }
  } catch (e) {
    console.warn('Server TTS ishlamadi, brauzer ovozi ishlatiladi:', e.message)
    return browserSpeak(clean)
  }
}

export async function copyText(text) {
  try {
    await navigator.clipboard.writeText(text)
    return true
  } catch {
    const ta = document.createElement('textarea')
    ta.value = text
    document.body.appendChild(ta)
    ta.select()
    const ok = document.execCommand('copy')
    ta.remove()
    return ok
  }
}
