import {
  AlertTriangle, BookmarkPlus, Check, ChevronDown, ChevronUp, Copy, Delete, Hand, Keyboard,
  MessageSquareText, PlusCircle, Space, Sparkles, Square, Trash2, Volume2,
} from 'lucide-react'
import { useCallback, useEffect, useRef, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { api } from '../api/client'
import CameraStage from '../components/CameraStage'
import LiquidTrack from '../components/LiquidTrack'
import { SignSegmenter } from '../lib/segmenter'
import { copyText, speak, stopSpeaking } from '../lib/speech'

function composeLocal(words) {
  const clean = words.filter(Boolean)
  if (!clean.length) return ''
  const s = clean.join(' ')
  return s[0].toUpperCase() + s.slice(1) + ('.?!'.includes(s.at(-1)) ? '' : '.')
}

export default function CameraTranslatePage({ embedded = false }) {
  const navigate = useNavigate()
  const [mode, setMode] = useState('words') // 'words' | 'dactyl'
  const [words, setWords] = useState([])
  const [spelling, setSpelling] = useState('') // Daktil rejimida joriy harflanayotgan so'z
  const [liveHint, setLiveHint] = useState(null)
  const [segState, setSegState] = useState('idle')
  const [camActive, setCamActive] = useState(false)
  const [modelInfo, setModelInfo] = useState(null)
  const [allSigns, setAllSigns] = useState([])
  const [showGuide, setShowGuide] = useState(false)
  const [voice, setVoice] = useState('ayol')
  const [autoSpeak, setAutoSpeak] = useState(false)
  const [speaking, setSpeaking] = useState(false)
  const [copied, setCopied] = useState(false)
  const [savedNotice, setSavedNotice] = useState(false)

  const modeRef = useRef(mode)
  modeRef.current = mode
  const autoSpeakRef = useRef(autoSpeak)
  autoSpeakRef.current = autoSpeak
  const voiceRef = useRef(voice)
  voiceRef.current = voice

  const provisionalAbort = useRef(null)
  const lastProvisionalAt = useRef(0)
  const lastRecognizedRef = useRef({ word: '', at: 0 })

  useEffect(() => {
    api.modelStatus().then(setModelInfo).catch(() => {})
    api.listSigns().then(setAllSigns).catch(() => {})
    return () => stopSpeaking()
  }, [])

  const appendRecognized = useCallback((wordStr) => {
    if (modeRef.current === 'dactyl') {
      const ch = wordStr.toLowerCase()
      setSpelling((prev) => prev + ch)
    } else {
      setWords((prev) => [...prev, wordStr])
      if (autoSpeakRef.current) {
        speak(wordStr, { voice: voiceRef.current }).catch(() => {})
      }
    }
  }, [])

  const recognizeFinal = useCallback(async (frames) => {
    provisionalAbort.current?.abort()
    try {
      const res = await api.recognize(frames, false, modeRef.current)
      setLiveHint(res)
      if (res.status === 'recognized' && res.word) {
        const now = Date.now()
        const cooldownMs = modeRef.current === 'dactyl' ? 950 : 1200
        if (lastRecognizedRef.current.word === res.word && now - lastRecognizedRef.current.at < cooldownMs) return
        lastRecognizedRef.current = { word: res.word, at: now }
        appendRecognized(res.word)
      }
    } catch (e) {
      setLiveHint({ status: 'error', message: e.message })
    }
  }, [appendRecognized])

  const segmenterRef = useRef(null)
  if (!segmenterRef.current) {
    segmenterRef.current = new SignSegmenter({
      onSegment: (frames) => recognizeFinal(frames),
      onState: (st) => setSegState(st),
    })
  }

  // Rejim o'zgarganda segmentator sozlamalarini moslashtirish
  useEffect(() => {
    if (mode === 'dactyl') {
      segmenterRef.current?.setConfig({ minFrames: 6, holdFrames: 10, stillFrames: 9 })
    } else {
      if (spelling) {
        setWords((w) => [...w, spelling])
        setSpelling('')
      }
      segmenterRef.current?.setConfig({ minFrames: 7, holdFrames: 13, stillFrames: 11 })
    }
    segmenterRef.current?.reset()
  }, [mode]) // eslint-disable-line react-hooks/exhaustive-deps

  const handleFrame = useCallback((frame) => {
    const seg = segmenterRef.current
    seg.push(frame)
    const now = performance.now()
    if (seg.state === 'active' && now - lastProvisionalAt.current > 600) {
      const cur = seg.current()
      if (cur.length >= 6) {
        lastProvisionalAt.current = now
        provisionalAbort.current?.abort()
        const ctrl = new AbortController()
        provisionalAbort.current = ctrl
        api
          .recognize(cur, true, modeRef.current, ctrl.signal)
          .then((res) => {
            if (res.status === 'recognized') {
              setLiveHint({ ...res, provisional: true })
            }
          })
          .catch(() => {})
      }
    }
  }, [])

  const handleActiveChange = useCallback((active) => {
    setCamActive(active)
    if (!active) segmenterRef.current?.reset()
  }, [])

  const commitSpellingWord = () => {
    if (!spelling) return
    const finished = spelling
    setWords((w) => [...w, finished])
    setSpelling('')
    if (autoSpeak) speak(finished, { voice }).catch(() => {})
  }

  const combinedWords = spelling ? [...words, spelling] : words
  const sentence = composeLocal(combinedWords)

  const handleSpeak = async () => {
    if (!sentence) return
    if (speaking) {
      stopSpeaking()
      setSpeaking(false)
      return
    }
    setSpeaking(true)
    try {
      await speak(sentence, { voice })
    } catch (e) {
      setLiveHint({ status: 'error', message: `Ovoz chiqarish xatosi: ${e.message}` })
    } finally {
      setSpeaking(false)
    }
  }

  const handleCopy = async () => {
    if (!sentence) return
    await copyText(sentence)
    setCopied(true)
    setTimeout(() => setCopied(false), 1600)
  }

  const handleBackspace = () => {
    if (spelling) {
      setSpelling((s) => s.slice(0, -1))
    } else {
      setWords((w) => w.slice(0, -1))
    }
  }

  const handleClear = () => {
    if (sentence) {
      api.addHistory('sign_to_text', `${combinedWords.length} ta so‘z`, sentence, { words: combinedWords }).catch(() => {})
    }
    setWords([])
    setSpelling('')
    setLiveHint(null)
    stopSpeaking()
  }

  const handleSaveHistory = async () => {
    if (!sentence) return
    await api.addHistory('sign_to_text', `${combinedWords.length} ta so‘z`, sentence, { words: combinedWords })
    setSavedNotice(true)
    setTimeout(() => setSavedNotice(false), 1800)
  }

  const wordSigns = allSigns.filter((s) => s.category !== 'harf')
  const dactylSigns = allSigns.filter((s) => s.category === 'harf')

  const stateBadge = (
    <span
      className={`badge backdrop-blur ${
        segState === 'active' ? 'bg-emerald-500/90 text-white' : 'bg-white/80 text-slate-900'
      }`}
    >
      {segState === 'active'
        ? mode === 'dactyl'
          ? 'Harf aniqlanmoqda…'
          : 'Imo-ishora aniqlanmoqda…'
        : 'Qo‘l harakati kutilmoqda'}
    </span>
  )

  return (
    <div className={embedded ? '' : 'container-page py-6 sm:py-9 lg:py-11'}>
      {!embedded && (
        <div className="mb-6">
          <h1 className="section-title">Kameradan matnga tarjima</h1>
          <p className="mt-1.5 text-sm text-ink-soft sm:text-base">
            Kamerani yoqing va o‘zbek imo-ishora tilida so‘z yoki harflarni ko‘rsating.
          </p>
        </div>
      )}

      {modelInfo && !modelInfo.trained && (
        <div role="alert" className="mb-6 flex flex-wrap items-center justify-between gap-4 rounded-3xl border border-amber-300 bg-amber-50/85 p-5 text-amber-950 backdrop-blur-md">
          <div className="flex items-start gap-3">
            <AlertTriangle className="mt-0.5 h-6 w-6 shrink-0 text-amber-600" aria-hidden="true" />
            <div>
              <p className="font-bold">Lug‘at bo‘sh — asosiy o‘zbek imo-ishoralari bazasini yuklang</p>
              <p className="text-sm">«Lug‘at studiyasi» sahifasidan tayyor o‘zbek imo-ishoralarini bir bosishda tiklashingiz mumkin.</p>
            </div>
          </div>
          <Link to="/lugat" className="btn-primary btn-sm shrink-0">Lug‘atga o‘tish</Link>
        </div>
      )}

      {/* Ixcham rejim tanlovi: So'zlar yoki Daktil */}
      <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <p className="text-xs font-medium text-ink-muted sm:text-sm">
          Tanib olish rejimi: <strong className="text-ink">{mode === 'dactyl' ? 'Harfma-harf (daktil)' : 'So‘z va iboralar'}</strong>
        </p>
        <LiquidTrack
          activeKey={mode}
          scrubbable
          onSelectKey={setMode}
          className="glass-segment grid w-full grid-cols-2 rounded-full p-1 sm:inline-flex sm:w-auto"
          role="tablist"
          aria-label="Tanib olish rejimi"
        >
          <button
            type="button"
            role="tab"
            data-liquid-key="words"
            data-liquid-active={mode === 'words' ? 'true' : undefined}
            aria-selected={mode === 'words'}
            onClick={() => setMode('words')}
            className={`inline-flex select-none items-center justify-center gap-1.5 rounded-full px-3.5 py-2 text-xs font-bold transition-colors duration-200 sm:text-sm ${
              mode === 'words' ? 'text-brand-700' : 'text-ink-soft hover:text-ink'
            }`}
          >
            <Hand className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span className="truncate">So‘zlar ({wordSigns.length || 90})</span>
          </button>
          <button
            type="button"
            role="tab"
            data-liquid-key="dactyl"
            data-liquid-active={mode === 'dactyl' ? 'true' : undefined}
            aria-selected={mode === 'dactyl'}
            onClick={() => setMode('dactyl')}
            className={`inline-flex select-none items-center justify-center gap-1.5 rounded-full px-3.5 py-2 text-xs font-bold transition-colors duration-200 sm:text-sm ${
              mode === 'dactyl' ? 'text-accent-700' : 'text-ink-soft hover:text-ink'
            }`}
          >
            <Keyboard className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span className="truncate">Daktil ({dactylSigns.length || 29})</span>
          </button>
        </LiquidTrack>
      </div>

      <div className="grid gap-6 lg:grid-cols-12">
        {/* Chap ustun: Kamera */}
        <div className="min-w-0 lg:col-span-7">
          <CameraStage
            onFrame={handleFrame}
            onActiveChange={handleActiveChange}
            statusBadge={stateBadge}
            overlay={
              liveHint?.status === 'recognized' && (
                <div className="glass-dark-pill pointer-events-none absolute bottom-3 left-1/2 max-w-[calc(100%-1.5rem)] -translate-x-1/2 truncate rounded-full px-4 py-2 text-center text-white sm:bottom-4 sm:px-6 sm:py-2.5">
                  <span className="text-[11px] uppercase tracking-wider text-brand-300 sm:text-xs">
                    {liveHint.provisional ? 'Taxminiy:' : 'Aniqlandi:'}
                  </span>{' '}
                  <span className="text-base font-extrabold sm:text-lg">{liveHint.word}</span>
                  {liveHint.confidence != null && (
                    <span className="ml-2 text-xs text-slate-300">{Math.round(liveHint.confidence * 100)}%</span>
                  )}
                </div>
              )
            }
          />
        </div>

        {/* O'ng ustun: Real vaqt tarjima oynasi */}
        <div className="flex min-w-0 flex-col gap-5 lg:col-span-5">
          <section className="card flex flex-1 flex-col justify-between p-4 sm:p-6" aria-labelledby="tarjima-sarlavha">
            <div>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 id="tarjima-sarlavha" className="font-display text-lg font-bold sm:text-xl">
                  Real vaqt tarjima oynasi
                </h2>
                <span className="badge bg-white/65 text-ink-soft">
                  {mode === 'dactyl' ? 'Daktil rejimi' : 'So‘z va iboralar'}
                </span>
              </div>

              <div
                aria-live="polite"
                className="glass-well mt-3.5 min-h-[120px] rounded-[22px] p-4 sm:mt-4 sm:min-h-[155px] sm:p-5"
              >
                {sentence ? (
                  <p className="break-words text-xl font-bold leading-snug text-ink sm:text-2xl">{sentence}</p>
                ) : (
                  <p className="text-sm text-ink-muted sm:text-base">
                    {camActive
                      ? mode === 'dactyl'
                        ? 'Qo‘lingizda o‘zbek daktil harflarini ko‘rsating (~0.4 soniya tutib turing)…'
                        : 'Kamera oldida imo-ishora ko‘rsating (masalan: Salom, Assalomu alaykum, Yaxshi, Rahmat, Ha, Yo‘q, Men, Yordam)…'
                      : 'Boshlash uchun «Kamerani yoqish» tugmasini bosing.'}
                  </p>
                )}

                {spelling && (
                  <div className="mt-3 inline-flex items-center gap-2 rounded-xl bg-accent-50 px-3 py-1.5 text-sm font-bold text-accent-800">
                    Harflanmoqda: <span className="underline">{spelling}</span>
                  </div>
                )}

                {words.length > 0 && (
                  <div className="mt-4 flex flex-wrap gap-2 border-t border-slate-200/80 pt-3">
                    {words.map((w, idx) => (
                      <span key={`${w}-${idx}`} className="chip border-brand-200 bg-white text-ink">
                        {w}
                      </span>
                    ))}
                  </div>
                )}
              </div>

              {/* Daktil rejimida bo'sh joy (so'zni tugatish) tugmasi */}
              {mode === 'dactyl' && (
                <div className="mt-3 flex gap-2">
                  <button
                    type="button"
                    onClick={commitSpellingWord}
                    disabled={!spelling}
                    className="btn-accent btn-sm flex-1"
                  >
                    <Space className="h-4 w-4" /> So‘zni yakunlash (Bo‘sh joy)
                  </button>
                </div>
              )}

              {/* Jonli taxmin variantlari (bir bosishda tanlash imkoniyati bilan) */}
              {liveHint?.candidates?.length > 0 && (
                <div className="mt-3 flex flex-wrap items-center gap-1.5 text-xs">
                  <span className="font-semibold text-ink-muted">Yaqin variantlar:</span>
                  {liveHint.candidates.map((c) => (
                    <button
                      key={c.sign_id}
                      type="button"
                      onClick={() => appendRecognized(c.word)}
                      className="glass-tile rounded-full px-3 py-1 font-semibold text-ink transition hover:text-brand-700"
                      title="Bosib matnga qo‘shish"
                    >
                      + {c.word}
                    </button>
                  ))}
                </div>
              )}

              {liveHint && liveHint.status === 'unknown' && (
                <div role="status" className="mt-3 rounded-2xl border border-amber-300 bg-amber-50 p-3.5 text-xs text-amber-950">
                  <p className="font-semibold">{liveHint.message}</p>
                </div>
              )}

              {/* Ovoz sozlamalari */}
              <div className="mt-4 flex flex-col gap-2.5 text-sm sm:flex-row sm:flex-wrap sm:items-center sm:justify-between">
                <label className="flex items-center gap-2 font-medium text-ink-soft">
                  <span className="shrink-0">Ovoz:</span>
                  <select
                    value={voice}
                    onChange={(e) => setVoice(e.target.value)}
                    className="input min-w-0 flex-1 rounded-full py-2 font-semibold sm:w-auto sm:flex-none sm:py-1.5"
                    aria-label="O‘zbek ovozini tanlash"
                  >
                    <option value="ayol">Madina (ayol ovozi)</option>
                    <option value="erkak">Sardor (erkak ovozi)</option>
                  </select>
                </label>
                <label className="inline-flex cursor-pointer items-center gap-2 font-medium text-ink-soft">
                  <input
                    type="checkbox"
                    className="h-4 w-4 rounded accent-brand-600"
                    checked={autoSpeak}
                    onChange={(e) => setAutoSpeak(e.target.checked)}
                  />
                  Darhol ovoz chiqarish
                </label>
              </div>
            </div>

            {/* Boshqaruv tugmalari */}
            <div className="mt-5 space-y-2.5 border-t border-white/65 pt-4">
              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                <button type="button" onClick={handleSpeak} disabled={!sentence} className="btn-primary whitespace-nowrap px-3.5 text-sm">
                  {speaking ? <Square className="h-4 w-4 shrink-0" /> : <Volume2 className="h-4 w-4 shrink-0" />}
                  {speaking ? 'To‘xtatish' : 'Ovoz chiqarib o‘qish'}
                </button>
                <button type="button" onClick={handleCopy} disabled={!sentence} className="btn-secondary whitespace-nowrap px-3.5 text-sm">
                  {copied ? <Check className="h-4 w-4 shrink-0 text-accent-600" /> : <Copy className="h-4 w-4 shrink-0" />}
                  {copied ? 'Nusxalandi!' : 'Matnni nusxalash'}
                </button>
              </div>

              <div className="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap">
                <button
                  type="button"
                  onClick={handleBackspace}
                  disabled={!words.length && !spelling}
                  className="btn-secondary btn-sm"
                >
                  <Delete className="h-4 w-4 shrink-0" />
                  <span className="truncate">{spelling ? 'Harfni o‘chirish' : 'Oxirgini o‘chirish'}</span>
                </button>
                <button
                  type="button"
                  onClick={handleSaveHistory}
                  disabled={!sentence}
                  className="btn-secondary btn-sm"
                >
                  <BookmarkPlus className="h-4 w-4 shrink-0" />
                  <span className="truncate">{savedNotice ? 'Saqlandi!' : 'Tarixga saqlash'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => navigate('/matn', { state: { prefill: sentence } })}
                  disabled={!sentence}
                  className="btn-secondary btn-sm"
                >
                  <MessageSquareText className="h-4 w-4 shrink-0" />
                  <span className="truncate">3D avatarda ko‘rish</span>
                </button>
                <button
                  type="button"
                  onClick={handleClear}
                  disabled={!words.length && !spelling && !liveHint}
                  className="btn-ghost btn-sm border border-red-100 text-red-600 hover:bg-red-50 sm:ml-auto sm:border-transparent"
                >
                  <Trash2 className="h-4 w-4 shrink-0" /> Tozalash
                </button>
              </div>
            </div>
          </section>
        </div>
      </div>

      {/* Mavjud imo-ishoralar ro'yxati (ochilib-yopiladigan sokin panel) */}
      <section className="card mt-6 p-4 sm:px-6 sm:py-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <button
            type="button"
            onClick={() => setShowGuide((v) => !v)}
            aria-expanded={showGuide}
            className="flex flex-1 items-center gap-2 text-left"
          >
            <Sparkles className="h-4 w-4 shrink-0 text-brand-600" aria-hidden="true" />
            <span className="font-display text-sm font-bold text-ink sm:text-base">
              Tizim taniydigan imo-ishoralar ({allSigns.length} ta)
            </span>
          </button>
          <button type="button" onClick={() => setShowGuide((v) => !v)} className="btn-secondary btn-sm">
            {showGuide ? <ChevronUp className="h-4 w-4 shrink-0" /> : <ChevronDown className="h-4 w-4 shrink-0" />}
            <span>{showGuide ? 'Yopish' : 'Ko‘rish'}</span>
          </button>
        </div>

        {showGuide && (
          <div className="mt-4 space-y-4 border-t border-white/65 pt-4 text-sm">
            <div>
              <p className="font-semibold text-ink-soft">So‘zlar, iboralar va sonlar ({wordSigns.length} ta):</p>
              <div className="mt-2 flex flex-wrap gap-1.5">
                {wordSigns.map((s) => (
                  <span key={s.id} className="glass-tile rounded-full px-3 py-1 text-xs font-medium text-ink" title={s.description}>
                    {s.word}
                  </span>
                ))}
              </div>
            </div>
            <div>
              <p className="font-semibold text-ink-soft">O‘zbek daktil alifbosi ({dactylSigns.length} ta harf):</p>
              <div className="mt-2 flex flex-wrap gap-1.5">
                {dactylSigns.map((s) => (
                  <span key={s.id} className="rounded-full border border-accent-200/80 bg-accent-50/75 px-3 py-1 text-xs font-bold text-accent-900 backdrop-blur-sm">
                    {s.word}
                  </span>
                ))}
              </div>
            </div>
            <div className="pt-1">
              <Link to="/lugat" className="inline-flex items-center gap-1.5 text-xs font-semibold text-brand-700 hover:underline">
                <PlusCircle className="h-3.5 w-3.5" /> Yangi imo-ishora qo‘shish (Lug‘at studiyasi)
              </Link>
            </div>
          </div>
        )}
      </section>
    </div>
  )
}
