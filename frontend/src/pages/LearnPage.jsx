import {
  AlertCircle, ArrowLeft, ArrowRight, BookOpen, Camera, CheckCircle2, Clock, GraduationCap,
  Hand, Hash, Heart, HelpCircle, Home, Loader2, MessageCircle, MessagesSquare, Pause, Play,
  Repeat, RotateCcw, Search, ShieldCheck, Sparkles, Type, Volume2,
} from 'lucide-react'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { api } from '../api/client'
import { buildTimeline, prepareClip } from '../avatar/skeleton'
import { TimelinePlayer } from '../avatar/TimelinePlayer'
import AvatarCanvas from '../components/AvatarCanvas'
import { LEARNING_CATEGORIES, LEARNING_SPEEDS, normalizeSignKey } from '../data/learningCurriculum'
import { speak } from '../lib/speech'

const CATEGORY_ICONS = {
  alifbo: Type,
  salomlashish: Hand,
  raqamlar: Hash,
  kundalik: Home,
  tuygular: Heart,
  savol_javob: HelpCircle,
  suhbatlar: MessagesSquare,
}

const PROGRESS_STORAGE_KEY = 'uzsl_learning_completed_v1'

function loadCompletedSet() {
  try {
    const raw = localStorage.getItem(PROGRESS_STORAGE_KEY)
    const arr = raw ? JSON.parse(raw) : []
    return new Set(Array.isArray(arr) ? arr : [])
  } catch {
    return new Set()
  }
}

