import React, { useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ChevronRight,
  Clock,
  Eye,
  Flag,
  Lock,
  Pencil,
  Share2,
  Star,
  ThumbsDown,
  ThumbsUp,
  Trash2,
  X,
} from 'lucide-react';
import { api } from '../api.js';
import { useAuth } from '../context/AuthContext.jsx';
import { Avatar, ItemThumb } from './Avatar.jsx';
import { HalfStarPicker } from './StarRating.jsx';

export function ReviewCard({ review, onUpdated, onDeleted, showItemLink = false }) {
  const { user, openSignIn, notify } = useAuth();
  const [likes, setLikes] = useState(review.likesCount);
  const [dislikes, setDislikes] = useState(review.dislikesCount);
  const [userVote, setUserVote] = useState(review.userVote);
  const [editing, setEditing] = useState(false);
  const [editRating, setEditRating] = useState(review.rating);
  const [editBody, setEditBody] = useState(review.body);
  const [reportReason, setReportReason] = useState('Spam or promotional');
  const [reportDetails, setReportDetails] = useState('');

  const shareDialogRef = useRef(null);
  const reportDialogRef = useRef(null);
  const deleteDialogRef = useRef(null);

  const shareUrl = `${window.location.origin}/review/${review.id}`;

  const handleVote = async (vote) => {
    if (!user) {
      openSignIn();
      return;
    }
    try {
      const res = await api.voteReview(review.id, vote);
      setLikes(res.likesCount);
      setDislikes(res.dislikesCount);
      setUserVote(res.userVote);
    } catch (err) {
      notify(err.message, 'error');
    }
  };

  const handleCopyShare = async () => {
    try {
      await navigator.clipboard.writeText(shareUrl);
      notify('Review link copied to clipboard!');
    } catch {
      notify('Copy the link from the box.', 'error');
    }
  };

  const handleReportSubmit = async (e) => {
    e.preventDefault();
    try {
      await api.reportReview(review.id, { reason: reportReason, details: reportDetails });
      reportDialogRef.current?.close();
      setReportDetails('');
      notify('Report submitted for admin review.');
    } catch (err) {
      notify(err.message, 'error');
    }
  };

  const handleEditSubmit = async (e) => {
    e.preventDefault();
    try {
      const res = await api.updateReview(review.id, { rating: editRating, body: editBody });
      setEditing(false);
      notify('Review updated.');
      onUpdated?.(res.review);
    } catch (err) {
      notify(err.message, 'error');
    }
  };

  const handleDeleteConfirm = async () => {
    try {
      await api.deleteReview(review.id);
      deleteDialogRef.current?.close();
      notify('Review deleted.');
      onDeleted?.(review.id);
    } catch (err) {
      notify(err.message, 'error');
    }
  };

  const lockDate = new Date(review.pointsLockAt);
  const hoursLeft = Math.max(0, Math.ceil((lockDate.getTime() - Date.now()) / (1000 * 60 * 60)));

  return (
    <article className="feed-post" id={`review-${review.id}`}>
      <div className="post-layout">
        <Link to={`/u/${review.author.username}`}>
          <Avatar
            name={review.author.displayName}
            username={review.author.username}
            src={review.author.avatarUrl}
            size={40}
          />
        </Link>

        <div style={{ minWidth: 0 }}>
          <div className="post-meta-row">
            <div style={{ minWidth: 0 }}>
              <div className="post-author-line">
                <Link to={`/u/${review.author.username}`} style={{ fontWeight: 700 }}>
                  {review.author.displayName}
                </Link>
                <span className={`badge-pill lvl-${review.author.badge.level}`}>
                  {review.author.badge.name}
                </span>
              </div>
              <div style={{ fontSize: '0.8rem', color: 'var(--ink-muted)' }}>
                <Link to={`/u/${review.author.username}`}>@{review.author.username}</Link>
                {' · '}
                <span>{new Date(review.createdAt).toLocaleDateString()}</span>
              </div>
            </div>

            <span className="rating-chip mono" title={`${Number(review.rating).toFixed(1)} out of 5 stars`}>
              <Star size={13} fill="var(--star-fill)" color="var(--star-fill)" />
              {Number(review.rating).toFixed(1)}
            </span>
          </div>

          {editing ? (
            <form onSubmit={handleEditSubmit} style={{ marginTop: '0.6rem' }}>
              <div className="form-field">
                <label>Rating</label>
                <HalfStarPicker value={editRating} onChange={setEditRating} />
              </div>
              <div className="form-field">
                <label htmlFor={`edit-body-${review.id}`}>Review (10–300 words)</label>
                <textarea
                  id={`edit-body-${review.id}`}
                  className="textarea"
                  value={editBody}
                  onChange={(e) => setEditBody(e.target.value)}
                  required
                />
              </div>
              <div style={{ display: 'flex', gap: '0.5rem' }}>
                <button type="submit" className="btn btn-primary btn-sm">Save</button>
                <button type="button" className="btn btn-secondary btn-sm" onClick={() => setEditing(false)}>
                  Cancel
                </button>
              </div>
            </form>
          ) : (
            <p className="post-body">
              {review.body}
              {review.isTruncated && (
                <>
                  {' '}
                  <button
                    type="button"
                    className="read-more-inline"
                    onClick={openSignIn}
                    title="Sign in with Google to read the full review"
                  >
                    Read more
                  </button>
                </>
              )}
            </p>
          )}

          {showItemLink && (
            <Link to={`/item/${review.itemId}`} className="embedded-item-card">
              <ItemThumb
                src={review.itemImageUrl}
                title={review.itemTitle}
                category={review.itemCategory}
                className="embedded-item-thumb"
                iconSize={22}
              />
              <div style={{ padding: '0.5rem 0.7rem', minWidth: 0, flex: 1 }}>
                <div style={{ fontSize: '0.7rem', fontWeight: 700, color: 'var(--reddit-orange)', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
                  {review.itemCategory}
                </div>
                <div style={{ fontWeight: 700, fontSize: '0.92rem', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                  {review.itemTitle}
                </div>
              </div>
              <ChevronRight size={16} color="var(--ink-muted)" style={{ marginRight: '0.65rem', flexShrink: 0 }} />
            </Link>
          )}

          <div className="post-actions">
            <div className="action-group">
              <button
                type="button"
                className={`like-pill-btn ${userVote === 'like' ? 'active-like' : ''}`}
                onClick={() => handleVote('like')}
                aria-label={`Like review (${likes})`}
                title="Like"
              >
                <ThumbsUp size={14} />
                <span className="mono">{likes}</span>
              </button>

              <button
                type="button"
                className={`like-pill-btn ${userVote === 'dislike' ? 'active-dislike' : ''}`}
                onClick={() => handleVote('dislike')}
                aria-label={`Dislike review (${dislikes})`}
                title="Dislike"
              >
                <ThumbsDown size={14} />
                <span className="mono">{dislikes}</span>
              </button>

              <span className="x-action-btn" style={{ cursor: 'default' }} title="Views">
                <Eye size={14} /> <span className="mono">{review.views}</span>
              </span>

              <span
                className="badge-pill"
                title={review.pointsLocked ? `Locked: ${review.pointsAwarded} pts` : `48h lock-in (${hoursLeft}h left)`}
              >
                {review.pointsLocked ? <Lock size={11} /> : <Clock size={11} />}
                <span className="mono">{review.pointsLocked ? `${review.pointsAwarded}p` : `${hoursLeft}h`}</span>
              </span>
            </div>

            <div className="action-group">
              <button type="button" className="x-action-btn" onClick={() => shareDialogRef.current?.showModal()}>
                <Share2 size={14} /> Share
              </button>
              {user && !review.isOwner && (
                <button type="button" className="x-action-btn" onClick={() => reportDialogRef.current?.showModal()}>
                  <Flag size={14} /> Report
                </button>
              )}
              {review.isOwner && !editing && (
                <>
                  <button type="button" className="x-action-btn" onClick={() => setEditing(true)}>
                    <Pencil size={14} /> Edit
                  </button>
                  <button type="button" className="x-action-btn" onClick={() => deleteDialogRef.current?.showModal()}>
                    <Trash2 size={14} /> Delete
                  </button>
                </>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Share Dialog */}
      <dialog ref={shareDialogRef} closedby="any" aria-labelledby={`share-title-${review.id}`}>
        <div className="dialog-inner">
          <div className="dialog-header">
            <h1 id={`share-title-${review.id}`}>Share Review</h1>
            <button type="button" className="icon-btn" aria-label="Close" onClick={() => shareDialogRef.current?.close()}>
              <X size={18} />
            </button>
          </div>
          <div className="form-field">
            <label htmlFor={`share-url-${review.id}`}>Direct Link</label>
            <div style={{ display: 'flex', gap: '0.5rem' }}>
              <input id={`share-url-${review.id}`} className="input mono" readOnly value={shareUrl} />
              <button type="button" className="btn btn-primary nowrap-btn" onClick={handleCopyShare}>
                Copy Link
              </button>
            </div>
          </div>

          {user ? (
            <>
              <div className="share-apps-grid">
                <a
                  className="share-app-item"
                  target="_blank"
                  rel="noreferrer"
                  href={`https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(shareUrl)}`}
                >
                  <span className="share-app-icon" style={{ background: '#1877F2' }} aria-hidden="true">
                    <svg width="22" height="22" viewBox="0 0 24 24" fill="currentColor">
                      <path d="M14 13.5h2.5l1-4H14v-2c0-1.03 0-2 2-2h1.5V2.14c-.326-.043-1.557-.14-2.857-.14C11.928 2 10 3.657 10 6.7v2.8H7v4h3V22h4v-8.5z" />
                    </svg>
                  </span>
                  <span>Facebook</span>
                </a>

                <a
                  className="share-app-item"
                  target="_blank"
                  rel="noreferrer"
                  href={`https://wa.me/?text=${encodeURIComponent(`Check out this ${review.rating}★ review of ${review.itemTitle}: ${shareUrl}`)}`}
                >
                  <span className="share-app-icon" style={{ background: '#25D366' }} aria-hidden="true">
                    <svg width="22" height="22" viewBox="0 0 24 24" fill="currentColor">
                      <path d="M12.04 2C6.58 2 2.13 6.45 2.13 11.91c0 1.75.46 3.45 1.32 4.95L2.05 22l5.25-1.38c1.45.79 3.08 1.21 4.74 1.21 5.46 0 9.91-4.45 9.91-9.91C21.95 6.45 17.5 2 12.04 2zm5.82 14.08c-.25.7-1.45 1.34-2.01 1.42-.51.08-1.16.11-1.88-.12-.44-.14-1-.33-1.72-.64-3.03-1.31-5-4.36-5.15-4.56-.15-.2-1.23-1.64-1.23-3.13 0-1.49.78-2.22 1.06-2.52.28-.3.61-.38.81-.38.2 0 .4 0 .58.01.19.01.44-.07.69.53.25.61.86 2.1.94 2.25.08.15.13.33.03.53-.1.2-.15.33-.3.5-.15.18-.32.4-.45.54-.15.15-.31.31-.13.61.18.3.78 1.29 1.68 2.09 1.15 1.03 2.12 1.35 2.42 1.5.3.15.48.13.66-.08.18-.2.76-.88.96-1.19.2-.3.4-.25.68-.15.28.1 1.77.83 2.07.98.3.15.5.23.58.35.08.13.08.73-.17 1.43z" />
                    </svg>
                  </span>
                  <span>WhatsApp</span>
                </a>

                <a
                  className="share-app-item"
                  target="_blank"
                  rel="noreferrer"
                  href={`https://www.reddit.com/submit?url=${encodeURIComponent(shareUrl)}&title=${encodeURIComponent(`${review.rating}★ Review of ${review.itemTitle} on Verdict`)}`}
                >
                  <span className="share-app-icon" style={{ background: '#FF4500' }} aria-hidden="true">
                    <svg width="22" height="22" viewBox="0 0 24 24" fill="currentColor">
                      <path d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm5.78 11.44c.05.28.08.57.08.86 0 2.94-3.42 5.32-7.64 5.32-4.22 0-7.64-2.38-7.64-5.32 0-.3.03-.58.09-.86-.65-.3-1.11-.95-1.11-1.71 0-1.04.84-1.88 1.88-1.88.5 0 .95.2 1.29.52 1.26-.88 2.98-1.45 4.88-1.52l.92-4.33a.39.39 0 0 1 .46-.3l3.05.65c.21-.42.65-.71 1.16-.71.72 0 1.3.58 1.3 1.3s-.58 1.3-1.3 1.3-1.3-.58-1.3-1.3c0-.06.01-.12.02-.17l-2.68-.57-.81 3.81c1.86.08 3.55.65 4.79 1.52.34-.31.79-.51 1.28-.51 1.04 0 1.88.84 1.88 1.88 0 .76-.46 1.41-1.12 1.71zM9.25 13c-.69 0-1.25.56-1.25 1.25s.56 1.25 1.25 1.25 1.25-.56 1.25-1.25S9.94 13 9.25 13zm5.5 0c-.69 0-1.25.56-1.25 1.25s.56 1.25 1.25 1.25 1.25-.56 1.25-1.25S15.44 13 14.75 13zm-5.22 3.74c-.16-.16-.16-.42 0-.58.16-.16.42-.16.58 0 .72.72 1.88.91 2.89.91s2.17-.19 2.89-.91c.16-.16.42-.16.58 0 .16.16.16.42 0 .58-.95.95-2.36 1.18-3.47 1.18s-2.52-.23-3.47-1.18z" />
                    </svg>
                  </span>
                  <span>Reddit</span>
                </a>

                <a
                  className="share-app-item"
                  target="_blank"
                  rel="noreferrer"
                  href={`https://twitter.com/intent/tweet?text=${encodeURIComponent(`Check out this ${review.rating}★ review of ${review.itemTitle} on Verdict:`)}&url=${encodeURIComponent(shareUrl)}`}
                >
                  <span className="share-app-icon" style={{ background: '#0F1419' }} aria-hidden="true">
                    <svg width="19" height="19" viewBox="0 0 24 24" fill="currentColor">
                      <path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z" />
                    </svg>
                  </span>
                  <span>X</span>
                </a>

                <a
                  className="share-app-item"
                  target="_blank"
                  rel="noreferrer"
                  href={`https://www.linkedin.com/sharing/share-offsite/?url=${encodeURIComponent(shareUrl)}`}
                >
                  <span className="share-app-icon" style={{ background: '#0A66C2' }} aria-hidden="true">
                    <svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor">
                      <path d="M6.94 5a2 2 0 1 1-4-.002 2 2 0 0 1 4 .002zM7 8.48H3V21h4V8.48zm6.32 0H9.34V21h3.94v-6.57c0-3.66 4.77-4 4.77 0V21H22v-7.93c0-6.17-7.06-5.94-8.72-2.91l.04-1.68z" />
                    </svg>
                  </span>
                  <span>LinkedIn</span>
                </a>

                <a
                  className="share-app-item"
                  target="_blank"
                  rel="noreferrer"
                  href={`https://t.me/share/url?url=${encodeURIComponent(shareUrl)}&text=${encodeURIComponent(`Check out this ${review.rating}★ review of ${review.itemTitle} on Verdict`)}`}
                >
                  <span className="share-app-icon" style={{ background: '#26A5E4' }} aria-hidden="true">
                    <svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor">
                      <path d="M9.78 18.65l.28-4.23 7.68-6.92c.34-.31-.07-.46-.52-.19L7.74 13.3 3.64 12c-.88-.25-.89-.86.2-1.3l15.97-6.16c.73-.33 1.43.18 1.15 1.3l-2.72 12.81c-.19.91-.74 1.13-1.5.71L12.6 16.3l-1.99 1.93c-.23.23-.42.42-.83.42z" />
                    </svg>
                  </span>
                  <span>Telegram</span>
                </a>
              </div>

              {typeof navigator !== 'undefined' && typeof navigator.share === 'function' && (
                <button
                  type="button"
                  className="btn btn-secondary"
                  style={{ width: '100%', marginTop: '0.85rem' }}
                  onClick={() => {
                    navigator
                      .share({
                        title: `${review.rating}★ Review of ${review.itemTitle}`,
                        text: `Check out this review of ${review.itemTitle} on Verdict`,
                        url: shareUrl,
                      })
                      .catch(() => {});
                  }}
                >
                  <Share2 size={15} /> More Installed Apps…
                </button>
              )}
            </>
          ) : (
            <p className="field-hint" style={{ marginBottom: 0 }}>
              Sign in to share directly to Facebook, WhatsApp, Reddit, X, LinkedIn, or Telegram.
            </p>
          )}
        </div>
      </dialog>

      {/* Report Dialog */}
      <dialog ref={reportDialogRef} closedby="any" aria-labelledby={`report-title-${review.id}`}>
        <div className="dialog-inner">
          <div className="dialog-header">
            <h1 id={`report-title-${review.id}`}>Report Review</h1>
            <button type="button" className="icon-btn" aria-label="Close" onClick={() => reportDialogRef.current?.close()}>
              <X size={18} />
            </button>
          </div>
          <form onSubmit={handleReportSubmit}>
            <div className="form-field">
              <label htmlFor={`report-reason-${review.id}`}>Reason *</label>
              <select id={`report-reason-${review.id}`} className="select" value={reportReason} onChange={(e) => setReportReason(e.target.value)}>
                <option value="Spam or promotional">Spam or promotional</option>
                <option value="Harassment or hate speech">Harassment or hate speech</option>
                <option value="Misleading or fake review">Misleading or fake review</option>
                <option value="Off-topic content">Off-topic content</option>
              </select>
            </div>
            <div className="form-field">
              <label htmlFor={`report-details-${review.id}`}>Additional details (optional)</label>
              <textarea id={`report-details-${review.id}`} className="textarea" value={reportDetails} onChange={(e) => setReportDetails(e.target.value)} />
            </div>
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.5rem' }}>
              <button type="button" className="btn btn-secondary" onClick={() => reportDialogRef.current?.close()}>Cancel</button>
              <button type="submit" className="btn btn-danger">Submit Report</button>
            </div>
          </form>
        </div>
      </dialog>

      {/* Delete Confirmation Dialog */}
      <dialog ref={deleteDialogRef} closedby="any" aria-labelledby={`del-title-${review.id}`}>
        <div className="dialog-inner">
          <div className="dialog-header">
            <h1 id={`del-title-${review.id}`}>Delete this review?</h1>
            <button type="button" className="icon-btn" aria-label="Close" onClick={() => deleteDialogRef.current?.close()}>
              <X size={18} />
            </button>
          </div>
          <p style={{ color: 'var(--ink-secondary)', marginTop: 0 }}>This action cannot be undone.</p>
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.5rem' }}>
            <button type="button" className="btn btn-secondary" autoFocus onClick={() => deleteDialogRef.current?.close()}>Cancel</button>
            <button type="button" className="btn btn-danger" onClick={handleDeleteConfirm}>Delete</button>
          </div>
        </div>
      </dialog>
    </article>
  );
}
