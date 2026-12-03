/**
 * Light / dark mode (Cyclo tools standard). public/theme.js sets the starting
 * theme before the page draws; this switches it and remembers the choice:
 * on *.cyclogroup.space in a cookie every Cyclo app reads, otherwise in this browser.
 */
import { create } from 'zustand'

export type Theme = 'light' | 'dark'

const current = (): Theme => (typeof document !== 'undefined' && document.documentElement.dataset.theme === 'dark' ? 'dark' : 'light')

export function sharedCookieDomain(hostname: string): string | null {
  return hostname === 'cyclogroup.space' || hostname.endsWith('.cyclogroup.space') ? '.cyclogroup.space' : null
}

export const useTheme = create<{ theme: Theme; setTheme: (t: Theme) => void }>((set) => ({
  theme: current(),
  setTheme: (theme) => {
    document.documentElement.dataset.theme = theme
    try {
      localStorage.setItem('cyclo-theme', theme)
    } catch {
      /* private window: still switches for this visit */
    }
    const domain = sharedCookieDomain(location.hostname)
    if (domain) document.cookie = `cyclo_theme=${theme}; Domain=${domain}; Path=/; Max-Age=31536000; SameSite=Lax; Secure`
    set({ theme })
  },
}))
