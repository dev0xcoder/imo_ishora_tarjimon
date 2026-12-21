import {
  ArrowRight, BookOpen, Contrast, GraduationCap, Hand, Home, Info,
  Languages, SlidersHorizontal, Type,
} from 'lucide-react'
import { startTransition, useEffect, useRef, useState } from 'react'
import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom'
import { api } from '../api/client'
import { FONT_SCALES, useAccessibility } from '../context/AccessibilityContext'
import LiquidDock from './LiquidDock'
import LiquidToggle from './LiquidToggle'
import LiquidTrack from './LiquidTrack'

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
  const [dockCompact, setDockCompact] = useState(false)
  const [pendingNav, setPendingNav] = useState(null)
  const { fontScale, highContrast, theme, setFontScale, toggleContrast, toggleTheme } = useAccessibility()
  const isDark = theme === 'dark' && !highContrast
  const settingsRef = useRef(null)
  const lastScrollY = useRef(0)
  const scrollAccum = useRef(0)
  const dockCompactRef = useRef(false)
  const location = useLocation()
  const navigate = useNavigate()
  const routeNavKey = NAV_ITEMS.find((item) => item.match(location.pathname))?.to || ''
  const activeNavKey = pendingNav ?? routeNavKey
  const pageTransitionKey = routeNavKey || location.pathname

  const setCompactSafe = (next) => {
    if (dockCompactRef.current === next) return
    dockCompactRef.current = next
    setDockCompact(next)
  }

  // Bo'sh vaqtda asosiy lug'at/status ma'lumotlarini fonda oldindan keshlash (0ms O'rganish sahifasi uchun)
  useEffect(() => {
    const timer = setTimeout(() => api.prefetchCore(), 900)
    return () => clearTimeout(timer)
  }, [])

  // Sahifa o'zgarganda oynani yopish, dock'ni kengaytirish va tepaga sakramasdan qaytish
  useEffect(() => {
    setPendingNav(null)
    setSettingsOpen(false)
    setCompactSafe(false)
    lastScrollY.current = 0
    scrollAccum.current = 0
    if (window.scrollY > 0) {
      window.scrollTo({ top: 0, left: 0, behavior: 'instant' })
    }
  }, [location.pathname])

  const handleNavGo = (to, e) => {
    if (e) {
      if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return
      e.preventDefault()
    }
    if (to === routeNavKey) {
      setCompactSafe(false)
      return
    }
    // 1) Darhol (0ms) Liquid Glass linzani yangi tugmaga silliq sirpantirish
    setPendingNav(to)
    // 2) Yangi sahifani non-blocking transition ichida ochish
    startTransition(() => {
      navigate(to)
    })
  }

  // Telefonda pastga aylantirganda pastki dock'ni silliq ixchamlashtirish (iOS hysteresis minimize-on-scroll)
  useEffect(() => {
    let ticking = false
    const evaluate = () => {
      const y = Math.max(0, window.scrollY || 0)
      const vh = window.visualViewport?.height || window.innerHeight || 0
      const sh = document.documentElement.scrollHeight || 0
      const maxScroll = Math.max(0, sh - vh)
      const delta = y - lastScrollY.current
      lastScrollY.current = y

      // Juda qisqa sahifada, tepada yoki pastki footer yonida doim keng holatda turadi
      if (maxScroll < 180 || y < 56 || y >= maxScroll - 110) {
        scrollAccum.current = 0
        setCompactSafe(false)
        return
      }

      if (delta === 0) return

      // Yo'nalish o'zgarsa jamlangan delta qayta boshlanadi (tebranish/bounce himoyasi)
      if ((delta > 0 && scrollAccum.current < 0) || (delta < 0 && scrollAccum.current > 0)) {
        scrollAccum.current = 0
      }
      scrollAccum.current += delta

      if (scrollAccum.current > 24 && y > 96) {
        scrollAccum.current = 0
        setCompactSafe(true)
      } else if (scrollAccum.current < -18) {
        scrollAccum.current = 0
        setCompactSafe(false)
      }
    }

    const onScroll = () => {
      if (ticking) return
      ticking = true
      requestAnimationFrame(() => {
        evaluate()
        ticking = false
      })
    }

    window.addEventListener('scroll', onScroll, { passive: true })
    window.addEventListener('resize', onScroll, { passive: true })
    window.visualViewport?.addEventListener('resize', onScroll, { passive: true })
    return () => {
      window.removeEventListener('scroll', onScroll)
      window.removeEventListener('resize', onScroll)
      window.visualViewport?.removeEventListener('resize', onScroll)
    }
  }, [])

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

  return (
    <div className="relative flex min-h-dvh flex-col">
      {/* Yorug' / Tungi Liquid Glass foni */}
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

      {/* Yuqori menyu: 3 ta alohida havoda suzuvchi Liquid Glass kapsulasi */}
      <header className="pointer-events-none sticky top-3 z-40 px-3 sm:top-4 sm:px-5 lg:px-6">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-2 sm:gap-3">
          {/* 1-kapsula: Brend */}
          <Link
            to="/"
            className="glass-nav pointer-events-auto flex h-[54px] min-w-0 shrink-0 items-center gap-2.5 rounded-full pl-2 pr-4 font-display text-base font-extrabold tracking-tight text-ink transition-transform duration-200 active:scale-[.98] sm:h-[58px] sm:pr-5 sm:text-[17px]"
          >
            <span className="glass-brand-mark flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-white sm:h-10 sm:w-10">
              <Hand className="h-[18px] w-[18px] sm:h-5 sm:w-5" aria-hidden="true" />
            </span>
            <span className="min-w-0 leading-tight whitespace-nowrap">
              <span className="block">Imo-ishora</span>
              <span className="block text-[10.5px] font-semibold text-brand-700 md:hidden lg:block">
                O‘zbek tarjimoni
              </span>
            </span>
          </Link>

          {/* 2-kapsula: Asosiy 4 bo'lim (Planshet va Kompyuter) — sirpanuvchi Liquid Glass linza bilan */}
          <LiquidTrack
            as="nav"
            activeKey={activeNavKey}
            scrubbable
            onSelectKey={(to) => handleNavGo(to)}
            className="glass-nav pointer-events-auto hidden h-[54px] shrink-0 items-center gap-0.5 rounded-full p-1.5 md:flex sm:h-[58px] lg:gap-1"
            aria-label="Asosiy menyu"
          >
            {NAV_ITEMS.map(({ to, label, icon: Icon }) => {
              const active = activeNavKey === to
              return (
                <NavLink
                  key={to}
                  to={to}
                  draggable={false}
                  data-liquid-key={to}
                  data-liquid-active={active ? 'true' : undefined}
                  onClick={(e) => handleNavGo(to, e)}
                  className={`inline-flex h-full select-none items-center gap-1.5 whitespace-nowrap rounded-full px-3 text-xs font-semibold transition-colors duration-200 lg:gap-2 lg:px-4 lg:text-sm ${
                    active ? 'text-brand-700' : 'text-ink-soft hover:text-ink'
                  }`}
                >
                  <Icon className="hidden h-4 w-4 shrink-0 lg:block" aria-hidden="true" />
                  {label}
                </NavLink>
              )
            })}
          </LiquidTrack>

          {/* 3-kapsula: Tungi rejim almashtirgichi va Qulaylik sozlamalari */}
          <div
            className="glass-nav pointer-events-auto relative flex h-[54px] shrink-0 items-center gap-1.5 rounded-full px-2 sm:h-[58px] sm:gap-2 sm:px-2.5"
            ref={settingsRef}
          >
            <LiquidToggle
              checked={isDark}
              onChange={toggleTheme}
              showThemeIcons
              ariaLabel={isDark ? 'Kunduzgi rejimga o‘tish' : 'Tungi Liquid Glass rejimiga o‘tish'}
              title={isDark ? 'Kunduzgi rejim' : 'Tungi rejim (Qora Liquid Glass)'}
            />

            <button
              type="button"
              onClick={() => setSettingsOpen((v) => !v)}
              aria-expanded={settingsOpen}
              aria-haspopup="dialog"
              className={`icon-btn !h-9 !w-9 sm:!h-10 sm:!w-10 ${settingsOpen || highContrast ? 'glass-nav-active' : ''}`}
              title="Ko‘rinish va qulaylik"
              aria-label="Ko‘rinish va qulaylik sozlamalari"
            >
              <SlidersHorizontal className="h-[18px] w-[18px]" />
            </button>

            {/* Qulaylik sozlamalari oynasi */}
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
                  <LiquidTrack activeKey={fontScale} className="glass-segment mt-2 grid grid-cols-3 gap-1 rounded-full p-1">
                    {FONT_SCALES.map((sc) => (
                      <button
                        key={sc}
                        type="button"
                        data-liquid-active={fontScale === sc ? 'true' : undefined}
                        onClick={() => setFontScale(sc)}
                        className={`rounded-full py-1.5 text-xs font-bold transition-colors ${
                          fontScale === sc ? 'text-brand-700' : 'text-ink-soft hover:text-ink'
                        }`}
                      >
                        {Math.round(sc * 100)}%
                      </button>
                    ))}
                  </LiquidTrack>
                </div>

                {/* Yuqori kontrast */}
                <div className="mt-3.5 flex items-center justify-between gap-3 border-t border-white/60 pt-3.5">
                  <span className="inline-flex items-center gap-2 text-sm font-semibold text-ink">
                    <Contrast className="h-4 w-4 text-brand-600" aria-hidden="true" />
                    Yuqori kontrast
                  </span>
                  <LiquidToggle
                    size="sm"
                    checked={highContrast}
                    onChange={toggleContrast}
                    ariaLabel="Yuqori kontrast rejimini yoqish yoki o‘chirish"
                  />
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
        <div key={pageTransitionKey} className="page-stage-enter">
          {children}
        </div>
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

      {/* Smartfonlar uchun 4 ta bo'limli suzuvchi Liquid Glass dock (skroll qilganda linza bilan birga silliq ixchamlashadi) */}
      <nav
        aria-label="Tezkor mobil navigatsiya"
        className="pointer-events-none fixed inset-x-3 bottom-[max(0.75rem,env(safe-area-inset-bottom))] z-40 flex justify-center md:hidden"
      >
        <LiquidDock
          items={NAV_ITEMS}
          activeKey={activeNavKey}
          compact={dockCompact}
          onSelect={handleNavGo}
        />
      </nav>
    </div>
  )
}
