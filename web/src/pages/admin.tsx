import { useQuery } from '@tanstack/react-query';
import { api } from '../api';
import { ErrorNote, PageTitle } from '../ui';

// Ẩn menu chỉ để gọn giao diện. Quyền thật do server kiểm tra.
export function AdminPage() {
  const users = useQuery({
    queryKey: ['admin', 'users'],
    queryFn: api.adminUsers,
  });
  return (
    <>
      <PageTitle>Người dùng</PageTitle>
      <ErrorNote error={users.error} />
      {users.data && (
        <div className="overflow-x-auto">
          <table className="w-full min-w-xl text-left">
            <thead>
              <tr className="text-soft">
                <th className="py-2 pr-6 font-medium">Email</th>
                <th className="py-2 pr-6 font-medium">Vai trò</th>
                <th className="py-2 pr-6 font-medium">2 bước</th>
                <th className="py-2 text-right font-medium">Cảnh báo</th>
              </tr>
            </thead>
            <tbody className="border-b border-line">
              {users.data.map((user) => (
                <tr key={user.id} className="border-t border-line">
                  <td className="py-3 pr-6">{user.email}</td>
                  <td className="py-3 pr-6">
                    {user.role === 'ADMIN' ? 'Quản trị' : 'Người dùng'}
                  </td>
                  <td className="py-3 pr-6">
                    {user.totpEnabled ? 'Đang bật' : 'Chưa bật'}
                  </td>
                  <td className="py-3 text-right">{user.alertCount}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}
