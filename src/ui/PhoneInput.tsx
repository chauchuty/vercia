import { useState, type InputHTMLAttributes } from 'react';
import { formatPhone, PHONE_PATTERN } from '../domain/validation';

export default function PhoneInput({
  defaultValue,
  onChange,
  ...props
}: InputHTMLAttributes<HTMLInputElement>) {
  const [value, setValue] = useState(() => formatPhone(String(defaultValue ?? '')));
  return (
    <input
      {...props}
      type="tel"
      inputMode="numeric"
      autoComplete="tel"
      maxLength={15}
      pattern={PHONE_PATTERN}
      placeholder="(11) 91234-5678"
      value={value}
      onChange={(event) => {
        setValue(formatPhone(event.target.value));
        onChange?.(event);
      }}
    />
  );
}
