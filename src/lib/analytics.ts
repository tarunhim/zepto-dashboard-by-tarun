import { BreakdownPoint, ChartPoint, DashboardData, DashboardSummary, TimeRange, TopItemPoint, ZeptoOrder } from "@/lib/types";

function round(value: number): number {
  return Number(value.toFixed(2));
}

function getMonthKey(date: Date): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}`;
}

function getDayKey(date: Date): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

function getWeekStart(date: Date): Date {
  const copy = new Date(date);
  const day = copy.getDay();
  const diff = day === 0 ? -6 : 1 - day;
  copy.setDate(copy.getDate() + diff);
  copy.setHours(0, 0, 0, 0);
  return copy;
}

function rangeCutoff(range: TimeRange): number | null {
  const now = new Date();
  if (range === "90d") {
    return now.setDate(now.getDate() - 90);
  }
  if (range === "180d") {
    return now.setDate(now.getDate() - 180);
  }
  if (range === "365d") {
    return now.setDate(now.getDate() - 365);
  }
  return null;
}

export function filterOrdersByRange(orders: ZeptoOrder[], range: TimeRange): ZeptoOrder[] {
  const cutoff = rangeCutoff(range);
  if (!cutoff) {
    return orders;
  }

  return orders.filter((order) => new Date(order.createdAt).getTime() >= cutoff);
}

export function buildSummary(orders: ZeptoOrder[]): DashboardSummary {
  const totalSpend = orders.reduce((sum, order) => sum + order.totalAmount, 0);
  const deliveredOrders = orders.filter((order) => order.status === "delivered").length;
  const cancelledOrders = orders.filter((order) => order.status === "cancelled").length;
  const returnedOrders = orders.filter((order) => order.status === "returned").length;
  const processingOrders = orders.filter((order) => order.status === "processing").length;
  const inTransitOrders = orders.filter((order) => order.status === "in_transit").length;
  const months = new Set(orders.map((order) => getMonthKey(new Date(order.createdAt))));
  const categories = new Set(orders.flatMap((order) => order.categories));
  const items = new Set(orders.flatMap((order) => order.items.map((item) => item.name)));
  const sortedOrders = [...orders].sort((left, right) => left.createdAt.localeCompare(right.createdAt));

  return {
    totalSpend: round(totalSpend),
    totalOrders: orders.length,
    averageOrderValue: orders.length === 0 ? 0 : round(totalSpend / orders.length),
    deliveredOrders,
    cancelledOrders,
    returnedOrders,
    processingOrders,
    inTransitOrders,
    activeMonths: months.size,
    uniqueCategories: categories.size,
    uniqueItems: items.size,
    firstOrderAt: sortedOrders[0]?.createdAt,
    lastOrderAt: sortedOrders.at(-1)?.createdAt,
  };
}

function buildTimeline(orders: ZeptoOrder[], granularity: "day" | "week" | "month" | "year"): ChartPoint[] {
  const map = new Map<string, ChartPoint>();

  for (const order of orders) {
    const date = new Date(order.createdAt);
    let key = "";
    let label = "";

    if (granularity === "day") {
      key = getDayKey(date);
      label = new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short" }).format(date);
    } else if (granularity === "week") {
      const weekStart = getWeekStart(date);
      key = getDayKey(weekStart);
      label = new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short" }).format(weekStart);
    } else if (granularity === "month") {
      key = getMonthKey(date);
      label = new Intl.DateTimeFormat("en-IN", { month: "short", year: "2-digit" }).format(date);
    } else {
      key = String(date.getFullYear());
      label = key;
    }

    const entry = map.get(key) ?? { key, label, spend: 0, orders: 0 };
    entry.spend += order.totalAmount;
    entry.orders += 1;
    map.set(key, entry);
  }

  return [...map.values()]
    .sort((left, right) => left.key.localeCompare(right.key))
    .map((item) => ({ ...item, spend: round(item.spend) }));
}

function buildWeekdayBreakdown(orders: ZeptoOrder[]): BreakdownPoint[] {
  const formatter = new Intl.DateTimeFormat("en-IN", { weekday: "short" });
  const labels = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
  const output = labels.map((label) => ({ label, value: 0, spend: 0 }));
  const labelMap = new Map(output.map((item) => [item.label, item]));

  for (const order of orders) {
    const label = formatter.format(new Date(order.createdAt));
    const slot = labelMap.get(label);
    if (!slot) continue;
    slot.value += 1;
    slot.spend += order.totalAmount;
  }

  return output.map((item) => ({ ...item, spend: round(item.spend) }));
}

function buildHourlyBreakdown(orders: ZeptoOrder[]): BreakdownPoint[] {
  const output = Array.from({ length: 24 }, (_, hour) => ({
    label: `${String(hour).padStart(2, "0")}:00`,
    value: 0,
    spend: 0,
  }));

  for (const order of orders) {
    const date = new Date(order.createdAt);
    const slot = output[date.getHours()];
    if (!slot) continue;
    slot.value += 1;
    slot.spend += order.totalAmount;
  }

  return output.map((item) => ({ ...item, spend: round(item.spend) }));
}

function buildStatusBreakdown(orders: ZeptoOrder[]): BreakdownPoint[] {
  const statusMap = new Map<string, BreakdownPoint>();

  for (const order of orders) {
    const label = order.status.replace("_", " ");
    const entry = statusMap.get(label) ?? { label, value: 0, spend: 0 };
    entry.value += 1;
    entry.spend += order.totalAmount;
    statusMap.set(label, entry);
  }

  return [...statusMap.values()].sort((left, right) => right.value - left.value).map((item) => ({
    ...item,
    spend: round(item.spend),
  }));
}

function buildCategoryBreakdown(orders: ZeptoOrder[]): BreakdownPoint[] {
  const categoryMap = new Map<string, BreakdownPoint>();

  for (const order of orders) {
    const fallbackShare = order.categories.length > 0 ? order.totalAmount / order.categories.length : order.totalAmount;
    if (order.categories.length === 0) {
      const uncategorized = categoryMap.get("Unlabeled") ?? { label: "Unlabeled", value: 0, spend: 0 };
      uncategorized.value += 1;
      uncategorized.spend += order.totalAmount;
      categoryMap.set("Unlabeled", uncategorized);
      continue;
    }

    for (const category of order.categories) {
      const entry = categoryMap.get(category) ?? { label: category, value: 0, spend: 0 };
      entry.value += 1;
      entry.spend += fallbackShare;
      categoryMap.set(category, entry);
    }
  }

  return [...categoryMap.values()]
    .map((item) => ({ ...item, spend: round(item.spend) }))
    .sort((left, right) => right.spend - left.spend)
    .slice(0, 8);
}

function buildTopLists(orders: ZeptoOrder[]) {
  const itemMap = new Map<string, TopItemPoint>();
  const categoryMap = new Map<string, TopItemPoint>();

  for (const order of orders) {
    for (const item of order.items) {
      const itemEntry = itemMap.get(item.name) ?? { label: item.name, amount: 0, count: 0 };
      itemEntry.amount += item.amount;
      itemEntry.count += Math.max(item.quantity, 1);
      itemMap.set(item.name, itemEntry);

      const category = item.category ?? "Unlabeled";
      const categoryEntry = categoryMap.get(category) ?? { label: category, amount: 0, count: 0 };
      categoryEntry.amount += item.amount;
      categoryEntry.count += Math.max(item.quantity, 1);
      categoryMap.set(category, categoryEntry);
    }
  }

  return {
    topItems: [...itemMap.values()]
      .sort((left, right) => right.amount - left.amount)
      .slice(0, 10)
      .map((item) => ({ ...item, amount: round(item.amount) })),
    topCategories: [...categoryMap.values()]
      .sort((left, right) => right.amount - left.amount)
      .slice(0, 8)
      .map((item) => ({ ...item, amount: round(item.amount) })),
  };
}

export function buildDashboardData(orders: ZeptoOrder[]): DashboardData {
  const { topItems, topCategories } = buildTopLists(orders);

  return {
    summary: buildSummary(orders),
    timelineDaily: buildTimeline(orders, "day"),
    timelineWeekly: buildTimeline(orders, "week"),
    timelineMonthly: buildTimeline(orders, "month"),
    timelineYearly: buildTimeline(orders, "year"),
    weekdayBreakdown: buildWeekdayBreakdown(orders),
    hourlyBreakdown: buildHourlyBreakdown(orders),
    statusBreakdown: buildStatusBreakdown(orders),
    categoryBreakdown: buildCategoryBreakdown(orders),
    topItems,
    topCategories,
  };
}
