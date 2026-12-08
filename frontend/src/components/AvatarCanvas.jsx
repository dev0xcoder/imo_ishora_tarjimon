import { Eye, Hand, Loader2, Rotate3d } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { AvatarScene } from '../avatar/AvatarScene'

const VIEW_MODES = [
  { id: 'front', label: 'Oldidan', shortLabel: 'Oldidan', Icon: Eye, title: 'To‘g‘ridan ko‘rinish' },
  { id: 'angle', label: '3/4 burchak', shortLabel: '3/4', Icon: Rotate3d, title: 'Yonbosh 3D burchak — ikki qo‘l chuqurligini ko‘rish uchun' },
  { id: 'hands', label: 'Qo‘llar yaqin', shortLabel: 'Yaqin', Icon: Hand, title: 'Qo‘l, kaft va barmoqlarni yaqinlashtirib ko‘rish' },
]

/**
 * Realistik 3D imo-ishora tarjimoni avatari komponenti (Three.js + GLB).
 * `player` (TimelinePlayer) berilsa vaqt chizig'ini ravon ijro etadi; sichqoncha bilan 360° aylantirish va zoom mavjud.
 */
export default function AvatarCanvas({ player, overlayText = '', defaultView = 'front', className = '' }) {
  const hostRef = useRef(null)
  const sceneRef = useRef(null)
  const [viewMode, setViewMode] = useState(defaultView)
  const [modelReady, setModelReady] = useState(false)
  const [loadError, setLoadError] = useState(false)

  useEffect(() => {
    const host = hostRef.current
    if (!host) return undefined
    setModelReady(false)
    setLoadError(false)

    let scene
    try {
      scene = new AvatarScene(host, {
        onReady: () => setModelReady(true),
        onError: () => setLoadError(true),
      })
      scene.setCameraPreset(defaultView)
      sceneRef.current = scene
    } catch (e) {
      console.error('WebGL xatosi:', e)
      setLoadError(true)
      return undefined
    }
    let raf = 0
    let last = performance.now()
    const start = last

    const loop = (now) => {
      const dt = Math.max(0, Math.min(0.1, (now - last) / 1000))
      last = now
      const frame = player?.tick(dt) || player?.rest
      scene.applyFrame(frame, Math.max(0, (now - start) / 1000), dt)
      scene.render()
      raf = requestAnimationFrame(loop)
    }
    raf = requestAnimationFrame(loop)

    return () => {
      cancelAnimationFrame(raf)
      sceneRef.current = null
      scene.dispose()
    }
  }, [player]) // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    setViewMode(defaultView)
    sceneRef.current?.setCameraPreset(defaultView)
  }, [defaultView])

  const handleSelectView = (mode) => {
    setViewMode(mode)
    sceneRef.current?.setCameraPreset(mode)
  }

  return (
    <div className={`relative aspect-[4/4.2] w-full overflow-hidden rounded-2xl bg-slate-950 sm:aspect-[4/3] sm:rounded-3xl ${className}`}>
      <div ref={hostRef} className="h-full w-full" role="img" aria-label="3D imo-ishora avatari oynasi" />

      {!modelReady && !loadError && (
        <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center gap-2 bg-slate-950/75 text-slate-200 backdrop-blur-sm">
          <Loader2 className="h-7 w-7 animate-spin text-sky-400" aria-hidden="true" />
          <span className="text-xs font-semibold tracking-wide">3D avatar yuklanmoqda…</span>
        </div>
      )}

      {loadError && (
        <div className="absolute inset-0 flex items-center justify-center bg-slate-950/85 p-6 text-center text-sm font-medium text-red-200">
          3D avatarni yuklab bo‘lmadi. Sahifani yangilab qayta urinib ko‘ring.
        </div>
      )}

      {/* Kamera rakursini tanlash paneli */}
      <div
        className="absolute left-2 right-2 top-2 grid grid-cols-3 items-center gap-1 rounded-2xl border border-white/15 bg-slate-900/75 p-1 shadow-lg backdrop-blur-md sm:left-3 sm:right-auto sm:top-3 sm:flex sm:flex-wrap"
        role="group"
        aria-label="3D kamera rakursi"
      >
        {VIEW_MODES.map(({ id, label, shortLabel, Icon, title }) => {
          const active = viewMode === id
          return (
            <button
              key={id}
              type="button"
              title={title}
              onClick={() => handleSelectView(id)}
              className={`inline-flex items-center justify-center gap-1 rounded-xl px-2 py-1.5 text-[11px] font-semibold transition sm:gap-1.5 sm:px-2.5 sm:text-xs ${
                active
                  ? 'bg-sky-500 text-white shadow-sm'
                  : 'text-slate-200 hover:bg-white/10 hover:text-white'
              }`}
            >
              <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span className="sm:hidden">{shortLabel}</span>
              <span className="hidden sm:inline">{label}</span>
            </button>
          )
        })}
      </div>

      {/* Boshqaruv maslahati */}
      <div className="pointer-events-none absolute right-3 top-3 hidden rounded-xl border border-white/10 bg-slate-900/60 px-2.5 py-1 text-[11px] font-medium text-slate-300 backdrop-blur sm:block">
        360° surib aylantiring · g‘ildirak = zoom
      </div>

      {overlayText && (
        <div
          aria-live="polite"
          className="pointer-events-none absolute bottom-3 left-1/2 max-w-[calc(100%-1.5rem)] -translate-x-1/2 truncate rounded-2xl border border-white/15 bg-slate-900/80 px-3.5 py-1.5 text-center text-sm font-bold text-white shadow-xl backdrop-blur-md sm:bottom-4 sm:px-5 sm:py-2.5 sm:text-lg"
        >
          {overlayText}
        </div>
      )}
    </div>
  )
}
