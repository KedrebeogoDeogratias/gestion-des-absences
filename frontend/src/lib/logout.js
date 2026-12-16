export function requestLogout(onConfirm) {
  window.dispatchEvent(new CustomEvent('auth:logout-request', {
    detail: { onConfirm },
  }))
}
