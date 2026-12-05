import { Eye, Hand, Loader2, Rotate3d } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { AvatarScene } from '../avatar/AvatarScene'

const VIEW_MODES = [
  { id: 'front', label: 'Oldidan', Icon: Eye, title: 'To‘g‘ridan ko‘rinish' },
  { id: 'angle', label: '3/4 burchak', Icon: Rotate3d, title: 'Yonbosh 3D burchak — ikki qo‘l chuqurligini ko‘rish uchun' },
  { id: 'hands', label: 'Qo‘llar yaqin', Icon: Hand, title: 'Qo‘l, kaft va barmoqlarni yaqinlashtirib ko‘rish' },
]

/**
 * Realistik 3D imo-ishora tarjimoni avatari komponenti (Three.js + GLB).
 * `player` (TimelinePlayer) berilsa vaqt chizig'ini ravon ijro etadi; sichqoncha bilan 360° aylantirish va zoom mavjud.
 */
export default function AvatarCanvas({ player, overlayText = '', className = '' }) {
  const hostRef = useRef(null)
  const sceneRef = useRef(null)
  const [viewMode, setViewMode] = useState('front')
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
      const dt = Math.min(0.1, (now - last) / 1000)
      last = now
      const frame = player?.tick(dt) || player?.rest
      scene.applyFrame(frame, (now - start) / 1000, dt)
      scene.render()
      raf = requestAnimationFrame(loop)
    }
    raf = requestAnimationFrame(loop)

    return () => {
      cancelAnimationFrame(raf)
      sceneRef.current = null
      scene.dispose()
    }
  }, [player])

  const handleSelectView = (mode) => {
    setViewMode(mode)
    sceneRef.current?.setCameraPreset(mode)
  }

  return (
    <div className={`relative aspect-[4/3] w-full overflow-hidden rounded-3xl bg-slate-950 ${className}`}>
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
        className="absolute left-3 top-3 flex flex-wrap items-center gap-1 rounded-2xl border border-white/15 bg-slate-900/75 p-1 shadow-lg backdrop-blur-md"
        role="group"
        aria-label="3D kamera rakursi"
      >
        {VIEW_MODES.map(({ id, label, Icon, title }) => {
          const active = viewMode === id
          return (
            <button
              key={id}
              type="button"
              title={title}
              onClick={() => handleSelectView(id)}
              className={`inline-flex items-center gap-1.5 rounded-xl px-2.5 py-1.5 text-xs font-semibold transition ${
                active
                  ? 'bg-sky-500 text-white shadow-sm'
                  : 'text-slate-200 hover:bg-white/10 hover:text-white'
              }`}
            >
              <Icon className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{label}</span>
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
          className="pointer-events-none absolute bottom-4 left-1/2 -translate-x-1/2 rounded-2xl border border-white/15 bg-slate-900/80 px-5 py-2.5 text-center text-lg font-bold text-white shadow-xl backdrop-blur-md"
        >
          {overlayText}
        </div>
      )}
    </div>
  )
}
