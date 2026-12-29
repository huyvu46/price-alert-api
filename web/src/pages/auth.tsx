import { useMutation } from '@tanstack/react-query';
import { useState } from 'react';
import { api, ApiError } from '../api';
import { Logo } from '../app';
import { Button, CodeField, ErrorNote, Field } from '../ui';

export function AuthPage({ onSignedIn }: { onSignedIn: () => void }) {
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [code, setCode] = useState('');
  const [needsCode, setNeedsCode] = useState(false);
  const isLogin = mode === 'login';

  const submit = useMutation({
    mutationFn: () =>
      isLogin
        ? api.login({ email, password, ...(needsCode && { code }) })
        : api.register({ email, password }),
    onSuccess: onSignedIn,
    onError: (error) => {
      if (error instanceof ApiError && error.code === 'TOTP_REQUIRED') {
        setNeedsCode(true);
        submit.reset(); // chưa phải lỗi, chỉ là cần thêm một bước
      }
    },
  });

  return (
    <div className="grid min-h-dvh lg:grid-cols-2">
      <section className="relative hidden overflow-hidden bg-ink p-12 text-white lg:flex lg:flex-col lg:justify-between">
        <Logo />
        <Crossing />
        <p className="max-w-md text-3xl leading-snug font-bold">
          Đặt một mức giá. Khi thị trường chạm tới, Telegram của bạn rung lên.
        </p>
      </section>

      <main className="flex flex-col justify-center px-6 py-12 sm:px-16">
        <form
          className="mx-auto w-full max-w-sm space-y-5"
          onSubmit={(e) => {
            e.preventDefault();
            submit.mutate();
          }}
        >
          <h1 className="text-3xl font-bold">
            {needsCode
              ? 'Xác thực 2 bước'
              : isLogin
                ? 'Đăng nhập'
                : 'Tạo tài khoản'}
          </h1>
          {needsCode ? (
            <CodeField
              autoFocus
              value={code}
              onChange={(e) => setCode(e.target.value)}
            />
          ) : (
            <>
              <Field
                label="Email"
                type="email"
                autoComplete="username"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
              />
              <Field
                label="Mật khẩu"
                type="password"
                autoComplete={isLogin ? 'current-password' : 'new-password'}
                minLength={8}
                maxLength={128}
                required
                hint={isLogin ? undefined : 'Ít nhất 8 ký tự'}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
              />
            </>
          )}
          <ErrorNote error={submit.error} />
          <Button type="submit" className="w-full" disabled={submit.isPending}>
            {needsCode || isLogin ? 'Đăng nhập' : 'Tạo tài khoản'}
          </Button>
          <Button
            variant="text"
            onClick={() => {
              submit.reset();
              setCode('');
              if (needsCode) setNeedsCode(false);
              else setMode(isLogin ? 'register' : 'login');
            }}
          >
            {needsCode
              ? 'Dùng tài khoản khác'
              : isLogin
                ? 'Chưa có tài khoản? Tạo tài khoản'
                : 'Đã có tài khoản? Đăng nhập'}
          </Button>
        </form>
      </main>
    </div>
  );
}

// Đường giá đi lên và cắt qua mức ngưỡng.
function Crossing() {
  return (
    <svg viewBox="0 0 480 240" className="w-full" aria-hidden="true">
      <path d="M0 96H480" stroke="#f5b800" strokeWidth="3" />
      <path
        d="M0 206 38 190 70 200 112 160 150 172 190 138 226 150 262 118 292 126 322 96"
        fill="none"
        stroke="#fff"
        strokeOpacity=".55"
        strokeWidth="4"
        strokeLinejoin="round"
      />
      <path
        d="M322 96 352 66 382 78 426 40 480 28"
        fill="none"
        stroke="#fff"
        strokeWidth="5"
        strokeLinejoin="round"
      />
      <circle cx="322" cy="96" r="10" fill="#f5b800" />
      <circle
        cx="322"
        cy="96"
        r="20"
        fill="none"
        stroke="#f5b800"
        strokeWidth="2"
      />
    </svg>
  );
}
