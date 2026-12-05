
import { useState } from 'react'
import { Routes, Route, useNavigate, Navigate } from 'react-router-dom'
import api from './services/api'

import Dashboard from './pages/Dashboard'
import Accounts from './pages/admin/Accounts'
import Enrollments from './pages/admin/Enrollments'
import Sessions from './pages/teacher/Sessions'
import Attendance from './pages/teacher/Attendance'
import AttendanceHistory from './pages/teacher/AttendanceHistory'
import StudentDashboard from './pages/student/StudentDashboard' 

import './App.css'

// Protection des pages selon le rôle
function ProtectedRoute({ allowedRoles, children }) {
  const token = localStorage.getItem('access_token')
  const user = JSON.parse(localStorage.getItem('user') || 'null')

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
    localStorage.removeItem('access_token')
    localStorage.removeItem('user')
    navigate('/')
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

  const [showPassword, setShowPassword] = useState(false)
  const [message, setMessage] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [loading, setLoading] = useState(false)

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
    <div className="app-layout">
      <main className="login-section">
        <div className="login-container">

          <div className="brand">
            <div className="brand-icon">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor"
                strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M10 6h10M10 12h10M10 18h10" />
                <path d="m3.5 6 1.5 1.5L7.5 5M3.5 12l1.5 1.5L7.5 11M3.5 18l1.5 1.5L7.5 17" />
              </svg>
            </div>
            <span>Suivi des absences</span>
          </div>

          <div className="login-heading">
            <h1>Connexion</h1>
            <p>
              Accédez à votre espace avec votre email et votre mot de passe.
            </p>
          </div>

          <form className="login-form" onSubmit={handleSubmit}>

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

            {message && (
              <p className="login-message" role="status">
                {message}
              </p>
            )}

            <button
              type="submit"
              className="login-button"
              disabled={loading}
            >
              {loading ? 'Connexion en cours...' : 'Se connecter'}
            </button>

          </form>

          <section className="demo-section">
            <div className="demo-heading">
              <span />
              <h2>Comptes de démonstration</h2>
              <span />
            </div>

            <div className="demo-cards">
              <div className="demo-card">
                <span className="role-badge admin-badge">Admin</span>
                <span>admin@demo.fr</span>
              </div>

              <div className="demo-card">
                <span className="role-badge teacher-badge">Enseignant</span>
                <span>prof@demo.fr</span>
              </div>

              <div className="demo-card">
                <span className="role-badge student-badge">Étudiant</span>
                <span>etudiant@demo.fr</span>
              </div>
            </div>
          </section>

        </div>
      </main>

      <aside className="presentation-section">
        <div className="presentation-container">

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
  return (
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

    </Routes>
  )
}

export default App
