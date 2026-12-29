import {
  useId,
  type ButtonHTMLAttributes,
  type InputHTMLAttributes,
  type ReactNode,
} from 'react';

const buttonStyles = {
  primary: 'bg-violet text-white hover:bg-violet-deep px-5 py-2.5',
  quiet: 'bg-mist text-ink hover:bg-line px-4 py-2',
  danger: 'bg-down text-white hover:bg-[#99193a] px-4 py-2',
  text: 'text-violet underline underline-offset-4 hover:text-violet-deep py-2',
};

export function Button({
  variant = 'primary',
  className = '',
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: keyof typeof buttonStyles;
}) {
  return (
    <button
      type="button"
      className={`rounded-md font-semibold disabled:opacity-50 ${buttonStyles[variant]} ${className}`}
      {...props}
    />
  );
}

export function Field({
  label,
  hint,
  ...props
}: InputHTMLAttributes<HTMLInputElement> & { label: string; hint?: string }) {
  const id = useId();
  return (
    <div>
      <label htmlFor={id} className="mb-1.5 block font-medium">
        {label}
      </label>
      <input
        id={id}
        aria-describedby={hint ? `${id}-hint` : undefined}
        className="w-full rounded-md border border-soft/50 bg-white px-3 py-2.5"
        {...props}
      />
      {hint && (
        <p id={`${id}-hint`} className="mt-1.5 text-sm text-soft">
          {hint}
        </p>
      )}
    </div>
  );
}

export function CodeField(props: InputHTMLAttributes<HTMLInputElement>) {
  return (
    <Field
      label="Mã 6 số trong ứng dụng xác thực"
      inputMode="numeric"
      autoComplete="one-time-code"
      pattern="[0-9]{6}"
      maxLength={6}
      title="Nhập đủ 6 chữ số"
      required
      {...props}
    />
  );
}

export function ErrorNote({ error }: { error: Error | null }) {
  if (!error) return null;
  return (
    <p role="alert" className="rounded-md bg-down-wash px-3 py-2 text-down">
      {error.message}
    </p>
  );
}

export function PageTitle({ children }: { children: ReactNode }) {
  return <h1 className="mb-6 text-3xl font-bold">{children}</h1>;
}
