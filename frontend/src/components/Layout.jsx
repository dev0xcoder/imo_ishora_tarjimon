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

  // Sahifa o'zgarganda mobil menyuni avtomatik yopish
  useEffect(() => {
    setMenuOpen(false)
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
    <div className="flex min-h-dvh flex-col">
      <a
        href="#asosiy-mazmun"
        className="sr-only-focusable fixed left-4 top-4 z-50 rounded-xl bg-brand-600 px-4 py-2 font-semibold text-white shadow-lg"
      >
        Asosiy qismga o‘tish
      </a>

      <header className="sticky top-0 z-40 border-b border-slate-200/80 bg-white/95 backdrop-blur-md">
        <div className="container-page flex h-16 items-center justify-between gap-2 sm:h-20 sm:gap-3">
          <Link
            to="/"
            className="flex min-w-0 items-center gap-2.5 font-display text-base font-extrabold tracking-tight text-ink sm:gap-3 sm:text-lg lg:shrink-0 xl:text-xl"
          >
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-brand-600 to-accent-500 text-white shadow-md sm:h-11 sm:w-11 sm:rounded-2xl">
              <Hand className="h-5 w-5 sm:h-6 sm:w-6" aria-hidden="true" />
            </span>
            <span className="min-w-0 leading-tight lg:whitespace-nowrap">
              <span className="block truncate lg:overflow-visible">O‘zbek Imo-ishora</span>
              <span className="block truncate text-[11px] font-semibold text-brand-600 sm:text-xs lg:overflow-visible">
                AI Tarjimon Platformasi
              </span>
            </span>
          </Link>

          <nav className="hidden items-center gap-0.5 lg:flex xl:gap-1" aria-label="Asosiy menyu">
            {NAV_ITEMS.map(({ to, navLabel, icon: Icon, end }) => (
              <NavLink
                key={to}
                to={to}
                end={end}
                className={({ isActive }) =>
                  `inline-flex min-h-[44px] items-center gap-1.5 whitespace-nowrap rounded-2xl px-2.5 py-2 text-xs font-semibold transition xl:gap-2 xl:px-3.5 xl:text-sm ${
                    isActive ? 'bg-brand-50 text-brand-700' : 'text-ink-soft hover:bg-slate-100 hover:text-ink'
                  }`
                }
              >
                <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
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
              className={`icon-btn hidden sm:inline-flex ${highContrast ? 'border-2 border-black bg-black text-white' : ''}`}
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
            className="border-t border-slate-200 bg-white px-4 py-3 shadow-lg lg:hidden"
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
                    `flex min-h-[46px] items-center gap-3 rounded-2xl px-4 py-2.5 text-base font-semibold transition ${
                      isActive ? 'bg-brand-50 text-brand-700' : 'text-ink-soft hover:bg-slate-100'
                    }`
                  }
                >
                  <Icon className="h-5 w-5 shrink-0" aria-hidden="true" />
                  {label}
                </NavLink>
              ))}
            </div>

            {/* Smartfonlar uchun qulaylik sozlamalari (shrift va yuqori kontrast) */}
            <div className="mt-3 grid grid-cols-2 gap-2 border-t border-slate-100 pt-3 sm:hidden">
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
                    ? 'border-2 border-black bg-black text-white'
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

      <footer className="mt-12 border-t border-slate-200 bg-white pt-7 pb-24 sm:mt-16 sm:py-8 md:pb-8">
        <div className="container-page flex flex-col items-center justify-between gap-4 text-center text-sm text-ink-muted sm:flex-row sm:text-left">
          <p className="font-medium text-ink-soft">
            O‘zbek imo-ishora tili AI tarjimoni — muloqotda teng imkoniyatlar uchun.
          </p>
          <div className="flex flex-wrap items-center justify-center gap-x-4 gap-y-2 sm:justify-end">
            <Link to="/kamera" className="hover:text-brand-600">Kamera tarjimasi</Link>
            <Link to="/matn" className="hover:text-brand-600">3D Avatar tarjimasi</Link>
            <Link to="/organish" className="hover:text-brand-600">Imo-ishoralarni o‘rganish</Link>
            <Link to="/lugat" className="hover:text-brand-600">Imo-ishoralar lug‘ati</Link>
            <Link to="/haqida" className="hover:text-brand-600">Biz haqimizda</Link>
          </div>
        </div>
      </footer>

      {/* Smartfonlar uchun pastki tezkor navigatsiya paneli */}
      <nav
        aria-label="Tezkor mobil navigatsiya"
        className="fixed inset-x-0 bottom-0 z-40 border-t border-slate-200/90 bg-white/95 pb-[env(safe-area-inset-bottom)] shadow-[0_-6px_24px_rgba(15,23,42,0.06)] backdrop-blur-md md:hidden"
      >
        <div className="grid grid-cols-5 px-1 py-1">
          {MOBILE_TABS.map(({ to, shortLabel, icon: Icon, end }) => (
            <NavLink
              key={to}
              to={to}
              end={end}
              className={({ isActive }) =>
                `flex min-h-[52px] flex-col items-center justify-center gap-0.5 rounded-xl px-0.5 py-1.5 text-[10.5px] font-bold transition ${
                  isActive ? 'bg-brand-50 text-brand-700' : 'text-ink-muted hover:text-ink'
                }`
              }
            >
              <Icon className="h-5 w-5" aria-hidden="true" />
              <span className="truncate">{shortLabel}</span>
            </NavLink>
          ))}
        </div>
      </nav>

      <HistoryDrawer open={historyOpen} onClose={() => setHistoryOpen(false)} onSelectTextToSign={handleSelectText} />
    </div>
  )
}
