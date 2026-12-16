
import { useEffect, useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import api from '../../services/api'
import { clearSession, getStoredUser } from '../../lib/auth'
import { requestLogout } from '../../lib/logout'
import SidebarNote from '../../components/SidebarNote'
import './Enrollments.css'
import '../Portal.css'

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
    courses: <><path d="M4 4h11a3 3 0 0 1 3 3v13H7a3 3 0 0 1-3-3z" /><path d="M4 17a3 3 0 0 1 3-3h11" /></>,
    accounts: <><circle cx="9" cy="8" r="3.5" /><path d="M2.5 20a6.5 6.5 0 0 1 13 0M16 4.5a3.5 3.5 0 0 1 0 7M18 14.5a6.5 6.5 0 0 1 3.5 5.5" /></>,
    enrollments: <><path d="M8 5h12M8 12h12M8 19h12" /><path d="m3 5 1 1 2-2M3 12l1 1 2-2M3 19l1 1 2-2" /></>,
    logout: <><path d="M15 4h3a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-3M10 16l-4-4 4-4M6 12h10" /></>,
    trash: <><path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13" /></>,
    plus: <><path d="M12 5v14M5 12h14" /></>,
    search: <><circle cx="10.5" cy="10.5" r="6.5" /><path d="m16 16 5 5" /></>,
  }

  return <svg {...common}>{paths[name]}</svg>
}

