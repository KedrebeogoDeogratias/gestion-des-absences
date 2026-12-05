
import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import api from '../../services/api'
import './Teacher.css'

export default function AttendanceHistory() {
  const navigate = useNavigate()
  const user = JSON.parse(localStorage.getItem('user') || 'null')

  const [sessions, setSessions] = useState([])
  const [selectedIds, setSelectedIds] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')
  const [deletingId, setDeletingId] = useState(null)
  const [deletingMultiple, setDeletingMultiple] = useState(false)

  // Déconnexion
  function handleLogout() {
    localStorage.removeItem('access_token')
    localStorage.removeItem('user')
    navigate('/', { replace: true })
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
        const response = await api.get('/sessions')

        const completedSessions = response.data.filter(
          session => session.attendance_done === true
        )

        if (!cancelled) {
          setSessions(completedSessions)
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

      const response = await api.get('/sessions')

      const completedSessions = response.data.filter(
        session => session.attendance_done === true
      )

      setSessions(completedSessions)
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
    if (selectedIds.length === sessions.length) {
      setSelectedIds([])
    } else {
      setSelectedIds(sessions.map(session => session.id))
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

  const allSelected =
    sessions.length > 0 && selectedIds.length === sessions.length

  return (
    <div className="teacher-layout">

      {/* MENU LATÉRAL */}
      <aside className="teacher-sidebar">

        <div className="teacher-brand">
          <span className="brand-icon">✓</span>
          <strong>Suivi des absences</strong>
        </div>

        <div className="teacher-nav-title">
          ENSEIGNEMENT
        </div>

        <button
          className="teacher-nav"
          onClick={() => navigate('/sessions')}
        >
          ▦ Mes séances
        </button>

        <button
          className="teacher-nav"
          onClick={() => navigate('/sessions')}
        >
          ☷ Faire l'appel
        </button>

        <button className="teacher-nav active">
          ◷ Historique des appels
        </button>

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
            ↪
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
          <div className="teacher-card history-summary">
            <span>Nombre d'appels enregistrés</span>
            <strong>{sessions.length}</strong>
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
                  {sessions.map(session => (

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
                          disabled={deletingMultiple}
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
                            disabled={deletingMultiple}
                          >
                            Modifier
                          </button>

                          <button
                            type="button"
                            className="history-delete"
                            disabled={
                              deletingId === session.id ||
                              deletingMultiple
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
