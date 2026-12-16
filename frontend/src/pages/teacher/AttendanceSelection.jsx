import { useEffect, useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import api from '../../services/api'
import { clearSession, getStoredUser } from '../../lib/auth'
import { requestLogout } from '../../lib/logout'
import PortalIcon from '../../components/PortalIcon'
import SidebarNote from '../../components/SidebarNote'
import './Teacher.css'
import '../Portal.css'

export default function AttendanceSelection() {
  const navigate = useNavigate()
  const user = getStoredUser()
  const [sessions, setSessions] = useState([])
  const [courseId, setCourseId] = useState('all')
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  function getLocalDate() {
    const parts = Object.fromEntries(new Intl.DateTimeFormat('fr-FR', {
      timeZone: 'Europe/Paris', year: 'numeric', month: '2-digit', day: '2-digit',
    }).formatToParts(new Date()).map(part => [part.type, part.value]))
    return `${parts.year}-${parts.month}-${parts.day}`
  }

  useEffect(() => {
    let cancelled = false

    async function loadSessions() {
      try {
        const response = await api.get('/sessions')

        if (!cancelled) {
          setSessions(response.data)
          setError('')
        }
      } catch (err) {
        if (!cancelled) {
          const detail = err.response?.data?.detail
          setError(
            (typeof detail === 'string' && detail) ||
            "Impossible de charger les séances pour l'appel."
          )
        }
      } finally {
        if (!cancelled) {
          setLoading(false)
        }
      }
    }

    loadSessions()

    return () => {
      cancelled = true
    }
  }, [])

  const courses = useMemo(() => {
    const uniqueCourses = new Map()
    sessions.forEach(session => uniqueCourses.set(session.course.id, session.course))
    return [...uniqueCourses.values()].sort((a, b) => a.name.localeCompare(b.name, 'fr'))
  }, [sessions])

  const availableSessions = useMemo(() => {
    const today = getLocalDate()

    return sessions
      .filter(session =>
        session.date === today &&
        (courseId === 'all' || String(session.course.id) === courseId)
      )
      .sort((a, b) =>
        b.date.localeCompare(a.date) ||
        b.start_time.localeCompare(a.start_time)
      )
  }, [sessions, courseId])

  function logout() {
    requestLogout(() => {
      clearSession()
      navigate('/', { replace: true })
    })
  }

  function formatDate(date) {
    return new Date(`${date}T12:00:00`).toLocaleDateString('fr-FR', {
      weekday: 'long',
      day: 'numeric',
      month: 'long',
    })
  }

  const initials = user?.name
    ? user.name.split(' ').map(part => part[0]).slice(0, 2).join('').toUpperCase()
    : 'EN'

  return (
    <div className="teacher-layout">
      <aside className="teacher-sidebar">
        <div className="teacher-brand">
          <span className="brand-icon">✓</span>
          <strong>Présence</strong>
        </div>

        <div className="teacher-nav-title">ESPACE DE TRAVAIL</div>

        <button
          className="teacher-nav"
          onClick={() => navigate('/sessions')}
        >
          <PortalIcon name="sessions" size={18} />
          <span>Mes séances</span>
        </button>

        <button
          className="teacher-nav active"
          aria-current="page"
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

        <div className="teacher-profile">
          <div className="teacher-avatar">{initials}</div>
          <div className="teacher-profile-info">
            <strong>{user?.name || 'Enseignant'}</strong>
            <small>Enseignant</small>
          </div>
          <button
            className="teacher-logout"
            onClick={logout}
            title="Se déconnecter"
            aria-label="Se déconnecter"
          >
            <PortalIcon name="logout" size={18} />
          </button>
        </div>
      </aside>

      <main className="teacher-main">
        <header className="teacher-header">
          <div>
            <h1>Choisir une séance</h1>
            <p>Sélectionnez une séance prévue aujourd’hui pour saisir l’appel.</p>
          </div>
        </header>

        {error && <div className="teacher-error" role="alert">{String(error)}</div>}

        <div className="teacher-filters">
          <select
            value={courseId}
            onChange={event => setCourseId(event.target.value)}
            aria-label="Filtrer par cours"
          >
            <option value="all">Tous les cours</option>
            {courses.map(course => (
              <option key={course.id} value={course.id}>
                {course.name}
              </option>
            ))}
          </select>
        </div>

        {loading ? (
          <div className="teacher-card teacher-empty" role="status">
            Chargement des séances...
          </div>
        ) : availableSessions.length === 0 ? (
          <div className="teacher-card teacher-empty">
            <h2>Aucune séance disponible</h2>
            <p>Les séances apparaîtront ici à leur date de début.</p>
            <button
              className="teacher-secondary"
              onClick={() => navigate('/sessions')}
            >
              Consulter mes séances
            </button>
          </div>
        ) : (
          <div className="teacher-session-list">
            {availableSessions.map(session => (
              <article className="teacher-card teacher-session" key={session.id}>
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
                      ? 'Appel enregistré · modifiable'
                      : 'Appel à effectuer'}
                  </small>
                </div>

                <div className="teacher-session-actions">
                  <button
                    className="teacher-primary"
                    onClick={() => navigate(`/appel/${session.id}`)}
                  >
                    {session.attendance_done ? 'Modifier l’appel' : 'Faire l’appel'}
                  </button>
                </div>
              </article>
            ))}
          </div>
        )}
      </main>
    </div>
  )
}
