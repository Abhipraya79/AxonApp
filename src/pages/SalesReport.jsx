import { useCallback, useEffect, useMemo, useState } from 'react';
import { ChevronDown, ChevronLeft, ChevronRight, ChevronUp, RefreshCw } from 'lucide-react';
import { Card } from '@/components/Card';
import { SkeletonTable } from '@/components/Skeleton';
import ErrorAlert from '@/components/ErrorAlert';
import EmptyState from '@/components/EmptyState';
import { formatCurrency, formatDate, formatNumber } from '@/utils/formatters';
import { getErrorMessage, ordersService } from '@/services';

const STATUS_OPTIONS = ['ALL', 'Shipped', 'In Process', 'On Hold', 'Cancelled', 'Resolved', 'Disputed'];
const statusColors = { Shipped: 'badge-emerald', 'On Hold': 'badge-amber', Cancelled: 'badge-rose', Resolved: 'badge-blue', Disputed: 'badge-rose', 'In Process': 'badge-blue' };

function daysBetween(orderDate, shippedDate) {
  if (!orderDate || !shippedDate) return null;
  const start = new Date(orderDate);
  const end = new Date(shippedDate);
  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) return null;
  return Math.round((Date.UTC(end.getUTCFullYear(), end.getUTCMonth(), end.getUTCDate()) - Date.UTC(start.getUTCFullYear(), start.getUTCMonth(), start.getUTCDate())) / 86400000);
}

function SortHeader({ field, label, sortBy, sortDir, onSort }) {
  const active = sortBy === field;
  const Icon = active && sortDir === 'asc' ? ChevronUp : ChevronDown;
  return (
    <th className="text-right">
      <button type="button" onClick={() => onSort(field)} className={`inline-flex items-center gap-1 ml-auto uppercase tracking-wider transition-colors cursor-pointer ${active ? 'text-blue-300' : 'hover:text-white'}`}>
        {label}<Icon size={13} aria-hidden="true" className={active ? '' : 'opacity-45'} />
      </button>
    </th>
  );
}

