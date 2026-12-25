import React from 'react';
import { Button } from '@/components/ui/button';
import { Trash2, Edit2, Wallet } from 'lucide-react';
import { format, isValid } from 'date-fns';
import { useAuth } from '@/contexts/SupabaseAuthContext';
import { cn } from '@/lib/utils';

const AdminExpenseList = ({ expenses = [], onRefresh, onEdit, onDelete, canEdit: propCanEdit, canDelete: propCanDelete }) => {
  const { role } = useAuth();
  
  // Use props if provided, otherwise default to role check
  const hasRoleAccess = ['admin', 'super_admin', 'owner'].includes(role);
  const canEdit = propCanEdit !== undefined ? propCanEdit : hasRoleAccess;
  const canDelete = propCanDelete !== undefined ? propCanDelete : hasRoleAccess;
  
  const dataToRender = Array.isArray(expenses) ? expenses : [];
  
  const totalAmount = dataToRender.reduce((acc, curr) => acc + (Number(curr.amount) || 0), 0);

  const formatTime = (timeStr) => {
    if (!timeStr) return '-';
    try {
      if (timeStr.includes('T')) {
          const date = new Date(timeStr);
          return isValid(date) ? format(date, 'HH:mm') : '-';
      }
      return timeStr.substring(0, 5); 
    } catch (e) {
      return '-';
    }
  };

  const formatDate = (dateStr) => {
    if (!dateStr) return '-';
    try {
      const date = new Date(dateStr);
      return isValid(date) ? format(date, 'dd/MM/yyyy') : '-';
    } catch (e) {
      return '-';
    }
  };

  return (
    <div className="w-full space-y-4">
      <div className="w-full rounded-app border border-slate-200 shadow-sm bg-white overflow-hidden">
        {dataToRender.length === 0 ? (
          <div className="flex flex-col items-center justify-center p-12 text-center bg-slate-50/50">
            <div className="bg-slate-100 p-4 rounded-full mb-3">
              <Wallet className="w-8 h-8 text-slate-500" />
            </div>
            <h3 className="text-lg font-medium text-slate-900">Belum ada data pengeluaran</h3>
            <p className="text-slate-500 max-w-sm mt-1">
              Belum ada pengeluaran.
            </p>
          </div>
        ) : (
          <>
          {/* Mobile / PWA: kartu, tanpa geser horizontal */}
          <div className="sm:hidden divide-y divide-slate-100">
            {dataToRender.map((ex, index) => (
              <div key={ex.id || index} className="p-4 space-y-3">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0 flex-1">
                    <p className="text-slate-700 font-medium text-sm">{formatDate(ex.transaction_date)}</p>
                    <span className="inline-flex items-center px-2.5 py-1 rounded-md text-xs font-medium bg-rose-50 text-rose-700 border border-rose-100 uppercase tracking-wide mt-1.5">
                      {ex.category || 'Uncategorized'}
                    </span>
                  </div>
                  {(canEdit || canDelete) && (
                    <div className="flex items-center gap-1 shrink-0">
                      {canEdit && (
                        <Button
                          variant="ghost"
                          size="icon"
                          className="h-8 w-8 text-slate-500 hover:text-app-accent hover:bg-app-soft rounded-md transition-[color,background-color,border-color,box-shadow,transform,opacity] [@media(hover:hover)_and_(pointer:fine)]:hover:scale-105"
                          onClick={() => onEdit && onEdit(ex)}
                          title="Edit Pengeluaran"
                        >
                          <Edit2 className="w-4 h-4" />
                        </Button>
                      )}
                      {canDelete && (
                        <Button
                          variant="ghost"
                          size="icon"
                          className="h-8 w-8 text-slate-500 hover:text-red-600 hover:bg-red-50 rounded-md transition-[color,background-color,border-color,box-shadow,transform,opacity] [@media(hover:hover)_and_(pointer:fine)]:hover:scale-105"
                          onClick={() => onDelete && onDelete(ex)}
                          title="Hapus Pengeluaran"
                        >
                          <Trash2 className="w-4 h-4" />
                        </Button>
                      )}
                    </div>
                  )}
                </div>
                <div className="grid grid-cols-2 gap-2 text-xs">
                  <div>
                    <p className="text-slate-500 uppercase tracking-wide text-xs mb-0.5">Sub Kategori</p>
                    <p className="text-slate-600 uppercase font-medium tracking-wide">{ex.sub_category || '-'}</p>
                  </div>
                  <div>
                    <p className="text-slate-500 uppercase tracking-wide text-xs mb-0.5">Akun Bank</p>
                    <p className="text-slate-600">
                      {(ex.bank_accounts || ex.bank_account) ? (
                        <span className="font-medium text-slate-900">{(ex.bank_accounts || ex.bank_account).bank_name}</span>
                      ) : (
                        <span className="text-slate-500 italic">Tunai/Lain</span>
                      )}
                    </p>
                  </div>
                  <div className="col-span-2">
                    <p className="text-slate-500 uppercase tracking-wide text-xs mb-0.5">Deskripsi</p>
                    <p className="text-slate-600">{ex.description || '-'}</p>
                  </div>
                  <div className="col-span-2">
                    <p className="text-slate-500 uppercase tracking-wide text-xs mb-0.5">Jumlah</p>
                    <p className="font-bold text-rose-600 font-mono">Rp {parseFloat(ex.amount || 0).toLocaleString('id-ID')}</p>
                  </div>
                </div>
              </div>
            ))}
            <div className="p-4 flex items-center justify-between bg-slate-50 border-t border-slate-200">
              <span className="text-xs uppercase tracking-wider text-slate-500 font-semibold">Total Pengeluaran</span>
              <span className="text-rose-700 text-base font-bold font-mono">Rp {totalAmount.toLocaleString('id-ID')}</span>
            </div>
          </div>

          {/* Desktop: tabel, kolom menyesuaikan lebar layar tanpa perlu geser */}
          <div className="hidden sm:block">
          <table className="w-full table-fixed text-xs min-[1280px]:text-sm text-left">
            <colgroup>
              <col className="w-[12%]" />
              <col className="w-[16%]" />
              <col className="w-[13%]" />
              <col className="w-[12%]" />
              <col className="w-[18%]" />
              <col className="w-[17%]" />
              {(canEdit || canDelete) && <col className="w-[12%]" />}
            </colgroup>
            <thead className="text-xs text-slate-500 uppercase bg-slate-50 border-b border-slate-200">
              <tr>
                <th className="px-1.5 min-[1280px]:px-3 py-3 font-semibold whitespace-nowrap">Tanggal</th>
                <th className="px-1.5 min-[1280px]:px-3 py-3 font-semibold">Kategori</th>
                <th className="px-1.5 min-[1280px]:px-3 py-3 font-semibold">Sub Kategori</th>
                <th className="px-1.5 min-[1280px]:px-3 py-3 font-semibold">Akun Bank</th>
                <th className="px-1.5 min-[1280px]:px-3 py-3 font-semibold">Deskripsi</th>
                <th className="px-1.5 min-[1280px]:px-3 py-3 font-semibold text-right">Jumlah</th>
                {(canEdit || canDelete) && <th className="px-1.5 min-[1280px]:px-3 py-3 font-semibold text-center">Aksi</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {dataToRender.map((ex, index) => (
                <tr key={ex.id || index} className="hover:bg-slate-50/80 transition-colors group">
                  <td className="px-1.5 min-[1280px]:px-3 py-3 text-slate-700 font-medium whitespace-nowrap">
                    {formatDate(ex.transaction_date)}
                  </td>
                  <td className="px-1.5 min-[1280px]:px-3 py-3">
                    <span className="inline-block max-w-full px-1.5 py-1 rounded-md text-[11px] leading-tight font-medium [overflow-wrap:anywhere] bg-rose-50 text-rose-700 border border-rose-100 uppercase tracking-wide break-words">
                        {ex.category || 'Uncategorized'}
                    </span>
                  </td>
                  <td className="px-1.5 min-[1280px]:px-3 py-3 text-slate-600 text-xs uppercase font-medium tracking-wide break-words">
                    {ex.sub_category || '-'}
                  </td>
                  <td className="px-1.5 min-[1280px]:px-3 py-3 text-slate-600 break-words">
                    {(ex.bank_accounts || ex.bank_account) ? (
                        <span className="font-medium text-slate-900">{(ex.bank_accounts || ex.bank_account).bank_name}</span>
                    ) : (
                        <span className="text-slate-500 italic text-xs">Tunai/Lain</span>
                    )}
                  </td>
                  <td className="px-1.5 min-[1280px]:px-3 py-3 text-slate-600 break-words" title={ex.description}>
                    {ex.description || '-'}
                  </td>
                  <td className="px-1.5 min-[1280px]:px-3 py-3 text-right font-bold text-rose-600 font-mono tracking-tight [overflow-wrap:anywhere]">
                    Rp {parseFloat(ex.amount || 0).toLocaleString('id-ID')}
                  </td>
                  {(canEdit || canDelete) && (
                    <td className="px-1.5 min-[1280px]:px-3 py-3 text-center">
                      <div className="flex items-center justify-center gap-1">
                        {canEdit && (
                          <Button
                            variant="ghost"
                            size="icon"
                            className="h-8 w-8 text-slate-500 hover:text-app-accent hover:bg-app-soft rounded-md transition-[color,background-color,border-color,box-shadow,transform,opacity] [@media(hover:hover)_and_(pointer:fine)]:hover:scale-105"
                            onClick={() => onEdit && onEdit(ex)}
                            title="Edit Pengeluaran"
                          >
                            <Edit2 className="w-4 h-4" />
                          </Button>
                        )}
                        {canDelete && (
                          <Button
                            variant="ghost"
                            size="icon"
                            className="h-8 w-8 text-slate-500 hover:text-red-600 hover:bg-red-50 rounded-md transition-[color,background-color,border-color,box-shadow,transform,opacity] [@media(hover:hover)_and_(pointer:fine)]:hover:scale-105"
                            onClick={() => onDelete && onDelete(ex)}
                            title="Hapus Pengeluaran"
                          >
                            <Trash2 className="w-4 h-4" />
                          </Button>
                        )}
                      </div>
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
            <tfoot className="bg-slate-50 border-t border-slate-200 font-semibold text-slate-900">
                <tr>
                    <td colSpan={5} className="px-3 py-3 text-right text-sm uppercase tracking-wider text-slate-500">Total Pengeluaran</td>
                    <td className="px-1.5 min-[1280px]:px-3 py-3 text-right text-rose-700 text-base font-bold font-mono">Rp {totalAmount.toLocaleString('id-ID')}</td>
                    {(canEdit || canDelete) && <td></td>}
                </tr>
            </tfoot>
          </table>
          </div>
          </>
        )}
      </div>
    </div>
  );
};

export default AdminExpenseList;