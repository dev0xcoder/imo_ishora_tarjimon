import {
  AlertTriangle, BookmarkPlus, Check, Copy, Delete, MessageSquareText, PlusCircle, Sparkles, Square, Trash2, Volume2,
} from 'lucide-react'
import { useCallback, useEffect, useRef, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { api } from '../api/client'
import CameraStage from '../components/CameraStage'
import { SignSegmenter } from '../lib/segmenter'
import { copyText, speak, stopSpeaking } from '../lib/speech'

function composeLocal(words) {
  const clean = words.filter(Boolean)
  if (!clean.length) return ''
  const s = clean.join(' ')
  return s[0].toUpperCase() + s.slice(1) + ('.?!'.includes(s.at(-1)) ? '' : '.')
}

export default function CameraTranslatePage() {
  const navigate = useNavigate()
  const [words, setWords] = useState([])
  const [liveHint, setLiveHint] = useState(null) // { status, word, message, confidence, candidates }
  const [segState, setSegState] = useState('idle')
  const [camActive, setCamActive] = useState(false)
  const [modelInfo, setModelInfo] = useState(null)
  const [voice, setVoice] = useState('ayol')
  const [autoSpeak, setAutoSpeak] = useState(false)
  const [speaking, setSpeaking] = useState(false)
  const [copied, setCopied] = useState(false)
  const [savedNotice, setSavedNotice] = useState(false)

  const autoSpeakRef = useRef(autoSpeak)
  autoSpeakRef.current = autoSpeak
  const voiceRef = useRef(voice)
  voiceRef.current = voice

  const provisionalAbort = useRef(null)
  const lastProvisionalAt = useRef(0)
  const lastRecognizedRef = useRef({ word: '', at: 0 })

  useEffect(() => {
    api.modelStatus().then(setModelInfo).catch(() => {})
    return () => stopSpeaking()
  }, [])

  const recognizeFinal = useCallback(async (frames) => {
    provisionalAbort.current?.abort()
    try {
      const res = await api.recognize(frames, false)
      setLiveHint(res)
      if (res.status === 'recognized' && res.word) {
        const now = Date.now()
        // Aynan bir xil imo-ishora 1.2 soniya ichida ikki marta tushib qolishini oldini olish
        if (lastRecognizedRef.current.word === res.word && now - lastRecognizedRef.current.at < 1200) return
        lastRecognizedRef.current = { word: res.word, at: now }
        setWords((prev) => [...prev, res.word])
        if (autoSpeakRef.current) {
          speak(res.word, { voice: voiceRef.current }).catch(() => {})
        }
      }
    } catch (e) {
      setLiveHint({ status: 'error', message: e.message })
    }
  }, [])

  const segmenterRef = useRef(null)
  if (!segmenterRef.current) {
    segmenterRef.current = new SignSegmenter({
      onSegment: (frames) => recognizeFinal(frames),
      onState: (st) => setSegState(st),
    })
  }

  // Imo-ishora davom etayotganda har 650 ms da oraliq (real vaqt) taxminni yangilash
  const handleFrame = useCallback((frame) => {
    const seg = segmenterRef.current
    seg.push(frame)
    const now = performance.now()
    if (seg.state === 'active' && now - lastProvisionalAt.current > 650) {
      const cur = seg.current()
      if (cur.length >= 8) {
        lastProvisionalAt.current = now
        provisionalAbort.current?.abort()
        const ctrl = new AbortController()
        provisionalAbort.current = ctrl
        api
          .recognize(cur, true, ctrl.signal)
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

  const sentence = composeLocal(words)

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

  const handleClear = () => {
    if (sentence) {
      api.addHistory('sign_to_text', `${words.length} ta imo-ishora`, sentence, { words }).catch(() => {})
    }
    setWords([])
    setLiveHint(null)
    stopSpeaking()
  }

  const handleSaveHistory = async () => {
    if (!sentence) return
    await api.addHistory('sign_to_text', `${words.length} ta imo-ishora`, sentence, { words })
    setSavedNotice(true)
    setTimeout(() => setSavedNotice(false), 1800)
  }

  const stateBadge = (
    <span
      className={`badge backdrop-blur ${
        segState === 'active'
          ? 'bg-emerald-500/90 text-white'
          : 'bg-white/80 text-slate-900'
      }`}
    >
      {segState === 'active' ? 'Imo-ishora aniqlanmoqda…' : 'Qo‘l harakati kutilmoqda'}
    </span>
  )

  return (
    <div className="container-page py-8 sm:py-10">
      <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
        <div>
          <span className="badge bg-brand-50 text-brand-700">1-yo‘nalish · Real vaqt rejimi</span>
          <h1 className="mt-2 section-title">Imo-ishoradan o‘zbek tiliga tarjima</h1>
          <p className="mt-1 text-ink-soft">
            Kamerani yoqing va o‘zbek imo-ishora tilida harakat qiling. Har bir imo-ishoradan so‘ng qisqa pauza qiling yoki qo‘lni tushiring.
          </p>
        </div>
        <Link to="/lugat" className="btn-secondary">
          <PlusCircle className="h-5 w-5 text-brand-600" aria-hidden="true" />
          Yangi imo-ishora qo‘shish
        </Link>
      </div>

      {modelInfo && !modelInfo.trained && (
        <div role="alert" className="mb-6 flex flex-wrap items-center justify-between gap-4 rounded-3xl border border-amber-300 bg-amber-50 p-5 text-amber-950">
          <div className="flex items-start gap-3">
            <AlertTriangle className="mt-0.5 h-6 w-6 shrink-0 text-amber-600" aria-hidden="true" />
            <div>
              <p className="font-bold">AI modeli hali o‘qitilmagan (lug‘atda namunalar yo‘q)</p>
              <p className="text-sm">
                Tizim xorijiy (ASL) imo-ishoralarni ishlatmaydi. Tanib olish ishlashi uchun avval «Lug‘at va o‘qitish»
                bo‘limida kamida bir nechta o‘zbek imo-ishorasini kamera orqali yozib oling.
              </p>
            </div>
          </div>
          <Link to="/lugat" className="btn-primary btn-sm shrink-0">
            Lug‘atga o‘tish
          </Link>
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-12">
        {/* Chap ustun: Kamera */}
        <div className="lg:col-span-7">
          <CameraStage
            onFrame={handleFrame}
            onActiveChange={handleActiveChange}
            statusBadge={stateBadge}
            overlay={
              liveHint?.status === 'recognized' && (
                <div className="pointer-events-none absolute bottom-4 left-1/2 -translate-x-1/2 rounded-2xl bg-black/75 px-5 py-2.5 text-white shadow-lg backdrop-blur">
                  <span className="text-xs uppercase tracking-wider text-brand-300">
                    {liveHint.provisional ? 'Taxminiy:' : 'Aniqlandi:'}
                  </span>{' '}
                  <span className="text-lg font-extrabold">{liveHint.word}</span>
                  {liveHint.confidence != null && (
                    <span className="ml-2 text-xs text-slate-300">{Math.round(liveHint.confidence * 100)}%</span>
                  )}
                </div>
              )
            }
          />
        </div>

        {/* O'ng ustun: Real vaqt tarjima oynasi */}
        <div className="flex flex-col gap-5 lg:col-span-5">
          <section className="card flex flex-1 flex-col justify-between p-6" aria-labelledby="tarjima-sarlavha">
            <div>
              <div className="flex items-center justify-between gap-2">
                <h2 id="tarjima-sarlavha" className="font-display text-xl font-bold">
                  Real vaqt tarjima oynasi
                </h2>
                <span className="text-xs font-semibold text-ink-muted">{words.length} ta so‘z</span>
              </div>

              {/* Asosiy tarjima matni */}
              <div
                aria-live="polite"
                className="mt-4 min-h-[150px] rounded-2xl border border-slate-200 bg-slate-50/70 p-5"
              >
                {sentence ? (
                  <p className="text-2xl font-bold leading-snug text-ink">{sentence}</p>
                ) : (
                  <p className="text-base text-ink-muted">
                    {camActive
                      ? 'Kamera oldida imo-ishora ko‘rsating — tarjima shu yerda avtomatik paydo bo‘ladi…'
                      : 'Boshlash uchun «Kamerani yoqish» tugmasini bosing.'}
                  </p>
                )}

                {words.length > 0 && (
                  <div className="mt-4 flex flex-wrap gap-2 border-t border-slate-200/80 pt-3">
                    {words.map((w, idx) => (
                      <span
                        key={`${w}-${idx}`}
                        className="chip border-brand-200 bg-white text-ink"
                      >
                        {w}
                      </span>
                    ))}
                  </div>
                )}
              </div>

              {/* Jonli holat / Noma'lum imo-ishora xabari */}
              {liveHint && liveHint.status !== 'recognized' && (
                <div
                  role="status"
                  className={`mt-4 rounded-2xl border p-4 text-sm ${
                    liveHint.status === 'unknown'
                      ? 'border-amber-300 bg-amber-50 text-amber-950'
                      : 'border-slate-200 bg-slate-50 text-ink-soft'
                  }`}
                >
                  <p className="font-semibold">{liveHint.message}</p>
                  {liveHint.status === 'unknown' && (
                    <div className="mt-2 flex flex-wrap items-center gap-2">
                      {liveHint.candidates?.length > 0 && (
                        <span className="text-xs text-amber-800">
                          Eng yaqin variantlar:{' '}
                          {liveHint.candidates.map((c) => c.word).join(', ')}
                        </span>
                      )}
                      <Link to="/lugat" className="ml-auto text-xs font-bold text-brand-700 underline">
                        Ushbu imo-ishorani lug‘atga qo‘shish →
                      </Link>
                    </div>
                  )}
                </div>
              )}

              {/* Ovoz sozlamalari */}
              <div className="mt-4 flex flex-wrap items-center gap-3 text-sm">
                <label className="inline-flex items-center gap-2 font-medium text-ink-soft">
                  Ovoz:
                  <select
                    value={voice}
                    onChange={(e) => setVoice(e.target.value)}
                    className="rounded-xl border border-slate-200 bg-white px-3 py-1.5 font-semibold text-ink"
                    aria-label="O‘zbek ovozini tanlash"
                  >
                    <option value="ayol">Madina (ayol ovozi)</option>
                    <option value="erkak">Sardor (erkak ovozi)</option>
                  </select>
                </label>
                <label className="ml-auto inline-flex cursor-pointer items-center gap-2 font-medium text-ink-soft">
                  <input
                    type="checkbox"
                    className="h-4 w-4 rounded accent-brand-600"
                    checked={autoSpeak}
                    onChange={(e) => setAutoSpeak(e.target.checked)}
                  />
                  Har so‘zni darhol o‘qish
                </label>
              </div>
            </div>

            {/* Boshqaruv tugmalari */}
            <div className="mt-6 space-y-2.5 border-t border-slate-100 pt-4">
              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                <button
                  type="button"
                  onClick={handleSpeak}
                  disabled={!sentence}
                  className="btn-primary"
                >
                  {speaking ? <Square className="h-5 w-5" /> : <Volume2 className="h-5 w-5" />}
                  {speaking ? 'To‘xtatish' : 'Ovoz chiqarib o‘qish'}
                </button>
                <button
                  type="button"
                  onClick={handleCopy}
                  disabled={!sentence}
                  className="btn-secondary"
                >
                  {copied ? <Check className="h-5 w-5 text-accent-600" /> : <Copy className="h-5 w-5" />}
                  {copied ? 'Nusxalandi!' : 'Matnni nusxalash'}
                </button>
              </div>

              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => setWords((w) => w.slice(0, -1))}
                  disabled={!words.length}
                  className="btn-secondary btn-sm"
                >
                  <Delete className="h-4 w-4" /> Oxirgi so‘zni o‘chirish
                </button>
                <button
                  type="button"
                  onClick={handleSaveHistory}
                  disabled={!sentence}
                  className="btn-secondary btn-sm"
                >
                  <BookmarkPlus className="h-4 w-4" />
                  {savedNotice ? 'Tarixga saqlandi!' : 'Tarixga saqlash'}
                </button>
                <button
                  type="button"
                  onClick={() => navigate('/matn', { state: { prefill: sentence } })}
                  disabled={!sentence}
                  className="btn-secondary btn-sm"
                >
                  <MessageSquareText className="h-4 w-4" /> 3D avatarda ko‘rish
                </button>
                <button
                  type="button"
                  onClick={handleClear}
                  disabled={!words.length && !liveHint}
                  className="btn-ghost btn-sm ml-auto text-red-600 hover:bg-red-50"
                >
                  <Trash2 className="h-4 w-4" /> Tozalash
                </button>
              </div>
            </div>
          </section>

          <div className="card bg-slate-50/80 p-5 text-sm text-ink-soft">
            <p className="flex items-center gap-2 font-bold text-ink">
              <Sparkles className="h-4 w-4 text-brand-600" aria-hidden="true" />
              Yuqori aniqlik uchun maslahatlar
            </p>
            <ul className="mt-2 list-disc space-y-1 pl-5">
              <li>Yorug‘lik yuzingiz va qo‘llaringizga old tomondan tushsin.</li>
              <li>Yelkalar, bosh va ikkala qo‘l kamera kadrida to‘liq ko‘rinsin.</li>
              <li>Har bir imo-ishoradan keyin yarim soniya to‘xtang yoki qo‘lni tushiring.</li>
            </ul>
          </div>
        </div>
      </div>
    </div>
  )
}
