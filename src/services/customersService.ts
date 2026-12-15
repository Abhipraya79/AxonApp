/**
 * AxonApp — Customers Service Layer
 * Bertanggung jawab menangani request daftar pelanggan & agregasi jumlah order.
 * Endpoint:
 * - GET /api/customers?page=1&limit=20&search=
 * - GET /api/orders?page=1&limit=500 (untuk menghitung total order per customer)
 */
import apiClient from './apiClient';

// ── Types & Interfaces ──────────────────────────────────────────────

export interface ApiResponse<T> {
  success: boolean;
  message?: string;
  data: T;
  stack?: string | null;
}

export interface Customer {
  customerNumber: number;
  customerName: string;
  contactFirstName?: string;
  contactLastName?: string;
  phone?: string;
  city: string;
  country: string;
  creditLimit: number;
  salesRep: string | null;
  totalOrders: number;
}

export interface CustomerPaginationMeta {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
}

export interface CustomersPaginatedResult {
  items: Customer[];
  pagination: CustomerPaginationMeta;
}

// ── Fallback Mock Data ──────────────────────────────────────────────
export const FALLBACK_CUSTOMERS_DATA: Customer[] = [
  { customerNumber: 141, customerName: 'Euro+ Shopping Channel', country: 'Spain', city: 'Madrid', creditLimit: 227600, salesRep: 'Gerard Hernandez', totalOrders: 26 },
  { customerNumber: 124, customerName: 'Mini Gifts Distributors Ltd.', country: 'USA', city: 'San Rafael', creditLimit: 210500, salesRep: 'Leslie Jennings', totalOrders: 17 },
  { customerNumber: 114, customerName: 'Australian Collectors, Co.', country: 'Australia', city: 'Melbourne', creditLimit: 117300, salesRep: 'Andy Fixter', totalOrders: 5 },
  { customerNumber: 145, customerName: 'Danish Wholesale Imports', country: 'Denmark', city: 'Kobenhavn', creditLimit: 83400, salesRep: 'Pamela Castillo', totalOrders: 5 },
  { customerNumber: 323, customerName: 'Down Under Souveniers, Inc', country: 'New Zealand', city: 'Auckland', creditLimit: 88000, salesRep: 'Peter Marsh', totalOrders: 5 },
  { customerNumber: 103, customerName: 'Atelier graphique', country: 'France', city: 'Nantes', creditLimit: 21000, salesRep: 'Gerard Hernandez', totalOrders: 3 },
  { customerNumber: 112, customerName: 'Signal Gift Stores', country: 'USA', city: 'Las Vegas', creditLimit: 71800, salesRep: 'Leslie Thompson', totalOrders: 3 },
  { customerNumber: 119, customerName: 'La Rochelle Gifts', country: 'France', city: 'Nantes', creditLimit: 118200, salesRep: 'Pamela Castillo', totalOrders: 4 },
  { customerNumber: 121, customerName: 'Baane Mini Imports', country: 'Norway', city: 'Stavern', creditLimit: 81700, salesRep: 'Barry Jones', totalOrders: 4 },
  { customerNumber: 128, customerName: 'Blauer See Auto, Co.', country: 'Germany', city: 'Frankfurt', creditLimit: 59700, salesRep: 'Barry Jones', totalOrders: 4 },
  { customerNumber: 129, customerName: 'Mini Wheels Co.', country: 'USA', city: 'San Francisco', creditLimit: 64600, salesRep: 'Leslie Jennings', totalOrders: 3 },
  { customerNumber: 237, customerName: 'ANG Resellers', country: 'Spain', city: 'Madrid', creditLimit: 0, salesRep: null, totalOrders: 0 },
];

// ── Normalizers ─────────────────────────────────────────────────────

function normalizeCustomer(raw: Record<string, any>): Customer {
  const repName =
    typeof raw.salesRep === 'string'
      ? raw.salesRep
      : raw.salesRep?.name ?? raw.rep ?? null;

  return {
    customerNumber: Number(raw.customerNumber ?? raw.customernumber ?? raw.id ?? 0),
    customerName: raw.customerName ?? raw.customername ?? raw.name ?? '',
    contactFirstName: raw.contactFirstName ?? raw.contactfirstname,
    contactLastName: raw.contactLastName ?? raw.contactlastname,
    phone: raw.phone,
    city: raw.city ?? '',
    country: raw.country ?? '',
    creditLimit: Number(raw.creditLimit ?? raw.creditlimit ?? 0),
    salesRep: repName,
    totalOrders: Number(raw.totalOrders ?? raw.totalorders ?? raw.orderCount ?? 0),
  };
}

