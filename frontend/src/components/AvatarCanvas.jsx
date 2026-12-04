import { useEffect, useRef } from 'react'
import { AvatarScene } from '../avatar/AvatarScene'

/**
 * Three.js 3D avatar komponenti.
 * `player` (TimelinePlayer) berilsa vaqt chizig'ini o'ynaydi, `staticFrame` berilsa bitta kadrni ko'rsatadi.
 */
export default function AvatarCanvas({ player, overlayText = '', className = '' }) {
  const hostRef = useRef(null)

  useEffect(() => {
    const host = hostRef.current
    if (!host) return undefined
    let scene
    try {
      scene = new AvatarScene(host)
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
      scene.applyFrame(frame, (now - start) / 1000)
      scene.render()
      raf = requestAnimationFrame(loop)
    }
    raf = requestAnimationFrame(loop)

    return () => {
      cancelAnimationFrame(raf)
      scene.dispose()
    }
  }, [player])

  return (
    <div className={`relative aspect-[4/3] w-full overflow-hidden rounded-3xl bg-slate-900 ${className}`}>
      <div ref={hostRef} className="h-full w-full" role="img" aria-label="3D imo-ishora avatari oynasi" />
      {overlayText && (
        <div
          aria-live="polite"
          className="pointer-events-none absolute bottom-4 left-1/2 -translate-x-1/2 rounded-2xl bg-black/70 px-5 py-2.5 text-center text-lg font-bold text-white shadow-lg backdrop-blur"
        >
          {overlayText}
        </div>
      )}
    </div>
  )
}
