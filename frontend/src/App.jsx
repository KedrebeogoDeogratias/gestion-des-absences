
import './App.css'

function App() {
  return (
    <main className="login-page">
      <section className="login-card">
        <div className="login-logo">
          <span>G</span>
        </div>

        <h1>Gestion des absences</h1>
        <p className="login-subtitle">
          Connectez-vous à votre espace universitaire
        </p>

        <form className="login-form">
          <div className="form-group">
            <label htmlFor="email">Adresse e-mail</label>
            <input
              type="email"
              id="email"
              placeholder="exemple@universite.fr"
              required
            />
          </div>

          <div className="form-group">
            <label htmlFor="password">Mot de passe</label>
            <input
              type="password"
              id="password"
              placeholder="Entrez votre mot de passe"
              required
            />
          </div>

          <button type="submit" className="login-button">
            Se connecter
          </button>
        </form>

        <p className="login-footer">
          Université — Gestion des absences
        </p>
      </section>
    </main>
  )
}

export default App
