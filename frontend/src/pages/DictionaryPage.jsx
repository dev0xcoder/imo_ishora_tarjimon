import {
  Brain, CheckCircle2, CircleDot, Download, Eye, Loader2, Plus, RefreshCw, Search, ShieldCheck, Square, Trash2, Upload,
} from 'lucide-react'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useLocation } from 'react-router-dom'
import { api } from '../api/client'
import { buildTimeline, prepareClip } from '../avatar/skeleton'
import { TimelinePlayer } from '../avatar/TimelinePlayer'
import AvatarCanvas from '../components/AvatarCanvas'
import CameraStage from '../components/CameraStage'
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

  const selectSign = async (sign) => {
    setSelected(sign)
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
    <div className="container-page py-8 sm:py-10">
      {/* Sarlavha va dataset amallari */}
      <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
        <div>
          <span className="badge bg-brand-50 text-brand-700">AI Dataset va Model Studiyasi</span>
          <h1 className="mt-2 section-title">O‘zbek imo-ishoralari lug‘ati va o‘qitish</h1>
          <p className="mt-1 max-w-2xl text-ink-soft">
            Yangi o‘zbek imo-ishoralarini qo‘shing, kamera orqali 5+ tadan namuna yozib oling va tizim aniqligini oshiring.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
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
            <ShieldCheck className="h-4 w-4 text-accent-600" /> Tayyor bazani tiklash (119 ta)
          </button>
          <button type="button" onClick={handleRetrain} className="btn-secondary btn-sm">
            <RefreshCw className="h-4 w-4 text-brand-600" /> Modelni qayta o‘qitish
          </button>
          <a href={api.exportUrl()} download="uzsl_dataset.json" className="btn-secondary btn-sm">
            <Download className="h-4 w-4" /> Dataset eksport (JSON)
          </a>
          <label className="btn-secondary btn-sm cursor-pointer">
            <Upload className="h-4 w-4" /> Dataset import
            <input type="file" accept="application/json" onChange={handleImport} className="hidden" />
          </label>
        </div>
      </div>

      {message && (
        <div
          role="status"
          className={`mb-6 rounded-2xl border p-4 text-sm font-semibold ${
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
        <div className="mb-6 grid gap-4 sm:grid-cols-4">
          <div className="card p-4">
            <p className="text-xs font-semibold text-ink-muted">O‘rgatilgan imo-ishoralar</p>
            <p className="mt-1 font-display text-2xl font-extrabold text-ink">{model.num_signs || 0}</p>
          </div>
          <div className="card p-4">
            <p className="text-xs font-semibold text-ink-muted">Jami yozuv namunalari</p>
            <p className="mt-1 font-display text-2xl font-extrabold text-ink">{model.num_samples || 0}</p>
          </div>
          <div className="card p-4">
            <p className="text-xs font-semibold text-ink-muted">Tekshiruv aniqligi (LOO)</p>
            <p className="mt-1 font-display text-2xl font-extrabold text-accent-700">
              {model.loo_accuracy != null ? `${Math.round(model.loo_accuracy * 100)}%` : '—'}
            </p>
          </div>
          <div className="card p-4">
            <p className="text-xs font-semibold text-ink-muted">Faol AI dvigateli</p>
            <p className="mt-1 flex items-center gap-1.5 font-display text-lg font-bold text-brand-700">
              <Brain className="h-5 w-5" /> {model.type === 'torch' ? 'PyTorch GRU' : 'Holistik kNN'}
            </p>
          </div>
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-12">
        {/* Chap panel: Lug'at ro'yxati + Yangi qo'shish */}
        <div className="space-y-6 lg:col-span-5">
          {/* Yangi so'z qo'shish formasi */}
          <form onSubmit={handleCreateSign} className="card p-6">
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

            <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
              <label className="inline-flex cursor-pointer items-center gap-2 text-sm font-medium text-ink-soft">
                <input
                  type="checkbox"
                  checked={verified}
                  onChange={(e) => setVerified(e.target.checked)}
                  className="h-4 w-4 rounded accent-accent-600"
                />
                Mutaxassis tasdiqlagan
              </label>
              <button type="submit" className="btn-primary btn-sm">
                <Plus className="h-4 w-4" /> Lug‘atga qo‘shish
              </button>
            </div>
          </form>

          {/* Tavsiya etilgan boshlang'ich o'zbek so'zlari */}
          <div className="card p-5">
            <p className="text-sm font-bold text-ink">Tezkor boshlash: ko‘p ishlatiladigan o‘zbek so‘zlari</p>
            <p className="mt-0.5 text-xs text-ink-muted">So‘zni bosing va kamera orqali uning haqiqiy o‘zbek imo-ishorasini yozib oling:</p>
            <div className="mt-3 flex max-h-36 flex-wrap gap-1.5 overflow-y-auto">
              {starters.map((st) => (
                <button
                  key={st.word}
                  type="button"
                  onClick={() => handleQuickStarter(st)}
                  className={`rounded-xl border px-2.5 py-1 text-xs font-semibold transition ${
                    st.sample_count > 0
                      ? 'border-accent-300 bg-accent-50 text-accent-800'
                      : 'border-slate-200 bg-slate-50 text-ink-soft hover:border-brand-300 hover:text-brand-700'
                  }`}
                >
                  {st.word} {st.sample_count > 0 ? `(${st.sample_count})` : '+'}
                </button>
              ))}
            </div>
          </div>

          {/* Mavjud lug'at */}
          <div className="card p-5">
            <div className="flex gap-2">
              <div className="relative flex-1">
                <Search className="pointer-events-none absolute left-3.5 top-3.5 h-4 w-4 text-slate-400" />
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
                className="rounded-2xl border border-slate-200 bg-white px-3 text-sm font-medium"
                aria-label="Toifa bo‘yicha saralash"
              >
                <option value="">Barcha toifalar</option>
                {Object.entries(CATEGORY_LABELS).map(([k, v]) => (
                  <option key={k} value={k}>{v}</option>
                ))}
              </select>
            </div>

            <div className="mt-4 max-h-[360px] space-y-2 overflow-y-auto pr-1">
              {signs.length === 0 && (
                <p className="py-6 text-center text-sm text-ink-muted">Lug‘at hozircha bo‘sh.</p>
              )}
              {signs.map((s) => (
                <div
                  key={s.id}
                  onClick={() => selectSign(s)}
                  role="button"
                  tabIndex={0}
                  onKeyDown={(e) => e.key === 'Enter' && selectSign(s)}
                  className={`flex cursor-pointer items-center justify-between rounded-2xl border p-3.5 transition ${
                    selected?.id === s.id
                      ? 'border-brand-500 bg-brand-50/70'
                      : 'border-slate-200 hover:border-brand-200 hover:bg-slate-50'
                  }`}
                >
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-bold text-ink">{s.word}</span>
                      {!!s.verified && (
                        <ShieldCheck className="h-4 w-4 text-accent-600" title="Mutaxassis tasdiqlagan" />
                      )}
                      <span className="badge bg-slate-100 text-ink-muted">{CATEGORY_LABELS[s.category] || s.category}</span>
                    </div>
                    <p className="mt-0.5 text-xs text-ink-muted">
                      Namunalar: <strong className={s.sample_count >= 5 ? 'text-accent-700' : 'text-amber-600'}>{s.sample_count} ta</strong>
                      {s.sample_count < 5 && ' (kamida 5 ta tavsiya etiladi)'}
                    </p>
                  </div>
                  <div className="flex items-center gap-1">
                    {s.sample_count > 0 && (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation()
                          selectSign(s)
                          handlePreviewSign(s.id)
                        }}
                        className="btn-ghost btn-sm"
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
                      className="btn-ghost btn-sm text-red-600"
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
        <div className="space-y-5 lg:col-span-7">
          <div className="card p-6">
            {selected ? (
              <>
                <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <span className="text-xs font-semibold uppercase tracking-wider text-brand-600">Tanlangan imo-ishora</span>
                    <h2 className="font-display text-2xl font-extrabold text-ink">«{selected.word}»</h2>
                    {selected.description && <p className="text-sm text-ink-soft">{selected.description}</p>}
                  </div>
                  <div className="flex rounded-2xl border border-slate-200 bg-slate-50 p-1">
                    <button
                      type="button"
                      onClick={() => setTab('record')}
                      className={`rounded-xl px-4 py-2 text-sm font-bold ${
                        tab === 'record' ? 'bg-brand-600 text-white' : 'text-ink-soft'
                      }`}
                    >
                      Kamera orqali yozish
                    </button>
                    <button
                      type="button"
                      onClick={() => handlePreviewSign(selected.id)}
                      disabled={!samples.length}
                      className={`rounded-xl px-4 py-2 text-sm font-bold disabled:opacity-40 ${
                        tab === 'preview' ? 'bg-brand-600 text-white' : 'text-ink-soft'
                      }`}
                    >
                      3D avatarda ko‘rish
                    </button>
                  </div>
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
                            <div className="absolute right-3 top-3 rounded-2xl bg-red-600 px-4 py-2 text-sm font-bold text-white animate-pulse-ring">
                              ● YOZILMOQDA · {recCount} kadr
                            </div>
                          )}
                        </>
                      }
                    />

                    <div className="mt-4 flex flex-wrap items-center gap-3">
                      {recPhase === 'recording' ? (
                        <button type="button" onClick={finishRecording} className="btn-danger btn-lg">
                          <Square className="h-5 w-5" /> Yozishni tugatish va saqlash
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={startRecording}
                          disabled={!camReady || recPhase !== 'idle'}
                          className="btn-accent btn-lg"
                        >
                          {recPhase === 'saving' ? (
                            <Loader2 className="h-5 w-5 animate-spin" />
                          ) : (
                            <CircleDot className="h-5 w-5" />
                          )}
                          «{selected.word}» namunasini yozib olish (3 s tayyorlanish)
                        </button>
                      )}
                      <input
                        value={signer}
                        onChange={(e) => setSigner(e.target.value)}
                        placeholder="Ko‘rsatuvchi ismi (ixtiyoriy)"
                        className="input max-w-[220px] py-2.5 text-sm"
                      />
                    </div>
                  </>
                ) : (
                  <AvatarCanvas player={player} overlayText={selected.word} />
                )}

                {/* Yozilgan namunalar ro'yxati */}
                <div className="mt-6 border-t border-slate-100 pt-4">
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
                        <span key={m.id} className="chip border-slate-200 bg-slate-50 text-xs">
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
              <div className="py-16 text-center text-ink-muted">
                <p className="font-display text-xl font-bold text-ink">Chap tomondan so‘z tanlang yoki yangi so‘z qo‘shing</p>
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
