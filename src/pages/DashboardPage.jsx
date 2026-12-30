import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Award, Clock, Eye, Lock, Star, ThumbsDown, ThumbsUp } from 'lucide-react';
import { api } from '../api.js';
import { useAuth } from '../context/AuthContext.jsx';

export function DashboardPage() {
  const { user, openSignIn, notify } = useAuth();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!user) {
      setLoading(false);
      return;
    }
    api
      .getDashboard()
      .then(setData)
      .catch((err) => notify(err.message, 'error'))
      .finally(() => setLoading(false));
  }, [user, notify]);

  if (!user) {
    return (
      <main className="container" style={{ padding: '2rem 1.15rem' }}>
        <div className="panel" style={{ textAlign: 'center', padding: '2.5rem 1.25rem' }}>
          <h1 style={{ fontSize: '1.5rem', fontWeight: 800, marginTop: 0 }}>Reviewer Dashboard</h1>
          <p style={{ color: 'var(--ink-secondary)' }}>
            Sign in with Google to track your badges, points, and review analytics.
          </p>
          <button type="button" className="btn btn-primary" onClick={openSignIn}>
            Sign in with Google
          </button>
        </div>
      </main>
    );
  }

  if (loading || !data) {
    return <div className="container" style={{ padding: '2rem 1.15rem' }}>Loading dashboard…</div>;
  }

  const { stats, reviews, pointsHistory } = data;
  const nextMin = stats.nextBadge ? stats.nextBadge.minReviews : stats.badge.minReviews;
  const progressPct = stats.nextBadge
    ? Math.min(100, Math.round((stats.totalReviews / nextMin) * 100))
    : 100;

  return (
    <main className="container">
      <h1 style={{ fontSize: '1.65rem', fontWeight: 800, marginTop: '0.25rem', marginBottom: '1rem' }}>
        Reviewer Dashboard
      </h1>

      <div className="stats-grid">
        <div className="stat-card">
          <div className="stat-label">Points Balance</div>
          <div className="stat-value" style={{ color: 'var(--reddit-orange)' }}>{stats.totalPoints}</div>
        </div>
        <div className="stat-card">
          <div className="stat-label">Reviews Written</div>
          <div className="stat-value">{stats.totalReviews}</div>
        </div>
        <div className="stat-card">
          <div className="stat-label">Likes Received</div>
          <div className="stat-value">{stats.totalLikes}</div>
        </div>
        <div className="stat-card">
          <div className="stat-label">Total Views</div>
          <div className="stat-value">{stats.totalViews}</div>
        </div>
        <div className="stat-card">
          <div className="stat-label">Daily Limit</div>
          <div className="stat-value">
            {stats.dailyUsed} / {stats.dailyLimit}
          </div>
        </div>
      </div>

      <section className="panel" style={{ marginBottom: '1.25rem' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.5rem' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
            <Award size={19} color="var(--reddit-orange)" />
            <strong>Current Badge:</strong>
            <span className={`badge-pill lvl-${stats.badge.level}`}>{stats.badge.name}</span>
          </div>
          {stats.nextBadge ? (
            <span className="field-hint">
              Next: <strong>{stats.nextBadge.name}</strong> ({stats.totalReviews}/{stats.nextBadge.minReviews} reviews · {stats.nextBadge.dailyLimit}/day)
            </span>
          ) : (
            <span className="field-hint">Maximum badge tier achieved!</span>
          )}
        </div>
        <div className="progress-track">
          <div className="progress-fill" style={{ width: `${progressPct}%` }} />
        </div>
      </section>

      {/* Responsive Review Performance Cards */}
      <section className="panel" style={{ marginBottom: '1.25rem' }}>
        <h2 style={{ margin: '0 0 0.85rem', fontSize: '1.15rem', fontWeight: 800 }}>
          Individual Review Performance
        </h2>
        {reviews.length === 0 ? (
          <p style={{ margin: 0, color: 'var(--ink-muted)' }}>No reviews yet. Write your first review to earn +8 points!</p>
        ) : (
          <div className="perf-list">
            {reviews.map((r) => (
              <div key={r.id} className="perf-card">
                <div className="perf-top">
                  <div style={{ minWidth: 0 }}>
                    <div style={{ fontSize: '0.72rem', fontWeight: 700, color: 'var(--ink-muted)', textTransform: 'uppercase' }}>
                      {r.itemCategory}
                    </div>
                    <Link to={`/item/${r.itemId}`} style={{ fontWeight: 700, fontSize: '1rem', color: 'var(--ink-primary)' }}>
                      {r.itemTitle}
                    </Link>
                  </div>
                  <span className="badge-pill" style={{ flexShrink: 0 }}>
                    {r.pointsLocked ? <Lock size={12} /> : <Clock size={12} />}
                    <span className="mono">
                      {r.pointsLocked
                        ? `${r.pointsAwarded} pts locked`
                        : `${r.pointsAwarded} pts (proj. ${r.projectedPoints})`}
                    </span>
                  </span>
                </div>

                <div className="perf-metrics">
                  <span className="perf-metric mono" style={{ fontWeight: 700, color: 'var(--ink-primary)' }}>
                    <Star size={14} fill="var(--star-fill)" color="var(--star-fill)" />
                    {Number(r.rating).toFixed(1)}
                  </span>
                  <span className="perf-metric mono">
                    <Eye size={14} /> {r.views} views
                  </span>
                  <span className="perf-metric mono" style={{ color: 'var(--emerald)' }}>
                    <ThumbsUp size={14} /> {r.likesCount}
                  </span>
                  <span className="perf-metric mono" style={{ color: 'var(--danger)' }}>
                    <ThumbsDown size={14} /> {r.dislikesCount}
                  </span>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Responsive Points History Ledger */}
      <section className="panel">
        <h2 style={{ margin: '0 0 0.6rem', fontSize: '1.15rem', fontWeight: 800 }}>
          Points History
        </h2>
        {pointsHistory.length === 0 ? (
          <p style={{ margin: 0, color: 'var(--ink-muted)' }}>No points activity yet.</p>
        ) : (
          <div className="ledger-list">
            {pointsHistory.map((h) => (
              <div key={h.id} className="ledger-row">
                <div style={{ minWidth: 0 }}>
                  <div style={{ fontWeight: 600, fontSize: '0.92rem' }}>{h.reason}</div>
                  <div className="field-hint">
                    {new Date(h.created_at).toLocaleDateString()}
                    {h.item_title ? ` · ${h.item_title}` : ''}
                  </div>
                </div>
                <span className={`ledger-amount ${h.amount >= 0 ? 'pos' : 'neg'}`}>
                  {h.amount >= 0 ? `+${h.amount}` : h.amount} pts
                </span>
              </div>
            ))}
          </div>
        )}
      </section>
    </main>
  );
}
