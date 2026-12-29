import {
  keepPreviousData,
  useMutation,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query';
import { useState } from 'react';
import { Link } from 'react-router';
import {
  api,
  type Alert,
  type AlertInput,
  type Direction,
  type Me,
} from '../api';
import { formatDate, formatNumber, formatPercent } from '../format';
import { trackState } from '../track';
import { Button, ErrorNote } from '../ui';

const POPULAR = ['BTCUSDT', 'ETHUSDT', 'BNBUSDT', 'SOLUSDT', 'WLDUSDT'];

export function AlertsPage() {
  const alerts = useQuery({
    queryKey: ['alerts'],
    queryFn: api.alerts,
    refetchInterval: 5_000, // để thấy ngay cảnh báo nào vừa báo xong
  });
  const symbols = [...new Set(alerts.data?.map((a) => a.symbol))].sort();
  const prices = useQuery({
    queryKey: ['prices', symbols],
    queryFn: () => api.prices(symbols.slice(0, 50)),
    enabled: symbols.length > 0,
    refetchInterval: 3_000,
    placeholderData: keepPreviousData,
  });
  const priceOf = new Map(
    prices.data?.map((p) => [p.symbol, Number(p.price)] as const),
  );
  // Cảnh báo đang theo dõi đứng trước, đã báo xong nằm dưới.
  const sorted = alerts.data?.toSorted(
    (a, b) => Number(b.active) - Number(a.active),
  );

  return (
    <>
      <CreateAlert />
      <TelegramHint />
      <section aria-label="Danh sách cảnh báo" className="mt-10">
        <ErrorNote error={alerts.error} />
        {alerts.isPending && <p className="text-soft">Đang tải cảnh báo…</p>}
        {sorted?.length === 0 && (
          <p className="border-t border-line py-10 text-soft">
            Chưa có cảnh báo nào. Chọn cặp giá và mức ngưỡng ở trên để tạo cái
            đầu tiên.
          </p>
        )}
        {sorted && sorted.length > 0 && (
          <ul className="border-b border-line">
            {sorted.map((alert) => (
              <AlertRow
                key={alert.id}
                alert={alert}
                price={priceOf.get(alert.symbol)}
              />
            ))}
          </ul>
        )}
      </section>
    </>
  );
}

const control =
  'rounded-md border-b-3 border-violet bg-mist px-3 py-1.5 font-semibold text-violet-deep';

// Form viết thành một câu, đọc lên là hiểu mình vừa đặt gì.
function CreateAlert() {
  const queryClient = useQueryClient();
  const [symbol, setSymbol] = useState('BTCUSDT');
  const [direction, setDirection] = useState<Direction>('ABOVE');
  const [threshold, setThreshold] = useState('');
  const [repeat, setRepeat] = useState(false);

  const create = useMutation({
    mutationFn: (input: AlertInput) => api.createAlert(input),
    onSuccess: () => {
      setThreshold('');
      return queryClient.invalidateQueries({ queryKey: ['alerts'] });
    },
  });

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        create.mutate({
          symbol,
          direction,
          threshold: Number(threshold),
          repeat,
        });
      }}
    >
      <h1 className="sr-only">Cảnh báo giá</h1>
      <div className="flex flex-wrap items-center gap-x-3 gap-y-3 text-2xl font-bold">
        <span>Báo tôi khi</span>
        <input
          aria-label="Cặp giá"
          list="popular-symbols"
          required
          pattern="[A-Z0-9]{5,20}"
          title="Ví dụ BTCUSDT"
          value={symbol}
          onChange={(e) => setSymbol(e.target.value.toUpperCase().trim())}
          className={`${control} w-[7.5em]`}
        />
        <datalist id="popular-symbols">
          {POPULAR.map((s) => (
            <option key={s} value={s} />
          ))}
        </datalist>
        <select
          aria-label="Hướng"
          value={direction}
          onChange={(e) => setDirection(e.target.value as Direction)}
          className={control}
        >
          <option value="ABOVE">vượt lên</option>
          <option value="BELOW">rơi xuống</option>
        </select>
        <input
          aria-label="Mức ngưỡng"
          aria-describedby="threshold-preview"
          type="number"
          inputMode="decimal"
          required
          min="0.00000001"
          max="999999999999"
          step="any"
          placeholder="120000"
          value={threshold}
          onChange={(e) => setThreshold(e.target.value)}
          className={`${control} w-[6.5em] placeholder:text-violet-deep/35`}
        />
        <select
          aria-label="Số lần báo"
          value={String(repeat)}
          onChange={(e) => setRepeat(e.target.value === 'true')}
          className={control}
        >
          <option value="false">một lần</option>
          <option value="true">mỗi lần chạm</option>
        </select>
      </div>
      <div className="mt-5 flex flex-wrap items-center gap-x-5 gap-y-2">
        <Button type="submit" disabled={create.isPending}>
          Tạo cảnh báo
        </Button>
        <p id="threshold-preview" className="text-soft">
          {Number(threshold) > 0 && `Ngưỡng ${formatNumber(Number(threshold))}`}
        </p>
      </div>
      <div className="mt-3 max-w-xl">
        <ErrorNote error={create.error} />
      </div>
    </form>
  );
}