export default function LearnPage() {
  const [signs, setSigns] = useState([])
  const [signsLoading, setSignsLoading] = useState(true)
  const [activeCatId, setActiveCatId] = useState('alifbo')
  const [lessonIndex, setLessonIndex] = useState(0)
  const [search, setSearch] = useState('')
  const [loop, setLoop] = useState(true)
  const [clipLoading, setClipLoading] = useState(false)
  const [clipError, setClipError] = useState('')
  const [stepLabels, setStepLabels] = useState([])
  const [completed, setCompleted] = useState(loadCompletedSet)

  const player = useMemo(() => new TimelinePlayer(), [])
  const [pState, setPState] = useState(() => player.state())
  const clipCache = useRef(new Map())
  const stageRef = useRef(null)

  useEffect(() => player.subscribe(setPState), [player])

  useEffect(() => {
    player.loop = loop
  }, [loop, player])

  useEffect(() => {
    let alive = true
    api
      .listSigns()
      .then((list) => {
        if (alive) setSigns(list)
      })
      .catch(() => {})
      .finally(() => {
        if (alive) setSignsLoading(false)
      })
    return () => {
      alive = false
    }
  }, [])

  // Bazadagi barcha mavjud (kamida 1 ta yozuv namunasiga ega) haqiqiy o'zbek ishoralari xaritasi
  const signsByKey = useMemo(() => {
    const map = new Map()
    for (const s of signs) {
      if ((s.sample_count ?? 0) > 0) {
        map.set(normalizeSignKey(s.normalized || s.word), s)
      }
    }
    return map
  }, [signs])

  // Har bir kategoriya uchun haqiqiy bazaga bog'langan darslar ro'yxati
  const enrichedCategories = useMemo(() => {
    return LEARNING_CATEGORIES.map((cat) => {
      const lessons = cat.lessons.map((lesson) => {
        const keys = lesson.sequence || [lesson.signKey]
        const matchedSigns = keys.map((k) => signsByKey.get(normalizeSignKey(k)) || null)
        const ready = matchedSigns.every(Boolean)
        return {
          ...lesson,
          keys,
          matchedSigns,
          primarySign: matchedSigns[0] || null,
          ready,
          viewMode: lesson.view || cat.defaultView || 'front',
        }
      })
      const readyCount = lessons.filter((l) => l.ready).length
      const doneCount = lessons.filter((l) => l.ready && completed.has(l.id)).length
      return { ...cat, lessons, readyCount, doneCount }
    })
  }, [signsByKey, completed])

  const activeCategory = useMemo(
    () => enrichedCategories.find((c) => c.id === activeCatId) || enrichedCategories[0],
    [enrichedCategories, activeCatId],
  )

  const totalReady = useMemo(
    () => enrichedCategories.reduce((acc, c) => acc + c.readyCount, 0),
    [enrichedCategories],
  )
  const totalDone = useMemo(
    () => enrichedCategories.reduce((acc, c) => acc + c.doneCount, 0),
    [enrichedCategories],
  )

  const activeLesson = activeCategory.lessons[lessonIndex] || activeCategory.lessons[0]

  const filteredLessons = useMemo(() => {
    const q = normalizeSignKey(search)
    if (!q) return activeCategory.lessons.map((l, idx) => ({ ...l, origIdx: idx }))
    return activeCategory.lessons
      .map((l, idx) => ({ ...l, origIdx: idx }))
      .filter((l) => normalizeSignKey(l.title).includes(q) || normalizeSignKey(l.group || '').includes(q))
  }, [activeCategory, search])

  const fetchPreparedClip = useCallback(async (signId) => {
    if (clipCache.current.has(signId)) return clipCache.current.get(signId)
    const raw = await api.signAnimation(signId)
    const prepared = prepareClip(raw.frames, raw.fps, raw.word)
    const entry = { ...prepared, word: raw.word, verified: raw.verified }
    clipCache.current.set(signId, entry)
    return entry
  }, [])

  // Tanlangan darsning haqiqiy 3D animatsiyasini yuklash va ijro etish
  useEffect(() => {
    let cancelled = false
    setClipError('')

    if (!activeLesson || !activeLesson.ready) {
      player.unload()
      setStepLabels([])
      setClipLoading(false)
      return undefined
    }

    setClipLoading(true)
    ;(async () => {
      try {
        const clips = []
        const labels = []
        const isDactyl = activeCategory.id === 'alifbo'
        for (const s of activeLesson.matchedSigns) {
          const clip = await fetchPreparedClip(s.id)
          if (cancelled) return
          if (clip.frames.length) {
            clips.push({
              word: s.word,
              frames: clip.frames,
              kind: isDactyl ? 'letter' : 'sign',
            })
            labels.push(s.word)
          }
        }
        if (cancelled) return
        setStepLabels(labels)
        if (clips.length > 0) {
          player.load(buildTimeline(clips), true)
        } else {
          player.unload()
        }
      } catch (err) {
        if (!cancelled) {
          setClipError(err.message || 'Animatsiyani yuklab bo‘lmadi.')
          player.unload()
        }
      } finally {
        if (!cancelled) setClipLoading(false)
      }
    })()

    return () => {
      cancelled = true
    }
  }, [activeLesson?.id, activeLesson?.ready, activeCategory.id, fetchPreparedClip, player])

  const handleSelectCategory = (catId) => {
    setActiveCatId(catId)
    setLessonIndex(0)
    setSearch('')
  }

  const handleSelectLesson = (idx, { scroll = false } = {}) => {
    setLessonIndex(idx)
    if (scroll && window.innerWidth < 1024) {
      requestAnimationFrame(() => {
        stageRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })
      })
    }
  }

  const goPrev = () => setLessonIndex((i) => Math.max(0, i - 1))
  const goNext = () => setLessonIndex((i) => Math.min(activeCategory.lessons.length - 1, i + 1))

  // Klaviatura bilan oldingi / keyingi darsga o'tish
  useEffect(() => {
    const onKey = (e) => {
      if (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA') return
      if (e.key === 'ArrowLeft') setLessonIndex((i) => Math.max(0, i - 1))
      else if (e.key === 'ArrowRight') {
        setLessonIndex((i) => Math.min(activeCategory.lessons.length - 1, i + 1))
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [activeCategory.lessons.length])

  const toggleCompleted = (lessonId) => {
    setCompleted((prev) => {
      const next = new Set(prev)
      if (next.has(lessonId)) next.delete(lessonId)
      else next.add(lessonId)
      try {
        localStorage.setItem(PROGRESS_STORAGE_KEY, JSON.stringify(Array.from(next)))
      } catch {
        /* localStorage cheklangan bo'lishi mumkin */
      }
      return next
    })
  }

  const isDone = activeLesson ? completed.has(activeLesson.id) : false
  const activeOverlayWord =
    pState.segment >= 0 && stepLabels[pState.segment]
      ? stepLabels[pState.segment]
      : activeLesson?.ready
        ? activeLesson.primarySign?.word || activeLesson.title
        : ''

  const speakText = activeLesson?.sequence
    ? activeLesson.dialogue?.[0]?.text || activeLesson.title
    : activeLesson?.primarySign?.word || activeLesson?.title || ''

  const executionDescription =
    activeLesson?.note ||
    activeLesson?.primarySign?.description ||
    '3D avatar qo‘l va barmoqlarining harakatini diqqat bilan kuzating va sekinlashtirib qayta mashq qiling.'

  const uniqueSources = useMemo(() => {
    if (!activeLesson?.matchedSigns?.length) return []
    return Array.from(
      new Set(activeLesson.matchedSigns.map((s) => s?.source).filter(Boolean)),
    )
  }, [activeLesson])

  const progressPct = totalReady > 0 ? Math.round((totalDone / totalReady) * 100) : 0
  const isCompactGrid = activeCategory.id === 'alifbo' || activeCategory.id === 'raqamlar'

  return (
    <div className="container-page py-5 sm:py-8 lg:py-10">
      {/* Yuqori sarlavha va umumiy o'zlashtirish ko'rsatkichi */}
      <div className="mb-5 flex flex-col gap-4 sm:mb-6 lg:flex-row lg:items-end lg:justify-between">
        <div>
          <span className="badge bg-brand-50 text-brand-700">
            <GraduationCap className="h-3.5 w-3.5" aria-hidden="true" />
            Bosqichma-bosqich o‘quv kursi · Haqiqiy O‘zbek imo-ishora tili
          </span>
          <h1 className="mt-2 section-title">Imo-ishoralarni o‘rganish</h1>
          <p className="mt-1 max-w-2xl text-sm text-ink-soft sm:text-base">
            O‘zbek imo-ishora tilini noldan o‘rganing: 3D tarjimon yordamida har bir harf, so‘z va suhbatni
            sekinlashtirib hamda yaqinlashtirib mashq qiling.
          </p>
        </div>

        <div className="card flex items-center justify-between gap-4 px-4 py-3 sm:min-w-[260px]">
          <div className="min-w-0 flex-1">
            <div className="flex items-center justify-between gap-2 text-xs font-semibold text-ink-soft">
              <span>O‘zlashtirish jarayoni</span>
              <span className="font-bold text-brand-700">
                {totalDone} / {totalReady} ({progressPct}%)
              </span>
            </div>
            <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-slate-100">
              <div
                className="h-full rounded-full bg-gradient-to-r from-brand-600 to-accent-500 transition-all duration-300"
                style={{ width: `${progressPct}%` }}
              />
            </div>
          </div>
          <Sparkles className="h-5 w-5 shrink-0 text-accent-600" aria-hidden="true" />
        </div>
      </div>

      {/* 7 ta o'rganish kategoriyasi */}
      <div
        className="mb-5 flex gap-2 overflow-x-auto pb-1.5 sm:mb-6 sm:grid sm:grid-cols-4 sm:gap-2.5 sm:overflow-visible sm:pb-0 lg:grid-cols-7"
        role="tablist"
        aria-label="O‘rganish kategoriyalari"
      >
        {enrichedCategories.map((cat) => {
          const Icon = CATEGORY_ICONS[cat.id] || BookOpen
          const isActive = cat.id === activeCategory.id
          return (
            <button
              key={cat.id}
              type="button"
              role="tab"
              aria-selected={isActive}
              onClick={() => handleSelectCategory(cat.id)}
              className={`flex min-w-[132px] shrink-0 flex-col items-start gap-1.5 rounded-2xl border p-3 text-left transition sm:min-w-0 ${
                isActive
                  ? 'border-brand-500 bg-brand-50/90 text-brand-900 shadow-sm ring-2 ring-brand-200/70'
                  : 'border-slate-200 bg-white text-ink-soft hover:border-brand-300 hover:bg-slate-50'
              }`}
            >
              <div className="flex w-full items-center justify-between gap-1">
                <span
                  className={`flex h-8 w-8 items-center justify-center rounded-xl ${
                    isActive ? 'bg-brand-600 text-white' : 'bg-slate-100 text-brand-600'
                  }`}
                >
                  <Icon className="h-4 w-4" aria-hidden="true" />
                </span>
                <span className="text-[11px] font-bold text-ink-muted">
                  {cat.doneCount > 0 ? `${cat.doneCount}/${cat.readyCount}` : `${cat.readyCount} ta`}
                </span>
              </div>
              <span className="font-display text-xs font-extrabold leading-tight text-ink sm:text-[13px]">
                {cat.title}
              </span>
            </button>
          )
        })}
      </div>

      {/* Asosiy 2 ustunli dars studiyasi */}
      <div className="grid gap-5 sm:gap-6 lg:grid-cols-12">
        {/* Chap / Asosiy ustun: Faol dars va 3D Avatar */}
        <div ref={stageRef} className="min-w-0 scroll-mt-20 lg:col-span-7">
          <section className="card overflow-hidden p-4 sm:p-6" aria-labelledby="faol-dars-sarlavha">
            {/* Dars sarlavhasi va harakat tugmalari */}
            <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="badge bg-brand-50 text-brand-700">{activeCategory.title}</span>
                  <span className="badge bg-slate-100 text-ink-soft">
                    Dars {lessonIndex + 1} / {activeCategory.lessons.length}
                  </span>
                  {activeLesson?.ready ? (
                    <span className="badge bg-accent-50 text-accent-700">
                      <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
                      Haqiqiy UzSL
                    </span>
                  ) : (
                    <span className="badge bg-amber-50 text-amber-800">
                      <Clock className="h-3.5 w-3.5" aria-hidden="true" />
                      Yozuv kutilmoqda
                    </span>
                  )}
                </div>

                <h2
                  id="faol-dars-sarlavha"
                  className="mt-2 break-words font-display text-2xl font-extrabold text-ink sm:text-3xl"
                >
                  {activeLesson?.title}
                </h2>
              </div>

              <div className="flex shrink-0 flex-wrap items-center gap-2">
                {speakText && (
                  <button
                    type="button"
                    onClick={() => speak(speakText)}
                    className="btn-secondary btn-sm"
                    title="O‘zbek tilida talaffuzini eshitish"
                  >
                    <Volume2 className="h-4 w-4 text-brand-600" aria-hidden="true" />
                    Ovoz
                  </button>
                )}
                {activeLesson?.ready && (
                  <button
                    type="button"
                    onClick={() => toggleCompleted(activeLesson.id)}
                    className={`btn-sm ${
                      isDone
                        ? 'border border-accent-600 bg-accent-600 text-white hover:bg-accent-700'
                        : 'btn-secondary'
                    }`}
                  >
                    <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                    {isDone ? 'O‘rganildi' : 'O‘rgandim'}
                  </button>
                )}
              </div>
            </div>

            {/* 3D Avatar yoki Hali yozilmagan halol xabarnoma */}
            {signsLoading ? (
              <div className="flex aspect-[4/3] w-full flex-col items-center justify-center gap-3 rounded-2xl bg-slate-900 text-slate-200 sm:rounded-3xl">
                <Loader2 className="h-8 w-8 animate-spin text-sky-400" aria-hidden="true" />
                <span className="text-sm font-medium">Darslar bazasi yuklanmoqda…</span>
              </div>
            ) : activeLesson?.ready ? (
              <>
                <div className="relative">
                  <AvatarCanvas
                    player={player}
                    overlayText={activeOverlayWord}
                    defaultView={activeLesson.viewMode}
                  />
                  {clipLoading && (
                    <div className="pointer-events-none absolute inset-0 flex items-center justify-center rounded-2xl bg-slate-950/45 sm:rounded-3xl">
                      <Loader2 className="h-7 w-7 animate-spin text-sky-300" aria-hidden="true" />
                    </div>
                  )}
                </div>

                {clipError && (
                  <p role="alert" className="mt-3 rounded-2xl bg-red-50 p-3 text-sm font-medium text-red-700">
                    {clipError}
                  </p>
                )}

                {/* Dialog / ketma-ketlik so'z chiplari (har bir so'zga bosib o'tish) */}
                {activeLesson.sequence && activeLesson.matchedSigns.length > 1 && (
                  <div className="mt-3.5 flex flex-wrap items-center gap-1.5">
                    <span className="text-xs font-semibold text-ink-muted">Harakat ketma-ketligi:</span>
                    {activeLesson.matchedSigns.map((s, idx) => {
                      const isCur = pState.segment === idx
                      return (
                        <button
                          key={`${s.id}-${idx}`}
                          type="button"
                          onClick={() => player.seekSegment(idx)}
                          className={`chip cursor-pointer text-xs ${
                            isCur
                              ? 'border-brand-600 bg-brand-600 text-white shadow-sm'
                              : 'border-accent-200 bg-accent-50/70 text-accent-900 hover:border-accent-400'
                          }`}
                        >
                          {idx + 1}. {s.word}
                        </button>
                      )
                    })}
                  </div>
                )}

                {/* Ijro, Replay, Loop va Sekinlashtirish boshqaruvi */}
                <div className="mt-4 space-y-3 rounded-2xl border border-slate-200/80 bg-slate-50/70 p-3 sm:p-4">
                  <div className="flex items-center gap-3">
                    <input
                      type="range"
                      min={0}
                      max={1}
                      step={0.002}
                      value={pState.progress}
                      disabled={!pState.loaded}
                      onChange={(e) => player.seek(parseFloat(e.target.value))}
                      aria-label="Dars animatsiyasi vaqt chizig‘i"
                      className="range"
                    />
                    <span className="w-14 shrink-0 text-right text-xs font-semibold tabular-nums text-ink-muted">
                      {pState.durationSec ? `${pState.durationSec.toFixed(1)} s` : '0.0 s'}
                    </span>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2.5">
                    <div className="grid w-full grid-cols-3 gap-2 sm:flex sm:w-auto sm:items-center">
                      {pState.playing ? (
                        <button type="button" onClick={() => player.pause()} className="btn-primary btn-sm px-2.5 sm:px-3.5">
                          <Pause className="h-4 w-4 shrink-0" aria-hidden="true" />
                          <span className="sm:hidden">Pauza</span>
                          <span className="hidden sm:inline">To‘xtatish</span>
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => player.play()}
                          disabled={!pState.loaded}
                          className="btn-primary btn-sm px-2.5 sm:px-3.5"
                        >
                          <Play className="h-4 w-4 shrink-0" aria-hidden="true" />
                          <span>Ko‘rish</span>
                        </button>
                      )}

                      <button
                        type="button"
                        onClick={() => player.restart()}
                        disabled={!pState.loaded}
                        className="btn-secondary btn-sm px-2.5 sm:px-3.5"
                      >
                        <RotateCcw className="h-4 w-4 shrink-0" aria-hidden="true" />
                        <span>Qayta</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => setLoop((v) => !v)}
                        aria-pressed={loop}
                        className={`btn btn-sm px-2.5 sm:px-3.5 ${
                          loop
                            ? 'border border-brand-600 bg-brand-50 text-brand-700 hover:bg-brand-100'
                            : 'border border-slate-200 bg-white text-ink hover:bg-slate-50'
                        }`}
                        title="To‘xtovsiz takrorlab ko‘rish"
                      >
                        <Repeat className="h-4 w-4 shrink-0" aria-hidden="true" />
                        <span>Takror</span>
                      </button>
                    </div>

                    {/* Sekinlashtirish (0.25× – 1.25×) */}
                    <div className="flex w-full flex-col gap-1 sm:w-auto sm:flex-row sm:items-center sm:gap-2">
                      <span className="text-[11px] font-bold uppercase tracking-wide text-ink-muted">
                        Tezlik:
                      </span>
                      <div
                        className="grid grid-cols-5 gap-1 rounded-xl border border-slate-200 bg-white p-1 sm:flex"
                        role="group"
                        aria-label="Harakat tezligini sekinlashtirish"
                      >
                        {LEARNING_SPEEDS.map((sp) => (
                          <button
                            key={sp.value}
                            type="button"
                            title={sp.hint}
                            onClick={() => player.setSpeed(sp.value)}
                            className={`rounded-lg px-2 py-1.5 text-center text-xs font-bold transition ${
                              pState.speed === sp.value
                                ? 'bg-brand-600 text-white shadow-sm'
                                : 'text-ink-soft hover:bg-slate-100'
                            }`}
                          >
                            {sp.label}
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>
                </div>
              </>
            ) : (
              <div className="rounded-2xl border border-amber-200 bg-amber-50/70 p-6 text-center sm:p-8">
                <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-amber-100 text-amber-700">
                  <AlertCircle className="h-7 w-7" aria-hidden="true" />
                </div>
                <h3 className="mt-3 font-display text-lg font-bold text-amber-950">
                  «{activeLesson?.title}» uchun haqiqiy video/3D yozuv hali kiritilmagan
                </h3>
                <p className="mx-auto mt-2 max-w-md text-sm leading-relaxed text-amber-900">
                  Platformamiz noto‘g‘ri ta’lim bermaslik uchun xorijiy (ASL) yoki sun’iy soxta harakatlarni
                  ko‘rsatmaydi. Surdopedagog yoki foydalanuvchi kamera orqali haqiqiy o‘zbek imo-ishorasini lug‘atga
                  yozib qo‘shishi bilan bu dars avtomatik 3D avatarda ishlaydi.
                </p>
                <div className="mt-5 flex flex-wrap justify-center gap-2.5">
                  <Link
                    to="/lugat"
                    state={{ prefillWord: activeLesson?.signKey || activeLesson?.title }}
                    className="btn-primary btn-sm"
                  >
                    <Camera className="h-4 w-4" aria-hidden="true" />
                    Lug‘atda kamera orqali yozib qo‘shish
                  </Link>
                </div>
              </div>
            )}

            {/* Qanday bajariladi (qisqa tushuntirish va misollar) */}
            <div className="mt-4 rounded-2xl border border-brand-100 bg-brand-50/50 p-4">
              <h3 className="flex items-center gap-2 text-sm font-bold text-brand-900">
                <MessageCircle className="h-4 w-4 text-brand-600" aria-hidden="true" />
                Qanday bajariladi?
              </h3>
              <p className="mt-1.5 text-sm leading-relaxed text-ink-soft">{executionDescription}</p>

              {activeLesson?.example && (
                <p className="mt-2.5 text-xs font-semibold text-brand-800">
                  Misol: <span className="font-medium text-ink-soft">{activeLesson.example}</span>
                </p>
              )}

              {activeLesson?.dialogue && (
                <div className="mt-3 space-y-2 border-t border-brand-100 pt-3">
                  {activeLesson.dialogue.map((line, i) => (
                    <div key={i} className="rounded-xl bg-white/90 px-3 py-2 text-sm">
                      <span className="text-xs font-bold uppercase tracking-wide text-brand-600">
                        {line.speaker}:
                      </span>{' '}
                      <span className="font-semibold text-ink">{line.text}</span>
                      <span className="mt-0.5 block text-[11px] font-semibold tracking-wide text-ink-muted">
                        Ishoralar: {line.gloss}
                      </span>
                    </div>
                  ))}
                </div>
              )}

              {uniqueSources.length > 0 && (
                <p className="mt-2.5 border-t border-brand-100/80 pt-2 text-[11px] text-ink-muted">
                  <strong>Ishonchli manba:</strong> {uniqueSources.join(' · ')}
                </p>
              )}
            </div>

            {/* Oldingi va Keyingi dars tugmalari */}
            <div className="mt-5 grid grid-cols-2 gap-2.5 border-t border-slate-100 pt-4">
              <button
                type="button"
                onClick={goPrev}
                disabled={lessonIndex === 0}
                className="btn-secondary justify-center"
              >
                <ArrowLeft className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>Oldingi dars</span>
              </button>
              <button
                type="button"
                onClick={goNext}
                disabled={lessonIndex >= activeCategory.lessons.length - 1}
                className="btn-primary justify-center"
              >
                <span>Keyingi dars</span>
                <ArrowRight className="h-4 w-4 shrink-0" aria-hidden="true" />
              </button>
            </div>
          </section>
        </div>

        {/* O'ng ustun: Kategoriya darslari ro'yxati va amaliyot */}
        <div className="flex min-w-0 flex-col gap-5 lg:col-span-5">
          <aside className="card p-4 sm:p-5" aria-label="Kategoriya darslari ro‘yxati">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div>
                <h2 className="font-display text-lg font-extrabold text-ink">{activeCategory.title}</h2>
                <p className="mt-0.5 text-xs text-ink-muted">{activeCategory.subtitle}</p>
              </div>
              <span className="badge bg-accent-50 text-accent-700">
                {activeCategory.doneCount} / {activeCategory.readyCount} o‘rganildi
              </span>
            </div>

            <p className="mt-2.5 text-xs leading-relaxed text-ink-soft sm:text-sm">
              {activeCategory.description}
            </p>

            {/* Qidiruv (ko'p darsli kategoriyalar uchun) */}
            {activeCategory.lessons.length > 10 && (
              <div className="relative mt-3.5">
                <Search className="pointer-events-none absolute left-3.5 top-3 h-4 w-4 text-slate-400" />
                <input
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder={`${activeCategory.title} ichidan qidirish…`}
                  className="input py-2 pl-10 text-sm"
                  aria-label="Darslarni qidirish"
                />
              </div>
            )}

            {/* Darslar panjarasi (Alifbo/Raqamlar) yoki ro'yxat */}
            {isCompactGrid ? (
              <div
                className={`mt-4 grid max-h-[420px] gap-2 overflow-y-auto pr-1 ${
                  activeCategory.id === 'alifbo'
                    ? 'grid-cols-4 sm:grid-cols-6 lg:grid-cols-5'
                    : 'grid-cols-2 sm:grid-cols-3 lg:grid-cols-2'
                }`}
              >
                {filteredLessons.map((lesson) => {
                  const isSelected = lesson.origIdx === lessonIndex
                  const done = completed.has(lesson.id)
                  return (
                    <button
                      key={lesson.id}
                      type="button"
                      onClick={() => handleSelectLesson(lesson.origIdx, { scroll: true })}
                      className={`relative flex min-h-[48px] items-center justify-center rounded-xl border px-2 py-2 text-sm font-bold transition ${
                        isSelected
                          ? 'border-brand-600 bg-brand-600 text-white shadow-sm'
                          : lesson.ready
                            ? done
                              ? 'border-accent-300 bg-accent-50 text-accent-900 hover:border-accent-500'
                              : 'border-slate-200 bg-white text-ink hover:border-brand-300 hover:bg-brand-50/40'
                            : 'border-dashed border-amber-300 bg-amber-50/50 text-amber-800 hover:bg-amber-50'
                      }`}
                    >
                      <span className="truncate">{lesson.title}</span>
                      {done && !isSelected && (
                        <CheckCircle2
                          className="absolute right-1 top-1 h-3.5 w-3.5 text-accent-600"
                          aria-label="O‘rganilgan"
                        />
                      )}
                    </button>
                  )
                })}
              </div>
            ) : (
              <div className="mt-4 max-h-[440px] space-y-2 overflow-y-auto pr-1">
                {filteredLessons.length === 0 && (
                  <p className="py-6 text-center text-sm text-ink-muted">Mos dars topilmadi.</p>
                )}
                {filteredLessons.map((lesson) => {
                  const isSelected = lesson.origIdx === lessonIndex
                  const done = completed.has(lesson.id)
                  return (
                    <button
                      key={lesson.id}
                      type="button"
                      onClick={() => handleSelectLesson(lesson.origIdx, { scroll: true })}
                      className={`flex w-full items-center justify-between gap-2.5 rounded-2xl border p-3 text-left transition ${
                        isSelected
                          ? 'border-brand-500 bg-brand-50/80 shadow-sm'
                          : lesson.ready
                            ? 'border-slate-200 bg-white hover:border-brand-200 hover:bg-slate-50'
                            : 'border-dashed border-amber-300 bg-amber-50/40 hover:bg-amber-50'
                      }`}
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2">
                          <span className="text-xs font-bold tabular-nums text-ink-muted">
                            {String(lesson.origIdx + 1).padStart(2, '0')}
                          </span>
                          <span className="truncate text-sm font-bold text-ink">{lesson.title}</span>
                        </div>
                        {lesson.group && (
                          <span className="ml-6 block text-[11px] text-ink-muted">{lesson.group}</span>
                        )}
                      </div>
                      <div className="shrink-0">
                        {!lesson.ready ? (
                          <span className="rounded-lg bg-amber-100 px-2 py-0.5 text-[11px] font-bold text-amber-800">
                            Kutilmoqda
                          </span>
                        ) : done ? (
                          <CheckCircle2 className="h-5 w-5 text-accent-600" aria-label="O‘rganilgan" />
                        ) : (
                          <Play
                            className={`h-4 w-4 ${isSelected ? 'text-brand-600' : 'text-slate-400'}`}
                            aria-hidden="true"
                          />
                        )}
                      </div>
                    </button>
                  )
                })}
              </div>
            )}
          </aside>

          {/* O'rgangandan so'ng jonli amaliyot bloki */}
          <div className="card bg-gradient-to-br from-brand-950 via-brand-900 to-slate-900 p-5 text-white">
            <h3 className="font-display text-base font-bold sm:text-lg">
              O‘rganganingizni kamerada sinab ko‘ring!
            </h3>
            <p className="mt-1.5 text-xs leading-relaxed text-slate-200 sm:text-sm">
              3D avatardan harakatni o‘rganganingizdan so‘ng kamera bo‘limida o‘zingiz ko‘rsating — sun’iy intellekt
              to‘g‘ri bajarganingizni real vaqtda aniqlab beradi.
            </p>
            <div className="mt-4 flex flex-wrap gap-2">
              <Link to="/kamera" className="btn btn-sm bg-white text-brand-900 hover:bg-brand-50">
                <Camera className="h-4 w-4" aria-hidden="true" />
                Kamerada mashq qilish
              </Link>
              <Link
                to="/matn"
                className="btn btn-sm border border-white/25 bg-white/10 text-white hover:bg-white/20"
              >
                <BookOpen className="h-4 w-4" aria-hidden="true" />
                Gap tuzib sinash
              </Link>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
