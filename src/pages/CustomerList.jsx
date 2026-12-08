import { useState, useEffect, useCallback, useMemo } from 'react';
import {
  Search, RefreshCw, ChevronLeft, ChevronRight,
  ArrowUpDown, ArrowUp, ArrowDown, ShoppingBag,
  Users, CreditCard, Crown, RotateCcw,
} from 'lucide-react';
import { Card } from '@/components/Card';
import { SkeletonTable } from '@/components/Skeleton';
import ErrorAlert from '@/components/ErrorAlert';
import EmptyState from '@/components/EmptyState';
import { formatCurrency, formatNumber, getInitials } from '@/utils/formatters';
import { customersService, FALLBACK_CUSTOMERS_DATA, getErrorMessage } from '@/services';

const creditClass = (limit) => {
  if (limit < 50000)  return { tier: 'low',    label: 'Low',    cls: 'badge-rose'    };
  if (limit < 100000) return { tier: 'medium', label: 'Medium', cls: 'badge-amber'   };
  return                     { tier: 'high',   label: 'High',   cls: 'badge-emerald' };
};

const SORT_PRESETS = [
  { value: 'customerName:asc',  label: 'Nama Customer (A → Z)' },
  { value: 'customerName:desc', label: 'Nama Customer (Z → A)' },
  { value: 'totalOrders:desc',  label: 'Total Order (Terbanyak)' },
  { value: 'totalOrders:asc',   label: 'Total Order (Tersedikit)' },
  { value: 'creditLimit:desc',  label: 'Credit Limit (Tertinggi)' },
  { value: 'creditLimit:asc',   label: 'Credit Limit (Terendah)' },
  { value: 'country:asc',       label: 'Negara (A → Z)' },
  { value: 'salesRep:asc',      label: 'Sales Rep (A → Z)' },
];

function SortIcon({ field, sortBy, sortDir }) {
  if (sortBy !== field) {
    return <ArrowUpDown size={12} className="inline ml-1 text-slate-500" />;
  }
  return sortDir === 'asc'
    ? <ArrowUp size={12} className="inline ml-1 text-blue-400" />
    : <ArrowDown size={12} className="inline ml-1 text-blue-400" />;
}

