import { useEffect, useMemo, useState } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import { Link, Navigate, useNavigate } from 'react-router-dom'
import api from '../services/api'
import { clearSession, getStoredUser } from '../lib/auth'
import { requestLogout } from '../lib/logout'
import './Dashboard.css'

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

function getErrorMessage(error, fallback) {
  const detail = error.response?.data?.detail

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
    users: (
      <>
        <circle cx="9" cy="8" r="3" />
        <path d="M3 20a6 6 0 0 1 12 0M16 5a3 3 0 0 1 0 6M18 14a5 5 0 0 1 3 5" />
      </>
    ),
    clipboard: (
      <>
        <rect x="5" y="4" width="14" height="17" rx="2" />
        <path d="M9 4.5V3h6v1.5" />
        <path d="m8 12 2 2 5-5M8 17h8" />
      </>
    ),
    students: (
      <>
        <path d="m3 9 9-5 9 5-9 5z" />
        <path d="M7 12v5c3 2 7 2 10 0v-5M21 9v6" />
      </>
    ),
    calendar: (
      <>
        <rect x="3" y="5" width="18" height="16" rx="2" />
        <path d="M16 3v4M8 3v4M3 10h18" />
      </>
    ),
    edit: (
      <>
        <path d="m15 5 4 4" />
        <path d="M4 20l4-.8L19 8a2.8 2.8 0 0 0-4-4L4 15z" />
      </>
    ),
    trash: (
      <>
        <path d="M3 6h18M8 6V4h8v2" />
        <path d="m19 6-1 14H6L5 6M10 11v5M14 11v5" />
      </>
    ),
    arrow: <path d="M5 12h14m-6-6 6 6-6 6" />,
    download: (
      <>
        <path d="M12 3v12m-5-5 5 5 5-5" />
        <path d="M5 17v4h14v-4" />
      </>
    ),
    close: <path d="m6 6 12 12M18 6 6 18" />,
    logout: (
      <>
        <path d="M10 5H5a2 2 0 0 0-2 2v10a2 2 0 0 0 2 2h5" />
        <path d="M14 8l4 4-4 4M18 12H9" />
      </>
    ),
  }

  return <svg {...common}>{paths[name]}</svg>
}

