
import { useEffect, useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import api from '../../services/api'
import { clearSession, getStoredUser } from '../../lib/auth'
import { requestLogout } from '../../lib/logout'
import SidebarNote from '../../components/SidebarNote'
import './Accounts.css'
import '../Portal.css'

const roles = {
  admin: { label: 'Admin', bg: '#F3EEFF', color: '#5B34B5' },
  enseignant: { label: 'Enseignant', bg: '#E3F4F8', color: '#0B6178' },
  etudiant: { label: 'Étudiant', bg: '#EDF1FF', color: '#2F4AC0' },
}

function Icon({ name, size = 19 }) {
  const common = {
    width: size,
    height: size,
    viewBox: '0 0 24 24',
    fill: 'none',
    stroke: 'currentColor',
    strokeWidth: 2,
    strokeLinecap: 'round',
    strokeLinejoin: 'round',
    'aria-hidden': true,
  }

  const paths = {
    logo: (
      <>
        <path d="M10 6h10M10 12h10M10 18h10" />
        <path d="m3.5 6 1.5 1.5L7.5 5M3.5 12l1.5 1.5L7.5 11M3.5 18l1.5 1.5L7.5 17" />
      </>
    ),
    courses: (
      <>
        <path d="M4 4h11a3 3 0 0 1 3 3v13H7a3 3 0 0 1-3-3z" />
        <path d="M4 17a3 3 0 0 1 3-3h11" />
      </>
    ),
    accounts: (
      <>
        <circle cx="9" cy="8" r="3.5" />
        <path d="M2.5 20a6.5 6.5 0 0 1 13 0M16 4.5a3.5 3.5 0 0 1 0 7M18 14.5a6.5 6.5 0 0 1 3.5 5.5" />
      </>
    ),
    enrollments: (
      <>
        <circle cx="9" cy="8" r="3.5" />
        <path d="M2.5 20a6.5 6.5 0 0 1 13 0M19 8v6M16 11h6" />
      </>
    ),
    logout: (
      <>
        <path d="M15 4h3a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-3M10 16l-4-4 4-4M6 12h10" />
      </>
    ),
    edit: <path d="M4 20h4L19 9l-4-4L4 16z" />,
    trash: (
      <>
        <path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13" />
      </>
    ),
  }

  return <svg {...common}>{paths[name]}</svg>
}

export default function Accounts() {
  const navigate = useNavigate()

  const currentUser = getStoredUser() || {}

  const [users, setUsers] = useState([])
  const [filter, setFilter] = useState('all')
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [role, setRole] = useState('etudiant')
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)

  // Chargement initial des utilisateurs
  useEffect(() => {
    let cancelled = false

    async function initialLoad() {
      if (currentUser.role !== 'admin') {
        navigate('/')
        return
      }

      try {
        const response = await api.get('/users')

        if (!cancelled) {
          setUsers(response.data)
          setError('')
        }
      } catch (err) {
        if (!cancelled) {
          setError(
            err.response?.data?.detail ||
            'Impossible de charger les comptes.'
          )
        }
      } finally {
        if (!cancelled) {
          setLoading(false)
        }
      }
    }

    initialLoad()

    return () => {
      cancelled = true
    }
  }, [currentUser.role, navigate])

  // Actualiser la liste après une opération
  async function loadUsers() {
    try {
      setLoading(true)

      const response = await api.get('/users')

      setUsers(response.data)
      setError('')
    } catch (err) {
      setError(
        err.response?.data?.detail ||
        'Impossible de charger les comptes.'
      )
    } finally {
      setLoading(false)
    }
  }

  const filteredUsers = useMemo(
    () => users.filter(
      user => filter === 'all' || user.role === filter
    ),
    [users, filter]
  )

  async function createAccount(event) {
    event.preventDefault()
    setMessage('')
    setError('')

    if (!name.trim() || !email.trim() || !password) {
      setError('Veuillez remplir tous les champs.')
      return
    }

    try {
      setSaving(true)

      await api.post('/users', {
        name: name.trim(),
        email: email.trim(),
        password,
        role,
      })

      setName('')
      setEmail('')
      setPassword('')
      setRole('etudiant')
      setMessage('Compte créé avec succès.')

      await loadUsers()
    } catch (err) {
      setError(
        err.response?.data?.detail ||
        'La création du compte a échoué.'
      )
    } finally {
      setSaving(false)
    }
  }

  async function deleteAccount(user) {
    if (
      !window.confirm(
        `Voulez-vous vraiment supprimer le compte de ${user.name} ?`
      )
    ) {
      return
    }

    setError('')
    setMessage('')

    try {
      await api.delete(`/users/${user.id}`)
      setMessage('Compte supprimé.')
      await loadUsers()
    } catch (err) {
      setError(
        err.response?.data?.detail ||
        'Impossible de supprimer ce compte.'
      )
    }
  }

  async function editAccount(user) {
    const newName = window.prompt('Nom complet :', user.name)

    if (newName === null || !newName.trim()) return

    const newEmail = window.prompt('Adresse email :', user.email)

    if (newEmail === null || !newEmail.trim()) return

    try {
      await api.put(`/users/${user.id}`, {
        name: newName.trim(),
        email: newEmail.trim(),
      })

      setMessage('Compte modifié avec succès.')
      setError('')
      await loadUsers()
    } catch (err) {
      setError(
        err.response?.data?.detail ||
        'La modification du compte a échoué.'
      )
    }
  }

  function logout() {
    requestLogout(() => {
      clearSession()
      navigate('/', { replace: true })
    })
  }

  return (
    <div className="accounts-layout">
      <aside className="accounts-sidebar">
        <div className="accounts-brand">
          <div className="accounts-brand-icon">
            <Icon name="logo" />
          </div>
          <span>Présence</span>
        </div>

        <div className="accounts-navigation">
          <span className="accounts-nav-title">ESPACE DE TRAVAIL</span>

          <button
            className="accounts-nav-item"
            onClick={() => navigate('/dashboard')}
          >
            <Icon name="courses" /> Cours
          </button>

          <button className="accounts-nav-item active">
            <Icon name="accounts" /> Comptes
          </button>

          <button
            className="accounts-nav-item"
            onClick={() => navigate('/inscriptions')}
          >
            <Icon name="enrollments" /> Inscriptions
          </button>
        </div>

        <SidebarNote />

        <div className="accounts-profile">
          <div className="accounts-profile-avatar">AD</div>

          <div className="accounts-profile-info">
            <strong>{currentUser.name || 'Admin démo'}</strong>
            <span>Administrateur</span>
          </div>

          <button
            className="accounts-logout"
            onClick={logout}
            title="Se déconnecter"
          >
            <Icon name="logout" size={18} />
          </button>
        </div>
      </aside>

      <main className="accounts-main">
        <div className="accounts-content">
          <header className="accounts-header">
            <h1>Comptes</h1>
            <p>
              Créez les comptes des enseignants et des étudiants.
              Le mot de passe est chiffré à l'enregistrement.
            </p>
          </header>

          {(error || message) && (
            <div className={`accounts-alert ${error ? 'error' : 'success'}`}>
              {error || message}
            </div>
          )}

          <div className="accounts-columns">
            <section className="accounts-table-card">
              <div className="accounts-table-header">
                <h2>
                  Utilisateurs <span>({filteredUsers.length})</span>
                </h2>

                <div className="accounts-filter-tabs">
                  {[
                    ['all', 'Tous'],
                    ['admin', 'Admins'],
                    ['enseignant', 'Enseignants'],
                    ['etudiant', 'Étudiants'],
                  ].map(([value, label]) => (
                    <button
                      key={value}
                      className={filter === value ? 'selected' : ''}
                      onClick={() => setFilter(value)}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="accounts-table-scroll">
                <table className="accounts-table">
                  <thead>
                    <tr>
                      <th>Nom</th>
                      <th>Email</th>
                      <th>Rôle</th>
                      <th className="actions-heading">Actions</th>
                    </tr>
                  </thead>

                  <tbody>
                    {loading ? (
                      <tr>
                        <td colSpan="4" className="accounts-empty">
                          Chargement des comptes...
                        </td>
                      </tr>
                    ) : filteredUsers.length === 0 ? (
                      <tr>
                        <td colSpan="4" className="accounts-empty">
                          Aucun utilisateur trouvé.
                        </td>
                      </tr>
                    ) : (
                      filteredUsers.map(user => {
                        const meta = roles[user.role] || { label: 'Inactif', bg: '#EDF0F4', color: '#667085' }

                        const initials = user.name
                          .split(' ')
                          .map(part => part[0])
                          .join('')
                          .slice(0, 2)
                          .toUpperCase()

                        return (
                          <tr key={user.id}>
                            <td>
                              <div className="accounts-name-cell">
                                <span
                                  className="accounts-avatar"
                                  style={{
                                    background: meta.bg,
                                    color: meta.color,
                                  }}
                                >
                                  {initials}
                                </span>
                                <strong>{user.name}</strong>
                              </div>
                            </td>

                            <td className="accounts-email">{user.email}</td>

                            <td>
                              <span
                                className="accounts-role"
                                style={{
                                  background: meta.bg,
                                  color: meta.color,
                                }}
                              >
                                {meta.label}
                              </span>
                            </td>

                            <td className="accounts-actions">
                              <button
                                title="Modifier le compte"
                                onClick={() => editAccount(user)}
                              >
                                <Icon name="edit" size={17} />
                              </button>

                              <button
                                className="delete"
                                title="Supprimer le compte"
                                onClick={() => deleteAccount(user)}
                              >
                                <Icon name="trash" size={17} />
                              </button>
                            </td>
                          </tr>
                        )
                      })
                    )}
                  </tbody>
                </table>
              </div>
            </section>

            <form
              className="accounts-create-card"
              onSubmit={createAccount}
            >
              <div>
                <h2>Créer un compte</h2>
                <p>L'utilisateur se connecte ensuite avec cet email.</p>
              </div>

              <label htmlFor="account-name">Nom complet</label>
              <input
                id="account-name"
                value={name}
                onChange={event => setName(event.target.value)}
                placeholder="Prénom Nom"
              />

              <label htmlFor="account-email">Email</label>
              <input
                id="account-email"
                type="email"
                value={email}
                onChange={event => setEmail(event.target.value)}
                placeholder="prenom.nom@ecole.fr"
              />

              <label htmlFor="account-password">
                Mot de passe provisoire
              </label>
              <input
                id="account-password"
                type="password"
                value={password}
                onChange={event => setPassword(event.target.value)}
                placeholder="8 caractères minimum"
                minLength={6}
              />

              <fieldset className="accounts-role-field">
                <legend>Rôle</legend>

                <div className="accounts-role-options">
                  {Object.entries(roles).map(([value, meta]) => (
                    <button
                      type="button"
                      key={value}
                      className={role === value ? 'chosen' : ''}
                      style={
                        role === value
                          ? {
                              background: meta.bg,
                              color: meta.color,
                              borderColor: meta.color,
                            }
                          : {}
                      }
                      onClick={() => setRole(value)}
                    >
                      {meta.label}
                    </button>
                  ))}
                </div>
              </fieldset>

              <button
                className="accounts-create-button"
                type="submit"
                disabled={saving}
              >
                {saving ? 'Création...' : 'Créer le compte'}
              </button>
            </form>
          </div>
        </div>
      </main>
    </div>
  )
}
