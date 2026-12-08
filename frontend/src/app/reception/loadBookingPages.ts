import type { useAuthenticatedRequest } from "../../api/useAuthenticatedRequest";

interface BookingPage<T> {
  items: T[];
  total: number;
}

export async function loadBookingPages<T>(
  request: ReturnType<typeof useAuthenticatedRequest>,
  statuses: string,
  isCancelled: () => boolean = () => false,
): Promise<T[]> {
  const items: T[] = [];
  for (let page = 1; !isCancelled(); page += 1) {
    const response = await request<BookingPage<T>>(
      `/booking?status=${statuses}&page=${page}&pageSize=100`,
    );
    items.push(...response.items);
    if (!response.items.length || items.length >= (response.total ?? items.length)) break;
  }
  return items;
}

