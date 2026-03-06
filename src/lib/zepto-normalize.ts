import { OrderStatus, ZeptoLineItem, ZeptoOrder } from "@/lib/types";

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}

function asArray(value: unknown): unknown[] {
  return Array.isArray(value) ? value : [];
}

function cleanString(value: unknown): string | undefined {
  if (typeof value === "string") {
    const trimmed = value.trim();
    return trimmed.length > 0 ? trimmed : undefined;
  }

  if (typeof value === "number" && Number.isFinite(value)) {
    return String(value);
  }

  return undefined;
}

function normalizeAmount(value: unknown): number {
  if (typeof value === "number" && Number.isFinite(value)) {
    return value;
  }

  if (typeof value === "string") {
    const cleaned = value.replace(/[^\d.-]/g, "");
    const numeric = Number(cleaned);
    return Number.isFinite(numeric) ? numeric : 0;
  }

  return 0;
}

function paiseToRupees(value: number | undefined): number | undefined {
  if (typeof value !== "number") return undefined;
  return Number((value / 100).toFixed(2));
}

function pickString(record: Record<string, unknown>, keys: string[]): string | undefined {
  for (const key of keys) {
    const direct = cleanString(record[key]);
    if (direct) {
      return direct;
    }
  }

  for (const value of Object.values(record)) {
    if (!isRecord(value)) continue;
    const nested = pickString(value, keys);
    if (nested) return nested;
  }

  return undefined;
}

function pickNumber(record: Record<string, unknown>, keys: string[]): number | undefined {
  for (const key of keys) {
    if (key in record) {
      const raw = record[key];
      if (typeof raw === "number" && Number.isFinite(raw)) return raw;
      if (typeof raw === "string" && raw.trim()) {
        const numeric = normalizeAmount(raw);
        if (Number.isFinite(numeric)) return numeric;
      }
    }
  }

  for (const value of Object.values(record)) {
    if (!isRecord(value)) continue;
    const nested = pickNumber(value, keys);
    if (typeof nested === "number") return nested;
  }

  return undefined;
}

function normalizeStatus(rawStatus: string | undefined): OrderStatus {
  const value = rawStatus?.toLowerCase() ?? "processing";
  if (value.includes("cancel")) return "cancelled";
  if (value.includes("return") || value.includes("refund")) return "returned";
  if (value.includes("deliver") || value.includes("complete")) return "delivered";
  if (value.includes("transit") || value.includes("ship") || value.includes("dispatch") || value.includes("out for")) {
    return "in_transit";
  }
  return "processing";
}

function normalizeDate(rawDate: string | undefined): string {
  if (!rawDate) return new Date().toISOString();
  const parsed = new Date(rawDate);
  if (Number.isNaN(parsed.getTime())) {
    const fallback = new Date(Number(rawDate));
    return Number.isNaN(fallback.getTime()) ? new Date().toISOString() : fallback.toISOString();
  }
  return parsed.toISOString();
}

function normalizeLineItem(item: unknown, fallbackIndex: number): ZeptoLineItem | null {
  if (!isRecord(item)) return null;

  const name =
    pickString(item, ["name", "title", "product_name", "productName", "item_name", "itemName"]) ??
    `Item ${fallbackIndex + 1}`;
  const quantity = normalizeAmount(item.quantity ?? item.qty ?? item.count ?? 1) || 1;
  const paiseAmount = pickNumber(item, ["amount", "price", "net_amount", "line_total", "lineTotal", "total_amount"]);

  return {
    id: pickString(item, ["id", "item_id", "product_id", "productId", "productVariantId"]),
    name,
    category: pickString(item, ["category", "subcategory", "sub_category", "department", "marketplaceType"]),
    brand: pickString(item, ["brand", "brand_name", "brandName"]),
    quantity,
    amount: paiseToRupees(paiseAmount) ?? 0,
    packSize: pickString(item, ["pack_size", "packSize", "variant_name", "size"]),
  };
}

function extractLineItems(record: Record<string, unknown>): ZeptoLineItem[] {
  const arrays = [
    record.items,
    record.order_items,
    record.orderItems,
    record.products,
    record.line_items,
    record.lineItems,
    record.shipment_items,
    record.shipmentItems,
    record.cart_items,
    record.cartItems,
    record.productsNamesAndCounts,
  ];

  for (const candidate of arrays) {
    const list = asArray(candidate)
      .map((item, index) => normalizeLineItem(item, index))
      .filter((item): item is ZeptoLineItem => item !== null);
    if (list.length > 0) return list;
  }

  for (const value of Object.values(record)) {
    if (!isRecord(value)) continue;
    const nested = extractLineItems(value);
    if (nested.length > 0) return nested;
  }

  return [];
}

function scoreArray(path: string, items: unknown[]): number {
  if (items.length === 0) return -1;
  const first = items[0];
  if (!isRecord(first)) return -1;

  let score = 0;
  const loweredPath = path.toLowerCase();
  if (loweredPath.includes("order")) score += 5;
  if (loweredPath.includes("history")) score += 3;
  if (loweredPath.includes("shipment")) score += 2;
  if (loweredPath.includes("data")) score += 1;

  const keys = Object.keys(first).join(" ").toLowerCase();
  if (keys.includes("order") || keys.includes("code")) score += 6;
  if (keys.includes("status")) score += 3;
  if (keys.includes("amount") || keys.includes("total")) score += 3;
  if (keys.includes("items") || keys.includes("products")) score += 2;
  if (keys.includes("created") || keys.includes("placed")) score += 2;

  return score + Math.min(items.length, 10);
}

