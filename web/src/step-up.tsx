import { useMutation, useQueryClient } from '@tanstack/react-query';
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { api, ApiError, type Me } from './api';
import { Button, CodeField, ErrorNote, Field } from './ui';

class StepUpCancelled extends Error {}

interface Deferred {
  promise: Promise<void>;
  resolve: () => void;
  reject: (reason: Error) => void;
}

type RunSensitive = <T>(action: () => Promise<T>) => Promise<T>;
const StepUpContext = createContext<RunSensitive | null>(null);

// Chạy một thao tác nhạy cảm. Nếu server đòi xác thực lại thì hiện hộp nhập mật
// khẩu, xong thì tự chạy lại thao tác đó.
export function useSensitiveMutation<TInput = void, TOutput = unknown>(
  action: (input: TInput) => Promise<TOutput>,
  onSuccess?: (output: TOutput) => void,
) {
  const run = useContext(StepUpContext);
  if (!run) throw new Error('Thiếu StepUpProvider');
  const mutation = useMutation({
    mutationFn: (input: TInput) => run(() => action(input)),
    onSuccess,
  });
  // Người dùng tự bấm Huỷ thì không phải lỗi.
  const error =
    mutation.error instanceof StepUpCancelled ? null : mutation.error;
  return { ...mutation, error };
}

export function StepUpProvider({ children }: { children: ReactNode }) {
  const [pending, setPending] = useState<Deferred | null>(null);

  const run = useCallback<RunSensitive>(async (action) => {
    try {
      return await action();
    } catch (error) {
      if (!(error instanceof ApiError) || error.code !== 'STEP_UP_REQUIRED') {
        throw error;
      }
    }
    const deferred = createDeferred();
    setPending(deferred);
    try {
      await deferred.promise;
    } finally {
      setPending(null);
    }
    return action();
  }, []);

  return (
    <StepUpContext value={run}>
      {children}
      {pending && (
        <StepUpDialog
          onDone={() => pending.resolve()}
          onCancel={() => pending.reject(new StepUpCancelled())}
        />
      )}
    </StepUpContext>
  );
}

function createDeferred(): Deferred {
  let resolve!: () => void;
  let reject!: (reason: Error) => void;
  const promise = new Promise<void>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

function StepUpDialog({
  onDone,
  onCancel,
}: {
  onDone: () => void;
  onCancel: () => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const me = useQueryClient().getQueryData<Me>(['me']);
  const [password, setPassword] = useState('');
  const [code, setCode] = useState('');
  const stepUp = useMutation({
    mutationFn: () => api.stepUp({ password, ...(code && { code }) }),
    onSuccess: onDone,
  });

  useEffect(() => ref.current?.showModal(), []);

  return (
    <dialog
      ref={ref}
      onCancel={onCancel}
      aria-labelledby="step-up-title"
      className="m-auto w-[min(26rem,calc(100vw-2rem))] rounded-xl p-6 text-ink"
    >
      <form
        className="space-y-4"
        onSubmit={(e) => {
          e.preventDefault();
          stepUp.mutate();
        }}
      >
        <div>
          <h2 id="step-up-title" className="text-xl font-bold">
            Nhập lại mật khẩu
          </h2>
          <p className="mt-1 text-soft">
            Thao tác này ảnh hưởng đến tài khoản, nên cần chắc chắn đó là bạn.
          </p>
        </div>
        <Field
          label="Mật khẩu"
          type="password"
          autoComplete="current-password"
          autoFocus
          required
          value={password}
          onChange={(e) => setPassword(e.target.value)}
        />
        {me?.totpEnabled && (
          <CodeField value={code} onChange={(e) => setCode(e.target.value)} />
        )}
        <ErrorNote error={stepUp.error} />
        <div className="flex gap-3">
          <Button type="submit" disabled={stepUp.isPending}>
            Xác nhận
          </Button>
          <Button variant="quiet" onClick={onCancel}>
            Huỷ
          </Button>
        </div>
      </form>
    </dialog>
  );
}