function Dashboard() {
  const navigate = useNavigate()
  const user = getStoredUser()

  const [courses, setCourses] = useState([])
  const [teachers, setTeachers] = useState([])
  const [query, setQuery] = useState('')
  const [showForm, setShowForm] = useState(false)
  const [editingCourse, setEditingCourse] = useState(null)
  const [confirmDeleteCourse, setConfirmDeleteCourse] = useState(null)
  const [draftName, setDraftName] = useState('')
  const [draftGroup, setDraftGroup] = useState('')
  const [draftTeacher, setDraftTeacher] = useState('')
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [deleting, setDeleting] = useState(false)
  const [error, setError] = useState('')
  const [modalError, setModalError] = useState('')
  const [message, setMessage] = useState('')

  useEffect(() => {
    let cancelled = false

    async function initialLoad() {
      try {
        const result = await fetchDashboardData()

        if (!cancelled) {
          setCourses(result.courses)
          setTeachers(result.teachers)
          setDraftTeacher(result.teachers[0] ? String(result.teachers[0].id) : '')
          setError('')
        }
      } catch (loadError) {
        if (!cancelled) {
          setError(getErrorMessage(loadError, 'Impossible de charger les cours.'))
        }
      } finally {
        if (!cancelled) setLoading(false)
      }
    }

    if (user?.role === 'admin') initialLoad()

    return () => {
      cancelled = true
    }
  }, [user?.role])

  useEffect(() => {
    if (!showForm && !confirmDeleteCourse) return undefined

    function handleEscape(event) {
      if (event.key === 'Escape' && !saving && !deleting) {
        setShowForm(false)
        setConfirmDeleteCourse(null)
      }
    }

    window.addEventListener('keydown', handleEscape)
    return () => window.removeEventListener('keydown', handleEscape)
  }, [showForm, confirmDeleteCourse, saving, deleting])

  const filteredCourses = useMemo(() => {
    const search = query.trim().toLocaleLowerCase('fr')

    return courses.filter(course =>
      course.name.toLocaleLowerCase('fr').includes(search) ||
      course.teacher.name.toLocaleLowerCase('fr').includes(search)
    )
  }, [courses, query])

  const teachersCount = new Set(courses.map(course => course.teacher.id)).size
  const enrollmentCount = courses.reduce(
    (total, course) => total + course.student_count,
    0
  )
  const sessionsCount = courses.reduce(
    (total, course) => total + course.session_count,
    0
  )
  const mostActiveCourses = [...courses]
    .sort((first, second) => second.session_count - first.session_count)
    .slice(0, 4)
  const maxSessions = Math.max(
    1,
    ...mostActiveCourses.map(course => course.session_count)
  )

  const formattedDate = new Intl.DateTimeFormat('fr-FR', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  }).format(new Date())

  function handleLogout() {
    requestLogout(() => {
      clearSession()
      navigate('/', { replace: true })
    })
  }

  function openCreateForm() {
    setEditingCourse(null)
    setDraftName('')
    setDraftGroup('')
    setDraftTeacher(teachers[0] ? String(teachers[0].id) : '')
    setError('')
    setModalError('')
    setShowForm(true)
  }

  function openEditForm(course) {
    setEditingCourse(course)
    setDraftName(course.name)
    setDraftGroup(course.group_name || '')
    setDraftTeacher(String(course.teacher.id))
    setError('')
    setModalError('')
    setShowForm(true)
  }

  async function loadData() {
    try {
      setLoading(true)
      setError('')

      const result = await fetchDashboardData()
      setCourses(result.courses)
      setTeachers(result.teachers)
      setDraftTeacher(current =>
        current || (result.teachers[0] ? String(result.teachers[0].id) : '')
      )
    } catch (loadError) {
      setError(getErrorMessage(loadError, 'Impossible de charger les cours.'))
    } finally {
      setLoading(false)
    }
  }

  async function handleSaveCourse(event) {
    event.preventDefault()
    setError('')
    setModalError('')
    setMessage('')

    if (!draftName.trim()) {
      setModalError('Veuillez saisir le nom du cours.')
      return
    }

    if (!draftTeacher) {
      setModalError('Veuillez sélectionner un enseignant.')
      return
    }

    try {
      setSaving(true)
      const payload = {
        name: draftName.trim(),
        group_name: draftGroup.trim() || null,
        teacher_id: Number(draftTeacher),
      }

      if (editingCourse) {
        await api.put(`/courses/${editingCourse.id}`, payload)
        setMessage('Cours modifié avec succès.')
      } else {
        await api.post('/courses', payload)
        setMessage('Cours créé avec succès.')
      }

      setShowForm(false)
      setEditingCourse(null)
      await loadData()
    } catch (saveError) {
      setModalError(
        getErrorMessage(
          saveError,
          editingCourse ? 'La modification du cours a échoué.' : 'La création du cours a échoué.'
        )
      )
    } finally {
      setSaving(false)
    }
  }

  async function handleDeleteCourse() {
    if (!confirmDeleteCourse) return

    setError('')
    setModalError('')
    setMessage('')

    try {
      setDeleting(true)
      await api.delete(`/courses/${confirmDeleteCourse.id}`)
      setConfirmDeleteCourse(null)
      setMessage('Cours supprimé avec succès.')
      await loadData()
    } catch (deleteError) {
      setModalError(getErrorMessage(deleteError, 'La suppression du cours a échoué.'))
    } finally {
      setDeleting(false)
    }
  }

  function handleExport() {
    const headers = ['Cours', 'Enseignant', 'Étudiants inscrits', 'Séances']
    const rows = courses.map(course => [
      course.name,
      course.teacher.name,
      course.student_count,
      course.session_count,
    ])
    const csv = [headers, ...rows]
      .map(row => row.map(value => `"${String(value).replaceAll('"', '""')}"`).join(';'))
      .join('\n')
    const blob = new Blob(['\uFEFF' + csv], { type: 'text/csv;charset=utf-8;' })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')

    link.href = url
    link.download = 'cours.csv'
    document.body.append(link)
    link.click()
    link.remove()
    window.setTimeout(() => URL.revokeObjectURL(url), 1000)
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

  const metrics = [
    {
      label: 'Cours actifs',
      value: courses.length,
      note: 'Enseignements au catalogue',
      icon: 'book',
      tone: 'blue',
    },
    {
      label: 'Inscriptions',
      value: enrollmentCount,
      note: 'Étudiants inscrits aux cours',
      icon: 'students',
      tone: 'violet',
    },
    {
      label: 'Enseignants',
      value: teachersCount,
      note: 'Affectés à au moins un cours',
      icon: 'users',
      tone: 'mint',
    },
    {
      label: 'Séances',
      value: sessionsCount,
      note: 'Passées et à venir',
      icon: 'calendar',
      tone: 'amber',
    },
  ]

  return (
    <div className="admin-layout">
      <aside className="admin-sidebar">
        <Link className="sidebar-brand" to="/dashboard" aria-label="Présence, accueil administration">
          <span className="sidebar-logo">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M10 6h10M10 12h10M10 18h10" />
              <path d="m3.5 6 1.5 1.5L7.5 5M3.5 12l1.5 1.5L7.5 11M3.5 18l1.5 1.5L7.5 17" />
            </svg>
          </span>
          <span className="sidebar-brand-copy">
            <strong>Présence</strong>
            <small>Gestion académique</small>
          </span>
        </Link>

        <div className="sidebar-navigation">
          <span className="sidebar-label">Espace de travail</span>
          <button className="sidebar-link active" aria-current="page">
            <AppIcon name="book" size={19} />
            <span className="nav-text">Cours</span>
            <span className="nav-indicator" />
          </button>
          <button className="sidebar-link" onClick={() => navigate('/accounts')}>
            <AppIcon name="users" size={19} />
            <span className="nav-text">Comptes</span>
          </button>
          <button className="sidebar-link" onClick={() => navigate('/inscriptions')}>
            <AppIcon name="clipboard" size={19} />
            <span className="nav-text">Inscriptions</span>
          </button>
        </div>

        <div className="sidebar-note">
          <span className="sidebar-note-mark">✳</span>
          <strong>Tout au même endroit</strong>
          <p>Organisez les cours et gardez votre établissement en mouvement.</p>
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
            <strong>{user.name || 'Administrateur'}</strong>
            <span>Administrateur</span>
          </div>
          <button
            className="logout-icon"
            onClick={handleLogout}
            title="Se déconnecter"
            aria-label="Se déconnecter"
          >
            <AppIcon name="logout" size={18} />
          </button>
        </div>
      </aside>

      <main className="admin-main">
        <div className="admin-content">
          <div className="dashboard-topbar">
            <div className="dashboard-breadcrumb">
              <span>Administration</span>
              <span aria-hidden="true">/</span>
              <strong>Vue d’ensemble</strong>
            </div>
            <div className="dashboard-date">
              <span className="status-dot" />
              <span>{formattedDate}</span>
            </div>
          </div>

          <motion.header
            className="dashboard-hero"
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.45, ease: 'easeOut' }}
          >
            <div className="hero-copy">
              <span className="hero-eyebrow">TABLEAU DE PILOTAGE</span>
              <h1>Bonjour{user.name ? `, ${user.name.split(' ')[0]}` : ''}.</h1>
              <p>Une vision claire de vos cours, des inscriptions et de la vie de votre campus.</p>
              <div className="hero-actions">
                <button className="hero-primary" onClick={openCreateForm}>
                  <span>Créer un cours</span>
                  <AppIcon name="arrow" size={18} />
                </button>
                <button className="hero-secondary" onClick={() => navigate('/inscriptions')}>
                  Gérer les inscriptions
                </button>
              </div>
            </div>
            <div className="hero-art" aria-hidden="true">
              <div className="hero-art-orbit hero-art-orbit-one" />
              <div className="hero-art-orbit hero-art-orbit-two" />
              <div className="hero-art-card">
                <span className="hero-art-label">VOTRE CAMPUS</span>
                <div className="hero-art-number">{courses.length.toString().padStart(2, '0')}</div>
                <span className="hero-art-caption">cours en suivi</span>
                <svg viewBox="0 0 220 54" fill="none">
                  <path d="M2 42C23 41 25 20 47 25C67 30 71 8 91 15C110 21 117 37 135 26C153 15 163 17 177 22C191 27 199 8 218 6" stroke="url(#hero-line)" strokeWidth="3" strokeLinecap="round" />
                  <defs>
                    <linearGradient id="hero-line" x1="2" y1="27" x2="218" y2="27" gradientUnits="userSpaceOnUse">
                      <stop stopColor="#9FC5FF" />
                      <stop offset="1" stopColor="#C5F6DE" />
                    </linearGradient>
                  </defs>
                </svg>
                <span className="hero-art-foot">CLARTÉ POUR CHAQUE DÉCISION</span>
              </div>
              <span className="hero-art-spark hero-art-spark-one">✳</span>
              <span className="hero-art-spark hero-art-spark-two">✦</span>
            </div>
          </motion.header>

          <AnimatePresence mode="wait">
            {error && (
              <motion.div
                className="dashboard-alert error"
                role="alert"
                initial={{ opacity: 0, y: -8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -8 }}
              >
                {error}
              </motion.div>
            )}
            {message && (
              <motion.div
                className="dashboard-alert success"
                role="status"
                initial={{ opacity: 0, y: -8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -8 }}
              >
                {message}
              </motion.div>
            )}
          </AnimatePresence>

          <section className="stats-grid" aria-label="Indicateurs clés" aria-busy={loading}>
            {metrics.map((metric, index) => (
              <motion.article
                className="stat-card"
                key={metric.label}
                initial={{ opacity: 0, y: 14 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.35, delay: index * 0.07 }}
              >
                <div className={`stat-icon ${metric.tone}`}>
                  <AppIcon name={metric.icon} size={19} />
                </div>
                <span className="stat-label">{metric.label}</span>
                <strong className="stat-value">{loading ? '—' : metric.value}</strong>
                <small>{metric.note}</small>
              </motion.article>
            ))}
          </section>

          <section className="dashboard-overview">
            <div className="courses-section">
              <div className="courses-toolbar">
                <div>
                  <span className="section-eyebrow">CATALOGUE</span>
                  <h2>Vos cours</h2>
                  <p>Retrouvez et gérez les enseignements de votre établissement.</p>
                </div>
                <div className="course-toolbar-actions">
                  <label className="course-search">
                    <span className="search-icon" aria-hidden="true">⌕</span>
                    <span className="visually-hidden">Rechercher un cours ou un enseignant</span>
                    <input
                      type="search"
                      placeholder="Cours, enseignant…"
                      value={query}
                      onChange={event => setQuery(event.target.value)}
                    />
                    {query && (
                      <button type="button" onClick={() => setQuery('')} aria-label="Effacer la recherche">×</button>
                    )}
                  </label>
                  <button
                    className="export-button"
                    onClick={handleExport}
                    disabled={loading || courses.length === 0}
                  >
                    <AppIcon name="download" size={17} />
                    <span>Exporter</span>
                  </button>
                </div>
              </div>

              <div className="table-wrapper">
                <table className="courses-table" aria-busy={loading}>
                  <thead>
                    <tr>
                      <th scope="col">Cours</th>
                      <th scope="col">Enseignant</th>
                      <th scope="col">Inscriptions</th>
                      <th scope="col">Séances</th>
                      <th scope="col" className="actions-heading">Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {loading ? (
                      <tr>
                        <td colSpan="5">
                          <div className="table-loading" role="status">
                            <span className="loading-spinner" />
                            Chargement du catalogue…
                          </div>
                        </td>
                      </tr>
                    ) : filteredCourses.map(course => (
                      <motion.tr
                        key={course.id}
                        initial={{ opacity: 0 }}
                        animate={{ opacity: 1 }}
                        layout
                      >
                        <td>
                          <div className="course-name-cell">
                            <span className="course-initial">
                              {course.name.slice(0, 2).toUpperCase()}
                            </span>
                            <span className="course-name-copy">
                              <strong>{course.name}</strong>
                              <small>Enseignement</small>
                            </span>
                          </div>
                        </td>
                        <td>
                          <span className="teacher-cell">
                            <span className="teacher-avatar">
                              {course.teacher.name.slice(0, 1).toUpperCase()}
                            </span>
                            {course.teacher.name}
                          </span>
                        </td>
                        <td><span className="table-count">{course.student_count}</span></td>
                        <td><span className="session-count">{course.session_count} séances</span></td>
                        <td className="course-actions">
                          <button
                            className="edit-action"
                            title={`Modifier ${course.name}`}
                            aria-label={`Modifier ${course.name}`}
                            onClick={() => openEditForm(course)}
                          >
                            <AppIcon name="edit" size={17} />
                          </button>
                          <button
                            className="delete-action"
                            title={`Supprimer ${course.name}`}
                            aria-label={`Supprimer ${course.name}`}
                            onClick={() => {
                              setModalError('')
                              setConfirmDeleteCourse(course)
                            }}
                          >
                            <AppIcon name="trash" size={17} />
                          </button>
                        </td>
                      </motion.tr>
                    ))}

                    {!loading && filteredCourses.length === 0 && (
                      <tr>
                        <td colSpan="5">
                          <div className="course-empty">
                            <span className="empty-icon"><AppIcon name="book" size={22} /></span>
                            <strong>{query ? 'Aucun résultat trouvé' : 'Votre catalogue est prêt à commencer'}</strong>
                            <p>{query ? 'Essayez un autre nom de cours ou d’enseignant.' : 'Créez un premier cours pour structurer votre espace.'}</p>
                            {!query && (
                              <button className="text-action" onClick={openCreateForm}>Créer le premier cours <AppIcon name="arrow" size={16} /></button>
                            )}
                          </div>
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>

              {!loading && filteredCourses.length > 0 && (
                <div className="table-footer">
                  <span>
                    Affichage de <strong>{filteredCourses.length}</strong> sur <strong>{courses.length}</strong> cours
                  </span>
                  <span className="table-footer-status"><span className="status-dot" /> Données à jour</span>
                </div>
              )}
            </div>

            <aside className="activity-card">
              <div className="activity-heading">
                <span className="section-eyebrow">VUE D’ENSEMBLE</span>
                <h2>Activité des cours</h2>
                <p>Répartition selon le nombre de séances enregistrées.</p>
              </div>

              {loading ? (
                <div className="activity-loading" role="status">Mise à jour des indicateurs…</div>
              ) : mostActiveCourses.length > 0 ? (
                <div className="activity-list">
                  {mostActiveCourses.map((course, index) => (
                    <div className="activity-item" key={course.id}>
                      <div className="activity-item-top">
                        <span className="activity-rank">0{index + 1}</span>
                        <strong title={course.name}>{course.name}</strong>
                        <span className="activity-count">{course.session_count}</span>
                      </div>
                      <div
                        className="activity-track"
                        role="progressbar"
                        aria-label={`Séances pour ${course.name}`}
                        aria-valuemin="0"
                        aria-valuemax={maxSessions}
                        aria-valuenow={course.session_count}
                      >
                        <motion.span
                          initial={{ width: 0 }}
                          animate={{ width: `${(course.session_count / maxSessions) * 100}%` }}
                          transition={{ duration: 0.7, delay: index * 0.08 }}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="activity-empty">
                  <span className="empty-icon"><AppIcon name="calendar" size={21} /></span>
                  <strong>Pas encore d’activité</strong>
                  <p>Les cours et leurs séances apparaîtront ici.</p>
                </div>
              )}

              <div className="activity-summary">
                <span className="activity-summary-icon"><AppIcon name="calendar" size={17} /></span>
                <span><strong>{loading ? '—' : sessionsCount}</strong><small>séances au total</small></span>
                <span className="activity-summary-arrow"><AppIcon name="arrow" size={17} /></span>
              </div>
            </aside>
          </section>
        </div>
      </main>

      <AnimatePresence>
        {showForm && (
          <motion.div
            className="course-modal-backdrop"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onMouseDown={event => {
              if (event.target === event.currentTarget && !saving) setShowForm(false)
            }}
          >
            <motion.section
              className="course-modal"
              role="dialog"
              aria-modal="true"
              aria-labelledby="course-modal-title"
              initial={{ opacity: 0, y: 18, scale: 0.98 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 12, scale: 0.98 }}
              transition={{ duration: 0.2 }}
            >
              <div className="modal-heading">
                <div>
                  <span className="section-eyebrow">{editingCourse ? 'MODIFICATION' : 'NOUVEL ENSEIGNEMENT'}</span>
                  <h2 id="course-modal-title">{editingCourse ? 'Modifier le cours' : 'Créer un cours'}</h2>
                  <p>Définissez son nom et l’enseignant responsable.</p>
                </div>
                <button
                  type="button"
                  className="modal-close"
                  aria-label="Fermer"
                  onClick={() => setShowForm(false)}
                  disabled={saving}
                >
                  <AppIcon name="close" size={19} />
                </button>
              </div>

              <form className="course-modal-form" onSubmit={handleSaveCourse}>
                <label className="field" htmlFor="course-name">
                  <span>Nom du cours</span>
                  <input
                    id="course-name"
                    value={draftName}
                    onChange={event => setDraftName(event.target.value)}
                    placeholder="Ex. Introduction à l’informatique"
                    maxLength={120}
                    autoFocus
                    required
                  />
                </label>

                <label className="field" htmlFor="course-group">
                  <span>Groupe ou classe</span>
                  <input
                    id="course-group"
                    type="text"
                    maxLength={120}
                    value={draftGroup}
                    onChange={event => setDraftGroup(event.target.value)}
                    placeholder="Ex. Groupe A"
                  />
                </label>

                <label className="field" htmlFor="course-teacher">
                  <span>Enseignant responsable</span>
                  <select
                    id="course-teacher"
                    value={draftTeacher}
                    onChange={event => setDraftTeacher(event.target.value)}
                    required
                  >
                    <option value="">Choisir un enseignant</option>
                    {teachers.map(teacher => (
                      <option key={teacher.id} value={teacher.id}>{teacher.name}</option>
                    ))}
                  </select>
                </label>

                {teachers.length === 0 && (
                  <p className="modal-hint">Aucun enseignant disponible. Créez d’abord un compte enseignant.</p>
                )}

                {modalError && <p className="modal-error" role="alert">{modalError}</p>}

                <div className="modal-actions">
                  <button type="button" className="cancel-button" onClick={() => setShowForm(false)} disabled={saving}>
                    Annuler
                  </button>
                  <button className="new-course-button" type="submit" disabled={saving || teachers.length === 0}>
                    {saving ? 'Enregistrement…' : editingCourse ? 'Enregistrer les modifications' : 'Créer le cours'}
                  </button>
                </div>
              </form>
            </motion.section>
          </motion.div>
        )}
      </AnimatePresence>

      <AnimatePresence>
        {confirmDeleteCourse && (
          <motion.div
            className="course-modal-backdrop"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
          >
            <motion.section
              className="course-modal delete-modal"
              role="alertdialog"
              aria-modal="true"
              aria-labelledby="delete-modal-title"
              aria-describedby="delete-modal-description"
              initial={{ opacity: 0, y: 18, scale: 0.98 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 12, scale: 0.98 }}
            >
              <span className="delete-modal-icon"><AppIcon name="trash" size={22} /></span>
              <span className="section-eyebrow">ACTION IRRÉVERSIBLE</span>
              <h2 id="delete-modal-title">Supprimer ce cours ?</h2>
              <p id="delete-modal-description">
                Le cours <strong>{confirmDeleteCourse.name}</strong>, ses séances, ses inscriptions et les présences associées seront supprimés.
              </p>
              {modalError && <p className="modal-error" role="alert">{modalError}</p>}
              <div className="modal-actions">
                <button type="button" className="cancel-button" onClick={() => setConfirmDeleteCourse(null)} disabled={deleting}>
                  Garder le cours
                </button>
                <button type="button" className="confirm-delete-button" onClick={handleDeleteCourse} disabled={deleting}>
                  {deleting ? 'Suppression…' : 'Supprimer définitivement'}
                </button>
              </div>
            </motion.section>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}

export default Dashboard
