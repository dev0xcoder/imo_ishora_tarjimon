import { Camera, CameraOff, Loader2, RefreshCcw, SwitchCamera, Video } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { useCamera } from '../hooks/useCamera'
import { drawLandmarks } from '../lib/drawing'
import { getDetector } from '../lib/mediapipe'

/**
 * Kamera oynasi: video oqimi + MediaPipe orqali real vaqtda landmark aniqlash + overlay.
 * Har bir tahlil qilingan kadr `onFrame(frame)` orqali uzatiladi.
 */
export default function CameraStage({ onFrame, onActiveChange, overlay, statusBadge, className = '', autoLabel = 'Kamerani yoqish' }) {
  const cam = useCamera()
  const canvasRef = useRef(null)
  const [detState, setDetState] = useState('idle') // idle | loading | ready | error
  const [detMsg, setDetMsg] = useState('')
  const [fps, setFps] = useState(0)
  const [showOverlay, setShowOverlay] = useState(true)
  const onFrameRef = useRef(onFrame)
  onFrameRef.current = onFrame
  const showOverlayRef = useRef(showOverlay)
  showOverlayRef.current = showOverlay

  const active = cam.status === 'on' && detState === 'ready'

  useEffect(() => {
    onActiveChange?.(active)
  }, [active, onActiveChange])

  const handleStart = async () => {
    const ok = await cam.start()
    if (!ok) return
    if (detState !== 'ready') {
      setDetState('loading')
      try {
        await getDetector(setDetMsg)
        setDetState('ready')
      } catch (e) {
        console.error(e)
        setDetState('error')
        setDetMsg('AI modellarini yuklab bo‘lmadi. Internet aloqasini tekshiring va sahifani yangilang.')
      }
    }
  }

  // Aniqlash sikli
  useEffect(() => {
    if (!active) return undefined
    let raf = 0
    let stopped = false
    let lastVideoTime = -1
    let count = 0
    let fpsT = performance.now()
    const detectorPromise = getDetector()

    detectorPromise.then((det) => {
      const loop = () => {
        if (stopped) return
        const video = cam.videoRef.current
        const canvas = canvasRef.current
        if (video && video.currentTime !== lastVideoTime && video.videoWidth) {
          lastVideoTime = video.currentTime
          const now = performance.now()
          let res = null
          try {
            res = det.detect(video, now)
          } catch (e) {
            console.error('Aniqlash xatosi', e)
          }
          if (res) {
            if (canvas) {
              if (canvas.width !== video.videoWidth) {
                canvas.width = video.videoWidth
                canvas.height = video.videoHeight
              }
              const ctx = canvas.getContext('2d')
              if (showOverlayRef.current) drawLandmarks(ctx, res.raw, canvas.width, canvas.height)
              else ctx.clearRect(0, 0, canvas.width, canvas.height)
            }
            onFrameRef.current?.(res.frame)
            count++
            if (now - fpsT > 1000) {
              setFps(Math.round((count * 1000) / (now - fpsT)))
              count = 0
              fpsT = now
            }
          }
        }
        raf = requestAnimationFrame(loop)
      }
      loop()
    })
    return () => {
      stopped = true
      cancelAnimationFrame(raf)
      const c = canvasRef.current
      c?.getContext('2d')?.clearRect(0, 0, c.width, c.height)
    }
  }, [active, cam.videoRef])

  const mirrored = cam.facing === 'user'

  return (
    <div className={`card overflow-hidden ${className}`}>
      <div className="relative aspect-[4/3] w-full bg-slate-900">
        <video
          ref={cam.videoRef}
          className={`absolute inset-0 h-full w-full object-cover ${mirrored ? 'mirror' : ''}`}
          playsInline
          muted
          aria-label="Kamera tasviri"
        />
        <canvas
          ref={canvasRef}
          className={`pointer-events-none absolute inset-0 h-full w-full object-cover ${mirrored ? 'mirror' : ''}`}
          aria-hidden="true"
        />

        {cam.status !== 'on' && (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-4 bg-gradient-to-br from-slate-900 via-slate-800 to-brand-950 p-6 text-center text-white">
            <div className="flex h-20 w-20 items-center justify-center rounded-3xl bg-white/10 ring-1 ring-white/20">
              {cam.status === 'requesting' ? <Loader2 className="h-9 w-9 animate-spin" /> : <Video className="h-9 w-9" />}
            </div>
            {cam.status === 'error' ? (
              <p role="alert" className="max-w-sm text-base text-red-200">{cam.error}</p>
            ) : (
              <p className="max-w-sm text-base text-slate-200">
                {cam.status === 'requesting'
                  ? 'Kameraga ruxsat so‘ralmoqda…'
                  : 'Kamera oldida o‘tiring: qo‘llaringiz, yuzingiz va yelkalaringiz kadrda ko‘rinib tursin.'}
              </p>
            )}
            <button type="button" className="btn-primary btn-lg" onClick={handleStart} disabled={cam.status === 'requesting'}>
              <Camera className="h-6 w-6" aria-hidden="true" /> {cam.status === 'error' ? 'Qayta urinish' : autoLabel}
            </button>
          </div>
        )}

        {cam.status === 'on' && detState === 'loading' && (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 bg-slate-900/70 text-white" role="status">
            <Loader2 className="h-10 w-10 animate-spin" aria-hidden="true" />
            <p className="text-base font-medium">{detMsg || 'AI modellari yuklanmoqda…'}</p>
          </div>
        )}
        {cam.status === 'on' && detState === 'error' && (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 bg-slate-900/80 p-6 text-center text-white" role="alert">
            <p>{detMsg}</p>
            <button type="button" className="btn-secondary" onClick={() => window.location.reload()}>
              <RefreshCcw className="h-5 w-5" /> Sahifani yangilash
            </button>
          </div>
        )}

        {active && (
          <>
            <div className="absolute left-3 top-3 flex flex-wrap items-center gap-2">
              <span className="badge bg-black/55 text-white backdrop-blur">
                <span className="h-2 w-2 rounded-full bg-red-500 animate-pulse" aria-hidden="true" /> Jonli · {fps} FPS
              </span>
              {statusBadge}
            </div>
            {overlay}
          </>
        )}
      </div>

      <div className="flex flex-wrap items-center gap-2 border-t border-slate-100 p-3">
        {cam.status === 'on' ? (
          <button type="button" className="btn-danger" onClick={cam.stop}>
            <CameraOff className="h-5 w-5" aria-hidden="true" /> Kamerani o‘chirish
          </button>
        ) : (
          <button type="button" className="btn-primary" onClick={handleStart} disabled={cam.status === 'requesting'}>
            <Camera className="h-5 w-5" aria-hidden="true" /> {autoLabel}
          </button>
        )}
        <button
          type="button"
          className="btn-secondary"
          onClick={cam.switchCamera}
          disabled={cam.status !== 'on'}
          title="Old / orqa kamerani almashtirish"
        >
          <SwitchCamera className="h-5 w-5" aria-hidden="true" />
          <span>{cam.facing === 'user' ? 'Orqa kamera' : 'Old kamera'}</span>
        </button>
        <label className="ml-auto inline-flex cursor-pointer items-center gap-2 text-sm font-medium text-ink-soft">
          <input
            type="checkbox"
            className="h-5 w-5 rounded accent-brand-600"
            checked={showOverlay}
            onChange={(e) => setShowOverlay(e.target.checked)}
          />
          Skeletni ko‘rsatish
        </label>
      </div>
    </div>
  )
}