function collectCandidateArrays(value: unknown, path = "root", depth = 0): Array<{ path: string; items: unknown[] }> {
  if (depth > 7) return [];
  if (Array.isArray(value)) return [{ path, items: value }];
  if (!isRecord(value)) return [];

  const output: Array<{ path: string; items: unknown[] }> = [];
  for (const [key, nestedValue] of Object.entries(value)) {
    output.push(...collectCandidateArrays(nestedValue, `${path}.${key}`, depth + 1));
  }
  return output;
}

function distributeItemAmounts(items: ZeptoLineItem[], totalAmount: number): ZeptoLineItem[] {
  const hasKnownPrices = items.some((item) => item.amount > 0);
  if (hasKnownPrices || totalAmount <= 0) {
    return items;
  }

  const totalUnits = items.reduce((sum, item) => sum + Math.max(item.quantity, 1), 0);
  if (totalUnits <= 0) {
    return items;
  }

  return items.map((item) => ({
    ...item,
    amount: Number(((totalAmount / totalUnits) * Math.max(item.quantity, 1)).toFixed(2)),
  }));
}

function normalizeOrder(record: Record<string, unknown>, fallbackIndex: number): ZeptoOrder {
  const id =
    pickString(record, ["code", "order_code", "order_id", "orderId", "shipment_id", "shipmentId", "order_number", "orderNumber", "id"]) ??
    `ZE-${fallbackIndex + 1}`;
  const createdAt = normalizeDate(
    pickString(record, ["placedTime", "placed_time", "placed_at", "placedAt", "created_at", "createdAt", "order_date", "orderDate"]),
  );
  const paiseTotal = pickNumber(record, ["grandTotalAmount", "grand_total_amount", "grand_total", "grandTotal"]);
  const totalAmount =
    paiseToRupees(paiseTotal) ??
    pickNumber(record, ["total_amount", "totalAmount", "order_total", "orderTotal", "payable_amount", "payableAmount", "net_amount", "netAmount", "amount", "value"]) ??
    0;
  const distributedItems = distributeItemAmounts(extractLineItems(record), totalAmount);
  const rawCategories = distributedItems
    .map((item) => item.category?.trim())
    .filter((value): value is string => Boolean(value));
  const marketplaceType = pickString(record, ["marketplaceType", "marketplace_type"]);
  const categories = Array.from(new Set(rawCategories.length > 0 ? rawCategories : marketplaceType ? [marketplaceType] : ["Unlabeled"]));

  return {
    id,
    createdAt,
    updatedAt: pickString(record, ["updated_at", "updatedAt", "arrivedTime", "arrived_time"]),
    status: normalizeStatus(pickString(record, ["status", "formattedStatus", "formatted_status", "order_status", "orderStatus", "shipment_status"])),
    totalAmount,
    subtotal: paiseToRupees(pickNumber(record, ["subtotal", "sub_total", "items_total", "item_total"])),
    deliveryFee: paiseToRupees(pickNumber(record, ["delivery_fee", "deliveryFee", "shipping_fee", "shippingFee"])),
    discountAmount: paiseToRupees(pickNumber(record, ["discount", "discount_amount", "discountAmount", "savings", "totalRefundAmount"])),
    paymentMethod: pickString(record, ["payment_method", "paymentMethod", "payment_mode", "paymentMode"]),
    paymentStatus: pickString(record, ["paymentStatus", "payment_status"]),
    storeName: pickString(record, ["store_name", "storeName", "merchant_name", "merchantName", "storeId"]),
    city: pickString(record, ["city", "location"]),
    items: distributedItems,
    categories,
  };
}

export function normalizeZeptoPayload(payload: unknown): ZeptoOrder[] {
  if (Array.isArray(payload)) {
    return payload
      .map((entry, index) => (isRecord(entry) ? normalizeOrder(entry, index) : null))
      .filter((item): item is ZeptoOrder => item !== null);
  }

  if (!isRecord(payload)) {
    return [];
  }

  const directOrders = asArray(payload.orders)
    .map((entry, index) => (isRecord(entry) ? normalizeOrder(entry, index) : null))
    .filter((item): item is ZeptoOrder => item !== null);
  if (directOrders.length > 0) {
    return directOrders;
  }

  const arrays = collectCandidateArrays(payload)
    .map((candidate) => ({ ...candidate, score: scoreArray(candidate.path, candidate.items) }))
    .sort((left, right) => right.score - left.score);

  for (const candidate of arrays) {
    if (candidate.score < 5) continue;

    const normalized = candidate.items
      .map((entry, index) => (isRecord(entry) ? normalizeOrder(entry, index) : null))
      .filter((item): item is ZeptoOrder => item !== null)
      .filter((order) => order.totalAmount > 0 || order.items.length > 0);

    if (normalized.length > 0) return normalized;
  }

  return [];
}

export function parseImportedOrders(rawText: string): ZeptoOrder[] {
  const payload = JSON.parse(rawText) as unknown;
  return normalizeZeptoPayload(payload);
}
