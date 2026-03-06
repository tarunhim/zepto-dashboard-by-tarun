const orderCurl = process.env.ZEPTO_ORDER_CURL?.trim();
const accessToken = process.env.ZEPTO_ACCESS_TOKEN?.trim();
const endpointUrl = process.env.ZEPTO_ORDER_API_URL?.trim() || "https://bff-gateway.zepto.com/api/v2/order/";

function parseCurlCommand(rawCurl) {
  const normalized = rawCurl.replace(/\\\s*\n/g, " ").replace(/\s+/g, " ").trim();
  const urlMatch = normalized.match(/curl\s+(['"])(https?:\/\/[^'"]+)\1/i);
  const cookieMatch = normalized.match(/(?:-b|--cookie)\s+(['"])(.*?)\1/i);
  const headerRegex = /(?:-H|--header)\s+(['"])(.*?)\1/gi;
  const headerMap = new Map();

  for (const match of normalized.matchAll(headerRegex)) {
    const header = match[2];
    const separatorIndex = header.indexOf(":");
    if (separatorIndex === -1) continue;
    headerMap.set(header.slice(0, separatorIndex).trim().toLowerCase(), header.slice(separatorIndex + 1).trim());
  }

  return {
    endpointUrl: urlMatch?.[2]?.split("?")[0] || endpointUrl,
    cookieHeader: cookieMatch?.[2] || "",
    authFromCookie: headerMap.get("auth_from_cookie") || "true",
    authRevampFlow: headerMap.get("auth_revamp_flow") || "v2",
    appVersion: headerMap.get("app_version") || headerMap.get("appversion") || "14.25.0",
  };
}

const context = orderCurl
  ? parseCurlCommand(orderCurl)
  : accessToken
    ? {
        endpointUrl,
        cookieHeader: `accessToken=${accessToken}; isAuth=true`,
        authFromCookie: "true",
        authRevampFlow: "v2",
        appVersion: process.env.ZEPTO_APP_VERSION || "14.25.0",
      }
    : null;

if (!context) {
  console.error("Set ZEPTO_ORDER_CURL or ZEPTO_ACCESS_TOKEN before running this script.");
  process.exit(1);
}

const url = new URL(context.endpointUrl);
url.searchParams.set("page_number", "1");

const response = await fetch(url, {
  headers: {
    accept: "application/json, text/plain, */*",
    cookie: context.cookieHeader,
    auth_from_cookie: context.authFromCookie,
    auth_revamp_flow: context.authRevampFlow,
    app_version: context.appVersion,
    appversion: context.appVersion,
  },
});

const text = await response.text();
console.log(response.status, url.toString());
console.log(text.slice(0, 400));
