import { Camera, MessageSquareText } from 'lucide-react'
import { useLocation, useNavigate } from 'react-router-dom'
import LiquidTrack from '../components/LiquidTrack'
import CameraTranslatePage from './CameraTranslatePage'
import TextToSignPage from './TextToSignPage'

/**
 * Yagona «Tarjima qilish» sahifasi:
 * Foydalanuvchi bitta tugma bilan «Matndan imo-ishoraga» (3D avatar)
 * va «Kameradan matnga» rejimlari o‘rtasida osongina almashadi.
 */
export default function TranslatePage({ initialMode = 'text' }) {
  const location = useLocation()
  const navigate = useNavigate()
  const mode = location.pathname === '/kamera' ? 'camera' : initialMode

  const switchMode = (next) => {
    if (next === mode) return
    navigate(next === 'camera' ? '/kamera' : '/matn')
  }

  return (
    <div className="container-page py-6 sm:py-9 lg:py-11">
      {/* Yagona ixcham sarlavha va 2 yo'nalish almashtirgichi */}
      <div className="mb-6 flex flex-col gap-4 sm:mb-8 lg:flex-row lg:items-end lg:justify-between">
        <div>
          <h1 className="section-title">Tarjima qilish</h1>
          <p className="mt-1.5 text-sm text-ink-soft sm:text-base">
            {mode === 'text'
              ? 'O‘zbek tilida matn yozing — 3D avatar uni imo-ishora tilida ko‘rsatib beradi.'
              : 'Kamera oldida imo-ishora ko‘rsating — tizim uni o‘zbekcha matnga va ovozga aylantiradi.'}
          </p>
        </div>

        <LiquidTrack
          activeKey={mode}
          scrubbable
          onSelectKey={switchMode}
          className="glass-segment grid w-full grid-cols-2 rounded-full p-1 sm:inline-flex sm:w-auto sm:p-1.5"
          role="tablist"
          aria-label="Tarjima yo‘nalishi"
        >
          <button
            type="button"
            role="tab"
            data-liquid-key="text"
            data-liquid-active={mode === 'text' ? 'true' : undefined}
            aria-selected={mode === 'text'}
            onClick={() => switchMode('text')}
            className={`inline-flex select-none items-center justify-center gap-1.5 rounded-full px-3 py-2.5 text-xs font-bold transition-colors duration-200 sm:gap-2 sm:px-5 sm:text-sm ${
              mode === 'text' ? 'text-brand-700' : 'text-ink-soft hover:text-ink'
            }`}
          >
            <MessageSquareText className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span className="sm:hidden">Matn → 3D</span>
            <span className="hidden sm:inline">Matndan imo-ishoraga</span>
          </button>
          <button
            type="button"
            role="tab"
            data-liquid-key="camera"
            data-liquid-active={mode === 'camera' ? 'true' : undefined}
            aria-selected={mode === 'camera'}
            onClick={() => switchMode('camera')}
            className={`inline-flex select-none items-center justify-center gap-1.5 rounded-full px-3 py-2.5 text-xs font-bold transition-colors duration-200 sm:gap-2 sm:px-5 sm:text-sm ${
              mode === 'camera' ? 'text-brand-700' : 'text-ink-soft hover:text-ink'
            }`}
          >
            <Camera className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span className="sm:hidden">Kamera → Matn</span>
            <span className="hidden sm:inline">Kameradan matnga</span>
          </button>
        </LiquidTrack>
      </div>

      {mode === 'text' ? <TextToSignPage embedded /> : <CameraTranslatePage embedded />}
    </div>
  )
}
