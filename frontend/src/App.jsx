
import { lazy, Suspense, useEffect, useRef, useState } from 'react'
import { Routes, Route, useNavigate, Navigate } from 'react-router-dom'
import { AnimatePresence, motion } from 'motion/react'
import gsap from 'gsap'
import api from './services/api'
import { clearSession, getStoredUser } from './lib/auth'
import LogoutDialog from './components/LogoutDialog'
import { requestLogout } from './lib/logout'
import './pages/Portal.css'
import './Mobile.css'
import './Unified.css'

const Dashboard = lazy(() => import('./pages/Dashboard'))
const Accounts = lazy(() => import('./pages/admin/Accounts'))
const Enrollments = lazy(() => import('./pages/admin/Enrollments'))
const Sessions = lazy(() => import('./pages/teacher/Sessions'))
const AttendanceSelection = lazy(() => import('./pages/teacher/AttendanceSelection'))
const Attendance = lazy(() => import('./pages/teacher/Attendance'))
const AttendanceHistory = lazy(() => import('./pages/teacher/AttendanceHistory'))
const StudentDashboard = lazy(() => import('./pages/student/StudentDashboard'))

import './App.css'

const demoAccounts = [
  { role: 'Admin', email: 'admin@demo.fr', badge: 'admin-badge' },
  { role: 'Enseignant', email: 'prof@demo.fr', badge: 'teacher-badge' },
  { role: 'Étudiant', email: 'etudiant@demo.fr', badge: 'student-badge' },
]

const demoPassword = import.meta.env.VITE_DEMO_PASSWORD || ''

// Protection des pages selon le rôle
function ProtectedRoute({ allowedRoles, children }) {
  const token = localStorage.getItem('access_token')
  const user = getStoredUser()

  if (!token || !user) {
    return <Navigate to="/" replace />
  }

  if (!allowedRoles.includes(user.role)) {
    return <Navigate to="/unauthorized" replace />
  }

  return children
}

// Page accès non autorisé
function Unauthorized() {
  const navigate = useNavigate()

  function logout() {
    requestLogout(() => {
      clearSession()
      navigate('/', { replace: true })
    })
  }

  return (
    <div style={{ padding: 40 }}>
      <h1>Accès non autorisé</h1>
      <p>Cette page n'est pas accessible avec votre rôle.</p>
      <button onClick={logout}>Se déconnecter</button>
    </div>
  )
}

