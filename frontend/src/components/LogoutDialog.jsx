import { useEffect } from 'react'
import { AnimatePresence, motion } from 'motion/react'

export default function LogoutDialog({ open, onCancel, onConfirm }) {
  useEffect(() => {
    if (!open) return undefined

    function handleEscape(event) {
      if (event.key === 'Escape') onCancel()
    }

    window.addEventListener('keydown', handleEscape)
    return () => window.removeEventListener('keydown', handleEscape)
  }, [open, onCancel])

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          className="logout-dialog-backdrop"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onMouseDown={event => {
            if (event.target === event.currentTarget) onCancel()
          }}
          role="presentation"
        >
          <motion.div
            className="logout-dialog"
            role="dialog"
            aria-modal="true"
            aria-labelledby="logout-dialog-title"
            aria-describedby="logout-dialog-description"
            initial={{ opacity: 0, y: 18, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 10, scale: 0.98 }}
            transition={{ duration: 0.18, ease: 'easeOut' }}
          >
            <div className="logout-dialog-icon" aria-hidden="true">
              <svg viewBox="0 0 24 24" fill="none">
                <path d="M10 5H5a2 2 0 0 0-2 2v10a2 2 0 0 0 2 2h5M14 8l4 4-4 4M18 12H9" />
              </svg>
            </div>
            <div className="logout-dialog-copy">
              <h2 id="logout-dialog-title">Se déconnecter ?</h2>
              <p id="logout-dialog-description">
                Vous devrez vous reconnecter pour accéder à nouveau à votre espace.
              </p>
            </div>
            <div className="logout-dialog-actions">
              <button type="button" className="logout-dialog-cancel" onClick={onCancel}>
                Rester connecté
              </button>
              <button type="button" className="logout-dialog-confirm" onClick={onConfirm} autoFocus>
                Se déconnecter
              </button>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  )
}
