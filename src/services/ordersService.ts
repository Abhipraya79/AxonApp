import apiClient from './apiClient';

export interface ApiResponse<T> {
  success: boolean;
  message?: string;
  data: T;
}

export interface Order {
  orderNumber: number;
  customerName: string;
  orderDate: string | null;
  requiredDate: string | null;
  shippedDate: string | null;
  status: string;
  totalItems: number;
  totalAmount: number;
}

export interface OrdersPagination {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
}

function normalizeOrder(raw: Record<string, any>): Order {
  return {
    orderNumber: Number(raw.orderNumber ?? raw.ordernumber ?? 0),
    customerName: raw.customerName ?? raw.customername ?? '—',
    orderDate: raw.orderDate ?? raw.orderdate ?? null,
    requiredDate: raw.requiredDate ?? raw.requireddate ?? null,
    shippedDate: raw.shippedDate ?? raw.shippeddate ?? null,
    status: raw.status ?? 'Unknown',
    totalItems: Number(raw.totalItems ?? raw.totalitems ?? 0),
    totalAmount: Number(raw.totalAmount ?? raw.totalamount ?? raw.total ?? 0),
  };
}

/** Mengambil seluruh order untuk satu status agar sorting dan pagination UI akurat. */
export const ordersService = {
  async getAllOrders(status?: string): Promise<ApiResponse<Order[]>> {
    const params: Record<string, string | number> = { page: 1, limit: 500 };
    if (status && status !== 'ALL') params.status = status;

    const firstResponse = (await apiClient.get('/orders', { params })) as unknown as ApiResponse<any>;
    const firstData = firstResponse?.data;
    const firstOrders = Array.isArray(firstData)
      ? firstData
      : firstData?.orders ?? firstData?.items ?? [];
    const pagination: OrdersPagination = firstData?.pagination ?? {
      page: 1,
      limit: firstOrders.length,
      total: firstOrders.length,
      totalPages: 1,
    };

    const allOrders = [...firstOrders];
    if (pagination.totalPages > 1) {
      const remaining = await Promise.all(
        Array.from({ length: pagination.totalPages - 1 }, (_, index) =>
          apiClient.get('/orders', { params: { ...params, page: index + 2 } }) as Promise<ApiResponse<any>>
        )
      );
      remaining.forEach((response) => {
        const data = response?.data;
        allOrders.push(...(Array.isArray(data) ? data : data?.orders ?? data?.items ?? []));
      });
    }

    return {
      ...firstResponse,
      data: allOrders.map(normalizeOrder),
    };
  },
};

export default ordersService;
