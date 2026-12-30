import React, { useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, Calendar, MapPin, PenSquare } from 'lucide-react';
import { api } from '../api.js';
import { useAuth } from '../context/AuthContext.jsx';
import { ItemThumb } from '../components/Avatar.jsx';
import { HalfStarPicker, StarDisplay } from '../components/StarRating.jsx';
import { ReviewCard } from '../components/ReviewCard.jsx';

function countWords(str) {
  const t = str.trim();
  return t ? t.split(/\s+/).length : 0;
}

export function ItemPage() {
  const { id } = useParams();
  const { user, openSignIn, refreshUser, notify } = useAuth();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [filterRating, setFilterRating] = useState('all');
  const [sort, setSort] = useState('latest');

  const [showWriteForm, setShowWriteForm] = useState(false);
  const [rating, setRating] = useState(4.5);
  const [body, setBody] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState('');

  const loadItem = useCallback(async () => {
    try {
      const res = await api.getItem(id, { rating: filterRating, sort });
      setData(res);
    } catch (err) {
      notify(err.message, 'error');
    } finally {
      setLoading(false);
    }
  }, [id, filterRating, sort, notify]);

  useEffect(() => {
    loadItem();
  }, [loadItem]);

  // Record a view for displayed reviews once on initial load
  useEffect(() => {
    if (!data?.reviews?.length) return;
    data.reviews.slice(0, 3).forEach((rev) => {
      api.viewReview(rev.id).catch(() => {});
    });
  }, [id]); // eslint-disable-line react-hooks/exhaustive-deps

  const handleWriteSubmit = async (e) => {
    e.preventDefault();
    setFormError('');
    const wc = countWords(body);
    if (wc < 10 || wc > 300) {
      setFormError(`Review must be between 10 and 300 words (currently ${wc} words).`);
      return;
    }
    setSubmitting(true);
    try {
      await api.createReview({ itemId: Number(id), rating, body });
      setBody('');
      setShowWriteForm(false);
      notify('Review published! +8 base points credited.');
      await Promise.all([loadItem(), refreshUser()]);
    } catch (err) {
      setFormError(err.message);
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) {
    return (
      <div className="container" style={{ padding: '3rem 1.25rem' }}>
        Loading item…
      </div>
    );
  }

  if (!data?.item) {
    return (
      <div className="container" style={{ padding: '3rem 1.25rem' }}>
        <p>Item not found.</p>
        <Link to="/" className="btn btn-secondary">
          Back to Discover
        </Link>
      </div>
    );
  }

  const { item, distribution, reviews, totalMatching, isGuestLimited } = data;
  const maxDistCount = Math.max(1, ...Object.values(distribution));
  const wordCount = countWords(body);

  return (
    <main className="container" style={{ paddingBottom: '3rem' }}>
      <div style={{ marginTop: '1.25rem' }}>
        <Link to="/" className="nav-link" style={{ paddingLeft: 0 }}>
          <ArrowLeft size={16} /> Back to Discover
        </Link>
      </div>

      <section className="item-hero">
        <ItemThumb
          src={item.image_url}
          title={item.title}
          category={item.category}
          className="item-hero-img"
          iconSize={48}
        />
        <div style={{ display: 'flex', flexDirection: 'column', justifyContent: 'space-between' }}>
          <div>
            <span className="item-cat">{item.category}</span>
            <h1 style={{ margin: '0.2rem 0 0.4rem', fontFamily: 'var(--font-serif)', fontSize: '2.35rem', fontWeight: 400 }}>
              {item.title}
            </h1>
            <p style={{ margin: '0 0 0.75rem', color: 'var(--ink-secondary)', fontWeight: 500 }}>
              {item.subtitle}
            </p>
            <div style={{ display: 'flex', gap: '1rem', color: 'var(--ink-muted)', fontSize: '0.85rem', marginBottom: '1rem' }}>
              {item.release_year && (
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                  <Calendar size={14} /> {item.release_year}
                </span>
              )}
              {item.location && (
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                  <MapPin size={14} /> {item.location}
                </span>
              )}
            </div>
            <p style={{ margin: 0, color: 'var(--ink-secondary)', maxWidth: '64ch' }}>{item.description}</p>
          </div>

          <div style={{ marginTop: '1.25rem', display: 'flex', alignItems: 'center', gap: '1rem', flexWrap: 'wrap' }}>
            <button
              type="button"
              className="btn btn-primary"
              onClick={() => {
                if (!user) return openSignIn();
                setShowWriteForm((v) => !v);
              }}
            >
              <PenSquare size={16} /> Write a Review
            </button>
            {user && (
              <span className="field-hint">
                Daily limit: <strong className="mono">{user.dailyUsed}/{user.dailyLimit}</strong> ({user.badge.name})
              </span>
            )}
          </div>
        </div>
      </section>

      {showWriteForm && user && (
        <section className="panel" style={{ marginBottom: '1.75rem' }} aria-label="Write a review">
          <h2 style={{ marginTop: 0, fontFamily: 'var(--font-serif)', fontSize: '1.65rem', fontWeight: 400 }}>
            Your Review for {item.title}
          </h2>
          <form onSubmit={handleWriteSubmit}>
            <div className="form-field">
              <label>Rating (0.5 to 5 stars)</label>
              <HalfStarPicker value={rating} onChange={setRating} />
            </div>
            <div className="form-field">
              <label htmlFor="review-body-input">Review Text (10–300 words) *</label>
              <textarea
                id="review-body-input"
                className="textarea"
                required
                value={body}
                onChange={(e) => {
                  setBody(e.target.value);
                  setFormError('');
                }}
                placeholder="Share what stood out, who it's for, and why you gave this rating..."
              />
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <span className="field-hint">
                  Earn +8 base points immediately, plus performance bonuses after the 48-hour lock-in.
                </span>
                <span
                  className="mono"
                  style={{
                    fontSize: '0.82rem',
                    color: wordCount < 10 || wordCount > 300 ? 'var(--danger)' : 'var(--emerald)',
                    fontWeight: 600,
                  }}
                >
                  {wordCount} / 300 words
                </span>
              </div>
            </div>
            {formError && (
              <p role="alert" className="field-error">
                {formError}
              </p>
            )}
            <div style={{ display: 'flex', gap: '0.6rem' }}>
              <button type="submit" className="btn btn-primary" disabled={submitting}>
                {submitting ? 'Publishing…' : 'Publish Review'}
              </button>
              <button type="button" className="btn btn-secondary" onClick={() => setShowWriteForm(false)}>
                Cancel
              </button>
            </div>
          </form>
        </section>
      )}

      <section className="rating-summary-grid">
        <div className="panel">
          <div className="stat-label">Overall Rating</div>
          <div style={{ display: 'flex', alignItems: 'baseline', gap: '0.6rem', margin: '0.4rem 0' }}>
            <span className="mono" style={{ fontSize: '2.6rem', fontWeight: 700, lineHeight: 1 }}>
              {Number(item.avgRating).toFixed(1)}
            </span>
            <span className="mono" style={{ color: 'var(--ink-muted)' }}>/ 5.0</span>
          </div>
          <StarDisplay rating={item.avgRating} size={20} />
          <p className="field-hint" style={{ marginTop: '0.6rem' }}>
            Based on <strong className="mono">{item.reviewCount}</strong> verified reviews
          </p>
          {filterRating !== 'all' && (
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              style={{ marginTop: '0.5rem' }}
              onClick={() => setFilterRating('all')}
            >
              Clear {filterRating}★ filter
            </button>
          )}
        </div>

        <div className="panel">
          <div className="stat-label" style={{ marginBottom: '0.65rem' }}>
            Rating Distribution (Click a bar to filter)
          </div>
          {Object.entries(distribution).map(([star, count]) => (
            <button
              key={star}
              type="button"
              onClick={() => setFilterRating(filterRating === star ? 'all' : star)}
              className="dist-row"
              style={{
                width: '100%',
                background: filterRating === star ? 'var(--accent-soft)' : 'transparent',
                border: 'none',
                borderRadius: '4px',
                padding: '2px 6px',
              }}
            >
              <span className="mono" style={{ textAlign: 'left', fontWeight: 600 }}>
                {star}★
              </span>
              <span className="dist-bar-track">
                <span className="dist-bar-fill" style={{ width: `${(count / maxDistCount) * 100}%`, display: 'block' }} />
              </span>
              <span className="mono" style={{ textAlign: 'right', color: 'var(--ink-muted)' }}>
                {count}
              </span>
            </button>
          ))}
        </div>
      </section>

      <section>
        <div className="toolbar-row">
          <h2 style={{ margin: 0, fontFamily: 'var(--font-serif)', fontSize: '1.75rem', fontWeight: 400 }}>
            Reviews ({totalMatching})
          </h2>
          <div style={{ display: 'flex', gap: '0.6rem', flexWrap: 'wrap' }}>
            <select
              aria-label="Filter by star rating"
              className="select"
              style={{ width: 'auto', minHeight: '38px', padding: '0.3rem 0.7rem' }}
              value={filterRating}
              onChange={(e) => setFilterRating(e.target.value)}
            >
              <option value="all">All Ratings</option>
              {[5, 4.5, 4, 3.5, 3, 2.5, 2, 1.5, 1, 0.5].map((s) => (
                <option key={s} value={s.toFixed(1)}>
                  {s.toFixed(1)} ★ only
                </option>
              ))}
            </select>
            <select
              aria-label="Sort reviews"
              className="select"
              style={{ width: 'auto', minHeight: '38px', padding: '0.3rem 0.7rem' }}
              value={sort}
              onChange={(e) => setSort(e.target.value)}
            >
              <option value="latest">Latest</option>
              <option value="most_liked">Most Liked</option>
              <option value="most_helpful">Most Helpful</option>
              <option value="highest">Highest Rated</option>
              <option value="lowest">Lowest Rated</option>
            </select>
          </div>
        </div>

        {reviews.length === 0 ? (
          <div className="panel" style={{ textAlign: 'center', padding: '2.5rem 1rem' }}>
            No reviews match this filter yet.
          </div>
        ) : (
          reviews.map((rev) => (
            <ReviewCard key={rev.id} review={rev} onUpdated={loadItem} onDeleted={loadItem} />
          ))
        )}

        {isGuestLimited && (
          <div className="guest-gate">
            <p style={{ margin: '0 0 0.75rem', fontWeight: 600 }}>
              Showing top 5 reviews for guests. Sign in with Google to read all {totalMatching} reviews, vote, and follow critics.
            </p>
            <button type="button" className="btn btn-primary" onClick={openSignIn}>
              Sign in with Google
            </button>
          </div>
        )}
      </section>
    </main>
  );
}
