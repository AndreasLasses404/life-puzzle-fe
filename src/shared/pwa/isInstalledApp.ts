/** True when the app was opened from the home screen (PWA standalone mode), not in a browser tab. */
export function isInstalledApp(): boolean {
  // iOS Safari before 16.4 only reports this through the non-standard navigator.standalone.
  const iosStandalone = (navigator as Navigator & { standalone?: boolean }).standalone === true
  return iosStandalone || window.matchMedia('(display-mode: standalone)').matches
}
