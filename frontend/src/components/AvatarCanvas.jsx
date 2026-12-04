import { Eye, Hand, Rotate3d } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { AvatarScene } from '../avatar/AvatarScene'

const VIEW_MODES = [
  { id: 'front', label: 'Oldidan', Icon: Eye, title: 'To‘g‘ridan ko‘rinish' },
  { id: 'angle', label: '3/4 burchak', Icon: Rotate3d, title: 'Yonbosh 3D burchak — chuqurlikni aniq ko‘rish uchun' },
  { id: 'hands', label: 'Qo‘llar yaqin', Icon: Hand, title: 'Qo‘l va barmoqlarni yaqinlashtirib ko‘rish' },
]

/**
 * Three.js 3D inson avatari komponenti.
 * `player` (TimelinePlayer) berilsa vaqt chizig'ini o'ynaydi, sichqoncha bilan 3D aylantirish va zoom mavjud.
 */
export default function AvatarCanvas({ player, overlayText = '', className = '' }) {
  const hostRef = useRef(null)
  const sceneRef = useRef(null)
  const [viewMode, setViewMode] = useState('front')

  useEffect(() => {
    const host = hostRef.current
    if (!host) return undefined
    let scene
    try {
      scene = new AvatarScene(host)
      sceneRef.current = scene
    } catch (e) {
      console.error('WebGL xatosi:', e)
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

      {/* Kamera rakursini tanlash paneli */}
      <div
        className=" absolute left-3 top-3 flex flex-wrap items-center gap-1 rounded-2xl border border-white/15 bg-slate-900/75 p-1 shadow-lg backdrop-blur-md"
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
