import { createContext, useContext, useEffect, useState } from 'react'

const AccessibilityContext = createContext(null)

const STORAGE_KEY = 'imo_a11y_v1'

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

  const cycleFont = () => {
    const scales = [1, 1.12, 1.25]
    const idx = scales.indexOf(prefs.fontScale)
    setPrefs((p) => ({ ...p, fontScale: scales[(idx + 1) % scales.length] }))
  }

  const toggleContrast = () => setPrefs((p) => ({ ...p, highContrast: !p.highContrast }))

  return (
    <AccessibilityContext.Provider value={{ ...prefs, cycleFont, toggleContrast }}>
      {children}
    </AccessibilityContext.Provider>
  )
}

export const useAccessibility = () => useContext(AccessibilityContext)
