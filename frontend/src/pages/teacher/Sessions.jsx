
import { useCallback, useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import api from '../../services/api'
import { clearSession, getStoredUser } from '../../lib/auth'
import { requestLogout } from '../../lib/logout'
import PortalIcon from '../../components/PortalIcon'
import SidebarNote from '../../components/SidebarNote'
import './Teacher.css'
import '../Portal.css'

function getLocalDate() {
  const parts = Object.fromEntries(new Intl.DateTimeFormat('fr-FR', {
    timeZone: 'Europe/Paris', year: 'numeric', month: '2-digit', day: '2-digit',
  }).formatToParts(new Date()).map(part => [part.type, part.value]))
  return `${parts.year}-${parts.month}-${parts.day}`
}

export default function Sessions() {
  const navigate = useNavigate()
  const user = getStoredUser()

  const [sessions, setSessions] = useState([])
  const [courses, setCourses] = useState([])
  const [courseId, setCourseId] = useState('all')
  const [period, setPeriod] = useState('upcoming')
  const [showForm, setShowForm] = useState(false)
  const [form, setForm] = useState({
    course_id: '',
    date: '',
    start_time: '09:00',
    end_time: '12:00',
  })
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(true)

  // Déconnexion
  function handleLogout() {
    requestLogout(() => {
      clearSession()
      navigate('/', { replace: true })
    })
  }

  // Vérifier si la date de la séance est atteinte
  function canTakeAttendance(session) {
    return session.date === getLocalDate()
  }

  // Récupérer les séances et les cours sans modifier directement le state
  const requestData = useCallback(async () => {
    const [sessionsRes, coursesRes] = await Promise.all([
      api.get('/sessions', {
        params: {
          ...(courseId !== 'all' ? { course_id: courseId } : {}),
          ...(period !== 'all' ? { period } : {}),
        },
      }),
      api.get('/courses'),
    ])

    return {
      sessions: sessionsRes.data,
      courses: coursesRes.data,
    }
  }, [courseId, period])

  // Charger les données lorsque les filtres changent
  useEffect(() => {
    let cancelled = false

    async function fetchData() {
      try {
        const result = await requestData()

        if (!cancelled) {
          setSessions(result.sessions)
          setCourses(result.courses)
          setError('')
        }
      } catch (err) {
        if (!cancelled) {
          setError(
            err.response?.data?.detail ||
            'Impossible de charger les séances.'
          )
        }
      } finally {
        if (!cancelled) {
          setLoading(false)
        }
      }
    }

    fetchData()

    return () => {
      cancelled = true
    }
  }, [requestData])

  // Actualiser les données après une création ou une suppression
  async function loadData() {
    try {
      setLoading(true)
      setError('')

      const result = await requestData()

      setSessions(result.sessions)
      setCourses(result.courses)
    } catch (err) {
      setError(
        err.response?.data?.detail ||
        'Impossible de charger les séances.'
      )
    } finally {
      setLoading(false)
    }
  }

  // Créer une séance
  async function createSession(e) {
    e.preventDefault()
    setError('')

    if (form.date < getLocalDate()) {
      setError('Impossible de créer cette séance : la date sélectionnée est déjà passée.')
      return
    }

    try {
      await api.post('/sessions', {
        ...form,
        course_id: Number(form.course_id),
        end_time: form.end_time || null,
      })

      setShowForm(false)

      setForm({
        course_id: '',
        date: '',
        start_time: '09:00',
        end_time: '12:00',
      })

      await loadData()
    } catch (err) {
      setError(
        err.response?.data?.detail ||
        'Erreur lors de la création de la séance.'
      )
    }
  }

  // Supprimer une séance
  async function deleteSession(id) {
    if (!window.confirm('Voulez-vous vraiment supprimer cette séance ?')) {
      return
    }

    try {
      setError('')
      await api.delete(`/sessions/${id}`)
      await loadData()
    } catch (err) {
      setError(
        err.response?.data?.detail ||
        'Impossible de supprimer la séance.'
      )
    }
  }

  // Formater la date
  function formatDate(date) {
    return new Date(`${date}T12:00:00`).toLocaleDateString('fr-FR', {
      weekday: 'long',
      day: 'numeric',
      month: 'long',
    })
  }

  return (
    <div className="teacher-layout">

      {/* MENU LATÉRAL */}
      <aside className="teacher-sidebar">

        <div className="teacher-brand">
          <span className="brand-icon">✓</span>
          <strong>Présence</strong>
        </div>

        <div className="teacher-nav-title">
          ESPACE DE TRAVAIL
        </div>

        <button
          className="teacher-nav active"
          onClick={() => navigate('/sessions')}
        >
          <PortalIcon name="sessions" size={18} />
          <span>Mes séances</span>
        </button>

        <button
          className="teacher-nav"
          onClick={() => navigate('/appel')}
        >
          <PortalIcon name="attendance" size={18} />
          <span>Faire l’appel</span>
        </button>

        <button
          className="teacher-nav"
          onClick={() => navigate('/historique-appels')}
        >
          <PortalIcon name="history" size={18} />
          <span>Historique des appels</span>
        </button>

        <SidebarNote />

        {/* PROFIL ET DÉCONNEXION */}
        <div className="teacher-profile">

          <div className="teacher-avatar">
            {user?.name
              ? user.name
                  .split(' ')
                  .map(part => part[0])
                  .slice(0, 2)
                  .join('')
                  .toUpperCase()
              : 'EN'}
          </div>

          <div className="teacher-profile-info">
            <strong>{user?.name || 'Enseignant'}</strong>
            <small>Enseignant</small>
          </div>

          <button
            className="teacher-logout"
            onClick={handleLogout}
            title="Se déconnecter"
            aria-label="Se déconnecter"
          >
            <PortalIcon name="logout" size={18} />
          </button>

        </div>
      </aside>

      {/* CONTENU PRINCIPAL */}
      <main className="teacher-main">

        <header className="teacher-header">
          <div>
            <h1>Mes séances</h1>
            <p>Choisissez une séance pour faire l'appel.</p>
          </div>

          <button
            className="teacher-primary"
            onClick={() => setShowForm(!showForm)}
          >
            + Nouvelle séance
          </button>
        </header>

        {error && (
          <div className="teacher-error">
            {String(error)}
          </div>
        )}

        {/* FORMULAIRE DE CRÉATION */}
        {showForm && (
          <form
            className="teacher-card teacher-form"
            onSubmit={createSession}
          >
            <h2>Nouvelle séance</h2>

            <div className="teacher-form-grid">

              <label>
                Cours

                <select
                  required
                  value={form.course_id}
                  onChange={e =>
                    setForm({ ...form, course_id: e.target.value })
                  }
                >
                  <option value="">Choisir un cours</option>

                  {courses.map(course => (
                    <option key={course.id} value={course.id}>
                      {course.name}
                    </option>
                  ))}
                </select>
              </label>

              <label>
                Date

                <input
                  required
                  type="date"
                  min={getLocalDate()}
                  value={form.date}
                  onChange={e => {
                    const date = e.target.value
                    setForm({ ...form, date })
                    setError(
                      date < getLocalDate()
                        ? 'Impossible de créer cette séance : la date sélectionnée est déjà passée.'
                        : ''
                    )
                  }}
                />
              </label>

              <label>
                Heure de début

                <input
                  required
                  type="time"
                  value={form.start_time}
                  onChange={e =>
                    setForm({ ...form, start_time: e.target.value })
                  }
                />
              </label>

              <label>
                Heure de fin

                <input
                  type="time"
                  value={form.end_time}
                  onChange={e =>
                    setForm({ ...form, end_time: e.target.value })
                  }
                />
              </label>

            </div>

            <div className="teacher-actions">

              <button
                type="button"
                className="teacher-secondary"
                onClick={() => setShowForm(false)}
              >
                Annuler
              </button>

              <button
                className="teacher-primary"
                type="submit"
              >
                Créer
              </button>

            </div>
          </form>
        )}

        {/* FILTRES */}
        <div className="teacher-filters">

          <select
            value={courseId}
            onChange={e => setCourseId(e.target.value)}
          >
            <option value="all">Tous les cours</option>

            {courses.map(course => (
              <option key={course.id} value={course.id}>
                {course.name}
              </option>
            ))}
          </select>

          <select
            value={period}
            onChange={e => setPeriod(e.target.value)}
          >
            <option value="upcoming">À venir</option>
            <option value="past">Passées</option>
            <option value="all">Toutes les séances</option>
          </select>

        </div>

        <h2 className="teacher-section-title">
          {period === 'past'
            ? 'Séances passées'
            : period === 'all'
              ? 'Toutes les séances'
              : 'Séances à venir'}
        </h2>

        {/* LISTE DES SÉANCES */}
        {loading ? (
          <p>Chargement des séances...</p>
        ) : sessions.length === 0 ? (
          <div className="teacher-card teacher-empty">
            Aucune séance trouvée.
          </div>
        ) : (

          <div className="teacher-session-list">

            {sessions.map(session => {
              const attendanceAvailable = canTakeAttendance(session)

              return (
                <article
                  className="teacher-card teacher-session"
                  key={session.id}
                >

                  <div className="teacher-date">
                    <span>
                      {new Date(`${session.date}T12:00:00`)
                        .toLocaleDateString('fr-FR', { month: 'short' })}
                    </span>

                    <strong>
                      {new Date(`${session.date}T12:00:00`).getDate()}
                    </strong>
                  </div>

                  <div className="teacher-session-info">

                    <strong>{session.course.name}</strong>

                    <span>
                      {formatDate(session.date)}
                      {' · '}
                      {session.start_time}
                      {' – '}
                      {session.end_time || '—'}
                      {' · '}
                      {session.student_count} étudiants
                    </span>

                    <small>
                      {session.attendance_done
                        ? 'Appel enregistré'
                        : attendanceAvailable
                          ? 'Appel à faire'
                          : session.date < getLocalDate()
                            ? 'Séance passée · Appel indisponible'
                            : 'Séance future · Appel indisponible'}
                    </small>

                  </div>

                  <div className="teacher-session-actions">

                    {attendanceAvailable ? (
                      <button
                        className="teacher-primary"
                        onClick={() => navigate(`/appel/${session.id}`)}
                      >
                        {session.attendance_done
                          ? 'Consulter / Modifier'
                          : "Faire l'appel"}
                      </button>
                    ) : (
                      <button
                        className="teacher-secondary"
                        disabled
                        title="L'appel sera disponible à partir de la date de la séance."
                      >
                        Appel indisponible
                      </button>
                    )}

                    <button
                      className="teacher-delete"
                      onClick={() => deleteSession(session.id)}
                    >
                      Supprimer
                    </button>

                  </div>

                </article>
              )
            })}

          </div>
        )}

      </main>
    </div>
  )
}
