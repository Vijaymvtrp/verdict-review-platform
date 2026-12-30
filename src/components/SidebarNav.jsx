import React, { useEffect, useRef, useState } from 'react';
import { Link, NavLink, useNavigate } from 'react-router-dom';
import {
  Check,
  Compass,
  HelpCircle,
  Home,
  LayoutDashboard,
  LogOut,
  PenSquare,
  Plus,
  Search,
  Shield,
  Star,
  User,
  X,
} from 'lucide-react';
import { api } from '../api.js';
import { useAuth } from '../context/AuthContext.jsx';
import { Avatar } from './Avatar.jsx';
import { HalfStarPicker } from './StarRating.jsx';

function countWords(str) {
  const t = str.trim();
  return t ? t.split(/\s+/).length : 0;
}

export function SidebarNav() {
  const { user, config, openSignIn, logout, refreshUser, notify } = useAuth();
  const navigate = useNavigate();
  const rulesDialogRef = useRef(null);
  const composeDialogRef = useRef(null);

  const [items, setItems] = useState([]);
  const [itemSearch, setItemSearch] = useState('');
  const [selectedItem, setSelectedItem] = useState(null);
  const [addingNewItem, setAddingNewItem] = useState(false);
  const [newItemTitle, setNewItemTitle] = useState('');
  const [newItemCategory, setNewItemCategory] = useState('Movies');
  const [newItemLocation, setNewItemLocation] = useState('');

  const [rating, setRating] = useState(4.5);
  const [body, setBody] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState('');

  const loadItems = () => {
    api.getItems().then((res) => {
      const list = res.items || [];
      setItems(list);
    }).catch(() => {});
  };

  useEffect(() => {
    loadItems();
  }, []);

  const openCompose = () => {
    if (!user) return openSignIn();
    setFormError('');
    setAddingNewItem(false);
    loadItems();
    composeDialogRef.current?.showModal();
  };

  useEffect(() => {
    const handler = () => openCompose();
    window.addEventListener('verdict:open-compose', handler);
    return () => window.removeEventListener('verdict:open-compose', handler);
  });

  const handleComposeSubmit = async (e) => {
    e.preventDefault();
    setFormError('');
    const wc = countWords(body);
    if (wc < 10 || wc > 300) {
      setFormError(`Review must be between 10 and 300 words (currently ${wc}).`);
      return;
    }

    let targetItemId = selectedItem?.id;

    setSubmitting(true);
    try {
      if (addingNewItem) {
        if (!newItemTitle.trim()) {
          setFormError('Please enter a title for the new item.');
          setSubmitting(false);
          return;
        }
        const created = await api.createItem({
          title: newItemTitle.trim(),
          category: newItemCategory,
          location: newItemLocation.trim(),
        });
        targetItemId = created.item.id;
      }

      if (!targetItemId) {
        setFormError('Please select an existing item or add a new one.');
        setSubmitting(false);
        return;
      }

      await api.createReview({ itemId: Number(targetItemId), rating, body });
      setBody('');
      setItemSearch('');
      setSelectedItem(null);
      setAddingNewItem(false);
      setNewItemTitle('');
      setNewItemLocation('');
      composeDialogRef.current?.close();
      notify('Review posted! +8 base points credited.');
      await refreshUser();
      navigate(`/item/${targetItemId}`);
    } catch (err) {
      setFormError(err.message);
    } finally {
      setSubmitting(false);
    }
  };

  const wordCount = countWords(body);
  const q = itemSearch.trim().toLowerCase();
  const matchingItems = items
    .filter(
      (it) =>
        !q ||
        it.title.toLowerCase().includes(q) ||
        it.category.toLowerCase().includes(q) ||
        (it.location || '').toLowerCase().includes(q)
    )
    .slice(0, 6);

  return (
    <>
      {/* Mobile Top Bar */}
      <div className="mobile-topbar">
        <Link to="/" style={{ display: 'inline-flex', alignItems: 'center', gap: '0.5rem' }}>
          <span className="brand-mark" aria-hidden="true">V</span>
          <strong style={{ fontFamily: 'var(--font-serif)', fontSize: '1.45rem' }}>Verdict</strong>
        </Link>
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
          <button type="button" className="icon-btn" aria-label="Rules" onClick={() => rulesDialogRef.current?.showModal()}>
            <HelpCircle size={17} />
          </button>
          {user ? (
            <Link to={`/u/${user.username || ''}`} aria-label="Profile">
              <Avatar name={user.displayName} username={user.username} src={user.avatarUrl} size={34} />
            </Link>
          ) : (
            <button type="button" className="btn btn-primary btn-sm" onClick={openSignIn}>
              Sign in
            </button>
          )}
        </div>
      </div>

      {/* Desktop Left Rail */}
      <aside className="left-rail" aria-label="Primary sidebar">
        <div>
          <Link to="/" className="brand">
            <span className="brand-mark" aria-hidden="true">V</span>
            <span className="brand-text">Verdict</span>
          </Link>

          <nav className="rail-nav" aria-label="Primary navigation">
            <NavLink to="/" end className={({ isActive }) => `rail-link ${isActive ? 'active' : ''}`}>
              <Home size={22} /> <span className="nav-label">Home</span>
            </NavLink>
            <NavLink to="/?tab=items" className="rail-link">
              <Compass size={22} /> <span className="nav-label">Explore</span>
            </NavLink>
            {user?.role !== 'admin' && (
              <NavLink to="/dashboard" className={({ isActive }) => `rail-link ${isActive ? 'active' : ''}`}>
                <LayoutDashboard size={22} /> <span className="nav-label">Dashboard</span>
              </NavLink>
            )}
            {user && user.role !== 'admin' && (
              <NavLink to={`/u/${user.username || ''}`} className={({ isActive }) => `rail-link ${isActive ? 'active' : ''}`}>
                <User size={22} /> <span className="nav-label">Profile</span>
              </NavLink>
            )}
            {user?.role === 'admin' && (
              <NavLink to="/admin" className={({ isActive }) => `rail-link ${isActive ? 'active' : ''}`}>
                <Shield size={22} /> <span className="nav-label">Admin Panel</span>
              </NavLink>
            )}
            <button type="button" className="rail-link" onClick={() => rulesDialogRef.current?.showModal()}>
              <HelpCircle size={22} /> <span className="nav-label">Rules &amp; Badges</span>
            </button>
          </nav>

          {user?.role !== 'admin' && (
            <button type="button" className="rail-post-btn" onClick={openCompose}>
              <PenSquare size={18} />
              <span className="post-btn-label">Write Review</span>
            </button>
          )}
        </div>

        <div>
          {user ? (
            <div className="account-card">
              <Link
                to={user.role === 'admin' ? '/admin' : `/u/${user.username || ''}`}
                style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', minWidth: 0 }}
              >
                <Avatar name={user.displayName} username={user.username} src={user.avatarUrl} size={38} />
                <div className="account-meta" style={{ minWidth: 0 }}>
                  <div style={{ fontWeight: 700, fontSize: '0.88rem', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                    {user.displayName}
                  </div>
                  <div className="mono" style={{ fontSize: '0.76rem', color: 'var(--ink-muted)' }}>
                    {user.role === 'admin' ? 'Administrator' : `@${user.username} · ${user.totalPoints}p`}
                  </div>
                </div>
              </Link>
              <button type="button" className="icon-btn" onClick={logout} title="Sign out" aria-label="Sign out">
                <LogOut size={15} />
              </button>
            </div>
          ) : (
            <button type="button" className="btn btn-primary" style={{ width: '100%' }} onClick={openSignIn}>
              <span className="nav-label">Sign in with Google</span>
            </button>
          )}
        </div>
      </aside>

      {/* Mobile Floating Post Review Button */}
      {user?.role !== 'admin' && (
        <button type="button" className="mobile-fab" aria-label="Post Review" onClick={openCompose}>
          <PenSquare size={22} />
        </button>
      )}

      {/* Mobile Bottom Nav */}
      <nav className="mobile-bottom-nav" aria-label="Mobile navigation">
        <NavLink to="/" end className="icon-btn" aria-label="Home"><Home size={20} /></NavLink>
        <NavLink to="/?tab=items" className="icon-btn" aria-label="Explore"><Compass size={20} /></NavLink>
        {user?.role !== 'admin' && (
          <NavLink to="/dashboard" className="icon-btn" aria-label="Dashboard"><LayoutDashboard size={20} /></NavLink>
        )}
        {user && user.role !== 'admin' && (
          <NavLink to={`/u/${user.username || ''}`} className="icon-btn" aria-label="Profile"><User size={20} /></NavLink>
        )}
        {user?.role === 'admin' && (
          <NavLink to="/admin" className="icon-btn" aria-label="Admin"><Shield size={20} /></NavLink>
        )}
      </nav>

      {/* Quick Write Review Modal with Searchable Item Picker & Add New Item */}
      <dialog ref={composeDialogRef} closedby="any" aria-labelledby="compose-title">
        <div className="dialog-inner">
          <div className="dialog-header">
            <h1 id="compose-title">Write a Review</h1>
            <button type="button" className="icon-btn" aria-label="Close" onClick={() => composeDialogRef.current?.close()}>
              <X size={18} />
            </button>
          </div>
          <form onSubmit={handleComposeSubmit}>
            {!addingNewItem ? (
              <div className="form-field">
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <label htmlFor="compose-item-search">Find Existing Item *</label>
                  <button
                    type="button"
                    className="read-more-inline"
                    style={{ fontSize: '0.8rem' }}
                    onClick={() => {
                      setAddingNewItem(true);
                      setNewItemTitle(itemSearch);
                      setSelectedItem(null);
                    }}
                  >
                    <Plus size={13} style={{ verticalAlign: '-2px' }} /> Add new item
                  </button>
                </div>

                {selectedItem ? (
                  <div
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      padding: '0.6rem 0.85rem',
                      border: '1.5px solid var(--x-blue)',
                      borderRadius: 'var(--radius-sm)',
                      background: 'var(--accent-soft)',
                    }}
                  >
                    <div>
                      <div style={{ fontSize: '0.72rem', fontWeight: 700, color: 'var(--reddit-orange)', textTransform: 'uppercase' }}>
                        {selectedItem.category}
                      </div>
                      <div style={{ fontWeight: 700 }}>{selectedItem.title}</div>
                      <div className="field-hint">
                        {selectedItem.location || selectedItem.subtitle || 'Existing item'} · {Number(selectedItem.avg_rating).toFixed(1)}★ ({selectedItem.review_count} reviews)
                      </div>
                    </div>
                    <button
                      type="button"
                      className="btn btn-secondary btn-sm"
                      onClick={() => setSelectedItem(null)}
                    >
                      Change
                    </button>
                  </div>
                ) : (
                  <>
                    <div className="right-search" style={{ borderRadius: 'var(--radius-sm)' }}>
                      <Search size={15} color="var(--ink-muted)" />
                      <input
                        id="compose-item-search"
                        type="search"
                        placeholder="Search by title, category, or location..."
                        value={itemSearch}
                        onChange={(e) => setItemSearch(e.target.value)}
                      />
                    </div>
                    <div
                      style={{
                        border: '1px solid var(--border-subtle)',
                        borderRadius: 'var(--radius-sm)',
                        maxHeight: 165,
                        overflowY: 'auto',
                        marginTop: '0.35rem',
                      }}
                    >
                      {matchingItems.map((it) => (
                        <button
                          key={it.id}
                          type="button"
                          onClick={() => setSelectedItem(it)}
                          style={{
                            width: '100%',
                            textAlign: 'left',
                            padding: '0.5rem 0.75rem',
                            border: 'none',
                            borderBottom: '1px solid var(--border-subtle)',
                            background: 'transparent',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'space-between',
                            gap: '0.5rem',
                          }}
                        >
                          <div style={{ minWidth: 0 }}>
                            <div style={{ fontWeight: 700, fontSize: '0.88rem' }}>{it.title}</div>
                            <div className="field-hint" style={{ fontSize: '0.76rem' }}>
                              {it.category}{it.location ? ` · ${it.location}` : ''}
                            </div>
                          </div>
                          <span className="badge-pill mono" style={{ flexShrink: 0 }}>
                            <Star size={11} fill="var(--star-fill)" color="var(--star-fill)" />
                            {Number(it.avg_rating).toFixed(1)} ({it.review_count})
                          </span>
                        </button>
                      ))}
                      {matchingItems.length === 0 && (
                        <div style={{ padding: '0.65rem 0.75rem', fontSize: '0.84rem', color: 'var(--ink-muted)' }}>
                          No matching item found.{' '}
                          <button
                            type="button"
                            className="read-more-inline"
                            onClick={() => {
                              setAddingNewItem(true);
                              setNewItemTitle(itemSearch);
                            }}
                          >
                            + Add “{itemSearch}” as a new item
                          </button>
                        </div>
                      )}
                    </div>
                  </>
                )}
              </div>
            ) : (
              <div className="panel" style={{ marginBottom: '0.9rem', background: 'var(--bg-subtle)' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.6rem' }}>
                  <strong style={{ fontSize: '0.9rem' }}>Add New Item to Catalog</strong>
                  <button
                    type="button"
                    className="read-more-inline"
                    style={{ fontSize: '0.8rem' }}
                    onClick={() => setAddingNewItem(false)}
                  >
                    ← Back to search
                  </button>
                </div>
                <div className="form-field">
                  <label htmlFor="new-item-title">Item Title *</label>
                  <input
                    id="new-item-title"
                    className="input"
                    required
                    placeholder="e.g. Interstellar, Joe's Pizza, Elden Ring"
                    value={newItemTitle}
                    onChange={(e) => setNewItemTitle(e.target.value)}
                  />
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.6rem' }}>
                  <div className="form-field" style={{ marginBottom: 0 }}>
                    <label htmlFor="new-item-cat">Category *</label>
                    <select
                      id="new-item-cat"
                      className="select"
                      value={newItemCategory}
                      onChange={(e) => setNewItemCategory(e.target.value)}
                    >
                      {(config.categories || []).map((c) => (
                        <option key={c} value={c}>{c}</option>
                      ))}
                    </select>
                  </div>
                  <div className="form-field" style={{ marginBottom: 0 }}>
                    <label htmlFor="new-item-loc">Location / Info</label>
                    <input
                      id="new-item-loc"
                      className="input"
                      placeholder="City or platform (optional)"
                      value={newItemLocation}
                      onChange={(e) => setNewItemLocation(e.target.value)}
                    />
                  </div>
                </div>
              </div>
            )}

            <div className="form-field">
              <label>Rating (0.5 to 5.0 stars)</label>
              <HalfStarPicker value={rating} onChange={setRating} />
            </div>
            <div className="form-field">
              <label htmlFor="compose-body">Your Review (10–300 words, text only) *</label>
              <textarea
                id="compose-body"
                className="textarea"
                required
                value={body}
                onChange={(e) => {
                  setBody(e.target.value);
                  setFormError('');
                }}
                placeholder="What did you think? Share specific details..."
              />
              <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                <span className="field-hint">+8 pts immediately • 48h performance lock-in</span>
                <span className="mono" style={{ fontSize: '0.8rem', color: wordCount < 10 || wordCount > 300 ? 'var(--danger)' : 'var(--emerald)', fontWeight: 700 }}>
                  {wordCount} / 300
                </span>
              </div>
            </div>
            {formError && <p role="alert" className="field-error">{formError}</p>}
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.5rem' }}>
              <button type="button" className="btn btn-secondary" onClick={() => composeDialogRef.current?.close()}>
                Cancel
              </button>
              <button type="submit" className="btn btn-accent" disabled={submitting}>
                <Check size={15} /> {submitting ? 'Posting…' : 'Post Review'}
              </button>
            </div>
          </form>
        </div>
      </dialog>

      {/* Badges & Points Rules Modal */}
      <dialog ref={rulesDialogRef} closedby="any" aria-labelledby="rules-title">
        <div className="dialog-inner">
          <div className="dialog-header">
            <h1 id="rules-title">Badges &amp; Points Rules</h1>
            <button type="button" className="icon-btn" aria-label="Close" onClick={() => rulesDialogRef.current?.close()}>
              <X size={18} />
            </button>
          </div>
          <table className="data-table" style={{ marginBottom: '1rem' }}>
            <thead>
              <tr>
                <th>Badge</th>
                <th>Reviews</th>
                <th>Daily Limit</th>
              </tr>
            </thead>
            <tbody>
              {(config.badges || []).map((b) => (
                <tr key={b.level}>
                  <td><span className={`badge-pill lvl-${b.level}`}>{b.name}</span></td>
                  <td className="mono">{b.minReviews}+</td>
                  <td className="mono">{b.dailyLimit}/day</td>
                </tr>
              ))}
            </tbody>
          </table>
          <div style={{ fontSize: '0.84rem', color: 'var(--ink-secondary)', background: 'var(--bg-subtle)', padding: '0.85rem', borderRadius: 'var(--radius-sm)' }}>
            <strong>Points (48h Lock-in):</strong> +8 base points immediately. After 48 hours, performance settles and locks
            (+1 per 10 views, +3 per like, -2 per dislike, +10 at 50 views, +20 at 100 views, +30 at 25 likes, -10 if dislikes &gt; likes). Cap: 150 pts/review, min 0.
          </div>
        </div>
      </dialog>
    </>
  );
}
