// Apariencia de la app: Automático (sigue al celular), Claro u Oscuro. Se guarda en este dispositivo.
export type ThemeMode = 'auto' | 'claro' | 'oscuro'
const KEY = 'tgmd-tema'
const media = typeof window !== 'undefined' ? window.matchMedia('(prefers-color-scheme: dark)') : null

export function themeMode(): ThemeMode {
  try { const v = localStorage.getItem(KEY); return v === 'claro' || v === 'oscuro' ? v : 'auto' } catch { return 'auto' }
}

function apply() {
  const mode = themeMode()
  const dark = mode === 'oscuro' || (mode === 'auto' && !!media?.matches)
  document.documentElement.dataset.theme = dark ? 'dark' : 'light'
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', dark ? '#15233A' : '#1F3A5F')
}

export function setThemeMode(m: ThemeMode) {
  try { localStorage.setItem(KEY, m) } catch { /* sin almacenamiento */ }
  apply()
}

export function initTheme() {
  apply()
  media?.addEventListener('change', apply)
}
