import { ZeptoAuthContext } from "@/lib/types";

const DEFAULT_ORDER_API_URL = process.env.ZEPTO_ORDER_API_URL ?? "https://bff-gateway.zepto.com/api/v2/order/";

const COOKIE_WHITELIST = new Set(["accessToken", "refreshToken", "isAuth", "user_id", "marketplace"]);

function trimQuotes(value: string): string {
  return value.replace(/^['"]|['"]$/g, "").trim();
}

export function compactCookieHeader(rawCookie: string): string {
  const entries = rawCookie
    .replace(/^cookie:\s*/i, "")
    .split(";")
    .map((entry) => entry.trim())
    .filter(Boolean)
    .map((entry) => {
      const [rawKey, ...rawValueParts] = entry.split("=");
      return {
        key: rawKey?.trim(),
        value: rawValueParts.join("=").trim(),
      };
    })
    .filter((entry) => entry.key && entry.value);

  const filtered = entries.filter((entry) => COOKIE_WHITELIST.has(entry.key as string));
  const source = filtered.length > 0 ? filtered : entries;

  return source.map((entry) => `${entry.key}=${entry.value}`).join("; ");
}

export function parseCurlCommand(rawCurl: string): ZeptoAuthContext {
  const normalized = rawCurl.replace(/\\\s*\n/g, " ").replace(/\s+/g, " ").trim();
  const urlMatch = normalized.match(/curl\s+(['"])(https?:\/\/[^'"]+)\1/i);
  const cookieMatch = normalized.match(/(?:-b|--cookie)\s+(['"])(.*?)\1/i);

  if (!urlMatch?.[2] || !cookieMatch?.[2]) {
    throw new Error("Could not parse the copied cURL. Paste the full Zepto order request copied from DevTools.");
  }

  const headerRegex = /(?:-H|--header)\s+(['"])(.*?)\1/gi;
  const headerMap = new Map<string, string>();
  for (const match of normalized.matchAll(headerRegex)) {
    const header = match[2];
    const separatorIndex = header.indexOf(":");
    if (separatorIndex === -1) continue;
    const key = header.slice(0, separatorIndex).trim().toLowerCase();
    const value = header.slice(separatorIndex + 1).trim();
    headerMap.set(key, value);
  }

  const sessionId = headerMap.get("session_id") ?? headerMap.get("sessionid");
  const deviceId = headerMap.get("device_id") ?? headerMap.get("deviceid");
  const storeId = headerMap.get("store_id") ?? headerMap.get("storeid");

  return {
    endpointUrl: trimQuotes(urlMatch[2]).split("?")[0] || DEFAULT_ORDER_API_URL,
    cookieHeader: compactCookieHeader(trimQuotes(cookieMatch[2])),
    sessionId,
    deviceId,
    storeId,
    marketplaceType: headerMap.get("marketplace_type"),
    appVersion: headerMap.get("app_version") ?? headerMap.get("appversion"),
  };
}

export function buildContextFromCookie(rawCookie: string): ZeptoAuthContext {
  return {
    endpointUrl: DEFAULT_ORDER_API_URL,
    cookieHeader: compactCookieHeader(rawCookie),
  };
}

export function buildContextFromMinimalFields(input: {
  accessToken: string;
  refreshToken?: string;
  userId?: string;
}): ZeptoAuthContext {
  const parts = [`accessToken=${input.accessToken}`, "isAuth=true"];
  if (input.refreshToken?.trim()) {
    parts.push(`refreshToken=${input.refreshToken.trim()}`);
  }
  if (input.userId?.trim()) {
    parts.push(`user_id=${input.userId.trim()}`);
  }

  return {
    endpointUrl: DEFAULT_ORDER_API_URL,
    cookieHeader: parts.join("; "),
  };
}
