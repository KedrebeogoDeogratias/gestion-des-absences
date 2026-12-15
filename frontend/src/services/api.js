import axios from 'axios'

// En production, le navigateur et l'API partagent la même origine : Nginx sert
// la page puis relaie /api/* vers le backend (voir frontend/nginx.conf). Une
// URL absolue vers 127.0.0.1:8000 ne fonctionnerait pas sur le VPS, où seul le
// port 80 est ouvert. VITE_API_URL permet de viser une autre API si besoin.
const api = axios.create({
  baseURL: import.meta.env.VITE_API_URL ?? '/api',
  headers: {
    'Content-Type': 'application/json',
  },
})

api.interceptors.request.use((config) => {
  const token = localStorage.getItem('access_token')

  if (token) {
    config.headers.Authorization = `Bearer ${token}`
  }

  return config
})

export default api
