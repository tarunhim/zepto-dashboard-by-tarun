import { createHmac, timingSafeEqual } from "crypto";
import { ZeptoAuthContext } from "@/lib/types";

export const SESSION_COOKIE_NAME = "zepto_session";

export interface SessionPayload {
  authContext: ZeptoAuthContext;
  source: "curl" | "cookie" | "minimal";
  issuedAt: number;
  label?: string;
}

function getSecret(): string {
  if (process.env.SESSION_SECRET) {
    return process.env.SESSION_SECRET;
  }

  if (process.env.NODE_ENV !== "production") {
    return "dev-only-secret-change-me";
  }

  throw new Error("SESSION_SECRET is required in production.");
}

function sign(data: string): string {
  return createHmac("sha256", getSecret()).update(data).digest("base64url");
}

export function encodeSession(payload: SessionPayload): string {
  const encoded = Buffer.from(JSON.stringify(payload)).toString("base64url");
  return `${encoded}.${sign(encoded)}`;
}

export function decodeSession(rawValue: string | undefined): SessionPayload | null {
  if (!rawValue || !rawValue.includes(".")) {
    return null;
  }

  const [encoded, providedSignature] = rawValue.split(".");
  if (!encoded || !providedSignature) {
    return null;
  }

  const expectedSignature = sign(encoded);
  const expectedBuffer = Buffer.from(expectedSignature);
  const providedBuffer = Buffer.from(providedSignature);

  if (expectedBuffer.length !== providedBuffer.length) {
    return null;
  }

  if (!timingSafeEqual(expectedBuffer, providedBuffer)) {
    return null;
  }

  try {
    const parsed = JSON.parse(Buffer.from(encoded, "base64url").toString("utf-8")) as SessionPayload;
    if (!parsed.authContext?.cookieHeader || !parsed.authContext?.endpointUrl || !parsed.source || !parsed.issuedAt) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}
