import { buildContextFromCookie, buildContextFromMinimalFields, parseCurlCommand } from "@/lib/zepto-auth";
import { encodeSession, SESSION_COOKIE_NAME } from "@/lib/session";
import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { z } from "zod";

const curlSchema = z.object({
  mode: z.literal("curl"),
  curl: z.string().min(24, "Paste the full Zepto order cURL copied from DevTools."),
});

const cookieSchema = z.object({
  mode: z.literal("cookie"),
  cookie: z.string().min(12, "Paste the Zepto cookie header."),
});

const minimalSchema = z.object({
  mode: z.literal("minimal"),
  accessToken: z.string().min(24, "accessToken is required."),
  refreshToken: z.string().optional(),
  userId: z.string().optional(),
});

const loginSchema = z.union([curlSchema, cookieSchema, minimalSchema]);

export async function POST(request: Request) {
  try {
    const json = await request.json();
    const parsed = loginSchema.safeParse(json);

    if (!parsed.success) {
      return NextResponse.json({ error: parsed.error.issues[0]?.message ?? "Invalid session payload" }, { status: 400 });
    }

    const authContext =
      parsed.data.mode === "curl"
        ? parseCurlCommand(parsed.data.curl)
        : parsed.data.mode === "cookie"
          ? buildContextFromCookie(parsed.data.cookie)
          : buildContextFromMinimalFields(parsed.data);

    const cookieStore = await cookies();
    cookieStore.set({
      name: SESSION_COOKIE_NAME,
      value: encodeSession({
        authContext,
        source: parsed.data.mode,
        issuedAt: Date.now(),
        label:
          parsed.data.mode === "curl"
            ? "order cURL"
            : parsed.data.mode === "minimal"
              ? "minimal access token"
              : "cookie import",
      }),
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      path: "/",
      maxAge: 60 * 60 * 12,
    });

    return NextResponse.json({ ok: true });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Login failed";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