export default function CustomerList() {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [isUsingFallback, setIsUsingFallback] = useState(false);
  const [customers, setCustomers] = useState([]);

  // Filter & Search states
  const [searchInput, setSearchInput] = useState('');
  const [countryFilter, setCountryFilter] = useState('ALL');
  const [creditTierFilter, setCreditTierFilter] = useState('ALL');
  const [orderFilter, setOrderFilter] = useState('ALL');

  // Sort states
  const [sortBy, setSortBy] = useState('customerName');
  const [sortDir, setSortDir] = useState('asc');

  // Pagination states
  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);

  const loadCustomers = useCallback(async (showSpinner = false) => {
    if (showSpinner) setLoading(true);

    try {
      const res = await customersService.getAllCustomersWithOrders();
      if (res?.data && Array.isArray(res.data)) {
        setCustomers(res.data);
        setError(null);
        setIsUsingFallback(false);
      } else {
        throw new Error('Format data customer dari API tidak sesuai.');
      }
    } catch (err) {
      console.error('[Customers load error]', err);
      setError(getErrorMessage(err));
      setIsUsingFallback(true);
      setCustomers(FALLBACK_CUSTOMERS_DATA);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    customersService
      .getAllCustomersWithOrders()
      .then((res) => {
        if (!active) return;
        if (res?.data && Array.isArray(res.data)) {
          setCustomers(res.data);
          setError(null);
          setIsUsingFallback(false);
        } else {
          throw new Error('Format data customer dari API tidak sesuai.');
        }
      })
      .catch((err) => {
        if (!active) return;
        console.error('[Customers load error]', err);
        setError(getErrorMessage(err));
        setIsUsingFallback(true);
        setCustomers(FALLBACK_CUSTOMERS_DATA);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  // Daftar negara unik untuk dropdown filter
  const countryOptions = useMemo(() => {
    const set = new Set(customers.map((c) => c.country).filter(Boolean));
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [customers]);

  // Summary metrics
  const summary = useMemo(() => {
    if (customers.length === 0) {
      return {
        totalCustomers: 0,
        topOrderCustomer: null,
        highestCreditCustomer: null,
        totalOrdersSum: 0,
      };
    }

    let topOrderCustomer = customers[0];
    let highestCreditCustomer = customers[0];
    let totalOrdersSum = 0;

    for (const c of customers) {
      totalOrdersSum += c.totalOrders ?? 0;
      if ((c.totalOrders ?? 0) > (topOrderCustomer.totalOrders ?? 0)) {
        topOrderCustomer = c;
      }
      if ((c.creditLimit ?? 0) > (highestCreditCustomer.creditLimit ?? 0)) {
        highestCreditCustomer = c;
      }
    }

    return {
      totalCustomers: customers.length,
      topOrderCustomer,
      highestCreditCustomer,
      totalOrdersSum,
    };
  }, [customers]);

  // Filter + Sort global
  const filteredAndSorted = useMemo(() => {
    const query = searchInput.trim().toLowerCase();

    const filtered = customers.filter((c) => {
      if (query) {
        const matchesQuery =
          c.customerName.toLowerCase().includes(query) ||
          String(c.customerNumber).includes(query) ||
          (c.city && c.city.toLowerCase().includes(query)) ||
          (c.country && c.country.toLowerCase().includes(query)) ||
          (c.salesRep && c.salesRep.toLowerCase().includes(query));
        if (!matchesQuery) return false;
      }

      if (countryFilter !== 'ALL' && c.country !== countryFilter) {
        return false;
      }

      if (creditTierFilter !== 'ALL') {
        if (creditTierFilter === 'zero' && c.creditLimit !== 0) return false;
        if (creditTierFilter !== 'zero' && creditClass(c.creditLimit).tier !== creditTierFilter) {
          return false;
        }
      }

      if (orderFilter === 'HAS_ORDERS' && (c.totalOrders ?? 0) <= 0) return false;
      if (orderFilter === 'NO_ORDERS' && (c.totalOrders ?? 0) > 0) return false;

      return true;
    });

    const dir = sortDir === 'asc' ? 1 : -1;

    return [...filtered].sort((a, b) => {
      if (sortBy === 'totalOrders') {
        const diff = (a.totalOrders ?? 0) - (b.totalOrders ?? 0);
        if (diff !== 0) return diff * dir;
        return a.customerName.localeCompare(b.customerName);
      }
      if (sortBy === 'creditLimit') {
        const diff = (a.creditLimit ?? 0) - (b.creditLimit ?? 0);
        if (diff !== 0) return diff * dir;
        return a.customerName.localeCompare(b.customerName);
      }
      if (sortBy === 'country') {
        const cmp = (a.country ?? '').localeCompare(b.country ?? '');
        if (cmp !== 0) return cmp * dir;
        return (a.city ?? '').localeCompare(b.city ?? '') * dir;
      }
      if (sortBy === 'salesRep') {
        const repA = a.salesRep ?? 'zzz';
        const repB = b.salesRep ?? 'zzz';
        return repA.localeCompare(repB) * dir;
      }
      return (a.customerName ?? '').localeCompare(b.customerName ?? '') * dir;
    });
  }, [customers, searchInput, countryFilter, creditTierFilter, orderFilter, sortBy, sortDir]);

  // Pagination slice
  const totalFiltered = filteredAndSorted.length;
  const effectivePageSize = pageSize === 0 ? Math.max(1, totalFiltered) : pageSize;
  const totalPages = Math.max(1, Math.ceil(totalFiltered / effectivePageSize));
  const safePage = Math.min(currentPage, totalPages);

  const paginatedCustomers = useMemo(() => {
    const start = (safePage - 1) * effectivePageSize;
    return filteredAndSorted.slice(start, start + effectivePageSize);
  }, [filteredAndSorted, safePage, effectivePageSize]);

  const handleSortHeader = (field) => {
    setCurrentPage(1);
    if (sortBy === field) {
      setSortDir((prev) => (prev === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortBy(field);
      // Kolom angka default desc (terbesar dulu), kolom teks default asc
      setSortDir(field === 'totalOrders' || field === 'creditLimit' ? 'desc' : 'asc');
    }
  };

  const handleSortPresetChange = (value) => {
    const [field, dir] = value.split(':');
    setSortBy(field);
    setSortDir(dir);
    setCurrentPage(1);
  };

  const hasActiveFilters =
    searchInput.trim() !== '' ||
    countryFilter !== 'ALL' ||
    creditTierFilter !== 'ALL' ||
    orderFilter !== 'ALL' ||
    sortBy !== 'customerName' ||
    sortDir !== 'asc';

  const resetAllFilters = () => {
    setSearchInput('');
    setCountryFilter('ALL');
    setCreditTierFilter('ALL');
    setOrderFilter('ALL');
    setSortBy('customerName');
    setSortDir('asc');
    setCurrentPage(1);
  };

  const currentSortPreset = `${sortBy}:${sortDir}`;

  return (
    <div className="page-container">
      {/* ── Page Header ──────────────────────────────── */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-6">
        <div>
          <div className="flex items-center gap-2.5">
            <h1 className="text-xl font-bold text-white tracking-tight">Customer Database</h1>
            <span
              className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-semibold border ${
                isUsingFallback
                  ? 'bg-amber-500/10 text-amber-300 border-amber-500/30'
                  : 'bg-emerald-500/10 text-emerald-300 border-emerald-500/30'
              }`}
            >
              <span
                className={`w-1.5 h-1.5 rounded-full ${
                  isUsingFallback ? 'bg-amber-400' : 'bg-emerald-400 animate-pulse'
                }`}
              />
              {isUsingFallback ? 'Offline / Preview Mode' : 'Live API Connected'}
            </span>
          </div>
          <p className="text-xs text-slate-400 mt-1">
            GET /api/customers & GET /api/orders · Direktori pelanggan, total order & limit kredit
          </p>
        </div>

        <button
          id="btn-refresh-customers"
          onClick={() => loadCustomers(true)}
          disabled={loading}
          className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-lg border border-slate-700 bg-slate-800/80 hover:bg-slate-750 text-slate-200 text-xs font-medium transition-all shadow-sm disabled:opacity-60 disabled:cursor-not-allowed cursor-pointer"
        >
          <RefreshCw size={13} className={loading ? 'animate-spin text-blue-400' : 'text-slate-400'} />
          <span>{loading ? 'Refreshing...' : 'Refresh Data'}</span>
        </button>
      </div>

      {/* ── Error Banner ─────────────────────────────── */}
      {error && (
        <ErrorAlert
          title="Pemberitahuan Sinkronisasi API Customer"
          message={error}
          onRetry={() => loadCustomers(true)}
          onDismiss={() => setError(null)}
          className="mb-6"
        />
      )}

      {/* ── Quick Summary Cards ──────────────────────── */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
        <div className="stat-card">
          <div className="flex items-center justify-between mb-2">
            <span className="stat-label">Registered Customers</span>
            <div className="w-8 h-8 rounded-lg bg-blue-500/10 text-blue-400 flex items-center justify-center">
              <Users size={16} />
            </div>
          </div>
          <p className="stat-value text-blue-400">{formatNumber(summary.totalCustomers)}</p>
          <p className="text-xs text-slate-400 mt-1">Across {countryOptions.length} countries</p>
        </div>

        <div className="stat-card">
          <div className="flex items-center justify-between mb-2">
            <span className="stat-label">Most Active Customer</span>
            <div className="w-8 h-8 rounded-lg bg-emerald-500/10 text-emerald-400 flex items-center justify-center">
              <Crown size={16} />
            </div>
          </div>
          <p
            className="text-sm font-semibold text-emerald-400 truncate mt-1"
            title={summary.topOrderCustomer?.customerName}
          >
            {summary.topOrderCustomer?.customerName || '—'}
          </p>
          <p className="text-xs text-slate-400 mt-1">
            {formatNumber(summary.topOrderCustomer?.totalOrders ?? 0)} orders recorded
          </p>
        </div>

        <div className="stat-card">
          <div className="flex items-center justify-between mb-2">
            <span className="stat-label">Highest Credit Limit</span>
            <div className="w-8 h-8 rounded-lg bg-amber-500/10 text-amber-400 flex items-center justify-center">
              <CreditCard size={16} />
            </div>
          </div>
          <p className="stat-value text-amber-400">
            {formatCurrency(summary.highestCreditCustomer?.creditLimit ?? 0, true)}
          </p>
          <p
            className="text-xs text-slate-400 truncate mt-1"
            title={summary.highestCreditCustomer?.customerName}
          >
            {summary.highestCreditCustomer?.customerName || '—'}
          </p>
        </div>

        <div className="stat-card">
          <div className="flex items-center justify-between mb-2">
            <span className="stat-label">Total Orders</span>
            <div className="w-8 h-8 rounded-lg bg-purple-500/10 text-purple-400 flex items-center justify-center">
              <ShoppingBag size={16} />
            </div>
          </div>
          <p className="stat-value text-purple-400">{formatNumber(summary.totalOrdersSum)}</p>
          <p className="text-xs text-slate-400 mt-1">Matched across customers</p>
        </div>
      </div>

      {/* ── Customer Table Card with Filter & Sort ───── */}
      <Card
        title={
          <div className="flex items-center gap-2">
            <Users size={17} className="text-blue-400" />
            <span>Customer Database (GET /api/customers)</span>
          </div>
        }
        action={
          hasActiveFilters && (
            <button
              id="btn-reset-customer-filters"
              onClick={resetAllFilters}
              className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border border-slate-700 bg-slate-800/80 hover:bg-slate-750 text-slate-300 text-xs transition-colors cursor-pointer"
            >
              <RotateCcw size={12} />
              <span>Reset Filter</span>
            </button>
          )
        }
      >
        {/* Filter & Sort Toolbar */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5 mb-4">
          {/* Search Input */}
          <div className="relative lg:col-span-2">
            <Search
              size={14}
              className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none"
            />
            <input
              id="input-customer-search"
              type="text"
              placeholder="Cari nama, #ID, kota, negara, atau sales rep..."
              value={searchInput}
              onChange={(e) => {
                setSearchInput(e.target.value);
                setCurrentPage(1);
              }}
              className="w-full pl-9 pr-7 py-1.5 text-xs rounded-lg border border-slate-700 bg-slate-900/80 text-white placeholder-slate-400 focus:outline-none focus:border-blue-500 transition-colors"
            />
            {searchInput && (
              <button
                onClick={() => {
                  setSearchInput('');
                  setCurrentPage(1);
                }}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-200 text-xs cursor-pointer"
              >
                ✕
              </button>
            )}
          </div>

          {/* Country Filter */}
          <select
            id="select-country-filter"
            value={countryFilter}
            onChange={(e) => {
              setCountryFilter(e.target.value);
              setCurrentPage(1);
            }}
            className="px-2.5 py-1.5 text-xs rounded-lg border border-slate-700 bg-slate-900/80 text-slate-200 focus:outline-none focus:border-blue-500 cursor-pointer"
          >
            <option value="ALL">Semua Negara ({countryOptions.length})</option>
            {countryOptions.map((country) => (
              <option key={country} value={country}>
                {country}
              </option>
            ))}
          </select>

          {/* Credit Tier Filter */}
          <select
            id="select-credit-tier-filter"
            value={creditTierFilter}
            onChange={(e) => {
              setCreditTierFilter(e.target.value);
              setCurrentPage(1);
            }}
            className="px-2.5 py-1.5 text-xs rounded-lg border border-slate-700 bg-slate-900/80 text-slate-200 focus:outline-none focus:border-blue-500 cursor-pointer"
          >
            <option value="ALL">Semua Credit Tier</option>
            <option value="high">High (≥ $100K)</option>
            <option value="medium">Medium ($50K–$99.9K)</option>
            <option value="low">Low (&lt; $50K)</option>
            <option value="zero">Zero Limit ($0)</option>
          </select>

          {/* Sort Preset */}
          <select
            id="select-customer-sort"
            value={SORT_PRESETS.some((p) => p.value === currentSortPreset) ? currentSortPreset : 'custom'}
            onChange={(e) => handleSortPresetChange(e.target.value)}
            className="px-2.5 py-1.5 text-xs rounded-lg border border-slate-700 bg-slate-900/80 text-slate-200 focus:outline-none focus:border-blue-500 cursor-pointer"
          >
            {SORT_PRESETS.map((preset) => (
              <option key={preset.value} value={preset.value}>
                Urut: {preset.label}
              </option>
            ))}
            {!SORT_PRESETS.some((p) => p.value === currentSortPreset) && (
              <option value="custom">
                Urut: {sortBy} ({sortDir})
              </option>
            )}
          </select>
        </div>

        {/* Order Activity Quick Filter Pills */}
        <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
          <div className="flex flex-wrap items-center gap-1.5 text-xs">
            <span className="text-slate-400 mr-1">Filter Order:</span>
            {[
              { key: 'ALL', label: 'Semua' },
              { key: 'HAS_ORDERS', label: 'Ada Order (> 0)' },
              { key: 'NO_ORDERS', label: 'Belum Order (0)' },
            ].map((opt) => (
              <button
                key={opt.key}
                onClick={() => {
                  setOrderFilter(opt.key);
                  setCurrentPage(1);
                }}
                className={`px-2.5 py-1 rounded-md border text-[11px] font-medium transition-colors cursor-pointer ${
                  orderFilter === opt.key
                    ? 'bg-blue-600/20 text-blue-300 border-blue-500/40'
                    : 'bg-slate-900/60 text-slate-400 border-slate-700/70 hover:text-slate-200'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-2 text-xs text-slate-400">
            <span>Baris per halaman:</span>
            <select
              id="select-customer-page-size"
              value={pageSize}
              onChange={(e) => {
                setPageSize(Number(e.target.value));
                setCurrentPage(1);
              }}
              className="px-2 py-1 text-xs rounded-md border border-slate-700 bg-slate-900/80 text-slate-200 focus:outline-none focus:border-blue-500 cursor-pointer"
            >
              <option value={10}>10</option>
              <option value={20}>20</option>
              <option value={50}>50</option>
              <option value={100}>100</option>
              <option value={0}>Semua</option>
            </select>
          </div>
        </div>

        {loading ? (
          <SkeletonTable rows={8} cols={6} />
        ) : paginatedCustomers.length === 0 ? (
          <EmptyState
            title="Tidak Ada Customer Ditemukan"
            description="Coba ubah kata kunci pencarian atau reset filter yang aktif."
            actionLabel={hasActiveFilters ? 'Reset Filter' : 'Muat Ulang'}
            onAction={() => {
              if (hasActiveFilters) resetAllFilters();
              else loadCustomers(true);
            }}
          />
        ) : (
          <>
            <div className="overflow-x-auto">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>
                      <button
                        type="button"
                        onClick={() => handleSortHeader('customerName')}
                        className="inline-flex items-center uppercase tracking-wider hover:text-white transition-colors cursor-pointer"
                      >
                        Customer
                        <SortIcon field="customerName" sortBy={sortBy} sortDir={sortDir} />
                      </button>
                    </th>
                    <th>
                      <button
                        type="button"
                        onClick={() => handleSortHeader('country')}
                        className="inline-flex items-center uppercase tracking-wider hover:text-white transition-colors cursor-pointer"
                      >
                        Location
                        <SortIcon field="country" sortBy={sortBy} sortDir={sortDir} />
                      </button>
                    </th>
                    <th className="text-right">
                      <button
                        type="button"
                        onClick={() => handleSortHeader('totalOrders')}
                        className="inline-flex items-center justify-end uppercase tracking-wider hover:text-white transition-colors cursor-pointer"
                      >
                        Total Orders
                        <SortIcon field="totalOrders" sortBy={sortBy} sortDir={sortDir} />
                      </button>
                    </th>
                    <th className="text-right">
                      <button
                        type="button"
                        onClick={() => handleSortHeader('creditLimit')}
                        className="inline-flex items-center justify-end uppercase tracking-wider hover:text-white transition-colors cursor-pointer"
                      >
                        Credit Limit
                        <SortIcon field="creditLimit" sortBy={sortBy} sortDir={sortDir} />
                      </button>
                    </th>
                    <th className="text-center">Credit Tier</th>
                    <th>
                      <button
                        type="button"
                        onClick={() => handleSortHeader('salesRep')}
                        className="inline-flex items-center uppercase tracking-wider hover:text-white transition-colors cursor-pointer"
                      >
                        Sales Rep
                        <SortIcon field="salesRep" sortBy={sortBy} sortDir={sortDir} />
                      </button>
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {paginatedCustomers.map((c) => {
                    const credit = creditClass(c.creditLimit);
                    const hasOrders = (c.totalOrders ?? 0) > 0;

                    return (
                      <tr key={c.customerNumber} className="hover:bg-slate-800/40 transition-colors">
                        <td>
                          <div className="flex items-center gap-2.5">
                            <div
                              className="flex items-center justify-center w-7 h-7 rounded-full text-xs font-bold flex-shrink-0"
                              style={{ background: 'rgba(59,130,246,0.15)', color: 'var(--accent-blue)' }}
                            >
                              {getInitials(c.customerName)}
                            </div>
                            <div>
                              <p className="text-xs font-medium text-slate-100">{c.customerName}</p>
                              <p className="text-xs font-mono text-slate-400">#{c.customerNumber}</p>
                            </div>
                          </div>
                        </td>
                        <td>
                          <p className="text-xs text-slate-200">{c.city || '—'}</p>
                          <p className="text-xs text-slate-400">{c.country || '—'}</p>
                        </td>
                        <td className="text-center">
                          <span
                            className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full font-mono text-xs font-semibold border ${
                              c.totalOrders >= 10
                                ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30'
                                : hasOrders
                                ? 'bg-blue-500/10 text-blue-300 border-blue-500/25'
                                : 'bg-slate-800 text-slate-400 border-slate-700'
                            }`}
                          >
                            <ShoppingBag size={11} />
                            {formatNumber(c.totalOrders)}
                          </span>
                        </td>
                        <td className="text-left font-mono text-xs font-semibold text-slate-100">
                          {formatCurrency(c.creditLimit)}
                        </td>
                        <td className="text-center">
                          <span className={credit.cls}>{credit.label}</span>
                        </td>
                        <td className="text-xs text-slate-300">
                          {c.salesRep || <span className="text-slate-500 italic">Unassigned</span>}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* ── Pagination Controls ─────────────────────── */}
            <div className="flex flex-col sm:flex-row items-center justify-between gap-3 pt-4 mt-2 border-t border-slate-800/80 text-xs">
              <span className="text-slate-400">
                Menampilkan{' '}
                <span className="font-mono text-slate-200">
                  {(safePage - 1) * effectivePageSize + 1}–
                  {Math.min(safePage * effectivePageSize, totalFiltered)}
                </span>{' '}
                dari <span className="font-mono text-slate-200">{totalFiltered}</span> customer (Halaman{' '}
                <span className="font-mono text-slate-200">{safePage}</span> dari{' '}
                <span className="font-mono text-slate-200">{totalPages}</span>)
              </span>

              <div className="flex items-center gap-1.5">
                <button
                  id="btn-prev-customer-page"
                  onClick={() => setCurrentPage(Math.max(1, safePage - 1))}
                  disabled={safePage <= 1}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-700 bg-slate-800/80 hover:bg-slate-750 text-slate-300 disabled:opacity-40 disabled:cursor-not-allowed transition-colors cursor-pointer"
                >
                  <ChevronLeft size={13} />
                  <span>Prev</span>
                </button>

                <div className="flex items-center gap-1">
                  {Array.from({ length: Math.min(5, totalPages) }).map((_, idx) => {
                    let pageNum = idx + 1;
                    if (totalPages > 5 && safePage > 3) {
                      pageNum = Math.min(totalPages - 4 + idx, Math.max(1, safePage - 2 + idx));
                    }

                    return (
                      <button
                        key={pageNum}
                        onClick={() => setCurrentPage(pageNum)}
                        className={`w-7 h-7 rounded-lg text-xs font-mono font-medium transition-colors cursor-pointer ${
                          safePage === pageNum
                            ? 'bg-blue-600 text-white font-bold shadow-sm'
                            : 'bg-slate-800/60 hover:bg-slate-750 text-slate-400 hover:text-slate-200 border border-slate-700/60'
                        }`}
                      >
                        {pageNum}
                      </button>
                    );
                  })}
                </div>

                <button
                  id="btn-next-customer-page"
                  onClick={() => setCurrentPage(Math.min(totalPages, safePage + 1))}
                  disabled={safePage >= totalPages}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-700 bg-slate-800/80 hover:bg-slate-750 text-slate-300 disabled:opacity-40 disabled:cursor-not-allowed transition-colors cursor-pointer"
                >
                  <span>Next</span>
                  <ChevronRight size={13} />
                </button>
              </div>
            </div>
          </>
        )}
      </Card>
    </div>
  );
}
