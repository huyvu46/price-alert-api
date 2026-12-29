import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { QRCodeSVG } from 'qrcode.react';
import { useState, type ReactNode } from 'react';
import { api, type Me } from '../api';
import { useSensitiveMutation } from '../step-up';
import { Button, CodeField, ErrorNote, Field, PageTitle } from '../ui';

export function AccountPage({ onDeleted }: { onDeleted: () => void }) {
  const me = useQuery({ queryKey: ['me'], queryFn: api.me });
  return (
    <>
      <PageTitle>Tài khoản</PageTitle>
      <ErrorNote error={me.error} />
      {me.data && (
        <div className="border-b border-line">
          <TelegramSection me={me.data} />
          <TotpSection me={me.data} />
          <EmailSection me={me.data} />
          <DeleteSection onDeleted={onDeleted} />
        </div>
      )}
    </>
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="grid gap-x-8 gap-y-3 border-t border-line py-7 md:grid-cols-[14rem_1fr]">
      <h2 className="text-lg font-bold">{title}</h2>
      <div className="max-w-md space-y-4">{children}</div>
    </section>
  );
}

function useRefreshMe() {
  const queryClient = useQueryClient();
  return () => queryClient.invalidateQueries({ queryKey: ['me'] });
}

function TelegramSection({ me }: { me: Me }) {
  const refreshMe = useRefreshMe();
  const link = useMutation({ mutationFn: api.linkTelegram });
  const unlink = useMutation({
    mutationFn: api.unlinkTelegram,
    onSuccess: () => {
      link.reset();
      return refreshMe();
    },
  });
  // Đang chờ user bấm Start trong Telegram thì hỏi server liên tục.
  useQuery({
    queryKey: ['me'],
    queryFn: api.me,
    refetchInterval: link.data && !me.telegramLinked ? 3_000 : false,
  });

  return (
    <Section title="Telegram">
      {me.telegramLinked ? (
        <>
          <p>Đã liên kết. Cảnh báo giá được gửi vào Telegram của bạn.</p>
          <Button
            variant="quiet"
            disabled={unlink.isPending}
            onClick={() => unlink.mutate()}
          >
            Huỷ liên kết
          </Button>
        </>
      ) : link.data ? (
        <>
          <p>
            Mở bot rồi bấm <strong>Start</strong>. Trang này tự cập nhật khi
            xong. Link dùng được trong 10 phút.
          </p>
          <a
            href={link.data.url}
            target="_blank"
            rel="noreferrer"
            className="inline-block rounded-md bg-violet px-5 py-2.5 font-semibold text-white hover:bg-violet-deep"
          >
            Mở Telegram
          </a>
        </>
      ) : (
        <>
          <p>Liên kết để nhận tin nhắn khi giá chạm ngưỡng.</p>
          <Button disabled={link.isPending} onClick={() => link.mutate()}>
            Liên kết Telegram
          </Button>
        </>
      )}
      <ErrorNote error={link.error ?? unlink.error} />
    </Section>
  );
}

function TotpSection({ me }: { me: Me }) {
  const refreshMe = useRefreshMe();
  const [code, setCode] = useState('');
  const setup = useSensitiveMutation(api.setupTotp);
  const enable = useSensitiveMutation(
    () => api.enableTotp(code),
    () => {
      setup.reset(); // xoá secret khỏi bộ nhớ ngay khi không cần nữa
      setCode('');
      void refreshMe();
    },
  );
  const disable = useSensitiveMutation(api.disableTotp, () => void refreshMe());

  return (
    <Section title="Xác thực 2 bước">
      {me.totpEnabled ? (
        <>
          <p>Đang bật. Mỗi lần đăng nhập cần thêm mã 6 số.</p>
          <Button
            variant="quiet"
            disabled={disable.isPending}
            onClick={() => disable.mutate()}
          >
            Tắt xác thực 2 bước
          </Button>
        </>
      ) : setup.data ? (
        <form
          className="space-y-4"
          onSubmit={(e) => {
            e.preventDefault();
            enable.mutate();
          }}
        >
          <p>
            Quét mã bằng Google Authenticator hoặc ứng dụng tương tự, rồi nhập
            mã 6 số đang hiện.
          </p>
          <QRCodeSVG
            value={setup.data.otpauthUrl}
            size={184}
            marginSize={2}
            fgColor="#1c1838"
            title="Mã QR để cài xác thực 2 bước"
          />
          <p className="text-soft">
            Không quét được? Nhập khoá này:{' '}
            <code className="font-sans font-semibold break-all text-ink">
              {setup.data.secret}
            </code>
          </p>
          <CodeField value={code} onChange={(e) => setCode(e.target.value)} />
          <Button type="submit" disabled={enable.isPending}>
            Bật xác thực 2 bước
          </Button>
        </form>
      ) : (
        <>
          <p>
            Lộ mật khẩu thì người khác vẫn không vào được, vì thiếu mã trên điện
            thoại của bạn.
          </p>
          <Button
            variant="quiet"
            disabled={setup.isPending}
            onClick={() => setup.mutate()}
          >
            Cài xác thực 2 bước
          </Button>
        </>
      )}
      <ErrorNote error={setup.error ?? enable.error ?? disable.error} />
    </Section>
  );
}

function EmailSection({ me }: { me: Me }) {
  const refreshMe = useRefreshMe();
  const [email, setEmail] = useState(me.email);
  const change = useSensitiveMutation(
    () => api.changeEmail(email),
    () => void refreshMe(),
  );
  return (
    <Section title="Email đăng nhập">
      <form
        className="space-y-4"
        onSubmit={(e) => {
          e.preventDefault();
          change.mutate();
        }}
      >
        <Field
          label="Email"
          type="email"
          required
          value={email}
          onChange={(e) => setEmail(e.target.value)}
        />
        <Button
          type="submit"
          variant="quiet"
          disabled={change.isPending || email === me.email}
        >
          Đổi email
        </Button>
        <ErrorNote error={change.error} />
        {change.isSuccess && email === me.email && (
          <p role="status">Đã đổi email.</p>
        )}
      </form>
    </Section>
  );
}

function DeleteSection({ onDeleted }: { onDeleted: () => void }) {
  const [confirming, setConfirming] = useState(false);
  const remove = useSensitiveMutation(api.deleteAccount, onDeleted);
  return (
    <Section title="Xoá tài khoản">
      <p>
        Xoá luôn mọi cảnh báo và lịch sử thông báo. Không khôi phục lại được.
      </p>
      {confirming ? (
        <div className="flex flex-wrap gap-3">
          <Button
            variant="danger"
            disabled={remove.isPending}
            onClick={() => remove.mutate()}
          >
            Xoá vĩnh viễn
          </Button>
          <Button variant="quiet" onClick={() => setConfirming(false)}>
            Giữ lại tài khoản
          </Button>
        </div>
      ) : (
        <Button variant="quiet" onClick={() => setConfirming(true)}>
          Xoá tài khoản
        </Button>
      )}
      <ErrorNote error={remove.error} />
    </Section>
  );
}
