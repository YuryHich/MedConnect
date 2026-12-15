import { useEffect, useRef } from 'react';
import { Icon } from './Icon';
import { initials, STATUS_LABELS } from '../lib/format';

export function Field({ label, error, hint, htmlFor, children, counter }) {
  return (
    <div className={`field${error ? ' field--error' : ''}`}>
      {label && (
        <label className="field__label" htmlFor={htmlFor}>
          <span>{label}</span>
          {counter && <span className="field__counter">{counter}</span>}
        </label>
      )}
      {children}
      {error ? <p className="field__error" role="alert">{error}</p> : hint ? <p className="field__hint">{hint}</p> : null}
    </div>
  );
}

export function Monogram({ name, size = 'md' }) {
  return <span className={`monogram monogram--${size}`} aria-hidden="true">{initials(name)}</span>;
}

export function Stars({ value, count }) {
  const rounded = Math.round(Number(value) || 0);
  return (
    <span className="stars" title={`Рейтинг ${Number(value || 0).toFixed(2)}`}>
      {[1, 2, 3, 4, 5].map((n) => (
        <Icon key={n} name="star" size={14} className={n <= rounded ? 'stars__on' : 'stars__off'} />
      ))}
      <span className="stars__value">{Number(value || 0).toFixed(1)}</span>
      {count !== undefined && <span className="stars__count">({count})</span>}
    </span>
  );
}

export function StatusBadge({ status }) {
  return <span className={`badge badge--${status}`}>{STATUS_LABELS[status] || status}</span>;
}

export function Spinner({ label = 'Загрузка' }) {
  return <div className="spinner" role="status"><span className="spinner__dot" /><span>{label}…</span></div>;
}

export function Empty({ icon = 'search', title, children }) {
  return (
    <div className="empty">
      <Icon name={icon} size={28} />
      <p className="empty__title">{title}</p>
      {children && <div className="empty__text">{children}</div>}
    </div>
  );
}

export function Notice({ tone = 'info', children, onClose }) {
  return (
    <div className={`notice notice--${tone}`} role={tone === 'error' ? 'alert' : 'status'}>
      <Icon name={tone === 'error' || tone === 'warning' ? 'alert' : 'sparkle'} />
      <div className="notice__body">{children}</div>
      {onClose && (
        <button type="button" className="icon-btn" onClick={onClose} aria-label="Скрыть">
          <Icon name="close" size={16} />
        </button>
      )}
    </div>
  );
}

export function Pager({ total, limit, offset, onChange }) {
  if (total <= limit) return null;
  const from = offset + 1;
  const to = Math.min(offset + limit, total);
  return (
    <div className="pager">
      <span>{from}–{to} из {total}</span>
      <div className="pager__buttons">
        <button type="button" className="btn btn--ghost btn--sm" disabled={offset === 0} onClick={() => onChange(Math.max(0, offset - limit))}>
          <Icon name="arrowLeft" size={16} /> Назад
        </button>
        <button type="button" className="btn btn--ghost btn--sm" disabled={to >= total} onClick={() => onChange(offset + limit)}>
          Вперёд <Icon name="arrowRight" size={16} />
        </button>
      </div>
    </div>
  );
}

export function Segmented({ value, options, onChange, label }) {
  return (
    <div className="segmented" role="radiogroup" aria-label={label}>
      {options.map((option) => (
        <button
          key={option.value}
          type="button"
          role="radio"
          aria-checked={value === option.value}
          className={value === option.value ? 'is-active' : ''}
          onClick={() => onChange(option.value)}
        >
          {option.label}
        </button>
      ))}
    </div>
  );
}

// Модальное окно на <dialog>: Esc и клик по подложке закрывают
export function Modal({ open, title, onClose, children, footer, size = 'md' }) {
  const ref = useRef(null);
  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    if (!open && dialog.open) dialog.close();
  }, [open]);
  return (
    <dialog
      ref={ref}
      className={`modal modal--${size}`}
      onCancel={(event) => { event.preventDefault(); onClose(); }}
      onClick={(event) => { if (event.target === ref.current) onClose(); }}
    >
      {open && (
        <div className="modal__inner">
          <header className="modal__header">
            <h2>{title}</h2>
            <button type="button" className="icon-btn" onClick={onClose} aria-label="Закрыть"><Icon name="close" /></button>
          </header>
          <div className="modal__body">{children}</div>
          {footer && <footer className="modal__footer">{footer}</footer>}
        </div>
      )}
    </dialog>
  );
}

export function PageHeader({ eyebrow, title, children, lead }) {
  return (
    <header className="page-header">
      <div>
        {eyebrow && <p className="eyebrow">{eyebrow}</p>}
        <h1 className="page-title">{title}</h1>
        {lead && <p className="page-lead">{lead}</p>}
      </div>
      {children && <div className="page-header__actions">{children}</div>}
    </header>
  );
}
