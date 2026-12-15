import { useState } from 'react';

export function PasswordInput({ id, value, onChange, autoComplete = 'current-password', invalid, ...rest }) {
  const [shown, setShown] = useState(false);
  return (
    <div className="password-input">
      <input
        id={id}
        className="input"
        type={shown ? 'text' : 'password'}
        value={value}
        onChange={onChange}
        autoComplete={autoComplete}
        aria-invalid={invalid || undefined}
        {...rest}
      />
      <button type="button" className="password-input__toggle" onClick={() => setShown((s) => !s)}>
        {shown ? 'Скрыть' : 'Показать'}
      </button>
    </div>
  );
}
