
import { useEffect, useState } from 'react'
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

export default function AttendanceHistory() {
  const navigate = useNavigate()
  const user = getStoredUser()

  const [sessions, setSessions] = useState([])
  const [courseGroups, setCourseGroups] = useState({})
  const [selectedIds, setSelectedIds] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')
  const [deletingId, setDeletingId] = useState(null)
  const [deletingMultiple, setDeletingMultiple] = useState(false)
  const [dateFilter, setDateFilter] = useState('')
  const [courseFilter, setCourseFilter] = useState('all')
  const [groupFilter, setGroupFilter] = useState('all')
  const [keyword, setKeyword] = useState('')

  // Déconnexion
  function handleLogout() {
    requestLogout(() => {
      clearSession()
      navigate('/', { replace: true })
    })
  }

  // Gestion des erreurs
  function getErrorMessage(err) {
    const detail = err.response?.data?.detail

    if (typeof detail === 'string') return detail

    if (Array.isArray(detail)) {
      return detail.map(item => item.msg || JSON.stringify(item)).join(' ; ')
    }

    if (detail && typeof detail === 'object') {
      return JSON.stringify(detail)
    }

    return 'Une erreur est survenue. Vérifiez la connexion au serveur.'
  }

  // Chargement initial de l'historique
  useEffect(() => {
    let cancelled = false

    async function initialLoad() {
      try {
        const [response, coursesResponse] = await Promise.all([
          api.get('/sessions'),
          api.get('/courses'),
        ])

        const completedSessions = response.data.filter(
          session => session.attendance_done === true
        )

        if (!cancelled) {
          setSessions(completedSessions)
          setCourseGroups(Object.fromEntries(coursesResponse.data.map(course => [course.id, course.group_name || ''])))
          setError('')
        }
      } catch (err) {
        if (!cancelled) {
          console.error(err)
          setError(getErrorMessage(err))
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
  }, [])

  // Actualiser l'historique manuellement
  async function loadHistory() {
    try {
      setLoading(true)
      setError('')
      setSuccess('')
      setSelectedIds([])

      const [response, coursesResponse] = await Promise.all([
        api.get('/sessions'),
        api.get('/courses'),
      ])

      const completedSessions = response.data.filter(
        session => session.attendance_done === true
      )

      setSessions(completedSessions)
      setCourseGroups(Object.fromEntries(coursesResponse.data.map(course => [course.id, course.group_name || ''])))
    } catch (err) {
      console.error(err)
      setError(getErrorMessage(err))
    } finally {
      setLoading(false)
    }
  }

  // Sélectionner ou désélectionner un appel
  function toggleSelection(id) {
    setSelectedIds(previous =>
      previous.includes(id)
        ? previous.filter(item => item !== id)
        : [...previous, id]
    )
  }

  // Tout sélectionner / désélectionner
  function toggleSelectAll() {
    const visibleIds = filteredSessions
      .filter(session => session.date === getLocalDate())
      .map(session => session.id)
    if (allSelected) {
      setSelectedIds(previous => previous.filter(id => !visibleIds.includes(id)))
    } else {
      setSelectedIds(previous => [...new Set([...previous, ...visibleIds])])
    }
  }

  // Modifier un appel
  function handleEdit(sessionId) {
    navigate(`/appel/${sessionId}`)
  }

  // Supprimer un seul appel
  async function handleDelete(session) {
    const confirmed = window.confirm(
      `Voulez-vous vraiment supprimer l'appel du cours "${session.course.name}" ?`
    )

    if (!confirmed) return

    try {
      setDeletingId(session.id)
      setError('')
      setSuccess('')

      await api.delete(`/sessions/${session.id}/attendance`)

      setSessions(previous =>
        previous.filter(item => item.id !== session.id)
      )

      setSelectedIds(previous =>
        previous.filter(id => id !== session.id)
      )

      setSuccess("L'appel a été supprimé avec succès.")

    } catch (err) {
      setError(getErrorMessage(err))
    } finally {
      setDeletingId(null)
    }
  }

  // Supprimer plusieurs appels
  async function handleDeleteSelected() {
    if (selectedIds.length === 0) return

    const confirmed = window.confirm(
      `Voulez-vous vraiment supprimer les ${selectedIds.length} appels sélectionnés ? Cette action supprimera leurs enregistrements de présence.`
    )

    if (!confirmed) return

    setDeletingMultiple(true)
    setError('')
    setSuccess('')

    const deletedIds = []
    const failedIds = []

    for (const id of selectedIds) {
      try {
        await api.delete(`/sessions/${id}/attendance`)
        deletedIds.push(id)
      } catch (err) {
        console.error(`Erreur suppression séance ${id}:`, err)
        failedIds.push(id)
      }
    }

    // Retirer du tableau uniquement les appels supprimés
    setSessions(previous =>
      previous.filter(session => !deletedIds.includes(session.id))
    )

    setSelectedIds(previous =>
      previous.filter(id => failedIds.includes(id))
    )

    if (failedIds.length === 0) {
      setSuccess(
        `${deletedIds.length} appel(s) supprimé(s) avec succès.`
      )
    } else {
      setError(
        `${deletedIds.length} appel(s) supprimé(s). ${failedIds.length} suppression(s) ont échoué.`
      )
    }

    setDeletingMultiple(false)
  }

  // Formater la date
  function formatDate(date) {
    return new Date(`${date}T12:00:00`).toLocaleDateString('fr-FR', {
      weekday: 'short',
      day: '2-digit',
      month: 'long',
      year: 'numeric',
    })
  }

  const courses = [...new Map(
    sessions.map(session => [session.course.id, session.course.name])
  )].sort((a, b) => a[1].localeCompare(b[1], 'fr'))
  const groups = [...new Set(Object.values(courseGroups).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'fr'))
  const searchTerm = keyword.trim().toLocaleLowerCase('fr')
  const filteredSessions = sessions.filter(session => {
    const matchesDate = !dateFilter || session.date === dateFilter
    const matchesCourse = courseFilter === 'all' || String(session.course.id) === courseFilter
    const matchesGroup = groupFilter === 'all' || courseGroups[session.course.id] === groupFilter
    const searchable = [
      session.course.name,
      courseGroups[session.course.id] || '',
      session.date,
      formatDate(session.date),
      session.start_time,
      session.end_time || '',
    ].join(' ').toLocaleLowerCase('fr')

    return matchesDate && matchesCourse && matchesGroup && (!searchTerm || searchable.includes(searchTerm))
  })
  function resetFilters() {
    setDateFilter('')
    setCourseFilter('all')
    setGroupFilter('all')
    setKeyword('')
    setSelectedIds([])
  }

  const allSelected =
    filteredSessions.some(session => session.date === getLocalDate()) &&
    filteredSessions
      .filter(session => session.date === getLocalDate())
      .every(session => selectedIds.includes(session.id))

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
          className="teacher-nav"
          onClick={() => navigate('/appel')}
        >
          <PortalIcon name="sessions" size={18} />
          <span>Mes séances</span>
        </button>

        <button
          className="teacher-nav"
          onClick={() => navigate('/sessions')}
        >
          <PortalIcon name="attendance" size={18} />
          <span>Faire l’appel</span>
        </button>

        <button className="teacher-nav active">
          <PortalIcon name="history" size={18} />
          <span>Historique des appels</span>
        </button>

        <SidebarNote />

        {/* PROFIL */}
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
            <h1>Historique des appels</h1>
            <p>
              Consultez, modifiez et supprimez les appels déjà effectués.
            </p>
          </div>

          <button
            className="teacher-secondary"
            onClick={loadHistory}
            disabled={loading || deletingMultiple}
          >
            ↻ Actualiser
          </button>
        </header>

        {error && (
          <div className="teacher-error">
            {error}
          </div>
        )}

        {success && (
          <div className="teacher-success">
            {success}
          </div>
        )}

        {!loading && (
          <div className="teacher-filters history-filters">
            <label>
              Date
              <input
                type="date"
                value={dateFilter}
                onChange={event => {
                  setDateFilter(event.target.value)
                  setSelectedIds([])
                }}
              />
            </label>

            <label>
              Cours
              <select
                value={courseFilter}
                onChange={event => {
                  setCourseFilter(event.target.value)
                  setSelectedIds([])
                }}
              >
                <option value="all">Tous les cours</option>
                {courses.map(([id, name]) => (
                  <option key={id} value={id}>{name}</option>
                ))}
              </select>
            </label>

            <label>
              Groupe / classe
              <select
                value={groupFilter}
                onChange={event => {
                  setGroupFilter(event.target.value)
                  setSelectedIds([])
                }}
                aria-label="Filtrer par groupe ou classe"
              >
                <option value="all">Tous les groupes / classes</option>
                {groups.map(group => <option key={group} value={group}>{group}</option>)}
              </select>
            </label>

            <label>
              Mot-clé
              <input
                type="search"
                value={keyword}
                onChange={event => {
                  setKeyword(event.target.value)
                  setSelectedIds([])
                }}
                placeholder="Cours, date ou horaire"
              />
            </label>

            <button
              type="button"
              className="teacher-secondary"
              onClick={resetFilters}
              disabled={!dateFilter && courseFilter === 'all' && groupFilter === 'all' && !keyword}
            >
              Réinitialiser les filtres
            </button>
          </div>
        )}

        {!loading && (
          <div className="teacher-card history-summary">
            <span>Nombre d'appels enregistrés</span>
            <strong>{filteredSessions.length}</strong>
          </div>
        )}

        {loading ? (

          <div className="teacher-card">
            Chargement de l'historique...
          </div>

        ) : sessions.length === 0 ? (

          <div className="teacher-card teacher-empty">
            <h3>Aucun appel enregistré</h3>
            <p>
              Les appels que vous effectuez apparaîtront ici.
            </p>

            <button
              className="teacher-primary"
              onClick={() => navigate('/sessions')}
            >
              Voir mes séances
            </button>
          </div>

        ) : filteredSessions.length === 0 ? (
          <div className="teacher-card teacher-empty">
            Aucun appel ne correspond aux filtres sélectionnés.
          </div>
        ) : (

          <div className="teacher-card">

            {/* BARRE DE SÉLECTION */}
            <div className="history-toolbar">

              <label className="history-select-all">
                <input
                  type="checkbox"
                  checked={allSelected}
                  onChange={toggleSelectAll}
                  disabled={deletingMultiple}
                />

                <span>
                  {allSelected
                    ? 'Tout désélectionner'
                    : 'Tout sélectionner'}
                </span>
              </label>

              <div className="history-toolbar-actions">

                <span className="history-selected-count">
                  {selectedIds.length} sélectionné(s)
                </span>

                <button
                  type="button"
                  className="history-delete-selected"
                  onClick={handleDeleteSelected}
                  disabled={
                    selectedIds.length === 0 || deletingMultiple
                  }
                >
                  {deletingMultiple
                    ? 'Suppression en cours...'
                    : `Supprimer la sélection (${selectedIds.length})`}
                </button>

              </div>
            </div>

            {/* TABLEAU */}
            <div className="history-table-wrapper">

              <table className="history-table">

                <thead>
                  <tr>
                    <th>Sélection</th>
                    <th>Cours</th>
                    <th>Date</th>
                    <th>Horaire</th>
                    <th>Étudiants</th>
                    <th>Présents</th>
                    <th>Absents</th>
                    <th>Retards</th>
                    <th>Actions</th>
                  </tr>
                </thead>

                <tbody>
                  {filteredSessions.map(session => (

                    <tr
                      key={session.id}
                      className={
                        selectedIds.includes(session.id)
                          ? 'history-row-selected'
                          : ''
                      }
                    >

                      <td>
                        <input
                          type="checkbox"
                          checked={selectedIds.includes(session.id)}
                          onChange={() => toggleSelection(session.id)}
                          disabled={deletingMultiple || session.date !== getLocalDate()}
                          aria-label={`Sélectionner l'appel ${session.course.name}`}
                        />
                      </td>

                      <td>
                        <strong>{session.course.name}</strong>
                      </td>

                      <td>{formatDate(session.date)}</td>

                      <td>
                        {session.start_time}
                        {' - '}
                        {session.end_time || '—'}
                      </td>

                      <td>{session.student_count ?? 0}</td>

                      <td>
                        <span className="history-count present-count">
                          {session.counts?.present ?? 0}
                        </span>
                      </td>

                      <td>
                        <span className="history-count absent-count">
                          {session.counts?.absent ?? 0}
                        </span>
                      </td>

                      <td>
                        <span className="history-count retard-count">
                          {session.counts?.retard ?? 0}
                        </span>
                      </td>

                      <td>
                        <div className="history-actions">

                          <button
                            type="button"
                            className="history-edit"
                            onClick={() => handleEdit(session.id)}
                            disabled={deletingMultiple || session.date > getLocalDate()}
                            title={session.date < getLocalDate() ? 'Consultation de l’historique uniquement.' : undefined}
                          >
                            {session.date < getLocalDate() ? 'Consulter' : 'Modifier'}
                          </button>

                          <button
                            type="button"
                            className="history-delete"
                            disabled={
                              deletingId === session.id ||
                              deletingMultiple ||
                              session.date !== getLocalDate()
                            }
                            onClick={() => handleDelete(session)}
                          >
                            {deletingId === session.id
                              ? 'Suppression...'
                              : 'Supprimer'}
                          </button>

                        </div>
                      </td>

                    </tr>

                  ))}
                </tbody>

              </table>
            </div>
          </div>
        )}

      </main>
    </div>
  )
}
