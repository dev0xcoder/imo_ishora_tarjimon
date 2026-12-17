import {
  AlertCircle, CheckCircle2, HelpCircle, Loader2, Pause, Play, RotateCcw, Sparkles, Volume2,
} from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { api } from '../api/client'
import { buildTimeline, prepareClip } from '../avatar/skeleton'
import { TimelinePlayer } from '../avatar/TimelinePlayer'
import AvatarCanvas from '../components/AvatarCanvas'
import LiquidTrack from '../components/LiquidTrack'
import { SPEEDS } from '../config'
import { speak } from '../lib/speech'

const EXAMPLES = [
  'Assalomu alaykum, yaxshimisiz?',
  'Rahmat, men yaxshiman',
  'Menga yordam kerak',
  'Ismingiz nima?',
]

export default function TextToSignPage({ embedded = false }) {
  const location = useLocation()
  const [text, setText] = useState(location.state?.prefill || '')
  const [result, setResult] = useState(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const player = useMemo(() => new TimelinePlayer(), [])
  const [pState, setPState] = useState(() => player.state())
  const clipCache = useRef(new Map())
  const avatarSectionRef = useRef(null)
  // Har bir ketma-ketlik qadami (token/harf) uchun yorliq
  const [stepLabels, setStepLabels] = useState([])

  useEffect(() => player.subscribe(setPState), [player])

  useEffect(() => {
    if (location.state?.prefill) {
      setText(location.state.prefill)
    }
  }, [location.state])

  const fetchPreparedClip = async (signId) => {
    if (clipCache.current.has(signId)) return clipCache.current.get(signId)
    const raw = await api.signAnimation(signId)
    const prepared = prepareClip(raw.frames, raw.fps, raw.word)
    const entry = { ...prepared, word: raw.word, verified: raw.verified }
    clipCache.current.set(signId, entry)
    return entry
  }

  const handleTranslate = async (e, customText) => {
    e?.preventDefault()
    const input = (customText ?? text).trim()
    if (!input) return
    setLoading(true)
    setError('')
    try {
      const tr = await api.translateText(input, true)
      setResult(tr)

      // Ijro etiladigan imo-ishoralarni yig'ish (faqat haqiqiy yozib olingan o'zbek imo-ishoralari!)
      const clips = []
      const labels = []
      let itemSegmentMap = {}
      for (let idx = 0; idx < tr.items.length; idx++) {
        const it = tr.items[idx]
        if (it.type === 'sign') {
          const clip = await fetchPreparedClip(it.sign_id)
          if (clip.frames.length) {
            itemSegmentMap[idx] = clips.length
            clips.push({ word: it.word, frames: clip.frames, kind: 'sign' })
            labels.push(it.word)
          }
        } else if (it.type === 'fingerspell') {
          itemSegmentMap[idx] = clips.length
          for (const l of it.letters) {
            const clip = await fetchPreparedClip(l.sign_id)
            if (clip.frames.length) {
              clips.push({ word: `${it.text} (${l.letter.toUpperCase()})`, frames: clip.frames, kind: 'letter' })
              labels.push(`${it.text}: «${l.letter.toUpperCase()}»`)
            }
          }
        }
      }
      tr._segMap = itemSegmentMap
      setResult({ ...tr })
      setStepLabels(labels)

      if (clips.length > 0) {
        const tl = buildTimeline(clips)
        player.load(tl, true)
        if (window.innerWidth < 1024) {
          requestAnimationFrame(() => {
            avatarSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' })
          })
        }
      } else {
        player.unload()
      }
    } catch (err) {
      setError(err.message)
    } finally {
      setLoading(false)
    }
  }

  const activeWord = pState.segment >= 0 ? stepLabels[pState.segment] || '' : ''
  const unknownItems = result?.items?.filter((x) => x.type === 'unknown') || []

  return (
    <div className={embedded ? '' : 'container-page py-6 sm:py-9 lg:py-11'}>
      {!embedded && (
        <div className="mb-6 flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-end sm:justify-between">
          <div>
            <h1 className="section-title">Matndan imo-ishoraga tarjima</h1>
            <p className="mt-1.5 text-sm text-ink-soft sm:text-base">
              O‘zbek tilida gap yozing — 3D avatar uni imo-ishora tilida ko‘rsatib beradi.
            </p>
          </div>
        </div>
      )}

      <div className="grid gap-5 sm:gap-6 lg:grid-cols-12">
        {/* Chap ustun: Matn kiritish va tarjima ketma-ketligi */}
        <div className="flex min-w-0 flex-col gap-5 lg:col-span-5">
          <form onSubmit={handleTranslate} className="card p-5 sm:p-6">
            <label htmlFor="uzbek-matn" className="label text-sm sm:text-base">
              O‘zbek tilida matn yozing
            </label>
            <textarea
              id="uzbek-matn"
              rows={3}
              value={text}
              onChange={(e) => setText(e.target.value)}
              placeholder="Masalan: Assalomu alaykum, yaxshimisiz?"
              className="input min-h-[104px] resize-y text-base sm:min-h-[124px] sm:text-lg"
            />

            <div className="mt-3.5 flex flex-wrap items-center gap-1.5">
              <span className="w-full text-xs font-medium text-ink-muted sm:w-auto">Namunalar:</span>
              {EXAMPLES.map((ex) => (
                <button
                  key={ex}
                  type="button"
                  onClick={() => {
                    setText(ex)
                    handleTranslate(null, ex)
                  }}
                  className="glass-tile rounded-full px-3 py-1.5 text-xs font-medium text-ink-soft transition hover:text-brand-700"
                >
                  {ex}
                </button>
              ))}
            </div>

            <div className="mt-5 flex gap-2.5">
              <button type="submit" disabled={!text.trim() || loading} className="btn-primary flex-1">
                {loading ? <Loader2 className="h-5 w-5 animate-spin" /> : <Sparkles className="h-5 w-5" />}
                Tarjima qilish
              </button>
              <button
                type="button"
                disabled={!text.trim()}
                onClick={() => speak(text)}
                className="btn-secondary shrink-0"
                title="Matnni ovoz chiqarib o‘qish"
              >
                <Volume2 className="h-5 w-5" /> Ovoz
              </button>
            </div>

            {error && (
              <p role="alert" className="mt-4 rounded-2xl bg-red-50/90 p-3 text-sm font-medium text-red-700">
                {error}
              </p>
            )}
          </form>

          {/* Gap tahlili natijasi */}
          {result && (
            <section className="card p-5 sm:p-6" aria-labelledby="tahlil-sarlavha">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 id="tahlil-sarlavha" className="font-display text-base font-bold sm:text-lg">
                  Tarjima ketma-ketligi
                </h2>
                <span className="text-xs font-semibold text-ink-muted">
                  Qamrov: {Math.round(result.coverage * 100)}%
                </span>
              </div>

              {result.items.length === 0 ? (
                <p className="mt-3 text-sm text-ink-muted">So‘zlar topilmadi.</p>
              ) : (
                <div className="mt-4 flex flex-wrap gap-2">
                  {result.items.map((it, idx) => {
                    const segIdx = result._segMap?.[idx]
                    const isCurrent = segIdx !== undefined && pState.segment === segIdx
                    if (it.type === 'sign') {
                      return (
                        <button
                          key={idx}
                          type="button"
                          onClick={() => segIdx !== undefined && player.seekSegment(segIdx)}
                          className={`chip cursor-pointer ${
                            isCurrent
                              ? 'border-brand-400/70 bg-brand-600 text-white shadow-glow'
                              : 'border-accent-200/80 bg-accent-50/70 text-accent-900 hover:border-accent-400 hover:bg-accent-50'
                          }`}
                          title={it.match === 'stem' ? `O‘zak bo‘yicha topildi: «${it.word}»` : `Lug‘atdan: «${it.word}»`}
                        >
                          <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
                          <span>{it.word}</span>
                          {it.match === 'stem' && (
                            <span className="text-xs opacity-75">({it.text})</span>
                          )}
                        </button>
                      )
                    }
                    if (it.type === 'fingerspell') {
                      return (
                        <button
                          key={idx}
                          type="button"
                          onClick={() => segIdx !== undefined && player.seekSegment(segIdx)}
                          className="chip border-brand-200 bg-brand-50 text-brand-900"
                          title="Daktil (harfma-harf) alifbosi orqali ko‘rsatiladi"
                        >
                          Daktil: {it.text.toUpperCase()}
                        </button>
                      )
                    }
                    return (
                      <span
                        key={idx}
                        className="chip border-amber-300 bg-amber-50 text-amber-900"
                        title="Bu so‘z hali lug‘atga kiritilmagan"
                      >
                        <HelpCircle className="h-4 w-4 text-amber-600" aria-hidden="true" />
                        {it.text} (lug‘atda yo‘q)
                      </span>
                    )
                  })}
                </div>
              )}

              {unknownItems.length > 0 && (
                <div role="status" className="mt-4 rounded-2xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-950">
                  <div className="flex items-start gap-2.5">
                    <AlertCircle className="mt-0.5 h-5 w-5 shrink-0 text-amber-600" aria-hidden="true" />
                    <div>
                      <p className="font-bold">
                        {unknownItems.length} ta so‘z hali o‘zbek imo-ishora lug‘atiga yozib olinmagan:{' '}
                        {unknownItems.map((u) => `«${u.text}»`).join(', ')}
                      </p>
                      <p className="mt-1 text-xs text-amber-900">
                        Tizim bunday so‘zlar uchun soxta yoki xorijiy demo harakat ko‘rsatmaydi. Ularni kamera orqali
                        lug‘atga yozib qo‘shishingiz mumkin.
                      </p>
                      <Link
                        to="/lugat"
                        state={{ prefillWord: unknownItems[0].text }}
                        className="mt-2 inline-block text-xs font-bold text-brand-700 underline"
                      >
                        «{unknownItems[0].text}» so‘zini lug‘atga qo‘shish →
                      </Link>
                    </div>
                  </div>
                </div>
              )}
            </section>
          )}
        </div>

        {/* O'ng ustun: 3D Avatar va boshqaruv */}
        <div ref={avatarSectionRef} className="min-w-0 scroll-mt-20 lg:col-span-7">
          <div className="card overflow-hidden p-2.5 sm:p-4">
            <AvatarCanvas player={player} overlayText={activeWord} />

            {/* Ijro paneli */}
            <div className="mt-3.5 space-y-3 px-1 pb-1 sm:mt-4 sm:px-2 sm:pb-2">
              <div className="flex items-center gap-3">
                <input
                  type="range"
                  min={0}
                  max={1}
                  step={0.002}
                  value={pState.progress}
                  disabled={!pState.loaded}
                  onChange={(e) => player.seek(parseFloat(e.target.value))}
                  aria-label="Animatsiya vaqt chizig‘i"
                  className="range"
                />
                <span className="w-14 shrink-0 text-right text-xs font-semibold tabular-nums text-ink-muted sm:w-16">
                  {pState.durationSec ? `${pState.durationSec.toFixed(1)} s` : '0.0 s'}
                </span>
              </div>

              <div className="flex flex-col gap-2.5 sm:flex-row sm:flex-wrap sm:items-center">
                <div className="grid grid-cols-2 gap-2 sm:flex sm:items-center sm:gap-2.5">
                  {pState.playing ? (
                    <button type="button" onClick={() => player.pause()} className="btn-primary">
                      <Pause className="h-5 w-5 shrink-0" aria-hidden="true" /> To‘xtatish
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => player.play()}
                      disabled={!pState.loaded}
                      className="btn-primary"
                    >
                      <Play className="h-5 w-5 shrink-0" aria-hidden="true" />
                      {pState.progress > 0 && !pState.ended ? 'Davom etish' : 'Boshlash'}
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => player.restart()}
                    disabled={!pState.loaded}
                    className="btn-secondary"
                  >
                    <RotateCcw className="h-5 w-5 shrink-0" aria-hidden="true" /> Qayta ko‘rish
                  </button>
                </div>

                {/* Tezlikni boshqarish */}
                <LiquidTrack
                  activeKey={pState.speed}
                  scrubbable
                  onSelectKey={(val) => player.setSpeed(Number(val))}
                  className="glass-segment grid w-full grid-cols-6 items-center gap-1 rounded-full p-1 sm:ml-auto sm:flex sm:w-auto sm:flex-wrap"
                  role="group"
                  aria-label="Animatsiya tezligi"
                >
                  {SPEEDS.map((sp) => (
                    <button
                      key={sp}
                      type="button"
                      data-liquid-key={sp}
                      data-liquid-active={pState.speed === sp ? 'true' : undefined}
                      onClick={() => player.setSpeed(sp)}
                      className={`select-none rounded-full px-1.5 py-2 text-center text-xs font-bold transition-colors sm:px-2.5 sm:py-1.5 ${
                        pState.speed === sp ? 'text-brand-700' : 'text-ink-soft hover:text-ink'
                      }`}
                    >
                      {sp}×
                    </button>
                  ))}
                </LiquidTrack>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
