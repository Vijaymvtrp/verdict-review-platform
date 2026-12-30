import React, { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Search, Star, TrendingUp } from 'lucide-react';
import { api } from '../api.js';
import { useAuth } from '../context/AuthContext.jsx';

export function RightRail() {
  const { user, openSignIn } = useAuth();
  const navigate = useNavigate();
  const [query, setQuery] = useState('');
  const [trending, setTrending] = useState([]);

  useEffect(() => {
    api.getItems({ sort: 'popular' }).then((res) => {
      setTrending((res.items || []).slice(0, 5));
    }).catch(() => {});
  }, []);

  const handleSearch = (e) => {
    e.preventDefault();
    navigate(`/?q=${encodeURIComponent(query.trim())}`);
  };

  return (
    <aside className="right-rail" aria-label="Trending and search">
      <search>
        <form className="right-search" onSubmit={handleSearch}>
          <Search size={16} color="var(--ink-muted)" />
          <label htmlFor="rail-search" className="visually-hidden">Search Verdict</label>
          <input
            id="rail-search"
            type="search"
            placeholder="Search Verdict"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </form>
      </search>

      {!user && (
        <section className="rail-card">
          <h2>New to Verdict?</h2>
          <p style={{ margin: '0 0 0.85rem', fontSize: '0.86rem', color: 'var(--ink-muted)' }}>
            Sign in with Google to write half-star reviews, vote, follow critics, and earn reward points.
          </p>
          <button type="button" className="btn btn-primary" style={{ width: '100%' }} onClick={openSignIn}>
            Sign in with Google
          </button>
        </section>
      )}

      <section className="rail-card">
        <h2 style={{ display: 'flex', alignItems: 'center', gap: '0.45rem' }}>
          <TrendingUp size={18} color="var(--reddit-orange)" /> Trending Now
        </h2>
        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.2rem' }}>
          {trending.map((item) => (
            <Link key={item.id} to={`/item/${item.id}`} className="trending-row">
              <div style={{ minWidth: 0 }}>
                <div style={{ fontSize: '0.73rem', color: 'var(--ink-muted)', fontWeight: 600 }}>
                  {item.category} · {item.review_count} reviews
                </div>
                <div style={{ fontWeight: 700, fontSize: '0.92rem', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                  {item.title}
                </div>
              </div>
              <span className="badge-pill mono" style={{ flexShrink: 0 }}>
                <Star size={11} fill="var(--star-fill)" color="var(--star-fill)" />
                {Number(item.avg_rating).toFixed(1)}
              </span>
            </Link>
          ))}
        </div>
      </section>

      <div style={{ fontSize: '0.78rem', color: 'var(--ink-muted)', padding: '0 0.4rem' }}>
        Verdict © 2026 · Half-Star Community Reviews
      </div>
    </aside>
  );
}
