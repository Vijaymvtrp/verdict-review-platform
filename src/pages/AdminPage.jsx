import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { EyeOff, Pencil, Plus, Search, Shield, Star, Trash2, X } from 'lucide-react';
import { api } from '../api.js';
import { useAuth } from '../context/AuthContext.jsx';

export function AdminPage() {
  const { user, config, notify } = useAuth();
  const [tab, setTab] = useState('users');
  const [overview, setOverview] = useState(null);
  const [users, setUsers] = useState([]);
  const [reviews, setReviews] = useState([]);
  const [reports, setReports] = useState([]);
  const [items, setItems] = useState([]);
  const [search, setSearch] = useState('');
  const [showAddItem, setShowAddItem] = useState(false);

  const [newItem, setNewItem] = useState({
    title: '',
    category: 'Movies',
    subtitle: '',
    description: '',
    imageUrl: '',
    releaseYear: '',
    location: '',
  });

  const [editingItem, setEditingItem] = useState(null);
  const [pointsUser, setPointsUser] = useState(null);
  const [pointsDelta, setPointsDelta] = useState('50');

  const editItemDialogRef = useRef(null);
  const pointsDialogRef = useRef(null);

  const loadAll = useCallback(async () => {
    try {
      const [ov, us, rv, rp, it] = await Promise.all([
        api.adminOverview(),
        api.adminUsers(),
        api.adminReviews(),
        api.adminReports(),
        api.getItems(),
      ]);
      setOverview(ov);
      setUsers(us.users);
      setReviews(rv.reviews);
      setReports(rp.reports);
      setItems(it.items);
    } catch (err) {
      notify(err.message, 'error');
    }
  }, [notify]);

  useEffect(() => {
    if (user?.role === 'admin') {
      loadAll();
    }
  }, [user, loadAll]);

  if (!user || user.role !== 'admin') {
    return (
      <main className="container">
        <div className="panel" style={{ textAlign: 'center', padding: '2.5rem 1.25rem' }}>
          <Shield size={28} color="var(--ink-muted)" style={{ marginBottom: '0.5rem' }} />
          <h1 style={{ fontSize: '1.35rem', fontWeight: 800, margin: '0 0 0.4rem' }}>Admin Access Required</h1>
          <p style={{ color: 'var(--ink-secondary)', margin: '0 0 1rem' }}>
            Sign in with your administrator credentials to manage users, reviews, reports, and catalog items.
          </p>
          <Link to="/admin/login" className="btn btn-primary">
            Go to Admin Login
          </Link>
        </div>
      </main>
    );
  }

  const handleCreateItem = async (e) => {
    e.preventDefault();
    try {
      await api.adminCreateItem(newItem);
      setNewItem({ title: '', category: 'Movies', subtitle: '', description: '', imageUrl: '', releaseYear: '', location: '' });
      setShowAddItem(false);
      notify('Item added to catalog.');
      loadAll();
    } catch (err) {
      notify(err.message, 'error');
    }
  };

  const handleEditItemSubmit = async (e) => {
    e.preventDefault();
    if (!editingItem) return;
    try {
      await api.adminUpdateItem(editingItem.id, editingItem);
      editItemDialogRef.current?.close();
      notify('Item updated.');
      loadAll();
    } catch (err) {
      notify(err.message, 'error');
    }
  };

  const handlePointsSubmit = async (e) => {
    e.preventDefault();
    if (!pointsUser) return;
    try {
      await api.adminUpdateUser(pointsUser.id, { pointsDelta: Number(pointsDelta) });
      pointsDialogRef.current?.close();
      notify('Points adjusted.');
      loadAll();
    } catch (err) {
      notify(err.message, 'error');
    }
  };

  const q = search.trim().toLowerCase();
  const filteredUsers = users.filter(
    (u) => u.role !== 'admin' && (!q || u.displayName.toLowerCase().includes(q) || (u.username || '').toLowerCase().includes(q))
  );
  const filteredReviews = reviews.filter(
    (r) => !q || r.itemTitle.toLowerCase().includes(q) || r.body.toLowerCase().includes(q) || (r.author.username || '').toLowerCase().includes(q)
  );
  const filteredItems = items.filter(
    (it) => !q || it.title.toLowerCase().includes(q) || it.category.toLowerCase().includes(q)
  );

  return (
    <main className="container">
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '0.75rem', marginBottom: '1rem' }}>
        <h1 style={{ fontSize: '1.65rem', fontWeight: 800, margin: 0 }}>Admin Dashboard</h1>
        <span className="badge-pill lvl-6">Owner Controls</span>
      </div>

      {overview && (
        <div className="stats-grid">
          <div className="stat-card">
            <div className="stat-label">Users</div>
            <div className="stat-value">{overview.usersCount}</div>
          </div>
          <div className="stat-card">
            <div className="stat-label">Items</div>
            <div className="stat-value">{overview.itemsCount}</div>
          </div>
          <div className="stat-card">
            <div className="stat-label">Reviews</div>
            <div className="stat-value">{overview.reviewsCount}</div>
          </div>
          <div className="stat-card">
            <div className="stat-label">Open Reports</div>
            <div className="stat-value" style={{ color: overview.openReports > 0 ? 'var(--danger)' : 'inherit' }}>
              {overview.openReports}
            </div>
          </div>
        </div>
      )}

      <div className="tab-row" role="tablist">
        {[
          { id: 'users', label: `Users (${filteredUsers.length})` },
          { id: 'items', label: `Items (${items.length})` },
          { id: 'reviews', label: `Reviews (${reviews.length})` },
          { id: 'reports', label: `Reports (${reports.filter((r) => r.status === 'open').length})` },
        ].map((t) => (
          <button
            key={t.id}
            type="button"
            role="tab"
            aria-selected={tab === t.id}
            className={`tab-btn ${tab === t.id ? 'active' : ''}`}
            onClick={() => {
              setTab(t.id);
              setSearch('');
            }}
          >
            {t.label}
          </button>
        ))}
      </div>

      {tab !== 'reports' && (
        <div className="right-search" style={{ marginBottom: '1rem' }}>
          <Search size={16} color="var(--ink-muted)" />
          <label htmlFor="admin-search" className="visually-hidden">Filter {tab}</label>
          <input
            id="admin-search"
            type="search"
            placeholder={`Filter ${tab}…`}
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
      )}

      {/* REPORTS TAB */}
      {tab === 'reports' && (
        <section className="perf-list">
          {reports.length === 0 ? (
            <div className="panel" style={{ color: 'var(--ink-muted)' }}>No reports submitted.</div>
          ) : (
            reports.map((rep) => (
              <div key={rep.id} className="perf-card">
                <div className="perf-top">
                  <div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', flexWrap: 'wrap' }}>
                      <span
                        className="badge-pill"
                        style={
                          rep.status === 'open'
                            ? { background: 'var(--danger-soft)', color: 'var(--danger)', borderColor: 'var(--danger)' }
                            : {}
                        }
                      >
                        {rep.status.toUpperCase()}
                      </span>
                      <strong>{rep.item_title}</strong>
                    </div>
                    <div className="field-hint" style={{ marginTop: '0.2rem' }}>
                      Reported by <span className="mono">@{rep.reporter_username}</span> against{' '}
                      <span className="mono">@{rep.author_username}</span> · Reason: <strong>{rep.reason}</strong>
                    </div>
                  </div>
                </div>

                <p style={{ margin: 0, fontSize: '0.88rem', color: 'var(--ink-secondary)', background: 'var(--bg-subtle)', padding: '0.65rem 0.8rem', borderRadius: 'var(--radius-sm)' }}>
                  “{rep.review_body}”
                </p>
                {rep.details && (
                  <div className="field-hint">Reporter note: {rep.details}</div>
                )}

                <div style={{ display: 'flex', gap: '0.45rem', flexWrap: 'wrap' }}>
                  <button
                    type="button"
                    className="btn btn-danger btn-sm"
                    onClick={async () => {
                      await api.adminResolveReport(rep.id, { status: 'resolved', hideReview: true });
                      notify('Review hidden & report resolved.');
                      loadAll();
                    }}
                  >
                    Hide Review &amp; Resolve
                  </button>
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    onClick={async () => {
                      await api.adminResolveReport(rep.id, { status: 'dismissed' });
                      notify('Report dismissed.');
                      loadAll();
                    }}
                  >
                    Dismiss
                  </button>
                </div>
              </div>
            ))
          )}
        </section>
      )}

      {/* USERS TAB */}
      {tab === 'users' && (
        <section className="perf-list">
          {filteredUsers.map((u) => (
            <div key={u.id} className="perf-card">
              <div className="perf-top">
                <div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', flexWrap: 'wrap' }}>
                    <strong>{u.displayName}</strong>
                    <Link to={`/u/${u.username || ''}`} className="mono" style={{ fontSize: '0.82rem', color: 'var(--ink-muted)' }}>
                      @{u.username || 'unset'}
                    </Link>
                    <span
                      className="badge-pill"
                      style={
                        u.status === 'banned'
                          ? { background: 'var(--danger-soft)', color: 'var(--danger)' }
                          : u.status === 'suspended'
                          ? { background: '#fef3c7', color: '#b45309' }
                          : { background: 'var(--emerald-soft)', color: 'var(--emerald)' }
                      }
                    >
                      {u.status}
                    </span>
                  </div>
                  <div className="field-hint" style={{ marginTop: '0.25rem' }}>
                    <Link to={`/u/${u.username || ''}`} style={{ color: 'var(--x-blue)', fontWeight: 600 }}>
                      View Reviewer Profile →
                    </Link>
                  </div>
                </div>

                <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', flexWrap: 'wrap' }}>
                  <select
                    aria-label={`Badge for ${u.username}`}
                    className="select"
                    style={{ minHeight: '34px', padding: '0.2rem 0.5rem', width: 'auto', fontSize: '0.82rem' }}
                    value={u.badgeLevel}
                    onChange={async (e) => {
                      await api.adminUpdateUser(u.id, { badgeLevel: Number(e.target.value) });
                      notify('Badge updated.');
                      loadAll();
                    }}
                  >
                    {(config.badges || []).map((b) => (
                      <option key={b.level} value={b.level}>L{b.level}: {b.name}</option>
                    ))}
                  </select>
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    title="Auto-sync badge from review count"
                    onClick={async () => {
                      await api.adminUpdateUser(u.id, { badgeLevel: 'auto' });
                      notify('Badge synced automatically.');
                      loadAll();
                    }}
                  >
                    Auto
                  </button>
                </div>
              </div>

              <div style={{ display: 'flex', gap: '0.45rem', flexWrap: 'wrap' }}>
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={() => {
                    setPointsUser(u);
                    setPointsDelta('50');
                    pointsDialogRef.current?.showModal();
                  }}
                >
                  Adjust Points (±)
                </button>
                {u.status !== 'active' && (
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    onClick={async () => {
                      await api.adminUpdateUser(u.id, { status: 'active' });
                      notify('User activated.');
                      loadAll();
                    }}
                  >
                    Activate
                  </button>
                )}
                {u.status !== 'suspended' && (
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    onClick={async () => {
                      await api.adminUpdateUser(u.id, { status: 'suspended' });
                      notify('User suspended.');
                      loadAll();
                    }}
                  >
                    Suspend
                  </button>
                )}
                {u.status !== 'banned' && (
                  <button
                    type="button"
                    className="btn btn-danger btn-sm"
                    onClick={async () => {
                      await api.adminUpdateUser(u.id, { status: 'banned' });
                      notify('User banned.');
                      loadAll();
                    }}
                  >
                    Ban
                  </button>
                )}
              </div>
            </div>
          ))}
        </section>
      )}

      {/* REVIEWS TAB */}
      {tab === 'reviews' && (
        <section className="perf-list">
          {filteredReviews.map((r) => (
            <div key={r.id} className="perf-card">
              <div className="perf-top">
                <div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', flexWrap: 'wrap' }}>
                    <Link to={`/item/${r.itemId}`} style={{ fontWeight: 700 }}>{r.itemTitle}</Link>
                    <span className="rating-chip mono">
                      <Star size={12} fill="var(--star-fill)" color="var(--star-fill)" />
                      {Number(r.rating).toFixed(1)}
                    </span>
                    {r.isHidden && (
                      <span className="badge-pill" style={{ background: 'var(--danger-soft)', color: 'var(--danger)' }}>
                        <EyeOff size={11} /> Hidden
                      </span>
                    )}
                  </div>
                  <div className="field-hint">
                    by <span className="mono">@{r.author.username}</span> · {new Date(r.createdAt).toLocaleDateString()}
                  </div>
                </div>
              </div>

              <p style={{ margin: 0, fontSize: '0.88rem', color: 'var(--ink-secondary)' }}>
                {r.body.length > 180 ? `${r.body.slice(0, 180)}…` : r.body}
              </p>

              <div style={{ display: 'flex', gap: '0.45rem', flexWrap: 'wrap' }}>
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={async () => {
                    await api.adminToggleReview(r.id, !r.isHidden);
                    notify(r.isHidden ? 'Review restored.' : 'Review hidden.');
                    loadAll();
                  }}
                >
                  {r.isHidden ? 'Unhide' : 'Hide'}
                </button>
                <button
                  type="button"
                  className="btn btn-danger btn-sm"
                  onClick={async () => {
                    await api.adminDeleteReview(r.id);
                    notify('Review deleted.');
                    loadAll();
                  }}
                >
                  <Trash2 size={13} /> Delete
                </button>
              </div>
            </div>
          ))}
        </section>
      )}

      {/* ITEMS TAB */}
      {tab === 'items' && (
        <div style={{ display: 'grid', gap: '1rem' }}>
          <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
            <button type="button" className="btn btn-accent btn-sm" onClick={() => setShowAddItem((v) => !v)}>
              <Plus size={15} /> {showAddItem ? 'Close Form' : 'Add New Item'}
            </button>
          </div>

          {showAddItem && (
            <section className="panel">
              <h2 style={{ marginTop: 0, fontSize: '1.15rem', fontWeight: 800 }}>Add New Item</h2>
              <form onSubmit={handleCreateItem} style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '0.75rem' }}>
                <div className="form-field">
                  <label htmlFor="item-title">Title *</label>
                  <input id="item-title" className="input" required value={newItem.title} onChange={(e) => setNewItem({ ...newItem, title: e.target.value })} />
                </div>
                <div className="form-field">
                  <label htmlFor="item-cat">Category *</label>
                  <select id="item-cat" className="select" value={newItem.category} onChange={(e) => setNewItem({ ...newItem, category: e.target.value })}>
                    {(config.categories || []).map((c) => <option key={c} value={c}>{c}</option>)}
                  </select>
                </div>
                <div className="form-field">
                  <label htmlFor="item-sub">Subtitle</label>
                  <input id="item-sub" className="input" value={newItem.subtitle} onChange={(e) => setNewItem({ ...newItem, subtitle: e.target.value })} />
                </div>
                <div className="form-field">
                  <label htmlFor="item-loc">Location / Platform</label>
                  <input id="item-loc" className="input" value={newItem.location} onChange={(e) => setNewItem({ ...newItem, location: e.target.value })} />
                </div>
                <div className="form-field">
                  <label htmlFor="item-year">Release Year</label>
                  <input id="item-year" className="input" value={newItem.releaseYear} onChange={(e) => setNewItem({ ...newItem, releaseYear: e.target.value })} />
                </div>
                <div className="form-field">
                  <label htmlFor="item-img">Image URL</label>
                  <input id="item-img" className="input" value={newItem.imageUrl} onChange={(e) => setNewItem({ ...newItem, imageUrl: e.target.value })} />
                </div>
                <div className="form-field" style={{ gridColumn: '1 / -1' }}>
                  <label htmlFor="item-desc">Description *</label>
                  <textarea id="item-desc" className="textarea" required value={newItem.description} onChange={(e) => setNewItem({ ...newItem, description: e.target.value })} />
                </div>
                <div>
                  <button type="submit" className="btn btn-primary">Add Item</button>
                </div>
              </form>
            </section>
          )}

          <section className="perf-list">
            {filteredItems.map((it) => (
              <div key={it.id} className="perf-card">
                <div className="perf-top">
                  <div>
                    <div style={{ fontSize: '0.72rem', fontWeight: 700, color: 'var(--reddit-orange)', textTransform: 'uppercase' }}>
                      {it.category}
                    </div>
                    <Link to={`/item/${it.id}`} style={{ fontWeight: 700, fontSize: '1rem' }}>{it.title}</Link>
                    <div className="field-hint">
                      <span className="mono">{Number(it.avg_rating).toFixed(1)}★</span> · <span className="mono">{it.review_count}</span> reviews
                    </div>
                  </div>
                  <div style={{ display: 'flex', gap: '0.4rem' }}>
                    <button
                      type="button"
                      className="btn btn-secondary btn-sm"
                      onClick={() => {
                        setEditingItem({
                          id: it.id,
                          title: it.title,
                          category: it.category,
                          subtitle: it.subtitle || '',
                          description: it.description || '',
                          imageUrl: it.image_url || '',
                          releaseYear: it.release_year || '',
                          location: it.location || '',
                        });
                        editItemDialogRef.current?.showModal();
                      }}
                    >
                      <Pencil size={13} /> Edit
                    </button>
                    <button
                      type="button"
                      className="btn btn-danger btn-sm"
                      onClick={async () => {
                        await api.adminDeleteItem(it.id);
                        notify('Item deleted.');
                        loadAll();
                      }}
                    >
                      <Trash2 size={13} /> Delete
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </section>
        </div>
      )}

      {/* Edit Item Modal */}
      <dialog ref={editItemDialogRef} closedby="any" aria-labelledby="edit-item-title">
        <div className="dialog-inner">
          <div className="dialog-header">
            <h1 id="edit-item-title">Edit Item</h1>
            <button type="button" className="icon-btn" aria-label="Close" onClick={() => editItemDialogRef.current?.close()}>
              <X size={18} />
            </button>
          </div>
          {editingItem && (
            <form onSubmit={handleEditItemSubmit}>
              <div className="form-field">
                <label htmlFor="edit-it-title">Title *</label>
                <input id="edit-it-title" className="input" required value={editingItem.title} onChange={(e) => setEditingItem({ ...editingItem, title: e.target.value })} />
              </div>
              <div className="form-field">
                <label htmlFor="edit-it-cat">Category *</label>
                <select id="edit-it-cat" className="select" value={editingItem.category} onChange={(e) => setEditingItem({ ...editingItem, category: e.target.value })}>
                  {(config.categories || []).map((c) => <option key={c} value={c}>{c}</option>)}
                </select>
              </div>
              <div className="form-field">
                <label htmlFor="edit-it-sub">Subtitle</label>
                <input id="edit-it-sub" className="input" value={editingItem.subtitle} onChange={(e) => setEditingItem({ ...editingItem, subtitle: e.target.value })} />
              </div>
              <div className="form-field">
                <label htmlFor="edit-it-loc">Location / Platform</label>
                <input id="edit-it-loc" className="input" value={editingItem.location} onChange={(e) => setEditingItem({ ...editingItem, location: e.target.value })} />
              </div>
              <div className="form-field">
                <label htmlFor="edit-it-desc">Description *</label>
                <textarea id="edit-it-desc" className="textarea" required value={editingItem.description} onChange={(e) => setEditingItem({ ...editingItem, description: e.target.value })} />
              </div>
              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.5rem' }}>
                <button type="button" className="btn btn-secondary" onClick={() => editItemDialogRef.current?.close()}>Cancel</button>
                <button type="submit" className="btn btn-primary">Save Item</button>
              </div>
            </form>
          )}
        </div>
      </dialog>

      {/* Adjust Points Modal */}
      <dialog ref={pointsDialogRef} closedby="any" aria-labelledby="pts-modal-title">
        <div className="dialog-inner">
          <div className="dialog-header">
            <h1 id="pts-modal-title">Adjust Points</h1>
            <button type="button" className="icon-btn" aria-label="Close" onClick={() => pointsDialogRef.current?.close()}>
              <X size={18} />
            </button>
          </div>
          {pointsUser && (
            <form onSubmit={handlePointsSubmit}>
              <p style={{ marginTop: 0, color: 'var(--ink-secondary)' }}>
                Adjust points for <strong>@{pointsUser.username}</strong> (Current: <span className="mono">{pointsUser.totalPoints}</span>)
              </p>
              <div className="form-field">
                <label htmlFor="pts-delta">Points Delta (use negative to deduct)</label>
                <input id="pts-delta" type="number" className="input" required value={pointsDelta} onChange={(e) => setPointsDelta(e.target.value)} autoFocus />
              </div>
              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.5rem' }}>
                <button type="button" className="btn btn-secondary" onClick={() => pointsDialogRef.current?.close()}>Cancel</button>
                <button type="submit" className="btn btn-primary">Apply</button>
              </div>
            </form>
          )}
        </div>
      </dialog>
    </main>
  );
}
