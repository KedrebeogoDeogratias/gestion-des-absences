
import { useEffect, useMemo, useState } from 'react'
import { useNavigate, Navigate } from 'react-router-dom'
import api from '../services/api'
import './Dashboard.css'

// Récupération des données du tableau de bord
async function fetchDashboardData() {
  const [coursesResponse, teachersResponse] = await Promise.all([
    api.get('/courses'),
    api.get('/users', { params: { role: 'enseignant' } }),
  ])

  return {
    courses: coursesResponse.data,
    teachers: teachersResponse.data,
  }
}

function getErrorMessage(err, fallback) {
  const detail = err.response?.data?.detail

  if (typeof detail === 'string') return detail
  if (Array.isArray(detail)) {
    return detail.map(item => item.msg).join(', ')
  }

  return fallback
}

function AppIcon({ name, size = 20 }) {
  const common = {
    width: size,
    height: size,
    viewBox: '0 0 24 24',
    fill: 'none',
    stroke: 'currentColor',
    strokeWidth: 1.8,
    strokeLinecap: 'round',
    strokeLinejoin: 'round',
    'aria-hidden': true,
  }

  const paths = {
    book: (
      <>
        <path d="M12 7v14" />
        <path d="M3 18V5a2 2 0 0 1 2-2h3a4 4 0 0 1 4 4 4 4 0 0 1 4-4h3a2 2 0 0 1 2 2v13" />
        <path d="M3 18a2 2 0 0 0 2 2h3a4 4 0 0 1 4 2 4 4 0 0 1 4-2h3a2 2 0 0 0 2-2" />
      </>
    ),
    user: (
      <>
        <circle cx="12" cy="8" r="4" />
        <path d="M5 21a7 7 0 0 1 14 0" />
      </>
    ),
    clipboard: (
      <>
        <rect x="5" y="4" width="14" height="17" rx="2" />
        <path d="M9 4.5V3h6v1.5" />
        <path d="m8 12 2 2 5-5" />
        <path d="M8 17h8" />
      </>
    ),
    trash: (
      <>
        <path d="M3 6h18" />
        <path d="M8 6V4h8v2" />
        <path d="m19 6-1 14H6L5 6" />
        <path d="M10 11v5M14 11v5" />
      </>
    ),
    edit: (
      <>
        <path d="m15 5 4 4" />
        <path d="M4 20l4-.8L19 8a2.8 2.8 0 0 0-4-4L4 15z" />
      </>
    ),
  }

  return <svg {...common}>{paths[name]}</svg>
}

