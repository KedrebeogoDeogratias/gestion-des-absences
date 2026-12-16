
import { useEffect, useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import api from '../../services/api'
import { clearSession, getStoredUser } from '../../lib/auth'
import { requestLogout } from '../../lib/logout'
import PortalIcon from '../../components/PortalIcon'
import SidebarNote from '../../components/SidebarNote'
import './Student.css'
import '../Portal.css'

export default function StudentDashboard() {
  const navigate = useNavigate()
  const location = useLocation()
  const user = getStoredUser()
  const isOverview = location.pathname === '/absences'
  const isCoursesPage = location.pathname === '/mes-cours'
  const isHistoryPage = location.pathname === '/historique-presence'

  const [data, setData] = useState(null)
  const [attendance, setAttendance] = useState([])
  const [courseId, setCourseId] = useState('all')
  const [statusFilter, setStatusFilter] = useState('all')
  const [dateFrom, setDateFrom] = useState('')
  const [dateTo, setDateTo] = useState('')
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  // Chargement des données selon le cours sélectionné
  useEffect(() => {
    let cancelled = false

    async function initialLoad() {
      try {
        const params = location.pathname === '/historique-presence' && courseId !== 'all'
          ? { course_id: courseId }
          : {}

        const [absencesResponse, attendanceResponse] = await Promise.all([
          api.get('/me/absences', { params }),
          api.get('/me/attendance', { params }),
        ])

        if (!cancelled) {
          setData(absencesResponse.data)
          setAttendance(attendanceResponse.data.records || [])
          setError('')
        }
      } catch (err) {
        if (!cancelled) {
          setError(
            err.response?.data?.detail ||
            'Impossible de charger vos données.'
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
  }, [courseId, location.pathname])

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }, [location.pathname])

  function logout() {
    requestLogout(() => {
      clearSession()
      navigate('/', { replace: true })
    })
  }

  function formatDate(date) {
    return new Date(`${date}T12:00:00`).toLocaleDateString('fr-FR', {
      day: 'numeric',
      month: 'long',
      year: 'numeric',
    })
  }

  function statusLabel(status) {
    const labels = {
      present: 'Présent',
      absent: 'Absent',
      retard: 'En retard',
    }
    return labels[status] || status
  }

  const initials = user?.name
    ? user.name.split(' ').map(part => part[0]).slice(0, 2).join('').toUpperCase()
    : 'ET'

  const courses = data?.by_course || []
  const pageHeading = isOverview
    ? `Bonjour ${user?.name || 'Étudiant'} !`
    : isCoursesPage
      ? 'Mes cours'
      : 'Historique de présence'
  const pageDescription = isOverview
    ? 'Voici le récapitulatif de votre assiduité.'
    : isCoursesPage
      ? 'Retrouvez votre suivi de présence, cours par cours.'
      : 'Consultez et filtrez vos séances enregistrées.'

  // Application des filtres de l'historique
  const filteredAttendance = attendance.filter(record => {
    const matchesStatus =
      statusFilter === 'all' || record.status === statusFilter

    const matchesDateFrom =
      !dateFrom || record.session.date >= dateFrom

    const matchesDateTo =
      !dateTo || record.session.date <= dateTo

    return matchesStatus && matchesDateFrom && matchesDateTo
  })

  function resetFilters() {
    setCourseId('all')
    setStatusFilter('all')
    setDateFrom('')
    setDateTo('')
  }

  return (
    <div className="student-layout">
      <aside className="student-sidebar">
        <div className="student-brand">
          <span className="student-brand-icon">✓</span>
          <strong>Présence</strong>
        </div>

        <div className="student-nav-title">ESPACE DE TRAVAIL</div>

        <button
          className={`student-nav ${isOverview ? 'active' : ''}`}
          aria-current={isOverview ? 'page' : undefined}
          onClick={() => navigate('/absences')}
        >
          <PortalIcon name="overview" size={18} />
          <span>Tableau de bord</span>
        </button>

        <button
          className={`student-nav ${isCoursesPage ? 'active' : ''}`}
          aria-current={isCoursesPage ? 'page' : undefined}
          onClick={() => navigate('/mes-cours')}
        >
          <PortalIcon name="courses" size={18} />
          <span>Mes cours</span>
        </button>

        <button
          className={`student-nav ${isHistoryPage ? 'active' : ''}`}
          aria-current={isHistoryPage ? 'page' : undefined}
          onClick={() => navigate('/historique-presence')}
        >
          <PortalIcon name="history" size={18} />
          <span>Historique de présence</span>
        </button>

        <SidebarNote />

        <div className="student-profile">
          <div className="student-avatar">{initials}</div>

          <div className="student-profile-info">
            <strong>{user?.name || 'Étudiant'}</strong>
            <small>Étudiant</small>
          </div>

          <button
            className="student-logout"
            onClick={logout}
            title="Se déconnecter"
            aria-label="Se déconnecter"
          >
            <PortalIcon name="logout" size={18} />
          </button>
        </div>
      </aside>

      <main className="student-main">
        <header className="student-header">
          <div>
            <h1>{pageHeading}</h1>
            <p>{pageDescription}</p>
          </div>
        </header>

        {error && <div className="student-error">{String(error)}</div>}

        {loading ? (
          <div className="student-card">Chargement de vos données...</div>
        ) : data ? (
          <>
            {isOverview && (
              <>
                <section className="student-stats">
                  <article className="student-card student-stat">
                    <span>Taux de présence</span>
                    <strong className="stat-blue">
                      {data.summary.presence_rate} %
                    </strong>
                    <small>Sur les séances enregistrées</small>
                  </article>

                  <article className="student-card student-stat">
                    <span>Total des absences</span>
                    <strong className="stat-red">
                      {data.summary.absences}
                    </strong>
                    <small>Absences enregistrées</small>
                  </article>

                  <article className="student-card student-stat">
                    <span>Retards</span>
                    <strong className="stat-orange">
                      {data.summary.retards}
                    </strong>
                    <small>Retards enregistrés</small>
                  </article>

                  <article className="student-card student-stat">
                    <span>Séances enregistrées</span>
                    <strong>{data.summary.sessions}</strong>
                    <small>Présences, absences et retards</small>
                  </article>
                </section>

                <section className="student-quick-links" aria-label="Accès rapides">
                  <button
                    className="student-quick-link"
                    onClick={() => navigate('/mes-cours')}
                  >
                    <PortalIcon name="courses" size={18} />
                    <strong>Parcourir mes cours</strong>
                    <small>Consulter les taux de présence par cours</small>
                    <b aria-hidden="true">→</b>
                  </button>
                  <button
                    className="student-quick-link"
                    onClick={() => navigate('/historique-presence')}
                  >
                    <PortalIcon name="history" size={18} />
                    <strong>Voir mon historique</strong>
                    <small>Filtrer les présences, absences et retards</small>
                    <b aria-hidden="true">→</b>
                  </button>
                </section>
              </>
            )}

            {isCoursesPage && <section className="student-section" id="student-courses">
              <div className="student-section-heading">
                <div>
                  <h2>Mes cours</h2>
                  <p>Votre suivi d'assiduité par cours.</p>
                </div>
              </div>

              {courses.length === 0 ? (
                <div className="student-card student-empty">
                  Aucun cours trouvé.
                </div>
              ) : (
                <div className="student-course-grid">
                  {courses.map(item => (
                    <article className="student-card student-course" key={item.course.id}>
                      <div className="student-course-top">
                        <div className="student-course-icon">▤</div>
                        <span className="student-course-rate">
                          {item.presence_rate} %
                        </span>
                      </div>

                      <h3>{item.course.name}</h3>
                      <p>Enseignant : {item.teacher.name}</p>

                      <div className="student-progress">
                        <div>
                          <span style={{ width: `${item.presence_rate}%` }} />
                        </div>
                      </div>

                      <div className="student-course-details">
                        <span>{item.sessions} séances</span>
                        <span className="student-red-text">
                          {item.absences} absence(s)
                        </span>
                        <span className="student-orange-text">
                          {item.retards} retard(s)
                        </span>
                      </div>
                    </article>
                  ))}
                </div>
              )}
            </section>}

            {isHistoryPage && <section className="student-section" id="student-history">
              <div className="student-section-heading">
                <div>
                  <h2>Historique de présence</h2>
                  <p>
                    Consultez toutes vos séances enregistrées :
                    présences, retards et absences.
                  </p>
                </div>
              </div>

              <div className="student-history-filters">
                <select
                  value={courseId}
                  onChange={event => setCourseId(event.target.value)}
                  aria-label="Filtrer par cours"
                >
                  <option value="all">Tous les cours</option>
                  {courses.map(item => (
                    <option key={item.course.id} value={item.course.id}>
                      {item.course.name}
                    </option>
                  ))}
                </select>

                <select
                  value={statusFilter}
                  onChange={event => setStatusFilter(event.target.value)}
                  aria-label="Filtrer par statut"
                >
                  <option value="all">Tous les statuts</option>
                  <option value="present">Présent</option>
                  <option value="absent">Absent</option>
                  <option value="retard">En retard</option>
                </select>

                <input
                  type="date"
                  value={dateFrom}
                  onChange={event => setDateFrom(event.target.value)}
                  aria-label="Date de début"
                />

                <input
                  type="date"
                  value={dateTo}
                  onChange={event => setDateTo(event.target.value)}
                  aria-label="Date de fin"
                />

                <button
                  type="button"
                  className="student-reset-filters"
                  onClick={resetFilters}
                >
                  Réinitialiser
                </button>
              </div>

              <div className="student-card student-table-card">
                {filteredAttendance.length === 0 ? (
                  <p className="student-empty">
                    Aucune séance ne correspond à vos filtres.
                  </p>
                ) : (
                  <div className="student-table-wrapper">
                    <table className="student-table">
                      <thead>
                        <tr>
                          <th>Cours</th>
                          <th>Date</th>
                          <th>Heure</th>
                          <th>Statut</th>
                        </tr>
                      </thead>

                      <tbody>
                        {filteredAttendance.map(record => (
                          <tr key={record.attendance_id}>
                            <td>{record.course.name}</td>
                            <td>{formatDate(record.session.date)}</td>
                            <td>{record.session.start_time}</td>
                            <td>
                              <span className={`student-status ${record.status}`}>
                                {statusLabel(record.status)}
                              </span>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </section>}
          </>
        ) : null}
      </main>
    </div>
  )
}
