import { useState } from 'react'
import { Routes, Route, useNavigate, Navigate } from 'react-router-dom'
import api from './services/api'
import Dashboard from './pages/Dashboard'
import './App.css'
import Accounts from './pages/admin/Accounts'
import Enrollments from './pages/admin/Enrollments'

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

if (['admin', 'enseignant', 'etudiant'].includes(role)) {
  navigate('/dashboard')
} else {
  setMessage('Rôle utilisateur non reconnu.')
}
    } catch (error) {
      const errorMessage =
        error.response?.data?.detail ||
        "Impossible de contacter le serveur. Vérifie que le backend fonctionne."

      setMessage(errorMessage)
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
  onChange={(event) => setEmail(event.target.value)}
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
  onChange={(event) => setPassword(event.target.value)}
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
              <div className="role-icon admin-icon">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor"
                  strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M4 4h11a3 3 0 0 1 3 3v13H7a3 3 0 0 1-3-3z" />
                  <path d="M4 17a3 3 0 0 1 3-3h11" />
                </svg>
              </div>
              <div>
                <h3>Admin</h3>
                <p>Crée les cours et les comptes, inscrit les étudiants.</p>
              </div>
            </div>

            <div className="role-card">
              <div className="role-icon teacher-icon">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor"
                  strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M10 6h10M10 12h10M10 18h10" />
                  <path d="m3.5 6 1.5 1.5L7.5 5M3.5 12l1.5 1.5L7.5 11M3.5 18l1.5 1.5L7.5 17" />
                </svg>
              </div>
              <div>
                <h3>Enseignant</h3>
                <p>Fait l'appel d'une séance : présent, absent ou en retard.</p>
              </div>
            </div>

            <div className="role-card">
              <div className="role-icon student-icon">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor"
                  strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M4 20V10M10 20V4M16 20v-7M21 20H3" />
                </svg>
              </div>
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
function App() {
  return (
    <Routes>
      <Route path="/" element={<LoginPage />} />
      <Route path="/dashboard" element={<Dashboard />} />
      <Route path="*" element={<Navigate to="/" replace />} />
      <Route path="/accounts" element={<Accounts />} />
      <Route path="/inscriptions" element={<Enrollments />} />
    </Routes>
  )
}

export default App
