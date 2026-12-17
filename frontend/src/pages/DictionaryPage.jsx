import {
  ArrowLeft, Brain, CheckCircle2, ChevronDown, ChevronUp, CircleDot, Download, Eye, Loader2,
  Plus, RefreshCw, Search, ShieldCheck, Square, Trash2, Upload,
} from 'lucide-react'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { api } from '../api/client'
import { buildTimeline, prepareClip } from '../avatar/skeleton'
import { TimelinePlayer } from '../avatar/TimelinePlayer'
import AvatarCanvas from '../components/AvatarCanvas'
import CameraStage from '../components/CameraStage'
import LiquidTrack from '../components/LiquidTrack'
import { CATEGORY_LABELS } from '../config'
import { measureFps, trimInactive } from '../lib/landmarks'

export default function DictionaryPage() {
  const location = useLocation()
  const [signs, setSigns] = useState([])
  const [starters, setStarters] = useState([])
  const [model, setModel] = useState(null)
  const [selected, setSelected] = useState(null)
  const [samples, setSamples] = useState([])
  const [query, setQuery] = useState('')
  const [catFilter, setCatFilter] = useState('')
  const [showStarters, setShowStarters] = useState(false)
  const [message, setMessage] = useState(null) // { type: 'ok'|'err', text }

  // Yangi so'z formasi
  const [word, setWord] = useState(location.state?.prefillWord || '')
  const [category, setCategory] = useState('soz')
  const [description, setDescription] = useState('')
  const [source, setSource] = useState('')
  const [verified, setVerified] = useState(false)

  // Yozib olish holati
  const [recPhase, setRecPhase] = useState('idle') // idle | countdown | recording | saving
  const [countdown, setCountdown] = useState(0)
  const [recCount, setRecCount] = useState(0)
  const [camReady, setCamReady] = useState(false)
  const [signer, setSigner] = useState('')
  const recBuffer = useRef([])
  const recPhaseRef = useRef('idle')
  recPhaseRef.current = recPhase

  // 3D ko'rish
  const [tab, setTab] = useState('record') // record | preview
  const player = useMemo(() => new TimelinePlayer(), [])
  const studioRef = useRef(null)

  const notify = (type, text) => {
    setMessage({ type, text })
    setTimeout(() => setMessage((m) => (m?.text === text ? null : m)), 4500)
  }

  const refreshAll = useCallback(async (q = query, cat = catFilter) => {
    try {
      const [sList, mStat, stWords] = await Promise.all([
        api.listSigns(q, cat),
        api.modelStatus(),
        api.starterWords(),
      ])
      setSigns(sList)
      setModel(mStat)
      setStarters(stWords)
    } catch (e) {
      notify('err', e.message)
    }
  }, [query, catFilter])

  useEffect(() => {
    refreshAll()
  }, [refreshAll])

  const selectSign = async (sign, { scrollToStudio = false } = {}) => {
    setSelected(sign)
    if (scrollToStudio && window.innerWidth < 1024) {
      requestAnimationFrame(() => {
        studioRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })
      })
    }
    try {
      const full = await api.getSign(sign.id)
      setSelected(full)
      setSamples(full.samples || [])
    } catch (e) {
      notify('err', e.message)
    }
  }

  const handleCreateSign = async (e) => {
    e.preventDefault()
    if (!word.trim()) return
    try {
      const created = await api.createSign({ word: word.trim(), category, description, verified, source })
      setWord('')
      setDescription('')
      notify('ok', `«${created.word}» lug‘atga qo‘shildi. Endi kamera orqali namunalarni yozib oling.`)
      await refreshAll()
      await selectSign(created)
    } catch (err) {
      notify('err', err.message)
    }
  }

  const handleQuickStarter = async (item) => {
    if (item.sign_id) {
      const found = signs.find((s) => s.id === item.sign_id)
      if (found) selectSign(found)
      return
    }
    try {
      const created = await api.createSign({
        word: item.word,
        category: item.category,
        description: '',
        verified: false,
        source: '',
      })
      await refreshAll()
      await selectSign(created)
    } catch (err) {
      notify('err', err.message)
    }
  }

  // Kamera kadri kelganda (yozib olish paytida buferga yig'amiz)
  const handleFrame = useCallback((frame) => {
    if (recPhaseRef.current === 'recording') {
      recBuffer.current.push(frame)
      setRecCount(recBuffer.current.length)
      if (recBuffer.current.length >= 90) {
        finishRecording()
      }
    }
  }, []) // eslint-disable-line react-hooks/exhaustive-deps

  const startRecording = () => {
    if (!selected || !camReady) return
    setRecPhase('countdown')
    setCountdown(3)
    let c = 3
    const iv = setInterval(() => {
      c -= 1
      if (c > 0) {
        setCountdown(c)
      } else {
        clearInterval(iv)
        recBuffer.current = []
        setRecCount(0)
        setRecPhase('recording')
      }
    }, 850)
  }

  const finishRecording = async () => {
    if (recPhaseRef.current !== 'recording') return
    setRecPhase('saving')
    const raw = trimInactive(recBuffer.current)
    recBuffer.current = []
    if (raw.length < 6) {
      setRecPhase('idle')
      notify('err', 'Qo‘l harakati juda qisqa yoki ko‘rinmadi. Qaytadan yozib ko‘ring.')
      return
    }
    try {
      const fps = measureFps(raw)
      await api.addSample(selected.id, raw, Math.round(fps * 10) / 10, signer)
      notify('ok', `Namuna saqlandi (${raw.length} kadr) va AI modeli yangilandi!`)
      await refreshAll()
      await selectSign(selected)
    } catch (err) {
      notify('err', err.message)
    } finally {
      setRecPhase('idle')
      setRecCount(0)
    }
  }

  const handlePreviewSign = async (signId = selected?.id) => {
    if (!signId) return
    setTab('preview')
    try {
      const anim = await api.signAnimation(signId)
      const prep = prepareClip(anim.frames, anim.fps, anim.word)
      player.load(buildTimeline([{ word: anim.word, frames: prep.frames }]), true)
    } catch (err) {
      notify('err', err.message)
    }
  }

  const handleDeleteSample = async (sampleId) => {
    await api.deleteSample(sampleId)
    await refreshAll()
    if (selected) await selectSign(selected)
  }

  const handleDeleteSign = async (sign) => {
    if (!window.confirm(`«${sign.word}» va uning barcha namunalarini o‘chirishni tasdiqlaysizmi?`)) return
    await api.deleteSign(sign.id)
    if (selected?.id === sign.id) {
      setSelected(null)
      setSamples([])
    }
    await refreshAll()
  }

  const handleRetrain = async () => {
    try {
      const rep = await api.trainModel()
      await refreshAll()
      notify('ok', `Model qayta o‘qitildi: ${rep.num_signs} ta imo-ishora, ${rep.num_samples} ta namuna.`)
    } catch (err) {
      notify('err', err.message)
    }
  }

  const handleImport = async (e) => {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return
    try {
      const json = JSON.parse(await file.text())
      const res = await api.importDataset(json)
      notify('ok', `Import bajarildi: +${res.added_signs} ta so‘z, +${res.added_samples} ta namuna.`)
      await refreshAll()
    } catch (err) {
      notify('err', `Import xatosi: ${err.message}`)
    }
  }

  return (
    <div className="container-page py-6 sm:py-9 lg:py-11">
      {/* Sarlavha va dataset amallari */}
      <div className="mb-6 flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
        <div>
          <Link
            to="/haqida"
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-brand-700 transition hover:text-brand-800"
          >
            <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
            Loyiha haqida
          </Link>
          <h1 className="mt-2 section-title">Lug‘at va o‘qitish studiyasi</h1>
          <p className="mt-1.5 max-w-2xl text-sm text-ink-soft sm:text-base">
            Yangi o‘zbek imo-ishoralarini qo‘shing, kamera orqali namuna yozib oling va 3D avatarda tekshiring.
          </p>
        </div>

        <div className="grid w-full grid-cols-2 gap-2 sm:flex sm:w-auto sm:flex-wrap sm:items-center lg:shrink-0 lg:justify-end">
          <button
            type="button"
            onClick={async () => {
              try {
                const res = await api.restoreDefaults()
                await refreshAll()
                notify('ok', `Tayyor o‘zbek bazasi tiklandi (+${res.added_signs} ta ishora, +${res.added_samples} ta namuna).`)
              } catch (err) {
                notify('err', err.message)
              }
            }}
            className="btn-secondary btn-sm"
          >
            <ShieldCheck className="h-4 w-4 shrink-0 text-accent-600" />
            <span className="sm:hidden">Tiklash (124)</span>
            <span className="hidden sm:inline">Bazani tiklash (124)</span>
          </button>
          <button type="button" onClick={handleRetrain} className="btn-secondary btn-sm">
            <RefreshCw className="h-4 w-4 shrink-0 text-brand-600" />
            <span>Qayta o‘qitish</span>
          </button>
          <a href={api.exportUrl()} download="uzsl_dataset.json" className="btn-secondary btn-sm">
            <Download className="h-4 w-4 shrink-0" />
            <span className="sm:hidden">Eksport</span>
            <span className="hidden sm:inline">Eksport (JSON)</span>
          </a>
          <label className="btn-secondary btn-sm cursor-pointer">
            <Upload className="h-4 w-4 shrink-0" />
            <span className="sm:hidden">Import</span>
            <span className="hidden sm:inline">Import (JSON)</span>
            <input type="file" accept="application/json" onChange={handleImport} className="hidden" />
          </label>
        </div>
      </div>

      {message && (
        <div
          role="status"
          className={`mb-5 rounded-2xl border p-3.5 text-sm font-semibold sm:mb-6 sm:p-4 ${
            message.type === 'ok'
              ? 'border-accent-300 bg-accent-50 text-accent-900'
              : 'border-red-300 bg-red-50 text-red-900'
          }`}
        >
          {message.text}
        </div>
      )}

      {/* Model statistikasi */}
      {model && (
        <div className="mb-6 grid grid-cols-2 gap-3 sm:grid-cols-4 sm:gap-4">
          <div className="card p-4">
            <p className="text-xs font-medium text-ink-muted">Imo-ishoralar</p>
            <p className="mt-1 font-display text-xl font-extrabold text-ink sm:text-2xl">{model.num_signs || 0}</p>
          </div>
          <div className="card p-4">
            <p className="text-xs font-medium text-ink-muted">Yozuv namunalari</p>
            <p className="mt-1 font-display text-xl font-extrabold text-ink sm:text-2xl">{model.num_samples || 0}</p>
          </div>
          <div className="card p-4">
            <p className="text-xs font-medium text-ink-muted">Aniqlik</p>
            <p className="mt-1 font-display text-xl font-extrabold text-accent-700 sm:text-2xl">
              {model.loo_accuracy != null ? `${Math.round(model.loo_accuracy * 100)}%` : '—'}
            </p>
          </div>
          <div className="card p-4">
            <p className="text-xs font-medium text-ink-muted">AI tizimi</p>
            <p className="mt-1 flex items-center gap-1.5 font-display text-sm font-bold leading-snug text-brand-700 sm:text-base">
              <Brain className="h-4 w-4 shrink-0" />
              <span>{model.trained ? 'Faol' : 'Tayyor emas'}</span>
            </p>
          </div>
        </div>
      )}

      <div className="grid gap-5 sm:gap-6 lg:grid-cols-12">
        {/* Chap panel: Lug'at ro'yxati + Yangi qo'shish */}
        <div className="min-w-0 space-y-5 sm:space-y-6 lg:col-span-5">
          {/* Yangi so'z qo'shish formasi */}
          <form onSubmit={handleCreateSign} className="card p-4 sm:p-6">
            <h2 className="font-display text-lg font-bold">Yangi imo-ishora qo‘shish</h2>
            <div className="mt-4 grid gap-3 sm:grid-cols-3">
              <div className="sm:col-span-2">
                <label htmlFor="yangi-soz" className="label">O‘zbekcha so‘z yoki ibora</label>
                <input
                  id="yangi-soz"
                  value={word}
                  onChange={(e) => setWord(e.target.value)}
                  placeholder="Masalan: Assalomu alaykum"
                  className="input"
                  required
                />
              </div>
              <div>
                <label htmlFor="toifa" className="label">Toifa</label>
                <select id="toifa" value={category} onChange={(e) => setCategory(e.target.value)} className="input">
                  {Object.entries(CATEGORY_LABELS).map(([k, v]) => (
                    <option key={k} value={k}>{v}</option>
                  ))}
                </select>
              </div>
            </div>

            <div className="mt-3 grid gap-3 sm:grid-cols-2">
              <div>
                <label htmlFor="manba" className="label">Manba / ko‘rsatuvchi (ixtiyoriy)</label>
                <input
                  id="manba"
                  value={source}
                  onChange={(e) => setSource(e.target.value)}
                  placeholder="O‘zbekiston karlar jamiyati lug‘ati"
                  className="input text-sm"
                />
              </div>
              <div>
                <label htmlFor="izoh" className="label">Harakat tavsifi (ixtiyoriy)</label>
                <input
                  id="izoh"
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="O‘ng qo‘l ko‘krakka qo‘yiladi…"
                  className="input text-sm"
                />
              </div>
            </div>

            <div className="mt-4 flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between">
              <label className="inline-flex cursor-pointer items-center gap-2 text-sm font-medium text-ink-soft">
                <input
                  type="checkbox"
                  checked={verified}
                  onChange={(e) => setVerified(e.target.checked)}
                  className="h-4 w-4 rounded accent-accent-600"
                />
                Mutaxassis tasdiqlagan
              </label>
              <button type="submit" className="btn-primary btn-sm w-full sm:w-auto">
                <Plus className="h-4 w-4" /> Lug‘atga qo‘shish
              </button>
            </div>
          </form>

          {/* Tavsiya etilgan boshlang'ich o'zbek so'zlari (ixcham ochilib-yopiladigan) */}
          <div className="card p-4 sm:px-5 sm:py-4">
            <button
              type="button"
              onClick={() => setShowStarters((v) => !v)}
              aria-expanded={showStarters}
              className="flex w-full items-center justify-between gap-2 text-left"
            >
              <div>
                <p className="text-sm font-bold text-ink">Tezkor so‘zlar ({starters.length})</p>
                <p className="mt-0.5 text-xs text-ink-muted">Ko‘p ishlatiladigan so‘zlarni bir bosishda tanlash</p>
              </div>
              {showStarters ? (
                <ChevronUp className="h-4 w-4 shrink-0 text-ink-muted" />
              ) : (
                <ChevronDown className="h-4 w-4 shrink-0 text-ink-muted" />
              )}
            </button>
            {showStarters && (
              <div className="mt-3 flex max-h-40 flex-wrap gap-1.5 overflow-y-auto border-t border-white/60 pt-3">
                {starters.map((st) => (
                  <button
                    key={st.word}
                    type="button"
                    onClick={() => handleQuickStarter(st)}
                    className={`rounded-full border px-3 py-1.5 text-xs font-semibold transition ${
                      st.sample_count > 0
                        ? 'border-accent-300/80 bg-accent-50/75 text-accent-900 backdrop-blur-sm'
                        : 'glass-tile text-ink-soft hover:text-brand-700'
                    }`}
                  >
                    {st.word} {st.sample_count > 0 ? `(${st.sample_count})` : '+'}
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Mavjud lug'at */}
          <div className="card p-4 sm:p-5">
            <div className="flex flex-col gap-2 sm:flex-row">
              <div className="relative flex-1">
                <Search className="pointer-events-none absolute left-3.5 top-3 h-4 w-4 text-slate-400" />
                <input
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Lug‘atdan qidirish…"
                  className="input py-2.5 pl-10 text-sm"
                  aria-label="Lug‘atdan qidirish"
                />
              </div>
              <select
                value={catFilter}
                onChange={(e) => setCatFilter(e.target.value)}
                className="input w-full py-2.5 text-sm font-medium sm:w-auto"
                aria-label="Toifa bo‘yicha saralash"
              >
                <option value="">Barcha toifalar</option>
                {Object.entries(CATEGORY_LABELS).map(([k, v]) => (
                  <option key={k} value={k}>{v}</option>
                ))}
              </select>
            </div>

            <div className="mt-4 max-h-[340px] space-y-2 overflow-y-auto pr-1 sm:max-h-[360px]">
              {signs.length === 0 && (
                <p className="py-6 text-center text-sm text-ink-muted">Lug‘at hozircha bo‘sh.</p>
              )}
              {signs.map((s) => (
                <div
                  key={s.id}
                  onClick={() => selectSign(s, { scrollToStudio: true })}
                  role="button"
                  tabIndex={0}
                  onKeyDown={(e) => e.key === 'Enter' && selectSign(s, { scrollToStudio: true })}
                  className={`flex cursor-pointer items-center justify-between gap-2 rounded-2xl border p-3 transition sm:p-3.5 ${
                    selected?.id === s.id
                      ? 'glass-nav-active ring-1 ring-brand-300/70'
                      : 'glass-tile'
                  }`}
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
                      <span className="break-words font-bold text-ink">{s.word}</span>
                      {!!s.verified && (
                        <ShieldCheck className="h-4 w-4 shrink-0 text-accent-600" title="Mutaxassis tasdiqlagan" />
                      )}
                      <span className="badge bg-white/70 text-ink-muted">{CATEGORY_LABELS[s.category] || s.category}</span>
                    </div>
                    <p className="mt-0.5 text-xs text-ink-muted">
                      Namunalar: <strong className={s.sample_count >= 5 ? 'text-accent-700' : 'text-amber-600'}>{s.sample_count} ta</strong>
                      {s.sample_count < 5 && ' (kamida 5 ta tavsiya etiladi)'}
                    </p>
                  </div>
                  <div className="flex shrink-0 items-center gap-1">
                    {s.sample_count > 0 && (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation()
                          selectSign(s, { scrollToStudio: true })
                          handlePreviewSign(s.id)
                        }}
                        className="btn-ghost btn-sm px-2.5"
                        title="3D avatarda ko‘rish"
                      >
                        <Eye className="h-4 w-4" />
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation()
                        handleDeleteSign(s)
                      }}
                      className="btn-ghost btn-sm px-2.5 text-red-600"
                      aria-label={`${s.word} so‘zini o‘chirish`}
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* O'ng panel: Namuna yozib olish va 3D ko'rish */}
        <div ref={studioRef} className="min-w-0 scroll-mt-20 space-y-5 lg:col-span-7">
          <div className="card p-4 sm:p-6">
            {selected ? (
              <>
                <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between">
                  <div className="min-w-0">
                    <span className="text-xs font-semibold uppercase tracking-wider text-brand-600">Tanlangan imo-ishora</span>
                    <h2 className="break-words font-display text-xl font-extrabold text-ink sm:text-2xl">«{selected.word}»</h2>
                    {selected.description && <p className="text-sm text-ink-soft">{selected.description}</p>}
                  </div>
                  <LiquidTrack activeKey={tab} className="glass-segment grid w-full grid-cols-2 rounded-full p-1 sm:flex sm:w-auto">
                    <button
                      type="button"
                      data-liquid-active={tab === 'record' ? 'true' : undefined}
                      onClick={() => setTab('record')}
                      className={`select-none rounded-full px-3 py-2 text-center text-xs font-bold transition-colors sm:px-4 sm:text-sm ${
                        tab === 'record' ? 'text-brand-700' : 'text-ink-soft hover:text-ink'
                      }`}
                    >
                      Kamera orqali yozish
                    </button>
                    <button
                      type="button"
                      data-liquid-active={tab === 'preview' ? 'true' : undefined}
                      onClick={() => handlePreviewSign(selected.id)}
                      disabled={!samples.length}
                      className={`select-none rounded-full px-3 py-2 text-center text-xs font-bold transition-colors disabled:opacity-40 sm:px-4 sm:text-sm ${
                        tab === 'preview' ? 'text-brand-700' : 'text-ink-soft hover:text-ink'
                      }`}
                    >
                      3D avatarda ko‘rish
                    </button>
                  </LiquidTrack>
                </div>

                {tab === 'record' ? (
                  <>
                    <CameraStage
                      onFrame={handleFrame}
                      onActiveChange={setCamReady}
                      autoLabel="Yozish uchun kamerani yoqish"
                      overlay={
                        <>
                          {recPhase === 'countdown' && (
                            <div className="absolute inset-0 flex items-center justify-center bg-slate-900/55">
                              <span className="font-display text-7xl font-extrabold text-white">{countdown}</span>
                            </div>
                          )}
                          {recPhase === 'recording' && (
                            <div className="absolute right-3 top-3 rounded-2xl bg-red-600 px-3.5 py-1.5 text-xs font-bold text-white animate-pulse-ring sm:px-4 sm:py-2 sm:text-sm">
                              ● YOZILMOQDA · {recCount} kadr
                            </div>
                          )}
                        </>
                      }
                    />

                    <div className="mt-4 flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center">
                      {recPhase === 'recording' ? (
                        <button type="button" onClick={finishRecording} className="btn-danger btn-lg w-full sm:w-auto">
                          <Square className="h-5 w-5 shrink-0" /> Yozishni tugatish va saqlash
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={startRecording}
                          disabled={!camReady || recPhase !== 'idle'}
                          className="btn-accent btn-lg w-full sm:w-auto"
                        >
                          {recPhase === 'saving' ? (
                            <Loader2 className="h-5 w-5 shrink-0 animate-spin" />
                          ) : (
                            <CircleDot className="h-5 w-5 shrink-0" />
                          )}
                          <span>«{selected.word}» namunasini yozib olish (3 s)</span>
                        </button>
                      )}
                      <input
                        value={signer}
                        onChange={(e) => setSigner(e.target.value)}
                        placeholder="Ko‘rsatuvchi ismi (ixtiyoriy)"
                        className="input w-full py-2.5 text-sm sm:max-w-[220px]"
                      />
                    </div>
                  </>
                ) : (
                  <AvatarCanvas player={player} overlayText={selected.word} />
                )}

                {/* Yozilgan namunalar ro'yxati */}
                <div className="mt-6 border-t border-white/65 pt-4">
                  <h3 className="text-sm font-bold text-ink">
                    Yozilgan namunalar ({samples.length} ta)
                  </h3>
                  {samples.length === 0 ? (
                    <p className="mt-2 text-sm text-ink-muted">
                      Hozircha namuna yo‘q. Kamerani yoqib, «Namunasini yozib olish» tugmasini bosing.
                    </p>
                  ) : (
                    <div className="mt-3 flex flex-wrap gap-2">
                      {samples.map((m, idx) => (
                        <span key={m.id} className="glass-tile chip text-xs">
                          <CheckCircle2 className="h-3.5 w-3.5 text-accent-600" />
                          #{idx + 1} · {m.frame_count} kadr ({Math.round(m.fps)} FPS)
                          <button
                            type="button"
                            onClick={() => handleDeleteSample(m.id)}
                            className="ml-1 text-red-500 hover:text-red-700"
                            title="Namunani o‘chirish"
                          >
                            ×
                          </button>
                        </span>
                      ))}
                    </div>
                  )}
                </div>
              </>
            ) : (
              <div className="py-10 text-center text-ink-muted sm:py-16">
                <p className="font-display text-lg font-bold text-ink sm:text-xl">
                  Ro‘yxatdan so‘z tanlang yoki yangi so‘z qo‘shing
                </p>
                <p className="mx-auto mt-2 max-w-md text-sm">
                  Har bir imo-ishorani turli tezlik va biroz farqli burchaklardan 5–10 marta yozib olsangiz, AI modeli uni
                  juda yuqori aniqlikda taniy boshlaydi.
                </p>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  )
}