export default function SalesReport() {
  const [orders, setOrders] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [sortBy, setSortBy] = useState('orderDate');
  const [sortDir, setSortDir] = useState('desc');
  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);

  const loadOrders = useCallback(async (isRefresh = false, status = statusFilter) => {
    if (isRefresh) setLoading(true);
    setError(null);
    try {
      const response = await ordersService.getAllOrders(status);
      setOrders(response.data ?? []);
    } catch (err) {
      setError(getErrorMessage(err));
      setOrders([]);
    } finally {
      setLoading(false);
    }
  }, [statusFilter]);

  useEffect(() => {
    setLoading(true);
    setCurrentPage(1);
    loadOrders(false, statusFilter);
  }, [statusFilter, loadOrders]);

  const ordersWithDays = useMemo(() => orders.map((order) => ({ ...order, totalDays: daysBetween(order.orderDate, order.shippedDate) })), [orders]);
  const sortedOrders = useMemo(() => [...ordersWithDays].sort((a, b) => {
    const aValue = sortBy === 'totalDays' ? a.totalDays : (a[sortBy] ? new Date(a[sortBy]).getTime() : null);
    const bValue = sortBy === 'totalDays' ? b.totalDays : (b[sortBy] ? new Date(b[sortBy]).getTime() : null);
    if (aValue == null && bValue == null) return 0;
    if (aValue == null) return 1;
    if (bValue == null) return -1;
    return sortDir === 'asc' ? aValue - bValue : bValue - aValue;
  }), [ordersWithDays, sortBy, sortDir]);
  const totalPages = Math.max(1, Math.ceil(sortedOrders.length / pageSize));
  const visibleOrders = sortedOrders.slice((currentPage - 1) * pageSize, currentPage * pageSize);

  const handleSort = (field) => {
    setSortDir((direction) => (sortBy === field && direction === 'desc' ? 'asc' : 'desc'));
    setSortBy(field);
    setCurrentPage(1);
  };

  return (
    <div className="page-container">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-6">
        <div>
          <h1 className="text-xl font-bold text-white tracking-tight">Sales Report</h1>
          <p className="text-xs text-slate-400 mt-1">GET /api/orders · Order, shipping, and sales value report</p>
        </div>
        <button type="button" onClick={() => loadOrders(true)} disabled={loading} className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-lg border border-slate-700 bg-slate-800/80 hover:bg-slate-750 text-slate-200 text-xs font-medium disabled:opacity-60 cursor-pointer">
          <RefreshCw size={13} className={loading ? 'animate-spin text-blue-400' : 'text-slate-400'} /> Refresh Data
        </button>
      </div>

      {error && <ErrorAlert title="Pemberitahuan Sinkronisasi Order" message={error} onRetry={() => loadOrders(true)} onDismiss={() => setError(null)} className="mb-6" />}

      <Card title="Order Report (GET /api/orders)">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4">
          <p className="text-xs text-slate-400">Menampilkan {formatNumber(visibleOrders.length)} dari {formatNumber(sortedOrders.length)} order</p>
          <div className="flex items-center gap-2">
            <label htmlFor="select-order-status" className="text-xs text-slate-400">Status:</label>
            <select id="select-order-status" value={statusFilter} onChange={(event) => setStatusFilter(event.target.value)} className="px-2.5 py-1.5 text-xs rounded-lg border border-slate-700 bg-slate-900/80 text-slate-200 focus:outline-none focus:border-blue-500 cursor-pointer">
              {STATUS_OPTIONS.map((status) => <option key={status} value={status}>{status === 'ALL' ? 'Semua Status' : status}</option>)}
            </select>
          </div>
        </div>

        {loading ? <SkeletonTable rows={10} cols={9} /> : visibleOrders.length === 0 ? (
          <EmptyState title="Tidak Ada Order Ditemukan" description="Tidak ada order dengan status yang dipilih." actionLabel="Muat Ulang" onAction={() => loadOrders(true)} />
        ) : <>
          <div className="overflow-x-auto">
            <table className="data-table">
              <thead><tr>
                <th>Order #</th><th>Customer Name</th>
                <SortHeader field="orderDate" label="Order Date" sortBy={sortBy} sortDir={sortDir} onSort={handleSort} />
                <SortHeader field="requiredDate" label="Required Date" sortBy={sortBy} sortDir={sortDir} onSort={handleSort} />
                <SortHeader field="shippedDate" label="Shipping Date" sortBy={sortBy} sortDir={sortDir} onSort={handleSort} />
                <SortHeader field="totalDays" label="Total Days" sortBy={sortBy} sortDir={sortDir} onSort={handleSort} />
                <th className="text-right">Total Items</th><th className="text-right">Total Amount</th><th className="text-center">Status</th>
              </tr></thead>
              <tbody>{visibleOrders.map((order) => <tr key={order.orderNumber} className="hover:bg-slate-800/40 transition-colors">
                <td className="font-mono text-xs font-semibold text-blue-400">#{order.orderNumber}</td>
                <td className="text-xs font-medium text-slate-200">{order.customerName}</td>
                <td className="text-right font-mono text-xs text-slate-300">{formatDate(order.orderDate, 'short')}</td>
                <td className="text-right font-mono text-xs text-slate-300">{formatDate(order.requiredDate, 'short')}</td>
                <td className="text-right font-mono text-xs text-slate-300">{formatDate(order.shippedDate, 'short')}</td>
                <td className="text-right font-mono text-xs font-semibold text-violet-300">{order.totalDays == null ? '—' : `${formatNumber(order.totalDays)} days`}</td>
                <td className="text-right font-mono text-xs text-emerald-300">{formatNumber(order.totalItems)}</td>
                <td className="text-right font-mono text-xs font-semibold text-amber-300">{formatCurrency(order.totalAmount)}</td>
                <td className="text-center"><span className={statusColors[order.status] || 'badge-blue'}>{order.status}</span></td>
              </tr>)}</tbody>
            </table>
          </div>
          <div className="flex flex-col sm:flex-row items-center justify-between gap-3 pt-4 mt-2 border-t border-slate-800/80 text-xs">
            <div className="flex items-center gap-2 text-slate-400"><span>Baris per halaman:</span><select value={pageSize} onChange={(event) => { setPageSize(Number(event.target.value)); setCurrentPage(1); }} className="px-2 py-1 rounded-md border border-slate-700 bg-slate-900/80 text-slate-200 cursor-pointer"><option value={10}>10</option><option value={20}>20</option><option value={50}>50</option></select></div>
            <div className="flex items-center gap-2"><button type="button" onClick={() => setCurrentPage((page) => Math.max(1, page - 1))} disabled={currentPage === 1} className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-700 bg-slate-800/80 text-slate-300 disabled:opacity-40 cursor-pointer"><ChevronLeft size={13} /> Prev</button><span className="text-slate-400">Halaman <span className="font-mono text-slate-200">{currentPage}</span> / {totalPages}</span><button type="button" onClick={() => setCurrentPage((page) => Math.min(totalPages, page + 1))} disabled={currentPage === totalPages} className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-700 bg-slate-800/80 text-slate-300 disabled:opacity-40 cursor-pointer">Next <ChevronRight size={13} /></button></div>
          </div>
        </>}
      </Card>
    </div>
  );
}