// ── Service Definition ──────────────────────────────────────────────

export const customersService = {
  /**
   * Mengambil satu halaman daftar customer dari GET /api/customers
   */
  async getCustomers(params?: {
    page?: number;
    limit?: number;
    search?: string;
  }): Promise<ApiResponse<CustomersPaginatedResult>> {
    const page = params?.page ?? 1;
    const limit = params?.limit ?? 20;
    const search = params?.search ?? '';

    const res = (await apiClient.get('/customers', {
      params: search ? { page, limit, search } : { page, limit },
    })) as unknown as ApiResponse<any>;

    const rawData = res?.data;
    const rawItems = Array.isArray(rawData)
      ? rawData
      : rawData?.items ?? rawData?.customers ?? [];
    const items = rawItems.map(normalizeCustomer);
    const pagination: CustomerPaginationMeta = rawData?.pagination ?? {
      page,
      limit,
      total: items.length,
      totalPages: Math.max(1, Math.ceil(items.length / limit)),
    };

    return {
      ...res,
      data: { items, pagination },
    };
  },

  /**
   * Mengambil seluruh order dari GET /api/orders untuk menghitung jumlah order per customer.
   */
  async getOrderCountsByCustomer(): Promise<Record<string, number>> {
    const firstPage = (await apiClient.get('/orders', {
      params: { page: 1, limit: 500 },
    })) as unknown as ApiResponse<any>;

    const rawFirst = firstPage?.data;
    const firstOrders: any[] = Array.isArray(rawFirst)
      ? rawFirst
      : rawFirst?.orders ?? rawFirst?.items ?? [];

    const totalPages = Number(rawFirst?.pagination?.totalPages ?? 1);
    const allOrders = [...firstOrders];

    if (totalPages > 1) {
      const remainingRequests = Array.from({ length: totalPages - 1 }, (_, idx) =>
        apiClient.get('/orders', {
          params: { page: idx + 2, limit: 500 },
        }) as unknown as Promise<ApiResponse<any>>
      );
      const remainingResponses = await Promise.all(remainingRequests);
      for (const res of remainingResponses) {
        const list = Array.isArray(res?.data)
          ? res.data
          : res?.data?.orders ?? res?.data?.items ?? [];
        allOrders.push(...list);
      }
    }

    const counts: Record<string, number> = {};
    for (const order of allOrders) {
      const key = (order.customerName ?? order.customername ?? '').trim().toLowerCase();
      if (!key) continue;
      counts[key] = (counts[key] ?? 0) + 1;
    }
    return counts;
  },

  /**
   * Mengambil semua halaman customer dari GET /api/customers dan menggabungkannya
   * dengan total order per customer agar sorting & filtering global akurat.
   */
  async getAllCustomersWithOrders(): Promise<ApiResponse<Customer[]>> {
    const [customersResult, ordersResult] = await Promise.allSettled([
      customersService.getCustomers({ page: 1, limit: 200 }),
      customersService.getOrderCountsByCustomer(),
    ]);

    if (customersResult.status === 'rejected') {
      throw customersResult.reason;
    }

    const firstCustomersRes = customersResult.value;
    const orderCounts = ordersResult.status === 'fulfilled' ? ordersResult.value : {};

    const allCustomers = [...firstCustomersRes.data.items];
    const totalPages = firstCustomersRes.data.pagination.totalPages ?? 1;

    if (totalPages > 1) {
      const remainingRequests = Array.from({ length: totalPages - 1 }, (_, idx) =>
        customersService.getCustomers({ page: idx + 2, limit: 200 })
      );
      const remainingResponses = await Promise.all(remainingRequests);
      for (const res of remainingResponses) {
        allCustomers.push(...res.data.items);
      }
    }

    const enriched = allCustomers.map((customer) => {
      const key = customer.customerName.trim().toLowerCase();
      const count = orderCounts[key] ?? customer.totalOrders ?? 0;
      return {
        ...customer,
        totalOrders: count,
      };
    });

    return {
      success: firstCustomersRes.success,
      message: firstCustomersRes.message,
      data: enriched,
    };
  },
};

export default customersService;
