import React, { useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';
import { api } from '../api.js';
import { ReviewCard } from '../components/ReviewCard.jsx';

export function ReviewDetailPage() {
  const { id } = useParams();
  const [review, setReview] = useState(null);
  const [loading, setLoading] = useState(true);

  const load = useCallback(() => {
    api
      .getReview(id)
      .then((res) => setReview(res.review))
      .catch(() => setReview(null))
      .finally(() => setLoading(false));
  }, [id]);

  useEffect(() => {
    load();
    api.viewReview(id).catch(() => {});
  }, [id, load]);

  if (loading) {
    return <div className="container" style={{ padding: '3rem 1.25rem' }}>Loading review…</div>;
  }

  if (!review) {
    return (
      <div className="container" style={{ padding: '3rem 1.25rem' }}>
        <p>Review not found.</p>
        <Link to="/" className="btn btn-secondary">Back to Discover</Link>
      </div>
    );
  }

  return (
    <main className="container" style={{ padding: '2rem 1.25rem 3rem', maxWidth: 780 }}>
      <Link to={`/item/${review.itemId}`} className="nav-link" style={{ paddingLeft: 0, marginBottom: '1rem' }}>
        <ArrowLeft size={16} /> View all reviews for {review.itemTitle}
      </Link>
      <ReviewCard review={review} showItemLink onUpdated={load} />
    </main>
  );
}
