import { BookOpen, Camera, Contrast, GraduationCap, Hand, History, Home, Info, Menu, MessageSquareText, Type, X } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom'
import { useAccessibility } from '../context/AccessibilityContext'
import HistoryDrawer from './HistoryDrawer'

const NAV_ITEMS = [
  { to: '/', label: 'Bosh sahifa', navLabel: 'Bosh sahifa', shortLabel: 'Bosh', icon: Home, end: true },
  { to: '/kamera', label: 'Imo-ishoradan matnga', navLabel: 'Kamera', shortLabel: 'Kamera', icon: Camera },
  { to: '/matn', label: 'Matndan imo-ishoraga', navLabel: 'Matndan 3D ga', shortLabel: '3D', icon: MessageSquareText },
  { to: '/organish', label: 'Imo-ishoralarni o‘rganish', navLabel: 'O‘rganish', shortLabel: 'O‘rganish', icon: GraduationCap },
  { to: '/lugat', label: 'Lug‘at va o‘qitish', navLabel: 'Lug‘at', shortLabel: 'Lug‘at', icon: BookOpen },
  { to: '/haqida', label: 'Biz haqimizda', navLabel: 'Biz haqimizda', shortLabel: 'Haqida', icon: Info },
]

const MOBILE_TABS = NAV_ITEMS.slice(0, 5)

