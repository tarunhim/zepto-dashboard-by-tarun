export type OrderStatus = "delivered" | "cancelled" | "returned" | "processing" | "in_transit";

export interface ZeptoAuthContext {
  endpointUrl: string;
  cookieHeader: string;
  sessionId?: string;
  deviceId?: string;
  requestSignature?: string;
  requestId?: string;
  storeId?: string;
  storeIds?: string;
  storeEtas?: string;
  xCsrfSecret?: string;
  xXsrfToken?: string;
  xTimezone?: string;
  marketplaceType?: string;
  appVersion?: string;
  compatibleComponents?: string;
}

export interface ZeptoLineItem {
  id?: string;
  name: string;
  category?: string;
  brand?: string;
  quantity: number;
  amount: number;
  packSize?: string;
}

export interface ZeptoOrder {
  id: string;
  createdAt: string;
  updatedAt?: string;
  status: OrderStatus;
  totalAmount: number;
  subtotal?: number;
  deliveryFee?: number;
  discountAmount?: number;
  paymentMethod?: string;
  paymentStatus?: string;
  storeName?: string;
  city?: string;
  items: ZeptoLineItem[];
  categories: string[];
}

export interface ProbeAttempt {
  url: string;
  method: "GET" | "POST";
  status?: number;
  ok: boolean;
  note: string;
}

export interface DashboardSummary {
  totalSpend: number;
  totalOrders: number;
  averageOrderValue: number;
  deliveredOrders: number;
  cancelledOrders: number;
  returnedOrders: number;
  processingOrders: number;
  inTransitOrders: number;
  activeMonths: number;
  uniqueCategories: number;
  uniqueItems: number;
  firstOrderAt?: string;
  lastOrderAt?: string;
}

export interface ChartPoint {
  key: string;
  label: string;
  spend: number;
  orders: number;
}

export interface BreakdownPoint {
  label: string;
  value: number;
  spend: number;
}

export interface TopItemPoint {
  label: string;
  amount: number;
  count: number;
}

export type TimeRange = "90d" | "180d" | "365d" | "all";

export interface DashboardData {
  summary: DashboardSummary;
  timelineDaily: ChartPoint[];
  timelineWeekly: ChartPoint[];
  timelineMonthly: ChartPoint[];
  timelineYearly: ChartPoint[];
  weekdayBreakdown: BreakdownPoint[];
  hourlyBreakdown: BreakdownPoint[];
  statusBreakdown: BreakdownPoint[];
  categoryBreakdown: BreakdownPoint[];
  topItems: TopItemPoint[];
  topCategories: TopItemPoint[];
}
