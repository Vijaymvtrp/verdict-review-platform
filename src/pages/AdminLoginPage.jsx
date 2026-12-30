import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Eye, EyeOff, Shield } from 'lucide-react';
import { api } from '../api.js';
import { useAuth } from '../context/AuthContext.jsx';

export function AdminLoginPage() {
  const { refreshUser, notify } = useAuth();
  const navigate = useNavigate();
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      await api.adminLogin(username, password);
      await refreshUser();
      notify('Signed in to Admin Dashboard.');
      navigate('/admin');
    } catch (err) {
      setError(err.message);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <main className="container" style={{ maxWidth: 460, margin: '2rem auto' }}>
      <section className="panel">
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', marginBottom: '0.5rem' }}>
          <Shield size={22} color="var(--ink-primary)" />
          <h1 style={{ margin: 0, fontSize: '1.4rem', fontWeight: 800 }}>Admin Login</h1>
        </div>
        <p style={{ margin: '0 0 1.25rem', color: 'var(--ink-muted)', fontSize: '0.9rem' }}>
          Sign in with your administrator credentials. No Google authentication required.
        </p>

        <form onSubmit={handleSubmit}>
          <div className="form-field">
            <label htmlFor="admin-user">Admin Username *</label>
            <input
              id="admin-user"
              name="username"
              type="text"
              className="input"
              required
              autoComplete="username"
              autoCorrect="off"
              autoCapitalize="none"
              spellCheck="false"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              autoFocus
            />
          </div>

          <div className="form-field">
            <label htmlFor="admin-pass">Password *</label>
            <div style={{ display: 'flex', gap: '0.45rem' }}>
              <input
                id="admin-pass"
                name="password"
                type={showPassword ? 'text' : 'password'}
                className="input"
                required
                autoComplete="current-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
              />
              <button
                type="button"
                className="icon-btn"
                style={{ minWidth: 42, minHeight: 42, borderRadius: 'var(--radius-sm)' }}
                aria-pressed={showPassword}
                aria-label={showPassword ? 'Hide password' : 'Show password'}
                onClick={() => setShowPassword((v) => !v)}
              >
                {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
              </button>
            </div>
          </div>

          {error && (
            <p role="alert" className="field-error" style={{ marginBottom: '0.85rem' }}>
              {error}
            </p>
          )}

          <button type="submit" className="btn btn-primary" style={{ width: '100%' }} disabled={submitting}>
            {submitting ? 'Signing in…' : 'Sign in as Admin'}
          </button>
        </form>
      </section>
    </main>
  );
}
