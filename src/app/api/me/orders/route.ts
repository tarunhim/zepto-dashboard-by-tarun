import { fetchZeptoOrders, ZeptoProbeError } from "@/lib/zepto-client";
import { decodeSession, SESSION_COOKIE_NAME } from "@/lib/session";
import { cookies } from "next/headers";
import { NextResponse } from "next/server";

export async function GET() {
  const cookieStore = await cookies();
  const session = decodeSession(cookieStore.get(SESSION_COOKIE_NAME)?.value);

  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const { orders, attempts } = await fetchZeptoOrders(session.authContext);

    return NextResponse.json({
      account: {
        label: session.label,
        source: session.source,
      },
      attempts,
      orders,
    });
  } catch (error) {
    if (error instanceof ZeptoProbeError) {
      return NextResponse.json(
        {
          error: error.message,
          attempts: error.attempts,
        },
        { status: 502 },
      );
    }

    const message = error instanceof Error ? error.message : "Failed to fetch Zepto orders";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
