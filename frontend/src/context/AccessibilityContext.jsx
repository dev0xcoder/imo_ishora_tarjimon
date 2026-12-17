import { createContext, useContext, useEffect, useState } from 'react'

const AccessibilityContext = createContext(null)

const STORAGE_KEY = 'imo_a11y_v1'
export const FONT_SCALES = [1, 1.12, 1.25]

export function AccessibilityProvider({ children }) {
  const [prefs, setPrefs] = useState(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || '{}')
      return { fontScale: saved.fontScale || 1, highContrast: !!saved.highContrast }
    } catch {
      return { fontScale: 1, highContrast: false }
    }
  })

  useEffect(() => {
    document.documentElement.style.setProperty('--font-scale', String(prefs.fontScale))
    document.documentElement.classList.toggle('high-contrast', prefs.highContrast)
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

  return (
    <AccessibilityContext.Provider value={{ ...prefs, setFontScale, cycleFont, toggleContrast }}>
      {children}
    </AccessibilityContext.Provider>
  )
}

export const useAccessibility = () => useContext(AccessibilityContext)
