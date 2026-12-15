import { useCallback, useEffect, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { addReview, deleteReview, fetchReviews } from '../../api';
import { Icon } from '../../components/Icon';
import { Field, Notice, Stars } from '../../components/ui';
import { useAuth } from '../../context/AuthContext';
import { useLimits } from '../../context/ConfigContext';
import { useToast } from '../../context/ToastContext';
import { formatDate } from '../../lib/format';
import * as v from '../../lib/validation';

export function ReviewsSection({ doctor, onRatingChange }) {
  const { user, isAdmin } = useAuth();
  const limits = useLimits();
  const notify = useToast();
  const location = useLocation();
  const [data, setData] = useState({ items: [], available: true, canReview: false, loading: true });
  const [rating, setRating] = useState(0);
  const [comment, setComment] = useState('');
  const [errors, setErrors] = useState({});
  const [busy, setBusy] = useState(false);

  const load = useCallback(() => fetchReviews(doctor.id)
    .then(setData)
    .catch(() => setData({ items: [], available: false, canReview: false })), [doctor.id]);
  useEffect(() => { load(); }, [load, user?.id]);

  const submit = async (event) => {
    event.preventDefault();
    const next = {
      rating: rating ? null : 'Поставьте оценку',
      comment: v.text(comment, limits.MAX_COMMENT, 'комментарий', true),
    };
    setErrors(next);
    if (v.hasErrors(next)) return;
    setBusy(true);
    try {
      const result = await addReview(doctor.id, { rating, comment: comment.trim() });
      onRatingChange(result.rating, result.reviewsCount);
      setRating(0);
      setComment('');
      notify('Спасибо за отзыв');
      load();
    } catch (err) {
      setErrors(err.details || { _: err.message });
      if (err.code === 'REVIEW_EXISTS') load();
    } finally {
      setBusy(false);
    }
  };

  const remove = async (review) => {
    if (!window.confirm('Удалить отзыв?')) return;
    try {
      const result = await deleteReview(doctor.id, review.id);
      onRatingChange(result.rating, result.reviewsCount);
      notify('Отзыв удалён');
      load();
    } catch (err) {
      notify(err.message, 'error');
    }
  };

  return (
    <section className="section">
      <h2 className="section__title">Отзывы <span className="section__count">{data.items.length}</span></h2>

      {!data.available && <Notice tone="warning">Отзывы временно недоступны.</Notice>}

      {data.canReview && (
        <form className="review-form" onSubmit={submit} noValidate>
          <div className="rate" role="radiogroup" aria-label="Оценка">
            {[1, 2, 3, 4, 5].map((n) => (
              <button key={n} type="button" role="radio" aria-checked={rating === n} aria-label={`${n} из 5`}
                className={n <= rating ? 'is-on' : ''} onClick={() => { setRating(n); setErrors((e) => ({ ...e, rating: null })); }}>
                <Icon name="star" size={22} />
              </button>
            ))}
            {errors.rating && <span className="field__error">{errors.rating}</span>}
          </div>
          <Field error={errors.comment} counter={`${comment.length}/${limits.MAX_COMMENT}`} label="Комментарий" htmlFor="review-comment">
            <textarea id="review-comment" className="input textarea" rows={3} maxLength={limits.MAX_COMMENT} value={comment}
              placeholder="Как прошла консультация?" onChange={(event) => { setComment(event.target.value); setErrors((e) => ({ ...e, comment: null })); }} />
          </Field>
          {errors._ && <Notice tone="error">{errors._}</Notice>}
          <button className="btn btn--primary" disabled={busy}>{busy ? 'Отправляем…' : 'Оставить отзыв'}</button>
        </form>
      )}
      {!user && (
        <p className="muted"><Link to="/login" state={{ from: location.pathname }}>Войдите</Link>, чтобы оставить отзыв.</p>
      )}

      {!data.loading && data.items.length === 0 && data.available && <p className="muted">Отзывов пока нет.</p>}
      <ul className="reviews">
        {data.items.map((review) => (
          <li key={review.id} className="review">
            <div className="review__head">
              <strong>{review.author}</strong>
              <Stars value={review.rating} />
              <time className="muted">{formatDate(review.createdAt.slice(0, 10), { day: 'numeric', month: 'long', year: 'numeric' })}</time>
              {(review.mine || isAdmin) && (
                <button type="button" className="icon-btn review__delete" onClick={() => remove(review)} aria-label="Удалить отзыв">
                  <Icon name="trash" size={16} />
                </button>
              )}
            </div>
            {review.comment && <p>{review.comment}</p>}
          </li>
        ))}
      </ul>
    </section>
  );
}
