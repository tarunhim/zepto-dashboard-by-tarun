import "server-only";

import { normalizeZeptoPayload } from "@/lib/zepto-normalize";
import { ProbeAttempt, ZeptoAuthContext, ZeptoOrder } from "@/lib/types";

const DEFAULT_ENDPOINT_URL = process.env.ZEPTO_ORDER_API_URL ?? "https://bff-gateway.zepto.com/api/v2/order/";
const DEFAULT_APP_VERSION = process.env.ZEPTO_APP_VERSION ?? "14.25.0";
const DEFAULT_COMPATIBLE_COMPONENTS =
  process.env.ZEPTO_COMPATIBLE_COMPONENTS ??
  ",NEW_FEE_STRUCTURE,NEW_BILL_INFO,RE_PROMISE_ETA_ORDER_SCREEN_ENABLED,SUPERSTORE_V1,MANUALLY_APPLIED_DELIVERY_FEE_RECEIVABLE,MARKETPLACE_REPLACEMENT,ZEPTO_PASS,ZEPTO_PASS:5,ZEPTO_PASS_RENEWAL,CART_REDESIGN_ENABLED,SHIPMENT_WIDGETIZATION_ENABLED,TABBED_CAROUSEL_V2,24X7_ENABLED_V1,PROMO_CASH:0,HOMEPAGE_V2,SUPER_SAVER:1,NO_PLATFORM_CHECK_ENABLED_V2,HP_V4_FEED,GIFT_CARD,SCLP_ADD_MONEY,GIFTING_ENABLED,OFSE,WIDGET_BASED_ETA,PC_REVAMP_1,NEW_ETA_BANNER,NO_COST_EMI_V1,ITEMISATION_ENABLED,SWAP_AND_SAVE_ON_CART,WIDGET_RESTRUCTURE,PRICING_CAMPAIGN_ID,BACHAT_FOR_ALL,TABBED_CAROUSEL_V3,CART_LMS:2,SAMPLING_UPSELL_CAMPAIGN,DISCOUNTED_ADDONS_ENABLED,UPSELL_COUPON_SS:0,SIZE_EXCHANGE_ENABLED,ENABLE_FLOATING_CART_BUTTON,SAMPLING_V3,HYBRID_CAMPAIGN,";

export class ZeptoProbeError extends Error {
  attempts: ProbeAttempt[];

  constructor(message: string, attempts: ProbeAttempt[]) {
    super(message);
    this.name = "ZeptoProbeError";
    this.attempts = attempts;
  }
}

function buildPageUrl(endpointUrl: string, pageNumber: number): string {
  const url = new URL(endpointUrl || DEFAULT_ENDPOINT_URL);
  url.searchParams.set("page_number", String(pageNumber));
  return url.toString();
}

function buildHeaders(context: ZeptoAuthContext): HeadersInit {
  return {
    accept: "application/json, text/plain, */*",
    "content-type": "application/json",
    "accept-language": "en-US,en;q=0.9,hi;q=0.8",
    cookie: context.cookieHeader,
    app_sub_platform: "WEB",
    app_version: context.appVersion ?? DEFAULT_APP_VERSION,
    appversion: context.appVersion ?? DEFAULT_APP_VERSION,
    auth_from_cookie: "true",
    auth_revamp_flow: "v2",
    compatible_components: context.compatibleComponents ?? DEFAULT_COMPATIBLE_COMPONENTS,
    marketplace_type: context.marketplaceType ?? "SUPER_SAVER",
    origin: "https://www.zepto.com",
    platform: "WEB",
    referer: "https://www.zepto.com/",
    tenant: "ZEPTO",
    source: "DIRECT",
    "user-agent":
      process.env.ZEPTO_USER_AGENT ??
      "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/145.0.0.0 Safari/537.36",
    ...(context.deviceId ? { device_id: context.deviceId, deviceid: context.deviceId } : {}),
    ...(context.requestSignature ? { "request-signature": context.requestSignature } : {}),
    ...(context.requestId ? { request_id: context.requestId, requestid: context.requestId } : {}),
    ...(context.sessionId ? { session_id: context.sessionId, sessionid: context.sessionId } : {}),
    ...(context.storeEtas ? { store_etas: context.storeEtas } : {}),
    ...(context.storeId ? { store_id: context.storeId, storeid: context.storeId } : {}),
    ...(context.storeIds ? { store_ids: context.storeIds } : {}),
    ...(context.xCsrfSecret ? { "x-csrf-secret": context.xCsrfSecret } : {}),
    ...(context.xXsrfToken ? { "x-xsrf-token": context.xXsrfToken } : {}),
    ...(context.xTimezone ? { "x-timezone": context.xTimezone } : {}),
  };
}

export async function fetchZeptoOrders(authContext: ZeptoAuthContext): Promise<{ orders: ZeptoOrder[]; attempts: ProbeAttempt[] }> {
  const attempts: ProbeAttempt[] = [];
  const allOrders: ZeptoOrder[] = [];
  const seenIds = new Set<string>();
  const maxPages = Number(process.env.ZEPTO_ORDER_MAX_PAGES ?? 500);
  const endpointUrl = authContext.endpointUrl || DEFAULT_ENDPOINT_URL;

  for (let pageNumber = 1; pageNumber <= maxPages; pageNumber += 1) {
    const url = buildPageUrl(endpointUrl, pageNumber);

    try {
      const response = await fetch(url, {
        method: "GET",
        headers: buildHeaders(authContext),
        cache: "no-store",
      });

      const text = await response.text();
      if (!response.ok) {
        attempts.push({
          url,
          method: "GET",
          status: response.status,
          ok: false,
          note: text.slice(0, 180) || `HTTP ${response.status}`,
        });
        throw new ZeptoProbeError("Zepto gateway rejected the session. Paste a fresh copied order cURL from DevTools.", attempts);
      }

      const payload = JSON.parse(text) as { endOfList?: boolean; orders?: unknown[] };
      const normalized = normalizeZeptoPayload(payload);
      attempts.push({
        url,
        method: "GET",
        status: response.status,
        ok: true,
        note: `Parsed ${normalized.length} orders from page ${pageNumber}`,
      });

      let added = 0;
      for (const order of normalized) {
        if (seenIds.has(order.id)) {
          continue;
        }
        seenIds.add(order.id);
        allOrders.push(order);
        added += 1;
      }

      if (payload.endOfList || normalized.length === 0 || added === 0) {
        break;
      }
    } catch (error) {
      if (error instanceof ZeptoProbeError) {
        throw error;
      }

      const message = error instanceof Error ? error.message : "Unknown request error";
      attempts.push({
        url,
        method: "GET",
        ok: false,
        note: message,
      });
      throw new ZeptoProbeError("Unable to fetch Zepto orders from the gateway endpoint.", attempts);
    }
  }

  if (allOrders.length === 0) {
    throw new ZeptoProbeError("The gateway responded but no orders were parsed. Paste a fresh order cURL or import raw JSON.", attempts);
  }

  return { orders: allOrders, attempts };
}
