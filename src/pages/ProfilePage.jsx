import React, { useCallback, useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import { Award, CheckCircle2, Lock, UserCheck, UserPlus } from 'lucide-react';
import { api } from '../api.js';
import { useAuth } from '../context/AuthContext.jsx';
import { Avatar } from '../components/Avatar.jsx';
import { ReviewCard } from '../components/ReviewCard.jsx';

export function ProfilePage() {
  const { username } = useParams();
  const { user, config, openSignIn, notify } = useAuth();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [editingBio, setEditingBio] = useState(false);
  const [bioInput, setBioInput] = useState('');

  const loadProfile = useCallback(async () => {
    try {
      const res = await api.getProfile(username);
      setData(res);
      setBioInput(res.profile.bio || '');
    } catch (err) {
      notify(err.message, 'error');
    } finally {
      setLoading(false);
    }
  }, [username, notify]);

  useEffect(() => {
    loadProfile();
  }, [loadProfile]);

  const handleFollow = async () => {
    if (!user) return openSignIn();
    try {
      const res = await api.toggleFollow(username);
      setData((prev) => ({
        ...prev,
        profile: {
          ...prev.profile,
          isFollowing: res.isFollowing,
          followersCount: res.followersCount,
        },
      }));
      notify(res.isFollowing ? `Following @${username}` : `Unfollowed @${username}`);
    } catch (err) {
      notify(err.message, 'error');
    }
  };

  const handleSaveBio = async (e) => {
    e.preventDefault();
    try {
      await api.updateMe({ bio: bioInput });
      setEditingBio(false);
      notify('Bio updated.');
      loadProfile();
    } catch (err) {
      notify(err.message, 'error');
    }
  };

  if (loading) {
    return <div className="container" style={{ padding: '3rem 1.25rem' }}>Loading profile…</div>;
  }

  if (!data?.profile) {
    return <div className="container" style={{ padding: '3rem 1.25rem' }}>Reviewer not found.</div>;
  }

  const { profile, reviews, isGuestLimited } = data;

  return (
    <main className="container" style={{ padding: '2rem 1.25rem 3rem' }}>
      <section className="panel" style={{ marginBottom: '1.5rem' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: '1.25rem' }}>
          <div style={{ display: 'flex', gap: '1.1rem', alignItems: 'center' }}>
            <Avatar
              name={profile.displayName}
              username={profile.username}
              src={profile.avatarUrl}
              size={72}
            />
            <div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', flexWrap: 'wrap' }}>
                <h1 style={{ margin: 0, fontSize: '1.75rem', fontWeight: 700 }}>
                  {profile.displayName}
                </h1>
                <span className={`badge-pill lvl-${profile.badge.level}`}>
                  <Award size={13} /> {profile.badge.name}
                </span>
              </div>
              <div className="mono" style={{ color: 'var(--ink-muted)', fontSize: '0.9rem' }}>
                @{profile.username}
              </div>
            </div>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem' }}>
            {profile.isSelf ? (
              <button type="button" className="btn btn-secondary btn-sm" onClick={() => setEditingBio((v) => !v)}>
                Edit Bio
              </button>
            ) : (
              <button
                type="button"
                className={`btn btn-sm ${profile.isFollowing ? 'btn-secondary' : 'btn-primary'}`}
                onClick={handleFollow}
              >
                {profile.isFollowing ? <UserCheck size={15} /> : <UserPlus size={15} />}
                {profile.isFollowing ? 'Following' : 'Follow'}
              </button>
            )}
          </div>
        </div>

        {editingBio ? (
          <form onSubmit={handleSaveBio} style={{ marginTop: '1rem' }}>
            <div className="form-field">
              <label htmlFor="bio-edit">Bio / About</label>
              <textarea
                id="bio-edit"
                className="textarea"
                maxLength={300}
                value={bioInput}
                onChange={(e) => setBioInput(e.target.value)}
              />
            </div>
            <div style={{ display: 'flex', gap: '0.5rem' }}>
              <button type="submit" className="btn btn-primary btn-sm">Save Bio</button>
              <button type="button" className="btn btn-secondary btn-sm" onClick={() => setEditingBio(false)}>
                Cancel
              </button>
            </div>
          </form>
        ) : (
          <p style={{ margin: '1rem 0 0', color: 'var(--ink-secondary)' }}>
            {profile.bio || 'No bio added yet.'}
          </p>
        )}

        <div className="stats-grid" style={{ marginTop: '1.25rem', marginBottom: 0 }}>
          <div className="stat-card">
            <div className="stat-label">Reviews</div>
            <div className="stat-value">{profile.totalReviews}</div>
          </div>
          <div className="stat-card">
            <div className="stat-label">Total Points</div>
            <div className="stat-value">{profile.totalPoints}</div>
          </div>
          <div className="stat-card">
            <div className="stat-label">Followers</div>
            <div className="stat-value">{profile.followersCount}</div>
          </div>
          <div className="stat-card">
            <div className="stat-label">Following</div>
            <div className="stat-value">{profile.followingCount}</div>
          </div>
        </div>
      </section>

      {/* Badges Earned Showcase */}
      <section className="panel" style={{ marginBottom: '1.5rem' }}>
        <div className="stat-label" style={{ marginBottom: '0.75rem' }}>Badges Earned</div>
        <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
          {(config.badges || []).map((b) => {
            const unlocked = profile.badge.level >= b.level;
            return (
              <span
                key={b.level}
                className={`badge-pill ${unlocked ? `lvl-${b.level}` : ''}`}
                style={{ opacity: unlocked ? 1 : 0.45 }}
                title={`${b.name} (${b.minReviews}+ reviews, ${b.dailyLimit}/day)`}
              >
                {unlocked ? <CheckCircle2 size={13} /> : <Lock size={12} />}
                {b.name}
              </span>
            );
          })}
        </div>
      </section>

      <h2 style={{ fontSize: '1.35rem', fontWeight: 700, marginBottom: '1rem' }}>
        Reviews by @{profile.username}
      </h2>
      {reviews.length === 0 ? (
        <div className="panel">No reviews written yet.</div>
      ) : (
        reviews.map((rev) => (
          <ReviewCard key={rev.id} review={rev} showItemLink onUpdated={loadProfile} onDeleted={loadProfile} />
        ))
      )}

      {isGuestLimited && (
        <div className="guest-gate">
          <p style={{ margin: '0 0 0.75rem' }}>
            Guest view is limited. Sign in with Google to view full profile details and follow @{profile.username}.
          </p>
          <button type="button" className="btn btn-primary" onClick={openSignIn}>
            Sign in with Google
          </button>
        </div>
      )}
    </main>
  );
}