function Dashboard() {
  const navigate = useNavigate()
  const user = JSON.parse(localStorage.getItem('user') || 'null')

  const [courses, setCourses] = useState([])
  const [teachers, setTeachers] = useState([])
  const [query, setQuery] = useState('')
  const [showForm, setShowForm] = useState(false)
  const [draftName, setDraftName] = useState('')
  const [draftTeacher, setDraftTeacher] = useState('')
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')

  // Chargement initial des données
  useEffect(() => {
    let cancelled = false

    async function initialLoad() {
      try {
        const result = await fetchDashboardData()

        if (!cancelled) {
          setCourses(result.courses)
          setTeachers(result.teachers)

          if (result.teachers.length > 0) {
            setDraftTeacher(String(result.teachers[0].id))
          }

          setError('')
        }
      } catch (err) {
        if (!cancelled) {
          setError(
            getErrorMessage(err, 'Impossible de charger les cours.')
          )
        }
      } finally {
        if (!cancelled) {
          setLoading(false)
        }
      }
    }

    if (user?.role === 'admin') {
      initialLoad()
    }

    return () => {
      cancelled = true
    }
  }, [user?.role])

  // Actualiser les données après une action
  async function loadData() {
    try {
      setLoading(true)
      setError('')

      const result = await fetchDashboardData()

      setCourses(result.courses)
      setTeachers(result.teachers)

      if (result.teachers.length > 0) {
        setDraftTeacher(current =>
          current || String(result.teachers[0].id)
        )
      }
    } catch (err) {
      setError(
        getErrorMessage(err, 'Impossible de charger les cours.')
      )
    } finally {
      setLoading(false)
    }
  }

  const filteredCourses = useMemo(() => {
    const search = query.trim().toLowerCase()

    return courses.filter(course =>
      course.name.toLowerCase().includes(search) ||
      course.teacher.name.toLowerCase().includes(search)
    )
  }, [courses, query])

  const teachersCount = new Set(
    courses.map(course => course.teacher.id)
  ).size

  const sessionsCount = courses.reduce(
    (total, course) => total + course.session_count,
    0
  )

  const handleLogout = () => {
    localStorage.removeItem('access_token')
    localStorage.removeItem('user')
    navigate('/')
  }

  const handleAddCourse = async event => {
    event.preventDefault()
    setError('')
    setMessage('')

    if (!draftName.trim()) {
      setError('Veuillez saisir le nom du cours.')
      return
    }

    if (!draftTeacher) {
      setError('Veuillez sélectionner un enseignant.')
      return
    }

    try {
      setSaving(true)

      await api.post('/courses', {
        name: draftName.trim(),
        teacher_id: Number(draftTeacher),
      })

      setDraftName('')
      setShowForm(false)
      setMessage('Cours créé avec succès.')

      await loadData()
    } catch (err) {
      setError(
        getErrorMessage(err, 'La création du cours a échoué.')
      )
    } finally {
      setSaving(false)
    }
  }

  const handleDelete = async course => {
    if (
      !window.confirm(
        `Voulez-vous vraiment supprimer le cours "${course.name}" ?`
      )
    ) {
      return
    }

    setError('')
    setMessage('')

    try {
      await api.delete(`/courses/${course.id}`)

      setMessage('Cours supprimé avec succès.')
      await loadData()
    } catch (err) {
      setError(
        getErrorMessage(err, 'La suppression du cours a échoué.')
      )
    }
  }

  const handleEdit = async course => {
    const newName = window.prompt('Nom du cours :', course.name)

    if (newName === null || !newName.trim()) return

    const teacherOptions = teachers
      .map(teacher => `${teacher.id}: ${teacher.name}`)
      .join('\n')

    const newTeacherId = window.prompt(
      `Identifiant du nouvel enseignant :\n${teacherOptions}`,
      String(course.teacher.id)
    )

    if (newTeacherId === null) return

    const teacher = teachers.find(
      item => item.id === Number(newTeacherId)
    )

    if (!teacher) {
      setError('Identifiant enseignant invalide.')
      return
    }

    try {
      setError('')
      setMessage('')

      await api.put(`/courses/${course.id}`, {
        name: newName.trim(),
        teacher_id: teacher.id,
      })

      setMessage('Cours modifié avec succès.')
      await loadData()
    } catch (err) {
      setError(
        getErrorMessage(err, 'La modification du cours a échoué.')
      )
    }
  }

  const handleExport = () => {
    const headers = [
      'Cours',
      'Enseignant',
      'Étudiants inscrits',
      'Séances',
    ]

    const rows = courses.map(course => [
      course.name,
      course.teacher.name,
      course.student_count,
      course.session_count,
    ])

    const csv = [headers, ...rows]
      .map(row =>
        row
          .map(value =>
            `"${String(value).replaceAll('"', '""')}"`
          )
          .join(';')
      )
      .join('\n')

    const blob = new Blob(['\uFEFF' + csv], {
      type: 'text/csv;charset=utf-8;',
    })

    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')

    link.href = url
    link.download = 'cours.csv'
    link.click()

    URL.revokeObjectURL(url)
  }

  if (!user) return <Navigate to="/" replace />

  if (user.role !== 'admin') {
    return (
      <main className="dashboard-unauthorized">
        <h1>Accès non autorisé</h1>
        <p>Cette page est réservée aux administrateurs.</p>
        <button onClick={handleLogout}>Se déconnecter</button>
      </main>
    )
  }

  return (
    <div className="admin-layout">
      <aside className="admin-sidebar">
        <div className="sidebar-brand">
          <div className="sidebar-logo">
            <svg
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <path d="M10 6h10M10 12h10M10 18h10" />
              <path d="M3.5 6l1.5 1.5L7.5 5M3.5 12l1.5 1.5L7.5 11M3.5 18l1.5 1.5L7.5 17" />
            </svg>
          </div>
          <span>Suivi des absences</span>
        </div>

        <div className="sidebar-navigation">
          <span className="sidebar-label">Administration</span>

          <button className="sidebar-link active">
            <AppIcon name="book" size={21} />
            Cours
          </button>

          <button
            className="sidebar-link"
            onClick={() => navigate('/accounts')}
          >
            <AppIcon name="user" size={21} />
            Comptes
          </button>

          <button
            className="sidebar-link"
            onClick={() => navigate('/inscriptions')}
          >
            <AppIcon name="clipboard" size={21} />
            Inscriptions
          </button>
        </div>

        <div className="sidebar-user">
          <div className="user-avatar">
            {(user.name || 'AD')
              .split(' ')
              .map(part => part[0])
              .join('')
              .slice(0, 2)
              .toUpperCase()}
          </div>

          <div className="sidebar-user-info">
            <strong>{user.name}</strong>
            <span>Administrateur</span>
          </div>

          <button
            className="logout-icon"
            onClick={handleLogout}
            title="Se déconnecter"
          >
            ↪
          </button>
        </div>
      </aside>

      <main className="admin-main">
        <div className="admin-content">
          <header className="admin-header">
            <div>
              <h1>Cours</h1>
              <p>Créez les cours et attribuez-les à un enseignant.</p>
            </div>

            <div className="header-actions">
              <button
                className="export-button"
                onClick={handleExport}
              >
                ↓ Exporter CSV
              </button>

              <button
                className="new-course-button"
                onClick={() => setShowForm(!showForm)}
              >
                + Nouveau cours
              </button>
            </div>
          </header>

          {error && (
            <div className="dashboard-alert error">{error}</div>
          )}

          {message && (
            <div className="dashboard-alert success">{message}</div>
          )}

          <section className="stats-grid">
            <article className="stat-card">
              <span>Cours</span>
              <strong>{courses.length}</strong>
            </article>

            <article className="stat-card">
              <span>Enseignants assignés</span>
              <strong>{teachersCount}</strong>
            </article>

            <article className="stat-card">
              <span>Séances programmées</span>
              <strong>{sessionsCount}</strong>
            </article>
          </section>

          {showForm && (
            <form
              className="course-form"
              onSubmit={handleAddCourse}
            >
              <h2>Nouveau cours</h2>

              <div className="course-form-fields">
                <div className="field">
                  <label htmlFor="course-name">Nom du cours</label>
                  <input
                    id="course-name"
                    value={draftName}
                    onChange={event =>
                      setDraftName(event.target.value)
                    }
                    placeholder="Ex. Algorithmique"
                    required
                  />
                </div>

                <div className="field">
                  <label htmlFor="course-teacher">Enseignant</label>
                  <select
                    id="course-teacher"
                    value={draftTeacher}
                    onChange={event =>
                      setDraftTeacher(event.target.value)
                    }
                    required
                  >
                    <option value="">Choisir un enseignant</option>

                    {teachers.map(teacher => (
                      <option key={teacher.id} value={teacher.id}>
                        {teacher.name}
                      </option>
                    ))}
                  </select>
                </div>

                <button
                  type="button"
                  className="cancel-button"
                  onClick={() => setShowForm(false)}
                >
                  Annuler
                </button>

                <button
                  className="new-course-button"
                  type="submit"
                  disabled={saving}
                >
                  {saving ? 'Création...' : 'Créer le cours'}
                </button>
              </div>

              {teachers.length === 0 && (
                <p>
                  Aucun enseignant disponible. Créez d'abord un compte enseignant.
                </p>
              )}
            </form>
          )}

          <section className="courses-section">
            <div className="courses-toolbar">
              <h2>Tous les cours</h2>

              <input
                type="search"
                placeholder="⌕  Rechercher un cours ou un enseignant"
                value={query}
                onChange={event => setQuery(event.target.value)}
              />
            </div>

            <div className="table-wrapper">
              <table className="courses-table">
                <thead>
                  <tr>
                    <th>Cours</th>
                    <th>Enseignant</th>
                    <th>Étudiants inscrits</th>
                    <th>Séances</th>
                    <th className="actions-heading">Actions</th>
                  </tr>
                </thead>

                <tbody>
                  {loading ? (
                    <tr>
                      <td colSpan="5">Chargement des cours...</td>
                    </tr>
                  ) : (
                    filteredCourses.map(course => (
                      <tr key={course.id}>
                        <td>
                          <div className="course-name-cell">
                            <span className="course-initial">
                              {course.name.slice(0, 2).toUpperCase()}
                            </span>
                            <strong>{course.name}</strong>
                          </div>
                        </td>

                        <td>{course.teacher.name}</td>
                        <td>{course.student_count}</td>
                        <td>{course.session_count}</td>

                        <td className="course-actions">
                          <button
                            className="edit-action"
                            title="Modifier"
                            onClick={() => handleEdit(course)}
                          >
                            <AppIcon name="edit" size={19} />
                          </button>

                          <button
                            className="delete-action"
                            title="Supprimer"
                            onClick={() => handleDelete(course)}
                          >
                            <AppIcon name="trash" size={19} />
                          </button>
                        </td>
                      </tr>
                    ))
                  )}

                  {!loading && filteredCourses.length === 0 && (
                    <tr>
                      <td colSpan="5" className="empty-message">
                        Aucun cours ne correspond à votre recherche.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </section>
        </div>
      </main>
    </div>
  )
}

export default Dashboard
