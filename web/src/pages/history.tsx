import { useInfiniteQuery } from '@tanstack/react-query';
import { api, type Notification } from '../api';
import { formatDate } from '../format';
import { Button, ErrorNote, PageTitle } from '../ui';

const statusText: Record<Notification['status'], string> = {
  PENDING: 'Đang gửi',
  SENT: 'Đã gửi',
  FAILED: 'Không gửi được',
};

export function HistoryPage() {
  const history = useInfiniteQuery({
    queryKey: ['notifications'],
    queryFn: ({ pageParam }) => api.notifications(pageParam),
    initialPageParam: null as string | null,
    getNextPageParam: (page) => page.nextCursor,
  });
  const items = history.data?.pages.flatMap((page) => page.items);

  return (
    <>
      <PageTitle>Lịch sử thông báo</PageTitle>
      <ErrorNote error={history.error} />
      {history.isPending && <p className="text-soft">Đang tải lịch sử…</p>}
      {items?.length === 0 && (
        <p className="text-soft">
          Chưa có thông báo nào. Khi giá chạm ngưỡng, thông báo sẽ hiện ở đây.
        </p>
      )}
      {items && items.length > 0 && (
        <ul className="border-b border-line">
          {items.map((item) => (
            <li
              key={item.id}
              className="flex flex-wrap items-baseline gap-x-6 gap-y-1 border-t border-line py-4"
            >
              <time dateTime={item.createdAt} className="w-32 text-soft">
                {formatDate(item.createdAt)}
              </time>
              <span className="min-w-60 flex-1">{item.message}</span>
              <span
                className={
                  item.status === 'FAILED'
                    ? 'font-semibold text-down'
                    : 'text-soft'
                }
              >
                {statusText[item.status]}
              </span>
            </li>
          ))}
        </ul>
      )}
      {history.hasNextPage && (
        <Button
          variant="quiet"
          className="mt-6"
          disabled={history.isFetchingNextPage}
          onClick={() => void history.fetchNextPage()}
        >
          Xem cũ hơn
        </Button>
      )}
    </>
  );
}
