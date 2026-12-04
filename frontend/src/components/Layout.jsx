import { BookOpen, Camera, Contrast, Hand, History, Home, Info, Menu, MessageSquareText, Type, X } from 'lucide-react'
import { useState } from 'react'
import { Link, NavLink, useNavigate } from 'react-router-dom'
import { useAccessibility } from '../context/AccessibilityContext'
import HistoryDrawer from './HistoryDrawer'

const NAV_ITEMS = [
  { to: '/', label: 'Bosh sahifa', icon: Home, end: true },
  { to: '/kamera', label: 'Imo-ishoradan matnga', icon: Camera },
  { to: '/matn', label: 'Matndan imo-ishoraga', icon: MessageSquareText },
  { to: '/lugat', label: 'Lug‘at va o‘qitish', icon: BookOpen },
  { to: '/haqida', label: 'Biz haqimizda', icon: Info },
]

export default function Layout({ children }) {
  const [menuOpen, setMenuOpen] = useState(false)
  const [historyOpen, setHistoryOpen] = useState(false)
  const { fontScale, highContrast, cycleFont, toggleContrast } = useAccessibility()
  const navigate = useNavigate()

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

      <header className="sticky top-0 z-40 border-b border-slate-200/80 bg-white/90 backdrop-blur-md">
        <div className="container-page flex h-20 items-center justify-between gap-3">
          <Link to="/" className="flex items-center gap-3 font-display text-lg font-extrabold tracking-tight text-ink sm:text-xl">
            <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-gradient-to-br from-brand-600 to-accent-500 text-white shadow-md">
              <Hand className="h-6 w-6" aria-hidden="true" />
            </span>
            <span>
              O‘zbek Imo-ishora
              <span className="block text-xs font-semibold text-brand-600">AI Tarjimon Platformasi</span>
            </span>
          </Link>

          <nav className="hidden items-center gap-1 lg:flex" aria-label="Asosiy menyu">
            {NAV_ITEMS.map(({ to, label, icon: Icon, end }) => (
              <NavLink
                key={to}
                to={to}
                end={end}
                className={({ isActive }) =>
                  `inline-flex min-h-[44px] items-center gap-2 rounded-2xl px-4 py-2 text-sm font-semibold transition ${
                    isActive ? 'bg-brand-50 text-brand-700' : 'text-ink-soft hover:bg-slate-100 hover:text-ink'
                  }`
                }
              >
                <Icon className="h-4 w-4" aria-hidden="true" />
                {label}
              </NavLink>
            ))}
          </nav>

          <div className="flex items-center gap-2">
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
              className="icon-btn"
              title={`Matn o‘lchami: ${Math.round(fontScale * 100)}%`}
              aria-label={`Matn o‘lchamini kattalashtirish (hozir ${Math.round(fontScale * 100)} foiz)`}
            >
              <Type className="h-5 w-5" />
            </button>
            <button
              type="button"
              onClick={toggleContrast}
              aria-pressed={highContrast}
              className={`icon-btn ${highContrast ? 'border-2 border-black bg-black text-white' : ''}`}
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
              {menuOpen ? <X className="h-6 w-6" /> : <Menu className="h-6 w-6" />}
            </button>
          </div>
        </div>

        {menuOpen && (
          <nav className="border-t border-slate-200 bg-white px-4 py-3 lg:hidden" aria-label="Mobil menyu">
            <div className="flex flex-col gap-1">
              {NAV_ITEMS.map(({ to, label, icon: Icon, end }) => (
                <NavLink
                  key={to}
                  to={to}
                  end={end}
                  onClick={() => setMenuOpen(false)}
                  className={({ isActive }) =>
                    `flex min-h-[48px] items-center gap-3 rounded-2xl px-4 py-3 text-base font-semibold ${
                      isActive ? 'bg-brand-50 text-brand-700' : 'text-ink-soft hover:bg-slate-100'
                    }`
                  }
                >
                  <Icon className="h-5 w-5" aria-hidden="true" />
                  {label}
                </NavLink>
              ))}
            </div>
          </nav>
        )}
      </header>

      <main id="asosiy-mazmun" className="flex-1">
        {children}
      </main>

      <footer className="mt-16 border-t border-slate-200 bg-white py-8">
        <div className="container-page flex flex-col items-center justify-between gap-4 text-sm text-ink-muted sm:flex-row">
          <p className="font-medium text-ink-soft">
            O‘zbek imo-ishora tili AI tarjimoni — muloqotda teng imkoniyatlar uchun.
          </p>
          <div className="flex flex-wrap items-center gap-4">
            <Link to="/kamera" className="hover:text-brand-600">Kamera tarjimasi</Link>
            <Link to="/matn" className="hover:text-brand-600">3D Avatar tarjimasi</Link>
            <Link to="/lugat" className="hover:text-brand-600">Imo-ishoralar lug‘ati</Link>
            <Link to="/haqida" className="hover:text-brand-600">Biz haqimizda</Link>
          </div>
        </div>
      </footer>

      <HistoryDrawer open={historyOpen} onClose={() => setHistoryOpen(false)} onSelectTextToSign={handleSelectText} />
    </div>
  )
}
