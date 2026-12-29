import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { BrowserRouter, Navigate, NavLink, Route, Routes } from 'react-router';
import {
  api,
  ApiError,
  refreshSession,
  setAccessToken,
  setSignedOutHandler,
} from './api';
import { AccountPage } from './pages/account';
import { AdminPage } from './pages/admin';
import { AlertsPage } from './pages/alerts';
import { AuthPage } from './pages/auth';
import { HistoryPage } from './pages/history';
import { StepUpProvider } from './step-up';
import { Button, ErrorNote } from './ui';

type Session = 'loading' | 'offline' | 'signed-in' | 'signed-out';

export function App() {
  const [session, setSession] = useState<Session>('loading');
  const queryClient = useQueryClient();

  const restore = () => {
    setSession('loading');
    refreshSession().then(
      () => setSession('signed-in'),
      // Chỉ 401 mới là chưa đăng nhập. Mất mạng thì đừng bắt đăng nhập lại.
      (error: unknown) =>
        setSession(
          error instanceof ApiError && error.status === 401
            ? 'signed-out'
            : 'offline',
        ),
    );
  };

  useEffect(() => {
    setSignedOutHandler(() => signOut());
    restore();
  }, []);

  function signOut() {
    setAccessToken(null);
    queryClient.clear(); // không để dữ liệu của người trước lại trên máy
    setSession('signed-out');
  }

  if (session === 'loading') {
    return <p className="p-8 text-soft">Đang mở phiên đăng nhập…</p>;
  }
  if (session === 'offline') {
    return (
      <div className="max-w-md space-y-4 p-8">
        <ErrorNote
          error={
            new Error('Không kết nối được máy chủ. Kiểm tra mạng rồi thử lại.')
          }
        />
        <Button onClick={restore}>Thử lại</Button>
      </div>
    );
  }
  if (session === 'signed-out') {
    return <AuthPage onSignedIn={() => setSession('signed-in')} />;
  }
  return (
    <BrowserRouter>
      <StepUpProvider>
        <Header onSignedOut={signOut} />
        <main className="mx-auto max-w-5xl px-4 py-8 sm:px-6 sm:py-12">
          <Routes>
            <Route path="/" element={<AlertsPage />} />
            <Route path="/lich-su" element={<HistoryPage />} />
            <Route
              path="/tai-khoan"
              element={<AccountPage onDeleted={signOut} />}
            />
            <Route path="/quan-tri" element={<AdminPage />} />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </main>
      </StepUpProvider>
    </BrowserRouter>
  );
}

export function Logo() {
  return (
    <span className="flex items-center gap-2.5 text-lg font-bold">
      <img src="/favicon.svg" alt="" className="-ml-1.5 size-7" />
      Chạm Ngưỡng
    </span>
  );
}

function Header({ onSignedOut }: { onSignedOut: () => void }) {
  const { data: me } = useQuery({ queryKey: ['me'], queryFn: api.me });
  const logout = useMutation({
    mutationFn: api.logout,
    onSuccess: onSignedOut,
  });
  const links = [
    ['/', 'Cảnh báo'],
    ['/lich-su', 'Lịch sử'],
    ['/tai-khoan', 'Tài khoản'],
    ...(me?.role === 'ADMIN' ? [['/quan-tri', 'Quản trị']] : []),
  ];
  return (
    <header className="bg-ink text-white">
      <div className="mx-auto flex max-w-5xl flex-wrap items-center gap-x-8 gap-y-1 px-4 py-3 sm:px-6">
        <Logo />
        <nav className="order-last flex w-full gap-6 sm:order-none sm:w-auto">
          {links.map(([to, label]) => (
            <NavLink
              key={to}
              to={to}
              className={({ isActive }) =>
                `border-b-3 py-1.5 ${isActive ? 'border-amber font-semibold' : 'border-transparent text-white/75 hover:text-white'}`
              }
            >
              {label}
            </NavLink>
          ))}
        </nav>
        <button
          type="button"
          disabled={logout.isPending}
          onClick={() => logout.mutate()}
          className="ml-auto py-1.5 text-white/75 hover:text-white"
        >
          {logout.isError ? 'Thử đăng xuất lại' : 'Đăng xuất'}
        </button>
      </div>
    </header>
  );
}
