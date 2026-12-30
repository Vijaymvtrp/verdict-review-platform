import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { X } from 'lucide-react';
import { api } from '../api.js';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [config, setConfig] = useState({
    googleClientId: '',
    allowDemoAuth: true,
    categories: [],
    badges: [],
  });
  const [loading, setLoading] = useState(true);
  const [toasts, setToasts] = useState([]);
  const [usernameInput, setUsernameInput] = useState('');
  const [usernameError, setUsernameError] = useState('');
  const [authError, setAuthError] = useState('');

  const signInDialogRef = useRef(null);
  const usernameDialogRef = useRef(null);
  const googleBtnRef = useRef(null);

  const notify = useCallback((message, type = 'info') => {
    const id = Date.now() + Math.random();
    setToasts((prev) => [...prev, { id, message, type }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 5000);
  }, []);

  const refreshUser = useCallback(async () => {
    try {
      const data = await api.getMe();
      setUser(data.user);
      if (data.user?.needsUsername && usernameDialogRef.current && !usernameDialogRef.current.open) {
        usernameDialogRef.current.showModal();
      }
      return data.user;
    } catch {
      setUser(null);
      return null;
    }
  }, []);

  useEffect(() => {
    Promise.all([api.getConfig(), refreshUser()])
      .then(([cfg]) => {
        setConfig(cfg);
      })
      .finally(() => setLoading(false));
  }, [refreshUser]);

  const openSignIn = useCallback(() => {
    setAuthError('');
    if (signInDialogRef.current && !signInDialogRef.current.open) {
      signInDialogRef.current.showModal();
    }
  }, []);

  // Initialize Google Identity Services button when modal opens & clientId exists
  useEffect(() => {
    if (!config.googleClientId || !window.google?.accounts?.id || !googleBtnRef.current) return;
    window.google.accounts.id.initialize({
      client_id: config.googleClientId,
      callback: async (response) => {
        try {
          setAuthError('');
          const data = await api.googleAuth(response.credential);
          setUser(data.user);
          signInDialogRef.current?.close();
          notify(`Welcome, ${data.user.displayName}!`);
          if (data.user.needsUsername) {
            usernameDialogRef.current?.showModal();
          }
        } catch (err) {
          setAuthError(err.message);
        }
      },
    });
    googleBtnRef.current.innerHTML = '';
    window.google.accounts.id.renderButton(googleBtnRef.current, {
      theme: 'outline',
      size: 'large',
      width: 320,
      text: 'continue_with',
    });
  }, [config.googleClientId, notify]);

  const handleDemoLogin = async (role) => {
    try {
      setAuthError('');
      const data = await api.demoAuth(role);
      setUser(data.user);
      signInDialogRef.current?.close();
      notify(`Signed in as ${data.user.displayName} (@${data.user.username})`);
    } catch (err) {
      setAuthError(err.message);
    }
  };

  const handleUsernameSubmit = async (e) => {
    e.preventDefault();
    setUsernameError('');
    try {
      const data = await api.setUsername(usernameInput);
      setUser(data.user);
      usernameDialogRef.current?.close();
      notify(`Username @${data.user.username} claimed!`);
    } catch (err) {
      setUsernameError(err.message);
    }
  };

  const logout = async () => {
    await api.logout();
    setUser(null);
    notify('Signed out.');
  };

  return (
    <AuthContext.Provider value={{ user, config, loading, openSignIn, logout, refreshUser, notify }}>
      {children}

      {/* Native Modal: Sign In */}
      <dialog ref={signInDialogRef} closedby="any" aria-labelledby="signin-title">
        <div className="dialog-inner">
          <div className="dialog-header">
            <h1 id="signin-title">Sign in to Verdict</h1>
            <button
              type="button"
              className="icon-btn"
              aria-label="Close sign in dialog"
              onClick={() => signInDialogRef.current?.close()}
            >
              <X size={18} />
            </button>
          </div>
          <p style={{ color: 'var(--ink-secondary)', marginTop: 0 }}>
            Sign in with your Google account to write reviews, vote, follow critics, and earn reward points.
          </p>

          {authError && (
            <p role="alert" className="field-error" style={{ marginBottom: '1rem' }}>
              {authError}
            </p>
          )}

          {config.googleClientId ? (
            <div ref={googleBtnRef} style={{ display: 'flex', justifyContent: 'center', margin: '1.25rem 0' }} />
          ) : (
            <div
              style={{
                background: 'var(--bg-subtle)',
                padding: '0.85rem 1rem',
                borderRadius: 'var(--radius-sm)',
                fontSize: '0.86rem',
                marginBottom: '1rem',
              }}
            >
              <strong>Google OAuth ready:</strong> Set <code>GOOGLE_CLIENT_ID</code> in your <code>.env</code> file to
              activate live Google Sign-In on your domain.
            </div>
          )}

          {config.allowDemoAuth && (
            <div style={{ borderTop: '1px solid var(--border-subtle)', paddingTop: '1rem', marginTop: '1rem' }}>
              <div className="field-hint" style={{ marginBottom: '0.6rem' }}>
                Quick Preview Account:
              </div>
              <button type="button" className="btn btn-primary" onClick={() => handleDemoLogin('user')}>
                Continue as Reviewer (@marcus_chen)
              </button>
            </div>
          )}

          <div style={{ borderTop: '1px solid var(--border-subtle)', paddingTop: '0.85rem', marginTop: '1rem', fontSize: '0.85rem' }}>
            <a
              href="/admin/login"
              style={{ color: 'var(--x-blue)', fontWeight: 600 }}
              onClick={() => signInDialogRef.current?.close()}
            >
              Application Admin? Sign in here →
            </a>
          </div>
        </div>
      </dialog>

      {/* Native Modal: Mandatory Unique Username */}
      <dialog ref={usernameDialogRef} closedby="none" aria-labelledby="username-title">
        <div className="dialog-inner">
          <div className="dialog-header">
            <h1 id="username-title">Choose your unique username</h1>
          </div>
          <p style={{ color: 'var(--ink-secondary)', marginTop: 0 }}>
            Every reviewer needs a unique username for their public profile URL (<code>/u/username</code>).
          </p>
          <form onSubmit={handleUsernameSubmit}>
            <div className="form-field">
              <label htmlFor="onboard-username">Username *</label>
              <input
                id="onboard-username"
                className="input"
                type="text"
                required
                minLength={3}
                maxLength={30}
                pattern="[a-zA-Z0-9_.\-]+"
                autoCorrect="off"
                autoCapitalize="none"
                spellCheck="false"
                placeholder="e.g. alex_reviews"
                value={usernameInput}
                onChange={(e) => {
                  setUsernameInput(e.target.value);
                  setUsernameError('');
                }}
                aria-invalid={usernameError ? 'true' : undefined}
                aria-describedby="username-help"
                autoFocus
              />
              <span id="username-help" className="field-hint">
                3–30 characters: letters, numbers, underscores, dots, or hyphens.
              </span>
              {usernameError && (
                <span role="alert" className="field-error">
                  {usernameError}
                </span>
              )}
            </div>
            <button type="submit" className="btn btn-primary" style={{ width: '100%' }}>
              Claim Username
            </button>
          </form>
        </div>
      </dialog>

      {/* Persistent Toast Notifications */}
      <div className="toast-region" role="region" aria-label="Notifications" aria-live="polite">
        {toasts.map((t) => (
          <div
            key={t.id}
            className={`toast-item ${t.type === 'error' ? 'toast-error' : ''}`}
            popover="manual"
          >
            <span>{t.message}</span>
            <button
              type="button"
              className="toast-close"
              aria-label="Close notification"
              onClick={() => setToasts((prev) => prev.filter((x) => x.id !== t.id))}
            >
              <X size={16} />
            </button>
          </div>
        ))}
      </div>
    </AuthContext.Provider>
  );
}

export function useAuth() {
  return useContext(AuthContext);
}
