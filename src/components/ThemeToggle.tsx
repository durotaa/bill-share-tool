import { useEffect, useState } from 'react'

type Theme = 'light' | 'dark'

// index.html applies the saved choice before the page is drawn, using the same key.
const KEY = 'bill-share-theme'
const deviceDark = window.matchMedia('(prefers-color-scheme: dark)')
const deviceTheme = (): Theme => (deviceDark.matches ? 'dark' : 'light')

/** Follows the device until someone picks a mode, then remembers it on this device. */
export function ThemeToggle() {
  const [theme, setTheme] = useState<Theme>(() => (document.documentElement.dataset.theme as Theme) ?? deviceTheme())

  useEffect(() => {
    const follow = () => !document.documentElement.dataset.theme && setTheme(deviceTheme())
    deviceDark.addEventListener('change', follow)
    return () => deviceDark.removeEventListener('change', follow)
  }, [])

  const next: Theme = theme === 'dark' ? 'light' : 'dark'
  const change = () => {
    document.documentElement.dataset.theme = next
    setTheme(next)
    try {
      localStorage.setItem(KEY, next)
    } catch {
      /* The choice lasts until the page is closed. */
    }
  }

  return (
    <button className="theme" aria-label={`Switch to ${next} mode`} title={`Switch to ${next} mode`} onClick={change}>
      <svg viewBox="0 0 24 24" aria-hidden="true">
        {theme === 'dark' ? (
          <path d="M12 16a4 4 0 1 0 0-8 4 4 0 0 0 0 8M12 2.5v2M12 19.5v2M2.5 12h2M19.5 12h2M5.3 5.3l1.4 1.4M17.3 17.3l1.4 1.4M5.3 18.7l1.4-1.4M17.3 6.7l1.4-1.4" />
        ) : (
          <path d="M20 14.5A8.5 8.5 0 0 1 9.5 4a8.5 8.5 0 1 0 10.5 10.5" />
        )}
      </svg>
    </button>
  )
}
