import React, { useCallback, useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Flame, Star } from 'lucide-react';
import { api } from '../api.js';
import { useAuth } from '../context/AuthContext.jsx';
import { ItemThumb } from '../components/Avatar.jsx';
import { ReviewCard } from '../components/ReviewCard.jsx';

export function HomePage() {
  const { config, openSignIn } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();
  const activeTab = searchParams.get('tab') === 'items' ? 'items' : 'feed';
  const urlQuery = searchParams.get('q') || '';

  const [category, setCategory] = useState('All');
  const [feedSort, setFeedSort] = useState('latest');
  const [itemSort, setItemSort] = useState('popular');
  const [reviews, setReviews] = useState([]);
  const [isGuestLimited, setIsGuestLimited] = useState(false);
  const [totalMatching, setTotalMatching] = useState(0);
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);

  const loadContent = useCallback(async () => {
    setLoading(true);
    try {
      if (activeTab === 'feed') {
        const res = await api.getFeedReviews({ category, sort: feedSort, q: urlQuery });
        setReviews(res.reviews || []);
        setIsGuestLimited(Boolean(res.isGuestLimited));
        setTotalMatching(res.totalMatching || 0);
      } else {
        const res = await api.getItems({ category, sort: itemSort, q: urlQuery });
        setItems(res.items || []);
      }
    } finally {
      setLoading(false);
    }
  }, [activeTab, category, feedSort, itemSort, urlQuery]);

  useEffect(() => {
    loadContent();
  }, [loadContent]);

  const allCategories = ['All', ...(config.categories || [])];

  return (
    <main>
      {/* X-style Sticky Top Tabs */}
      <div className="sticky-feed-header">
        <div className="feed-tabs" role="tablist">
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'feed'}
            className={`feed-tab ${activeTab === 'feed' ? 'active' : ''}`}
            onClick={() => setSearchParams(urlQuery ? { q: urlQuery } : {})}
          >
            Reviews Feed
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'items'}
            className={`feed-tab ${activeTab === 'items' ? 'active' : ''}`}
            onClick={() => setSearchParams({ tab: 'items', ...(urlQuery ? { q: urlQuery } : {}) })}
          >
            Browse Items
          </button>
        </div>
      </div>

      {/* Category / Community Strip */}
      <div className="community-strip" role="navigation" aria-label="Categories">
        {allCategories.map((cat) => (
          <button
            key={cat}
            type="button"
            className={`comm-pill ${category === cat ? 'active' : ''}`}
            onClick={() => setCategory(cat)}
          >
            {cat === 'All' ? 'All Categories' : cat}
          </button>
        ))}
      </div>

      {/* Inline X-style Post Review Bar */}
      <div className="feed-compose-bar">
        <button
          type="button"
          className="feed-compose-trigger"
          onClick={() => window.dispatchEvent(new CustomEvent('verdict:open-compose'))}
        >
          What are you reviewing today? Share your verdict…
        </button>
        <button
          type="button"
          className="btn btn-accent btn-sm"
          onClick={() => window.dispatchEvent(new CustomEvent('verdict:open-compose'))}
        >
          Post Review
        </button>
      </div>

      {/* Sort Strip */}
      <div className="sort-strip">
        <div className="sort-pills">
          {activeTab === 'feed' ? (
            <>
              <button type="button" className={`sort-pill ${feedSort === 'latest' ? 'active' : ''}`} onClick={() => setFeedSort('latest')}>
                Latest
              </button>
              <button type="button" className={`sort-pill ${feedSort === 'top' ? 'active' : ''}`} onClick={() => setFeedSort('top')}>
                <Flame size={13} style={{ verticalAlign: '-2px', marginRight: 3 }} /> Top
              </button>
              <button type="button" className={`sort-pill ${feedSort === 'helpful' ? 'active' : ''}`} onClick={() => setFeedSort('helpful')}>
                Most Helpful
              </button>
            </>
          ) : (
            <>
              <button type="button" className={`sort-pill ${itemSort === 'popular' ? 'active' : ''}`} onClick={() => setItemSort('popular')}>
                Most Reviewed
              </button>
              <button type="button" className={`sort-pill ${itemSort === 'highest' ? 'active' : ''}`} onClick={() => setItemSort('highest')}>
                Highest Rated
              </button>
              <button type="button" className={`sort-pill ${itemSort === 'newest' ? 'active' : ''}`} onClick={() => setItemSort('newest')}>
                Newest
              </button>
            </>
          )}
        </div>

        {urlQuery && (
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={() => setSearchParams(activeTab === 'items' ? { tab: 'items' } : {})}
          >
            Clear “{urlQuery}”
          </button>
        )}
      </div>

      {loading ? (
        <div className="center-pad" style={{ color: 'var(--ink-muted)' }}>Loading…</div>
      ) : activeTab === 'feed' ? (
        <div>
          {reviews.length === 0 ? (
            <div className="center-pad" style={{ color: 'var(--ink-muted)' }}>
              No reviews match this filter yet.
            </div>
          ) : (
            reviews.map((rev) => (
              <ReviewCard key={rev.id} review={rev} showItemLink onUpdated={loadContent} onDeleted={loadContent} />
            ))
          )}
          {isGuestLimited && (
            <div className="guest-gate">
              <p style={{ margin: '0 0 0.75rem', fontWeight: 600 }}>
                Showing top 5 reviews for guests. Sign in with Google to unlock all {totalMatching} reviews.
              </p>
              <button type="button" className="btn btn-primary" onClick={openSignIn}>
                Sign in with Google
              </button>
            </div>
          )}
        </div>
      ) : (
        <div className="items-grid">
          {items.map((item) => (
            <Link key={item.id} to={`/item/${item.id}`} className="item-card">
              <div className="item-thumb-wrap">
                <ItemThumb
                  src={item.image_url}
                  title={item.title}
                  category={item.category}
                  className="item-thumb"
                  iconSize={36}
                />
                <span className="item-floating-cat">{item.category}</span>
                <span className="item-floating-rating">
                  <Star size={11} fill="var(--star-fill)" color="var(--star-fill)" />
                  {Number(item.avg_rating).toFixed(1)}
                </span>
              </div>
              <div className="item-body">
                <h2 className="item-title">{item.title}</h2>
                <p className="item-subtitle">{item.subtitle || item.location || item.category}</p>
                <div className="item-footer">
                  <span style={{ color: 'var(--ink-muted)' }}>{item.location || item.release_year || 'Rated'}</span>
                  <span className="mono" style={{ fontWeight: 700 }}>{item.review_count} reviews</span>
                </div>
              </div>
            </Link>
          ))}
        </div>
      )}
    </main>
  );
}
