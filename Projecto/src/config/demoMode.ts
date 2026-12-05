// Configuración de modo de demostración explícito para desarrollo
const DEMO_MODE_STORAGE_KEY = 'rf_demo_mode_explicit';

export function isDemoModeEnabled(): boolean {
  if (typeof window === 'undefined') return false;
  return localStorage.getItem(DEMO_MODE_STORAGE_KEY) === 'true';
}

export function setDemoMode(enabled: boolean): void {
  if (typeof window === 'undefined') return;
  if (enabled) {
    localStorage.setItem(DEMO_MODE_STORAGE_KEY, 'true');
  } else {
    localStorage.removeItem(DEMO_MODE_STORAGE_KEY);
  }
  // Notificar a la aplicación del cambio de modo
  window.dispatchEvent(new CustomEvent('rf:demo-mode-changed', { detail: { enabled } }));
}
