export function getStoredUser() {
  try {
    const value = localStorage.getItem('user')
    return value ? JSON.parse(value) : null
  } catch {
    return null
  }
}

export function clearSession() {
  localStorage.removeItem('access_token')
  localStorage.removeItem('user')
}