// Page de connexion
function LoginPage() {
  const navigate = useNavigate()
  const pageRef = useRef(null)
  const visualRef = useRef(null)

  const [showPassword, setShowPassword] = useState(false)
  const [message, setMessage] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [loading, setLoading] = useState(false)

  useEffect(() => {
    const media = gsap.matchMedia()
    media.add('(prefers-reduced-motion: no-preference)', () => {
      gsap.from('.login-reveal', {
        y: 24,
        opacity: 0,
        duration: 0.8,
        stagger: 0.08,
        ease: 'power3.out',
      })

      gsap.to('.login-orbit', {
        rotate: 360,
        duration: 28,
        repeat: -1,
        ease: 'none',
      })

      gsap.to('.login-glow', {
        x: 18,
        y: -12,
        duration: 5,
        repeat: -1,
        yoyo: true,
        ease: 'sine.inOut',
      })

      const handleMove = event => {
        const { innerWidth, innerHeight } = window
        const x = (event.clientX / innerWidth - 0.5) * 12
        const y = (event.clientY / innerHeight - 0.5) * 12
        gsap.to(visualRef.current, { x, y, duration: 0.8, ease: 'power2.out' })
      }

      window.addEventListener('pointermove', handleMove)
      return () => window.removeEventListener('pointermove', handleMove)
    }, pageRef)

    const handleUnauthorized = () => navigate('/', { replace: true })
    window.addEventListener('auth:unauthorized', handleUnauthorized)

    return () => {
      media.revert()
      window.removeEventListener('auth:unauthorized', handleUnauthorized)
    }
  }, [navigate])

  const handleSubmit = async (event) => {
    event.preventDefault()
    setMessage('')
    setLoading(true)

    try {
      const response = await api.post('/login', {
        email,
        password,
      })

      localStorage.setItem('access_token', response.data.access_token)
      localStorage.setItem('user', JSON.stringify(response.data.user))

      const role = response.data.user.role

      if (role === 'admin') {
        navigate('/dashboard')
      } else if (role === 'enseignant') {
        navigate('/sessions')
      } else if (role === 'etudiant') {
        navigate('/absences')
      } else {
        setMessage('Rôle utilisateur non reconnu.')
      }

    } catch (error) {
      setMessage(
        error.response?.data?.detail ||
        'Impossible de contacter le serveur. Vérifie que le backend fonctionne.'
      )
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="app-layout" ref={pageRef}>
      <main className="login-section">
        <div className="login-container">

          <div className="brand login-reveal">
            <div className="brand-icon">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor"
                strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M10 6h10M10 12h10M10 18h10" />
                <path d="m3.5 6 1.5 1.5L7.5 5M3.5 12l1.5 1.5L7.5 11M3.5 18l1.5 1.5L7.5 17" />
              </svg>
            </div>
            <span>Présence</span>
          </div>

          <div className="login-heading login-reveal">
            <span className="login-kicker">Espace sécurisé</span>
            <h1>Bon retour.</h1>
            <p>
              Retrouvez vos cours, vos séances et les données d’assiduité.
            </p>
          </div>

          <form
            className="login-form login-reveal"
            onSubmit={handleSubmit}
          >

            <div className="form-group">
              <label htmlFor="email">Email</label>
              <input
                id="email"
                type="email"
                placeholder="prenom.nom@ecole.fr"
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
              />
            </div>

            <div className="form-group">
              <div className="password-label">
                <label htmlFor="password">Mot de passe</label>

                <button
                  type="button"
                  className="toggle-password"
                  onClick={() => setShowPassword(!showPassword)}
                  aria-label={showPassword ? 'Masquer le mot de passe' : 'Afficher le mot de passe'}
                >
                  {showPassword ? 'Masquer' : 'Afficher'}
                </button>
              </div>

              <input
                id="password"
                type={showPassword ? 'text' : 'password'}
                placeholder="••••••••"
                autoComplete="current-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
              />
            </div>

            <AnimatePresence mode="wait">
              {message && (
                <motion.p
                  className="login-message"
                  role="alert"
                  initial={{ opacity: 0, y: -8 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -8 }}
                >
                  {message}
                </motion.p>
              )}
            </AnimatePresence>

            <button
              type="submit"
              className="login-button"
              disabled={loading}
            >
              {loading ? 'Connexion en cours...' : 'Se connecter'}
            </button>

          </form>

          <section className="demo-section login-reveal">
            <div className="demo-heading">
              <span />
              <h2>Choisir un espace</h2>
              <span />
            </div>

            <div className="demo-cards">
              {demoAccounts.map(account => (
                <button
                  key={account.email}
                  type="button"
                  className="demo-card"
                  onClick={() => {
                    setEmail(account.email)
                    setPassword(demoPassword)
                  }}
                >
                  <span className={`role-badge ${account.badge}`}>{account.role}</span>
                  <span>{account.email}</span>
                </button>
              ))}
            </div>
          </section>

        </div>
      </main>

      <aside className="presentation-section">
        <div className="login-glow" />
        <div className="login-orbit login-orbit-one" />
        <div className="login-orbit login-orbit-two" />
        <div className="presentation-container" ref={visualRef}>

          <div className="presentation-heading">
            <h2>Une application, trois espaces</h2>
            <p>
              Chaque compte ouvre l'espace de son rôle, avec seulement
              ce dont il a besoin.
            </p>
          </div>

          <div className="role-list">

            <div className="role-card">
              <div className="role-icon admin-icon">▣</div>
              <div>
                <h3>Admin</h3>
                <p>Crée les cours et les comptes, inscrit les étudiants.</p>
              </div>
            </div>

            <div className="role-card">
              <div className="role-icon teacher-icon">☷</div>
              <div>
                <h3>Enseignant</h3>
                <p>Fait l'appel : présent, absent ou en retard.</p>
              </div>
            </div>

            <div className="role-card">
              <div className="role-icon student-icon">▤</div>
              <div>
                <h3>Étudiant</h3>
                <p>Consulte ses absences et leur nombre par cours.</p>
              </div>
            </div>

          </div>
        </div>
      </aside>
    </div>
  )
}

// Routes principales
function App() {
  const [logoutRequest, setLogoutRequest] = useState(null)

  useEffect(() => {
    function handleLogoutRequest(event) {
      setLogoutRequest(() => event.detail?.onConfirm || null)
    }

    window.addEventListener('auth:logout-request', handleLogoutRequest)
    return () => window.removeEventListener('auth:logout-request', handleLogoutRequest)
  }, [])

  function confirmLogout() {
    if (logoutRequest) {
      logoutRequest()
    } else {
      clearSession()
      window.location.assign('/')
    }
    setLogoutRequest(null)
  }

  return (
    <>
    <Suspense fallback={<div className="route-loading" role="status">Chargement de l’espace…</div>}>
      <Routes>

      {/* Connexion */}
      <Route path="/" element={<LoginPage />} />

      {/* Espace administrateur */}
      <Route
        path="/dashboard"
        element={
          <ProtectedRoute allowedRoles={['admin']}>
            <Dashboard />
          </ProtectedRoute>
        }
      />

      <Route
        path="/accounts"
        element={
          <ProtectedRoute allowedRoles={['admin']}>
            <Accounts />
          </ProtectedRoute>
        }
      />

      <Route
        path="/inscriptions"
        element={
          <ProtectedRoute allowedRoles={['admin']}>
            <Enrollments />
          </ProtectedRoute>
        }
      />

      {/* Espace enseignant */}
      <Route
        path="/sessions"
        element={
          <ProtectedRoute allowedRoles={['admin', 'enseignant']}>
            <Sessions />
          </ProtectedRoute>
        }
      />

      <Route
        path="/appel"
        element={
          <ProtectedRoute allowedRoles={['admin', 'enseignant']}>
            <AttendanceSelection />
          </ProtectedRoute>
        }
      />

      <Route
        path="/appel/:sessionId"
        element={
          <ProtectedRoute allowedRoles={['admin', 'enseignant']}>
            <Attendance />
          </ProtectedRoute>
        }
      />

      {/* Accès refusé */}
      <Route path="/unauthorized" element={<Unauthorized />} />

      {/* Route inconnue */}
      <Route path="*" element={<Navigate to="/" replace />} />


<Route
  path="/historique-appels"
  element={
    <ProtectedRoute allowedRoles={['admin', 'enseignant']}>
      <AttendanceHistory />
    </ProtectedRoute>
  }
/>

{/* Espace étudiant */}
<Route
  path="/absences"
  element={
    <ProtectedRoute allowedRoles={['etudiant']}>
      <StudentDashboard />
    </ProtectedRoute>
  }
/>

<Route
  path="/mes-cours"
  element={
    <ProtectedRoute allowedRoles={['etudiant']}>
      <StudentDashboard />
    </ProtectedRoute>
  }
/>

<Route
  path="/historique-presence"
  element={
    <ProtectedRoute allowedRoles={['etudiant']}>
      <StudentDashboard />
    </ProtectedRoute>
  }
/>

      </Routes>
    </Suspense>
    <LogoutDialog
      open={Boolean(logoutRequest)}
      onCancel={() => setLogoutRequest(null)}
      onConfirm={confirmLogout}
    />
    </>
  )
}

export default App