function TelegramHint() {
  const { data: me } = useQuery<Me>({ queryKey: ['me'], queryFn: api.me });
  if (!me || me.telegramLinked) return null;
  return (
    <p className="mt-6 border-l-4 border-amber py-1 pl-4">
      Chưa liên kết Telegram nên cảnh báo chưa gửi đến bạn được.{' '}
      <Link
        to="/tai-khoan"
        className="font-semibold text-violet underline underline-offset-4"
      >
        Liên kết Telegram
      </Link>
    </p>
  );
}

function AlertRow({ alert, price }: { alert: Alert; price?: number }) {
  const queryClient = useQueryClient();
  const refresh = () => queryClient.invalidateQueries({ queryKey: ['alerts'] });
  const [editing, setEditing] = useState(false);
  const [threshold, setThreshold] = useState(String(alert.threshold));

  const update = useMutation({
    mutationFn: (body: Partial<AlertInput>) => api.updateAlert(alert.id, body),
    onSuccess: () => {
      setEditing(false);
      return refresh();
    },
  });
  const remove = useMutation({
    mutationFn: () => api.deleteAlert(alert.id),
    onSuccess: refresh,
  });
  const verb = alert.direction === 'ABOVE' ? 'Vượt lên' : 'Rơi xuống';

  return (
    <li className="grid gap-x-6 gap-y-3 border-t border-line py-5 md:grid-cols-[12rem_1fr_auto] md:items-center">
      <div>
        <p className="text-lg font-bold">{alert.symbol}</p>
        {editing ? (
          <form
            className="mt-1 flex gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              update.mutate({ threshold: Number(threshold) });
            }}
          >
            <input
              aria-label={`Ngưỡng mới cho ${alert.symbol}`}
              type="number"
              required
              autoFocus
              min="0.00000001"
              max="999999999999"
              step="any"
              value={threshold}
              onChange={(e) => setThreshold(e.target.value)}
              className="w-28 rounded-md border border-soft/50 px-2 py-1"
            />
            <Button type="submit" variant="quiet" disabled={update.isPending}>
              Lưu
            </Button>
          </form>
        ) : (
          <p className="text-soft">
            {verb} {formatNumber(alert.threshold)}
            {alert.repeat && ', mỗi lần chạm'}
          </p>
        )}
      </div>

      {alert.active ? (
        <Track alert={alert} price={price} />
      ) : (
        <p className="text-soft">
          {alert.lastTriggeredAt
            ? `Đã báo lúc ${formatDate(alert.lastTriggeredAt)}`
            : 'Đã tắt'}
        </p>
      )}

      <div className="flex gap-4">
        {alert.active ? (
          <Button
            variant="text"
            onClick={() => {
              setThreshold(String(alert.threshold));
              setEditing(!editing);
            }}
          >
            {editing ? 'Huỷ' : 'Sửa'}
          </Button>
        ) : (
          <Button
            variant="text"
            disabled={update.isPending}
            onClick={() => update.mutate({ threshold: alert.threshold })}
          >
            Theo dõi lại
          </Button>
        )}
        <Button
          variant="text"
          disabled={remove.isPending}
          aria-label={`Xoá cảnh báo ${alert.symbol} ${formatNumber(alert.threshold)}`}
          onClick={() => remove.mutate()}
        >
          Xoá
        </Button>
      </div>
      <div className="md:col-span-3 empty:hidden">
        <ErrorNote error={update.error ?? remove.error} />
      </div>
    </li>
  );
}

// Vạch vàng là ngưỡng, luôn ở giữa nên thẳng hàng giữa các dòng. Chấm là giá
// hiện tại: càng gần vạch thì càng sắp báo. Nửa thanh có màu là vùng sẽ báo.
function Track({ alert, price }: { alert: Alert; price?: number }) {
  if (price === undefined) {
    return <p className="text-soft">Đang chờ giá {alert.symbol} từ Binance</p>;
  }
  const { position, percent, crossed } = trackState(
    price,
    alert.threshold,
    alert.direction,
  );
  const above = alert.direction === 'ABOVE';
  const distance = formatPercent(Math.abs(percent));
  const summary = crossed
    ? 'Đã qua ngưỡng, chờ giá quay lại'
    : `Cần ${above ? 'tăng' : 'giảm'} thêm ${distance}`;
  return (
    <div>
      <div className="relative h-7" aria-hidden="true">
        <div className="absolute inset-x-0 top-2.5 h-2 rounded-full bg-mist" />
        <div
          className={`absolute top-2.5 h-2 w-1/2 ${above ? 'right-0 rounded-r-full bg-up-wash' : 'left-0 rounded-l-full bg-down-wash'}`}
        />
        <div className="absolute inset-y-0 left-1/2 w-1 -translate-x-1/2 rounded-full bg-amber" />
        <div
          className={`absolute top-1.5 size-4 -translate-x-1/2 rounded-full border-3 border-white ring-1 ring-ink/20 transition-[left] duration-500 ${above ? 'bg-up' : 'bg-down'}`}
          style={{ left: `${position}%` }}
        />
      </div>
      <p className="mt-1 flex flex-wrap justify-between gap-x-4">
        <span className="font-semibold">{formatNumber(price)}</span>
        <span className="text-soft">{summary}</span>
      </p>
    </div>
  );
}
