import { useState } from 'react';

export default function PasswordInput({
  inputRef,
  className = '',
  wrapperClassName = '',
  disabled = false,
  ...rest
}) {
  const [visible, setVisible] = useState(false);

  return (
    <div
      className={`password-input-wrap${wrapperClassName ? ` ${wrapperClassName}` : ''}`}
    >
      <input
        ref={inputRef}
        {...rest}
        type={visible ? 'text' : 'password'}
        className={`password-control${className ? ` ${className}` : ''}`}
        disabled={disabled}
      />
      <button
        type="button"
        className="password-toggle-btn"
        aria-label={visible ? 'Hide password' : 'Show password'}
        aria-pressed={visible}
        title={visible ? 'Hide password' : 'Show password'}
        disabled={disabled}
        onClick={() => setVisible((prev) => !prev)}
      >
        <i
          className={visible ? 'fa-regular fa-eye-slash' : 'fa-regular fa-eye'}
          aria-hidden="true"
        ></i>
      </button>
    </div>
  );
}
