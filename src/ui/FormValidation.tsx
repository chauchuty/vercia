import {
  cloneElement,
  createContext,
  useCallback,
  useContext,
  useId,
  useState,
  type FormEvent,
  type FormHTMLAttributes,
  type ReactElement,
  type ReactNode,
} from 'react';

export type FieldRule = (value: string, data: FormData) => string | undefined;
export type FieldRules = Record<string, FieldRule>;

const ErrorsContext = createContext<Record<string, string>>({});

interface ValidatedFormProps extends Omit<FormHTMLAttributes<HTMLFormElement>, 'onSubmit'> {
  rules: FieldRules;
  onSubmit?: (event: FormEvent<HTMLFormElement>) => void;
  children: ReactNode;
}

export function ValidatedForm({ rules, onSubmit, children, ...rest }: ValidatedFormProps) {
  const [errors, setErrors] = useState<Record<string, string>>({});

  const check = useCallback(
    (form: HTMLFormElement, name: string) => {
      const rule = rules[name];
      if (!rule) return undefined;
      const data = new FormData(form);
      return rule(String(data.get(name) ?? ''), data);
    },
    [rules],
  );

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    const form = event.currentTarget;
    const next: Record<string, string> = {};
    for (const name of Object.keys(rules)) {
      const message = check(form, name);
      if (message) next[name] = message;
    }
    setErrors(next);
    if (Object.keys(next).length) {
      event.preventDefault();
      const first = Array.from(form.elements).find((element) => {
        const name = element.getAttribute('name');
        return name ? next[name] : false;
      }) as HTMLElement | undefined;
      first?.focus();
      first?.scrollIntoView({ block: 'center', behavior: 'smooth' });
      return;
    }
    onSubmit?.(event);
  }

  function handleBlur(event: React.FocusEvent<HTMLFormElement>) {
    const target = event.target as HTMLElement;
    const name = target.getAttribute?.('name');
    if (!name || !rules[name]) return;
    const message = check(event.currentTarget, name);
    setErrors((previous) => {
      if (message === previous[name]) return previous;
      const next = { ...previous };
      if (message) next[name] = message;
      else delete next[name];
      return next;
    });
  }

  function handleInput(event: React.FormEvent<HTMLFormElement>) {
    const target = event.target as HTMLElement;
    const name = target.getAttribute?.('name');
    if (!name || !rules[name]) return;
    const message = check(event.currentTarget, name);
    setErrors((previous) => {
      if (!previous[name]) return previous;
      if (!message) {
        const next = { ...previous };
        delete next[name];
        return next;
      }
      return message === previous[name] ? previous : { ...previous, [name]: message };
    });
  }

  return (
    <ErrorsContext.Provider value={errors}>
      <form {...rest} noValidate onSubmit={handleSubmit} onBlur={handleBlur} onInput={handleInput}>
        {children}
      </form>
    </ErrorsContext.Provider>
  );
}

interface FieldProps {
  label: string;
  name: string;
  help?: string;
  className?: string;
  children: ReactElement;
}

export function Field({ label, name, help, className, children }: FieldProps) {
  const errors = useContext(ErrorsContext);
  const error = errors[name];
  const generatedId = useId();
  const childProps = children.props as {
    id?: string;
    'aria-describedby'?: string;
  };
  const inputId = childProps.id || `${generatedId}-input`;
  const helpId = help ? `${generatedId}-help` : undefined;
  const errorId = error ? `${generatedId}-error` : undefined;
  const describedBy = [childProps['aria-describedby'], helpId, errorId].filter(Boolean).join(' ');
  const control = cloneElement(children, {
    id: inputId,
    'aria-invalid': error ? 'true' : undefined,
    'aria-describedby': describedBy || undefined,
  } as Partial<unknown>);
  return (
    <div className={`field${className ? ` ${className}` : ''}`}>
      <label htmlFor={inputId}>
        {label}
        {control}
      </label>
      {help && (
        <small id={helpId} className="help">
          {help}
        </small>
      )}
      {error && (
        <small id={errorId} className="field-error" role="alert">
          {error}
        </small>
      )}
    </div>
  );
}
