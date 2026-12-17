import {
  ArrowRight, BookOpen, Contrast, GraduationCap, Hand, History, Home, Info,
  Languages, SlidersHorizontal, Type,
} from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom'
import { FONT_SCALES, useAccessibility } from '../context/AccessibilityContext'
import HistoryDrawer from './HistoryDrawer'

const NAV_ITEMS = [
  {
    to: '/',
    label: 'Bosh sahifa',
    shortLabel: 'Bosh',
    icon: Home,
    match: (path) => path === '/',
  },
  {
    to: '/tarjima',
    label: 'Tarjima qilish',
    shortLabel: 'Tarjima',
    icon: Languages,
    match: (path) => path === '/tarjima' || path === '/matn' || path === '/kamera',
  },
  {
    to: '/organish',
    label: 'O‘rganish',
    shortLabel: 'O‘rganish',
    icon: GraduationCap,
    match: (path) => path === '/organish',
  },
  {
    to: '/haqida',
    label: 'Loyiha haqida',
    shortLabel: 'Haqida',
    icon: Info,
    match: (path) => path === '/haqida',
  },
]

export default function Layout({ children }) {
  const [settingsOpen, setSettingsOpen] = useState(false)
  const [historyOpen, setHistoryOpen] = useState(false)
  const { fontScale, highContrast, setFontScale, toggleContrast } = useAccessibility()
  const settingsRef = useRef(null)
  const navigate = useNavigate()
  const location = useLocation()

  // Sahifa o'zgarganda oynalarni yopish va sahifa tepasiga qaytish
  useEffect(() => {
    setSettingsOpen(false)
    window.scrollTo(0, 0)
  }, [location.pathname])

  // Tashqariga bosilganda yoki Escape bosilganda qulaylik oynasini yopish
  useEffect(() => {
    if (!settingsOpen) return undefined
    const onKey = (e) => {
      if (e.key === 'Escape') setSettingsOpen(false)
    }
    const onClick = (e) => {
      if (settingsRef.current && !settingsRef.current.contains(e.target)) {
        setSettingsOpen(false)
      }
    }
    window.addEventListener('keydown', onKey)
    window.addEventListener('mousedown', onClick)
    return () => {
      window.removeEventListener('keydown', onKey)
      window.removeEventListener('mousedown', onClick)
    }
  }, [settingsOpen])

  const handleSelectText = (text) => {
    navigate('/matn', { state: { prefill: text } })
  }

  return (
    <div className="relative flex min-h-dvh flex-col">
      {/* Yorug' va sokin Liquid Glass foni */}
      <div className="liquid-backdrop" aria-hidden="true">
        <div className="liquid-orb liquid-orb-1 animate-orb-a" />
        <div className="liquid-orb liquid-orb-2 animate-orb-b" />
        <div className="liquid-orb liquid-orb-3 animate-orb-c" />
        <div className="liquid-orb liquid-orb-4 animate-orb-b" />
        <div className="liquid-sheen-veil" />
      </div>

      <a
        href="#asosiy-mazmun"
        className="sr-only-focusable btn-primary fixed left-4 top-4 z-50"
      >
        Asosiy qismga o‘tish
      </a>

      <header className="sticky top-2.5 z-40 px-3 sm:top-3.5 sm:px-5 lg:px-6">
        <div className="glass-nav mx-auto flex h-16 max-w-6xl items-center justify-between gap-2 rounded-full px-2.5 sm:h-[70px] sm:gap-3 sm:px-3.5">
          {/* Brend */}
          <Link
            to="/"
            className="flex min-w-0 shrink-0 items-center gap-2.5 pl-0.5 font-display text-base font-extrabold tracking-tight text-ink sm:text-lg"
          >
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-white/65 bg-gradient-to-br from-brand-400 via-brand-600 to-accent-500 text-white shadow-[inset_0_1.5px_1px_rgba(255,255,255,0.68),0_10px_24px_-8px_rgba(29,94,241,0.52)] sm:h-11 sm:w-11">
              <Hand className="h-5 w-5" aria-hidden="true" />
            </span>
            <span className="min-w-0 leading-tight whitespace-nowrap">
              <span className="block">Imo-ishora</span>
              <span className="block text-[11px] font-semibold text-brand-700 md:hidden lg:block">
                O‘zbek tarjimoni
              </span>
            </span>
          </Link>

          {/* Asosiy 4 bo'lim (Planshet va Kompyuter) */}
          <nav
            className="glass-segment hidden shrink-0 items-center gap-0.5 rounded-full p-1 md:flex lg:gap-1"
            aria-label="Asosiy menyu"
          >
            {NAV_ITEMS.map(({ to, label, icon: Icon, match }) => {
              const active = match(location.pathname)
              return (
                <NavLink
                  key={to}
                  to={to}
                  className={`inline-flex min-h-[38px] items-center gap-1.5 whitespace-nowrap rounded-full border border-transparent px-2.5 py-1.5 text-xs font-semibold transition-all duration-200 lg:min-h-[40px] lg:gap-2 lg:px-4 lg:text-sm ${
                    active ? 'glass-nav-active' : 'text-ink-soft hover:bg-white/45 hover:text-ink'
                  }`}
                >
                  <Icon className="hidden h-4 w-4 shrink-0 lg:block" aria-hidden="true" />
                  {label}
                </NavLink>
              )
            })}
          </nav>

          {/* O'ngdagi 2 ta ixcham yordamchi tugma: Tarix va Ko'rinish */}
          <div className="relative flex shrink-0 items-center gap-1.5 sm:gap-2" ref={settingsRef}>
            <button
              type="button"
              onClick={() => {
                setSettingsOpen(false)
                setHistoryOpen(true)
              }}
              className="icon-btn"
              title="Tarjima tarixi"
              aria-label="Tarjima tarixini ochish"
            >
              <History className="h-[19px] w-[19px]" />
            </button>

            <button
              type="button"
              onClick={() => setSettingsOpen((v) => !v)}
              aria-expanded={settingsOpen}
              aria-haspopup="dialog"
              className={`icon-btn ${settingsOpen || highContrast ? 'glass-nav-active' : ''}`}
              title="Ko‘rinish va qulaylik"
              aria-label="Ko‘rinish va qulaylik sozlamalari"
            >
              <SlidersHorizontal className="h-[19px] w-[19px]" />
            </button>

            {/* Qulaylik va qo'shimcha sozlamalar oynasi */}
            {settingsOpen && (
              <div
                role="dialog"
                aria-label="Ko‘rinish va qulaylik sozlamalari"
                className="glass-sheet absolute right-0 top-[calc(100%+0.75rem)] z-50 w-72 rounded-[26px] p-4"
              >
                <p className="text-xs font-bold uppercase tracking-wider text-ink-muted">
                  Ko‘rinish va qulaylik
                </p>

                {/* Matn o'lchami */}
                <div className="mt-3">
                  <div className="flex items-center justify-between text-xs font-semibold text-ink-soft">
                    <span className="inline-flex items-center gap-1.5">
                      <Type className="h-3.5 w-3.5 text-brand-600" aria-hidden="true" />
                      Matn o‘lchami
                    </span>
                    <span className="tabular-nums text-brand-700">{Math.round(fontScale * 100)}%</span>
                  </div>
                  <div className="glass-segment mt-2 grid grid-cols-3 gap-1 rounded-full p-1">
                    {FONT_SCALES.map((sc) => (
                      <button
                        key={sc}
                        type="button"
                        onClick={() => setFontScale(sc)}
                        className={`rounded-full py-1.5 text-xs font-bold transition ${
                          fontScale === sc ? 'glass-nav-active' : 'text-ink-soft hover:bg-white/50 hover:text-ink'
                        }`}
                      >
                        {Math.round(sc * 100)}%
                      </button>
                    ))}
                  </div>
                </div>

                {/* Yuqori kontrast */}
                <div className="mt-3.5 flex items-center justify-between gap-3 border-t border-white/60 pt-3.5">
                  <span className="inline-flex items-center gap-2 text-sm font-semibold text-ink">
                    <Contrast className="h-4 w-4 text-brand-600" aria-hidden="true" />
                    Yuqori kontrast
                  </span>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={highContrast}
                    onClick={toggleContrast}
                    className={`rounded-full px-3.5 py-1.5 text-xs font-bold transition ${
                      highContrast
                        ? 'border-2 border-black bg-black text-white'
                        : 'btn-secondary min-h-0 px-3.5 py-1.5 text-xs'
                    }`}
                  >
                    {highContrast ? 'Yoqiq' : 'O‘chiq'}
                  </button>
                </div>

                {/* Mutaxassislar uchun Lug'at studiyasiga to'g'ridan-to'g'ri o'tish */}
                <div className="mt-3.5 border-t border-white/60 pt-3">
                  <Link
                    to="/lugat"
                    onClick={() => setSettingsOpen(false)}
                    className="glass-tile flex items-center justify-between gap-2 rounded-2xl px-3.5 py-2.5 text-xs font-semibold text-ink transition hover:text-brand-700"
                  >
                    <span className="inline-flex items-center gap-2">
                      <BookOpen className="h-4 w-4 text-brand-600" aria-hidden="true" />
                      Lug‘at va o‘qitish studiyasi
                    </span>
                    <ArrowRight className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  </Link>
                </div>
              </div>
            )}
          </div>
        </div>
      </header>

      <main id="asosiy-mazmun" className="flex-1">
        {children}
      </main>

      <footer className="glass-footer mt-14 pt-6 pb-28 sm:mt-20 sm:py-7 md:pb-7">
        <div className="container-page flex flex-col items-center justify-between gap-3 text-center text-sm text-ink-muted sm:flex-row sm:text-left">
          <p className="font-medium text-ink-soft">
            O‘zbek imo-ishora tili AI tarjimoni
          </p>
          <div className="flex flex-wrap items-center justify-center gap-x-5 gap-y-2 sm:justify-end">
            <Link to="/tarjima" className="transition hover:text-brand-700">Tarjima qilish</Link>
            <Link to="/organish" className="transition hover:text-brand-700">O‘rganish</Link>
            <Link to="/haqida" className="transition hover:text-brand-700">Loyiha haqida</Link>
            <Link to="/lugat" className="transition hover:text-brand-700">Lug‘at studiyasi</Link>
          </div>
        </div>
      </footer>

      {/* Smartfonlar uchun 4 ta aniq bo'limli suzuvchi Liquid Glass dock */}
      <nav
        aria-label="Tezkor mobil navigatsiya"
        className="fixed inset-x-3 bottom-[max(0.75rem,env(safe-area-inset-bottom))] z-40 md:hidden"
      >
        <div className="glass-dock mx-auto grid max-w-sm grid-cols-4 gap-1 rounded-full p-1.5">
          {NAV_ITEMS.map(({ to, shortLabel, icon: Icon, match }) => {
            const active = match(location.pathname)
            return (
              <NavLink
                key={to}
                to={to}
                className={`flex min-h-[50px] flex-col items-center justify-center gap-0.5 rounded-full border border-transparent px-1 py-1 text-[11px] font-bold transition-all duration-200 ${
                  active ? 'glass-nav-active' : 'text-ink-muted hover:text-ink'
                }`}
              >
                <Icon className="h-[19px] w-[19px]" aria-hidden="true" />
                <span className="truncate">{shortLabel}</span>
              </NavLink>
            )
          })}
        </div>
      </nav>

      <HistoryDrawer open={historyOpen} onClose={() => setHistoryOpen(false)} onSelectTextToSign={handleSelectText} />
    </div>
  )
}
