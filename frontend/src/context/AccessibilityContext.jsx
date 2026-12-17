import { createContext, useContext, useEffect, useState } from 'react'

const AccessibilityContext = createContext(null)

const STORAGE_KEY = 'imo_a11y_v1'
export const FONT_SCALES = [1, 1.12, 1.25]

export function AccessibilityProvider({ children }) {
  const [prefs, setPrefs] = useState(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || '{}')
      return {
        fontScale: saved.fontScale || 1,
        highContrast: !!saved.highContrast,
        theme: saved.theme === 'dark' ? 'dark' : 'light',
      }
    } catch {
      return { fontScale: 1, highContrast: false, theme: 'light' }
    }
  })

  useEffect(() => {
    const root = document.documentElement
    const isDark = prefs.theme === 'dark' && !prefs.highContrast
    root.style.setProperty('--font-scale', String(prefs.fontScale))
    root.classList.remove('pastel')
    root.classList.toggle('high-contrast', prefs.highContrast)
    root.classList.toggle('dark', isDark)
    const metaTheme = document.querySelector('meta[name="theme-color"]')
    if (metaTheme) {
      metaTheme.setAttribute('content', prefs.highContrast ? '#ffffff' : isDark ? '#0a0d12' : '#edf3fd')
    }
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(prefs))
    } catch {
      /* ignore */
    }
  }, [prefs])

  const setFontScale = (scale) => {
    if (FONT_SCALES.includes(scale)) {
      setPrefs((p) => ({ ...p, fontScale: scale }))
    }
  }

  const cycleFont = () => {
    const idx = FONT_SCALES.indexOf(prefs.fontScale)
    setPrefs((p) => ({ ...p, fontScale: FONT_SCALES[(idx + 1) % FONT_SCALES.length] }))
  }

  const toggleContrast = () => setPrefs((p) => ({ ...p, highContrast: !p.highContrast }))

  const setTheme = (nextTheme) => {
    const normalized = nextTheme === 'dark' ? 'dark' : 'light'
    setPrefs((p) => ({ ...p, theme: normalized, highContrast: false }))
  }

  const toggleTheme = () => {
    setPrefs((p) => ({
      ...p,
      theme: p.theme === 'dark' ? 'light' : 'dark',
      highContrast: false,
    }))
  }

  return (
    <AccessibilityContext.Provider
      value={{ ...prefs, setFontScale, cycleFont, toggleContrast, setTheme, toggleTheme }}
    >
      {children}
    </AccessibilityContext.Provider>
  )
}

export const useAccessibility = () => useContext(AccessibilityContext)
