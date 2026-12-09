
import { useEffect, useMemo, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import api from '../../services/api'
import './Teacher.css'

const statusLabels = {
  present: 'Présent',
  absent: 'Absent',
  retard: 'En retard',
}

export default function Attendance() {
  const { sessionId } = useParams()
  const navigate = useNavigate()

  const user = JSON.parse(localStorage.getItem('user') || 'null')

  const [session, setSession] = useState(null)
  const [records, setRecords] = useState([])
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')

  // Déconnexion
  function handleLogout() {
    localStorage.removeItem('access_token')
    localStorage.removeItem('user')
    navigate('/', { replace: true })
  }

  // Charger les données de l'appel
  useEffect(() => {
    let cancelled = false

    async function initialLoad() {
      try {
        const response = await api.get(
          `/sessions/${sessionId}/attendance`
        )

        if (!cancelled) {
          setSession(response.data.session)

          setRecords(
            response.data.records.map(record => ({
              student_id: record.student.id,
              name: record.student.name,
              status: record.status || '',
            }))
          )

          setError('')
        }
      } catch (err) {
        if (!cancelled) {
          setError(
            err.response?.data?.detail ||
            "Impossible de charger l'appel."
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
  }, [sessionId])

  // Recharger les données après l'enregistrement
  async function loadAttendance() {
    try {
      const response = await api.get(
        `/sessions/${sessionId}/attendance`
      )

      setSession(response.data.session)

      setRecords(
        response.data.records.map(record => ({
          student_id: record.student.id,
          name: record.student.name,
          status: record.status || '',
        }))
      )
    } catch (err) {
      setError(
        err.response?.data?.detail ||
        "Impossible de recharger l'appel."
      )
    }
  }

  // Calcul des compteurs
  const counts = useMemo(() => ({
    present: records.filter(r => r.status === 'present').length,
    absent: records.filter(r => r.status === 'absent').length,
    retard: records.filter(r => r.status === 'retard').length,
    todo: records.filter(r => !r.status).length,
  }), [records])

  const marked = records.length - counts.todo

  const progress = records.length
    ? (marked / records.length) * 100
    : 0

  // Modifier le statut d'un étudiant
  function changeStatus(studentId, status) {
    setRecords(current =>
      current.map(record =>
        record.student_id === studentId
          ? { ...record, status }
          : record
      )
    )

    setSuccess('')
  }

  // Tout le monde présent
  function allPresent() {
    setRecords(current =>
      current.map(record => ({
        ...record,
        status: 'present',
      }))
    )

    setSuccess('')
  }

  // Réinitialiser les statuts
  function resetAttendance() {
    if (!window.confirm("Réinitialiser les statuts de l'appel ?")) {
      return
    }

    setRecords(current =>
      current.map(record => ({
        ...record,
        status: '',
      }))
    )

    setSuccess('')
  }

  // Enregistrer l'appel dans la base de données
  async function saveAttendance() {
    try {
      setSaving(true)
      setError('')
      setSuccess('')

      const payload = {
        records: records
          .filter(record => record.status)
          .map(record => ({
            student_id: record.student_id,
            status: record.status,
          })),
      }

      await api.put(
        `/sessions/${sessionId}/attendance`,
        payload
      )

      setSuccess("L'appel a été enregistré avec succès.")

      await loadAttendance()

    } catch (err) {
      setError(
        err.response?.data?.detail ||
        "Erreur lors de l'enregistrement."
      )
    } finally {
      setSaving(false)
    }
  }

  // Chargement
  if (loading) {
    return (
      <div className="teacher-layout">
        <aside className="teacher-sidebar">
          <div className="teacher-brand">
            <span className="brand-icon">✓</span>
            <strong>Suivi des absences</strong>
          </div>
          <p>Chargement...</p>
        </aside>

        <main className="teacher-main">
          Chargement de l'appel...
        </main>
      </div>
    )
  }

  // Séance introuvable
  if (!session) {
    return (
      <div className="teacher-layout">
        <aside className="teacher-sidebar">
          <div className="teacher-brand">
            <span className="brand-icon">✓</span>
            <strong>Suivi des absences</strong>
          </div>

          <button
            className="teacher-nav"
            onClick={() => navigate('/sessions')}
          >
            ▦ Mes séances
          </button>

          <button
            className="teacher-nav"
            onClick={() => navigate('/historique-appels')}
          >
            ◷ Historique des appels
          </button>
        </aside>

        <main className="teacher-main">
          <p className="teacher-error">
            {error || 'Séance introuvable.'}
          </p>

          <button
            className="teacher-secondary"
            onClick={() => navigate('/sessions')}
          >
            Retour aux séances
          </button>
        </main>
      </div>
    )
  }

  const formattedDate = new Date(`${session.date}T12:00:00`)
    .toLocaleDateString('fr-FR', {
      weekday: 'long',
      day: 'numeric',
      month: 'long',
    })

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

        <button className="teacher-nav active">
          ☷ Faire l'appel
        </button>

        <button
          className="teacher-nav"
          onClick={() => navigate('/historique-appels')}
        >
          ◷ Historique des appels
        </button>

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
            ↪
          </button>

        </div>
      </aside>

      {/* CONTENU PRINCIPAL */}
      <main className="teacher-main">

        <button
          className="teacher-back"
          onClick={() => navigate('/sessions')}
        >
          ← Mes séances
        </button>

        <header className="teacher-header">

          <div>
            <h1>Appel · {session.course.name}</h1>

            <p>
              {formattedDate}
              {' · '}
              {session.start_time}
              {' – '}
              {session.end_time || '—'}
              {' · '}
              {records.length} étudiants
            </p>
          </div>

          <div className="teacher-attendance-actions">

            <button
              className="teacher-secondary"
              onClick={resetAttendance}
            >
              Réinitialiser
            </button>

            <button
              className="teacher-present-all"
              onClick={allPresent}
            >
              ✓ Tout le monde présent
            </button>

          </div>
        </header>

        {error && (
          <div className="teacher-error">
            {String(error)}
          </div>
        )}

        {success && (
          <div className="teacher-success">
            {success}
          </div>
        )}

        {/* COMPTEURS */}
        <div className="teacher-count-grid">

          <div className="teacher-card">
            <span className="count-label present-label">
              ● Présents
            </span>
            <strong>{counts.present}</strong>
          </div>

          <div className="teacher-card">
            <span className="count-label absent-label">
              ● Absents
            </span>
            <strong>{counts.absent}</strong>
          </div>

          <div className="teacher-card">
            <span className="count-label late-label">
              ● En retard
            </span>
            <strong>{counts.retard}</strong>
          </div>

          <div className="teacher-card">
            <span className="count-label todo-label">
              ● Non marqués
            </span>
            <strong>{counts.todo}</strong>
          </div>

        </div>

        {/* LISTE DES ÉTUDIANTS */}
        <section className="teacher-card teacher-attendance-list">

          <div className="teacher-list-heading">

            <h2>Liste des étudiants</h2>

            <div className="teacher-progress">

              <div className="teacher-progress-track">
                <div
                  style={{ width: `${progress}%` }}
                />
              </div>

              <span>
                {marked}/{records.length} marqués
              </span>

            </div>
          </div>

          {records.length === 0 ? (

            <p className="teacher-empty">
              Aucun étudiant inscrit à ce cours.
            </p>

          ) : (

            records.map((record, index) => (

              <div
                className="teacher-student-row"
                key={record.student_id}
              >

                <div className="teacher-student-name">

                  <span className="student-number">
                    {index + 1}
                  </span>

                  <strong>{record.name}</strong>

                </div>

                <div className="teacher-status-buttons">

                  {Object.entries(statusLabels).map(
                    ([value, label]) => (

                      <button
                        key={value}
                        type="button"
                        className={`status-button status-${value} ${
                          record.status === value ? 'selected' : ''
                        }`}
                        onClick={() =>
                          changeStatus(record.student_id, value)
                        }
                      >
                        {label}
                      </button>

                    )
                  )}

                </div>

              </div>

            ))
          )}

          {/* ENREGISTREMENT */}
          <div className="teacher-save-footer">

            <span>
              {marked} étudiant(s) marqué(s) sur {records.length}
            </span>

            <button
              className="teacher-primary"
              onClick={saveAttendance}
              disabled={saving}
            >
              {saving
                ? 'Enregistrement...'
                : "Enregistrer l'appel"}
            </button>

          </div>

        </section>

      </main>
    </div>
  )
}