export default function Enrollments() {
  const navigate = useNavigate()
  const currentUser = getStoredUser() || {}
  const currentUserRole = currentUser.role

  const [courses, setCourses] = useState([])
  const [users, setUsers] = useState([])
  const [selectedCourse, setSelectedCourse] = useState('')
  const [enrolled, setEnrolled] = useState([])
  const [search, setSearch] = useState('')
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')

  // Chargement initial des cours et des étudiants
  useEffect(() => {
    if (currentUserRole !== 'admin') {
      navigate('/')
      return
    }

    let cancelled = false

    async function initialize() {
      try {
        const [coursesResponse, usersResponse] = await Promise.all([
          api.get('/courses'),
          api.get('/users', { params: { role: 'etudiant' } }),
        ])

        if (cancelled) return

        setCourses(coursesResponse.data)
        setUsers(usersResponse.data)

        if (coursesResponse.data.length > 0) {
          setSelectedCourse(previous => {
            if (
              previous &&
              coursesResponse.data.some(
                course => String(course.id) === previous
              )
            ) {
              return previous
            }

            return String(coursesResponse.data[0].id)
          })
        } else {
          setSelectedCourse('')
          setEnrolled([])
        }

        setError('')
      } catch (err) {
        if (!cancelled) {
          setError(
            err.response?.data?.detail ||
            'Impossible de charger les données.'
          )
        }
      } finally {
        if (!cancelled) {
          setLoading(false)
        }
      }
    }

    initialize()

    return () => {
      cancelled = true
    }
  }, [currentUserRole, navigate])

  // Charger les étudiants inscrits au cours sélectionné
  useEffect(() => {
    if (!selectedCourse) return

    let cancelled = false

    async function refreshEnrolled() {
      try {
        const response = await api.get(
          `/courses/${selectedCourse}/students`
        )

        if (!cancelled) {
          setEnrolled(response.data)
          setError('')
        }
      } catch (err) {
        if (!cancelled) {
          setError(
            err.response?.data?.detail ||
            'Impossible de charger les inscriptions.'
          )
        }
      }
    }

    refreshEnrolled()

    return () => {
      cancelled = true
    }
  }, [selectedCourse])

  // Identifiants des étudiants déjà inscrits
  const enrolledIds = useMemo(
    () => new Set(enrolled.map(student => student.id)),
    [enrolled]
  )

  // Étudiants disponibles après recherche
  const availableStudents = useMemo(() => {
    const term = search.trim().toLowerCase()

    return users.filter(student => {
      const notEnrolled = !enrolledIds.has(student.id)

      const matches = !term ||
        student.name.toLowerCase().includes(term) ||
        student.email.toLowerCase().includes(term)

      return notEnrolled && matches
    })
  }, [users, enrolledIds, search])

  // Inscrire un étudiant
  async function enrollStudent(student) {
    if (!selectedCourse) return

    try {
      setSaving(true)
      setError('')
      setMessage('')

      await api.post(`/courses/${selectedCourse}/students`, {
        student_id: student.id,
      })

      setMessage(`${student.name} a été inscrit(e) au cours.`)

      const response = await api.get(
        `/courses/${selectedCourse}/students`
      )

      setEnrolled(response.data)
    } catch (err) {
      setError(
        err.response?.data?.detail ||
        "L'inscription a échoué."
      )
    } finally {
      setSaving(false)
    }
  }

  // Retirer un étudiant du cours
  async function removeStudent(student) {
    if (!window.confirm(`Retirer ${student.name} de ce cours ?`)) return

    try {
      setError('')
      setMessage('')

      await api.delete(
        `/courses/${selectedCourse}/students/${student.id}`
      )

      setMessage(`${student.name} a été retiré(e) du cours.`)

      const response = await api.get(
        `/courses/${selectedCourse}/students`
      )

      setEnrolled(response.data)
    } catch (err) {
      setError(
        err.response?.data?.detail ||
        'La suppression a échoué.'
      )
    }
  }

  // Déconnexion
  function logout() {
    requestLogout(() => {
      clearSession()
      navigate('/', { replace: true })
    })
  }

  return (
    <div className="enrollments-layout">
      <aside className="enrollments-sidebar">

        <div className="enrollments-brand">
          <div className="enrollments-brand-icon">
            <Icon name="enrollments" />
          </div>
          <span>Présence</span>
        </div>

        <div className="enrollments-navigation">
          <span className="enrollments-nav-title">
            ESPACE DE TRAVAIL
          </span>

          <button
            className="enrollments-nav-item"
            onClick={() => navigate('/dashboard')}
          >
            <Icon name="courses" /> Cours
          </button>

          <button
            className="enrollments-nav-item"
            onClick={() => navigate('/accounts')}
          >
            <Icon name="accounts" /> Comptes
          </button>

          <button className="enrollments-nav-item active">
            <Icon name="enrollments" /> Inscriptions
          </button>
        </div>

        <SidebarNote />

        <div className="enrollments-profile">
          <div className="enrollments-profile-avatar">AD</div>

          <div className="enrollments-profile-info">
            <strong>{currentUser.name || 'Admin démo'}</strong>
            <span>Administrateur</span>
          </div>

          <button
            className="enrollments-logout"
            onClick={logout}
            title="Se déconnecter"
          >
            <Icon name="logout" size={18} />
          </button>
        </div>
      </aside>

      <main className="enrollments-main">
        <div className="enrollments-content">

          <header className="enrollments-header">
            <h1>Inscriptions</h1>
            <p>Gérez les étudiants inscrits à chaque cours.</p>
          </header>

          {error && (
            <div className="enrollments-alert error">
              {error}
            </div>
          )}

          {message && (
            <div className="enrollments-alert success">
              {message}
            </div>
          )}

          <section className="enrollments-course-card">
            <label htmlFor="enrollment-course">
              Sélectionner un cours
            </label>

            <select
              id="enrollment-course"
              value={selectedCourse}
              onChange={event => {
                setSelectedCourse(event.target.value)
                setMessage('')
                setError('')
              }}
            >
              {courses.length === 0 && (
                <option value="">Aucun cours disponible</option>
              )}

              {courses.map(course => (
                <option key={course.id} value={course.id}>
                  {course.name} — {course.teacher.name}
                </option>
              ))}
            </select>
          </section>

          {loading ? (
            <div className="enrollments-loading">
              Chargement des inscriptions...
            </div>
          ) : (
            <div className="enrollments-columns">

              {/* ÉTUDIANTS INSCRITS */}
              <section className="enrollments-list-card">

                <div className="enrollments-card-header">
                  <div>
                    <h2>Étudiants inscrits</h2>
                    <p>
                      {enrolled.length} étudiant(s) dans ce cours
                    </p>
                  </div>
                </div>

                {enrolled.length === 0 ? (
                  <div className="enrollments-empty">
                    Aucun étudiant inscrit à ce cours.
                  </div>
                ) : (
                  <div className="enrollments-student-list">
                    {enrolled.map(student => (
                      <div
                        className="enrollments-student-row"
                        key={student.id}
                      >
                        <div className="enrollments-student-avatar">
                          {student.name
                            .split(' ')
                            .map(part => part[0])
                            .join('')
                            .slice(0, 2)
                            .toUpperCase()}
                        </div>

                        <div className="enrollments-student-info">
                          <strong>{student.name}</strong>
                          <span>{student.email}</span>
                        </div>

                        <button
                          className="enrollments-remove-button"
                          title="Retirer de ce cours"
                          onClick={() => removeStudent(student)}
                        >
                          <Icon name="trash" size={17} />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </section>

              {/* AJOUTER UN ÉTUDIANT */}
              <section className="enrollments-add-card">

                <div className="enrollments-card-header">
                  <div>
                    <h2>Ajouter un étudiant</h2>
                    <p>
                      Recherchez un étudiant pour l'inscrire.
                    </p>
                  </div>
                </div>

                <div className="enrollments-search">
                  <Icon name="search" size={18} />

                  <input
                    value={search}
                    onChange={event => setSearch(event.target.value)}
                    placeholder="Nom ou adresse email..."
                  />
                </div>

                <div className="enrollments-available-list">
                  {availableStudents.length === 0 ? (
                    <div className="enrollments-empty">
                      Aucun étudiant disponible.
                    </div>
                  ) : (
                    availableStudents.map(student => (
                      <div
                        className="enrollments-student-row"
                        key={student.id}
                      >
                        <div className="enrollments-student-avatar">
                          {student.name
                            .split(' ')
                            .map(part => part[0])
                            .join('')
                            .slice(0, 2)
                            .toUpperCase()}
                        </div>

                        <div className="enrollments-student-info">
                          <strong>{student.name}</strong>
                          <span>{student.email}</span>
                        </div>

                        <button
                          className="enrollments-add-button"
                          title="Inscrire cet étudiant"
                          disabled={saving}
                          onClick={() => enrollStudent(student)}
                        >
                          <Icon name="plus" size={18} />
                        </button>
                      </div>
                    ))
                  )}
                </div>
              </section>

            </div>
          )}
        </div>
      </main>
    </div>
  )
}