export default function Layout({ children }) {
  const [menuOpen, setMenuOpen] = useState(false)
  const [historyOpen, setHistoryOpen] = useState(false)
  const { fontScale, highContrast, cycleFont, toggleContrast } = useAccessibility()
  const navigate = useNavigate()
  const location = useLocation()

  // Sahifa o'zgarganda mobil menyuni yopish va sahifa tepasiga qaytish
  useEffect(() => {
    setMenuOpen(false)
    window.scrollTo(0, 0)
  }, [location.pathname])

  // Escape bosilganda mobil menyuni yopish
  useEffect(() => {
    if (!menuOpen) return undefined
    const onKey = (e) => {
      if (e.key === 'Escape') setMenuOpen(false)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [menuOpen])

  const handleSelectText = (text) => {
    navigate('/matn', { state: { prefill: text } })
  }

  return (
    <div className="relative flex min-h-dvh flex-col">
      {/* Yorug' Liquid Glass muhiti: yumshoq suzuvchi yorug'lik nurlari */}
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
        <div className="glass-nav mx-auto flex h-16 max-w-7xl items-center justify-between gap-2 overflow-hidden rounded-full px-2.5 sm:h-[72px] sm:gap-2.5 sm:px-3.5 xl:gap-3 xl:px-4">
          <Link
            to="/"
            className="flex min-w-0 items-center gap-2 pl-0.5 font-display text-base font-extrabold tracking-tight text-ink sm:gap-2.5 sm:text-lg lg:shrink-0 lg:text-[17px] xl:gap-3 xl:text-xl"
          >
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-white/60 bg-gradient-to-br from-brand-400 via-brand-600 to-accent-500 text-white shadow-[inset_0_1.5px_1px_rgba(255,255,255,0.68),0_10px_24px_-8px_rgba(29,94,241,0.55)] sm:h-11 sm:w-11">
              <Hand className="h-5 w-5 sm:h-6 sm:w-6" aria-hidden="true" />
            </span>
            <span className="min-w-0 leading-tight lg:whitespace-nowrap">
              <span className="block truncate lg:overflow-visible">O‘zbek Imo-ishora</span>
              <span className="block truncate text-[11px] font-semibold text-brand-700 sm:text-xs lg:hidden xl:block xl:overflow-visible">
                AI Tarjimon Platformasi
              </span>
            </span>
          </Link>

          <nav className="glass-segment hidden shrink-0 items-center gap-0.5 rounded-full p-1 lg:flex xl:gap-1" aria-label="Asosiy menyu">
            {NAV_ITEMS.map(({ to, navLabel, icon: Icon, end }) => (
              <NavLink
                key={to}
                to={to}
                end={end}
                className={({ isActive }) =>
                  `inline-flex min-h-[38px] items-center gap-1.5 whitespace-nowrap rounded-full border border-transparent px-2.5 py-1.5 text-xs font-semibold transition-all duration-200 xl:min-h-[40px] xl:gap-2 xl:px-3.5 xl:text-sm ${
                    isActive ? 'glass-nav-active' : 'text-ink-soft hover:bg-white/45 hover:text-ink'
                  }`
                }
              >
                <Icon className="hidden h-4 w-4 shrink-0 xl:block" aria-hidden="true" />
                {navLabel}
              </NavLink>
            ))}
          </nav>

          <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
            <button
              type="button"
              onClick={() => setHistoryOpen(true)}
              className="icon-btn"
              title="Tarjima tarixi"
              aria-label="Tarjima tarixini ochish"
            >
              <History className="h-5 w-5" />
            </button>
            <button
              type="button"
              onClick={cycleFont}
              className="icon-btn hidden sm:inline-flex"
              title={`Matn o‘lchami: ${Math.round(fontScale * 100)}%`}
              aria-label={`Matn o‘lchamini kattalashtirish (hozir ${Math.round(fontScale * 100)} foiz)`}
            >
              <Type className="h-5 w-5" />
            </button>
            <button
              type="button"
              onClick={toggleContrast}
              aria-pressed={highContrast}
              className={`icon-btn hidden sm:inline-flex ${highContrast ? '!border-2 !border-black !bg-black !text-white' : ''}`}
              title="Yuqori kontrast rejimi"
              aria-label="Yuqori kontrast rejimini yoqish yoki o‘chirish"
            >
              <Contrast className="h-5 w-5" />
            </button>
            <button
              type="button"
              className="icon-btn lg:hidden"
              onClick={() => setMenuOpen((v) => !v)}
              aria-expanded={menuOpen}
              aria-label="Menyuni ochish"
            >
              {menuOpen ? <X className="h-5 w-5 sm:h-6 sm:w-6" /> : <Menu className="h-5 w-5 sm:h-6 sm:w-6" />}
            </button>
          </div>
        </div>

        {menuOpen && (
          <nav
            className="glass-sheet mx-auto mt-2.5 max-w-7xl rounded-[28px] p-3.5 lg:hidden"
            aria-label="Mobil menyu"
          >
            <div className="flex flex-col gap-1">
              {NAV_ITEMS.map(({ to, label, icon: Icon, end }) => (
                <NavLink
                  key={to}
                  to={to}
                  end={end}
                  onClick={() => setMenuOpen(false)}
                  className={({ isActive }) =>
                    `flex min-h-[46px] items-center gap-3 rounded-full border border-transparent px-4 py-2.5 text-base font-semibold transition ${
                      isActive ? 'glass-nav-active' : 'text-ink-soft hover:bg-white/55 hover:text-ink'
                    }`
                  }
                >
                  <Icon className="h-5 w-5 shrink-0" aria-hidden="true" />
                  {label}
                </NavLink>
              ))}
            </div>

            {/* Smartfonlar uchun qulaylik sozlamalari (shrift va yuqori kontrast) */}
            <div className="mt-3 grid grid-cols-2 gap-2 border-t border-white/60 pt-3 sm:hidden">
              <button
                type="button"
                onClick={cycleFont}
                className="btn-secondary btn-sm justify-center"
              >
                <Type className="h-4 w-4 shrink-0" aria-hidden="true" />
                Matn: {Math.round(fontScale * 100)}%
              </button>
              <button
                type="button"
                onClick={toggleContrast}
                aria-pressed={highContrast}
                className={`btn-sm justify-center ${
                  highContrast
                    ? 'btn border-2 border-black bg-black text-white'
                    : 'btn-secondary'
                }`}
              >
                <Contrast className="h-4 w-4 shrink-0" aria-hidden="true" />
                {highContrast ? 'Kontrast: Yoqiq' : 'Yuqori kontrast'}
              </button>
            </div>
          </nav>
        )}
      </header>

      <main id="asosiy-mazmun" className="flex-1">
        {children}
      </main>

      <footer className="glass-footer mt-12 pt-7 pb-28 sm:mt-16 sm:py-8 md:pb-8">
        <div className="container-page flex flex-col items-center justify-between gap-4 text-center text-sm text-ink-muted sm:flex-row sm:text-left">
          <p className="font-medium text-ink-soft">
            O‘zbek imo-ishora tili AI tarjimoni — muloqotda teng imkoniyatlar uchun.
          </p>
          <div className="flex flex-wrap items-center justify-center gap-x-4 gap-y-2 sm:justify-end">
            <Link to="/kamera" className="transition hover:text-brand-700">Kamera tarjimasi</Link>
            <Link to="/matn" className="transition hover:text-brand-700">3D Avatar tarjimasi</Link>
            <Link to="/organish" className="transition hover:text-brand-700">Imo-ishoralarni o‘rganish</Link>
            <Link to="/lugat" className="transition hover:text-brand-700">Imo-ishoralar lug‘ati</Link>
            <Link to="/haqida" className="transition hover:text-brand-700">Biz haqimizda</Link>
          </div>
        </div>
      </footer>

      {/* Smartfonlar uchun pastki suzuvchi Liquid Glass dock */}
      <nav
        aria-label="Tezkor mobil navigatsiya"
        className="fixed inset-x-3 bottom-[max(0.75rem,env(safe-area-inset-bottom))] z-40 md:hidden"
      >
        <div className="glass-dock mx-auto grid max-w-md grid-cols-5 gap-0.5 rounded-full p-1.5">
          {MOBILE_TABS.map(({ to, shortLabel, icon: Icon, end }) => (
            <NavLink
              key={to}
              to={to}
              end={end}
              className={({ isActive }) =>
                `flex min-h-[50px] flex-col items-center justify-center gap-0.5 rounded-full border border-transparent px-0.5 py-1 text-[10.5px] font-bold transition-all duration-200 ${
                  isActive ? 'glass-nav-active' : 'text-ink-muted hover:text-ink'
                }`
              }
            >
              <Icon className="h-[19px] w-[19px]" aria-hidden="true" />
              <span className="truncate">{shortLabel}</span>
            </NavLink>
          ))}
        </div>
      </nav>

      <HistoryDrawer open={historyOpen} onClose={() => setHistoryOpen(false)} onSelectTextToSign={handleSelectText} />
    </div>
  )
}
