"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowRight, DatabaseZap, KeyRound, ShieldCheck, Sparkles, Workflow } from "lucide-react";
import { parseImportedOrders } from "@/lib/zepto-normalize";
import { GlassCard } from "@/components/ui/card";
import { cn, formatCompact } from "@/lib/utils";

type LoginMode = "curl" | "minimal" | "cookie" | "import";

const modes: Array<{ id: LoginMode; label: string; note: string }> = [
  { id: "curl", label: "Paste order cURL", note: "Recommended. Copy the Zepto order request directly from DevTools." },
  { id: "minimal", label: "Minimal token fields", note: "Separate inputs. Only accessToken is required." },
  { id: "cookie", label: "Cookie header", note: "Advanced fallback if you already have a compact cookie header." },
  { id: "import", label: "Import raw JSON", note: "Use this when private APIs shift or you already captured a response." },
];

export function LoginClient() {
  const router = useRouter();
  const [mode, setMode] = useState<LoginMode>("curl");
  const [curlInput, setCurlInput] = useState("");
  const [cookie, setCookie] = useState("");
  const [accessToken, setAccessToken] = useState("");
  const [refreshToken, setRefreshToken] = useState("");
  const [userId, setUserId] = useState("");
  const [importJson, setImportJson] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const activeMode = useMemo(() => modes.find((entry) => entry.id === mode), [mode]);

  async function clearLiveSession() {
    await fetch("/api/auth/logout", { method: "POST" }).catch(() => undefined);
  }

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setLoading(true);
    setError("");

    try {
      if (mode === "import") {
        const orders = parseImportedOrders(importJson);
        if (orders.length === 0) {
          throw new Error("No order-like data was found in that JSON payload.");
        }

        await clearLiveSession();
        sessionStorage.setItem("zepto_import_orders", JSON.stringify(orders));
        router.push("/dashboard");
        return;
      }

      sessionStorage.removeItem("zepto_import_orders");

      const payload =
        mode === "curl"
          ? { mode, curl: curlInput }
          : mode === "cookie"
            ? { mode, cookie }
            : {
                mode,
                accessToken,
                refreshToken,
                userId,
              };

      const response = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = (await response.json()) as { error?: string };

      if (!response.ok) {
        throw new Error(data.error ?? "Unable to store Zepto session.");
      }

      router.push("/dashboard");
    } catch (submitError) {
      const message = submitError instanceof Error ? submitError.message : "Unknown login error";
      setError(message);
      setLoading(false);
      return;
    }

    setLoading(false);
  }

  return (
    <main className="relative overflow-hidden px-4 py-6 sm:px-6 lg:px-10 lg:py-10">
      <div className="mx-auto grid min-h-[calc(100vh-3rem)] max-w-7xl gap-6 lg:grid-cols-[1.08fr_0.92fr]">
        <section className="relative flex flex-col justify-between overflow-hidden rounded-[36px] border border-slate-950/8 bg-[linear-gradient(135deg,#13322c_0%,#1b4f46_40%,#f97316_145%)] p-6 text-white shadow-[0_36px_120px_-42px_rgba(8,22,18,0.75)] sm:p-8 lg:p-10">
          <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_20%_10%,rgba(241,245,169,0.35),transparent_30%),radial-gradient(circle_at_82%_18%,rgba(255,215,162,0.25),transparent_25%),radial-gradient(circle_at_50%_120%,rgba(255,255,255,0.1),transparent_40%)]" />
          <div className="relative z-10 space-y-8">
            <div className="inline-flex w-fit items-center gap-2 rounded-full border border-white/15 bg-white/10 px-4 py-2 text-sm font-medium text-white/90 backdrop-blur">
              <Sparkles className="h-4 w-4" />
              Zepto order intelligence, built for live sessions
            </div>

            <div className="max-w-2xl space-y-5">
              <p className="text-sm uppercase tracking-[0.32em] text-lime-100/75">Zepto Dashboard</p>
              <h1 className="max-w-3xl text-4xl font-semibold leading-tight sm:text-5xl lg:text-6xl">
                Turn a Zepto session into a spending cockpit.
              </h1>
              <p className="max-w-xl text-base leading-7 text-white/78 sm:text-lg">
                Paste the Zepto order cURL, use the reduced token form, or import raw order JSON. The app normalizes order history
                and renders spend, category, weekly, monthly, and yearly analytics in one place.
              </p>
            </div>

            <div className="grid gap-4 sm:grid-cols-3">
              {[
                {
                  icon: KeyRound,
                  title: "Copy once, run fast",
                  text: "Paste the full order cURL or just the minimum access token fields.",
                },
                {
                  icon: DatabaseZap,
                  title: "Import fallback",
                  text: "Still useful when Zepto shifts private endpoints or you already saved response JSON.",
                },
                {
                  icon: Workflow,
                  title: "Charts that move",
                  text: "Time-range filters, trend toggles, and searchable order history.",
                },
              ].map((feature) => (
                <div key={feature.title} className="rounded-[26px] border border-white/12 bg-white/8 p-4 backdrop-blur-sm">
                  <feature.icon className="mb-4 h-6 w-6 text-lime-200" />
                  <h2 className="text-base font-semibold">{feature.title}</h2>
                  <p className="mt-2 text-sm leading-6 text-white/72">{feature.text}</p>
                </div>
              ))}
            </div>
          </div>

          <div className="relative z-10 mt-8 grid gap-3 sm:grid-cols-3">
            {[
              { label: "Live mode", value: "Order gateway" },
              { label: "Minimal auth", value: "accessToken + defaults" },
              { label: "Dashboard scope", value: `${formatCompact(24)}h to yearly` },
            ].map((stat) => (
              <div key={stat.label} className="rounded-[22px] border border-white/12 bg-slate-950/18 px-4 py-3 backdrop-blur-sm">
                <p className="text-xs uppercase tracking-[0.22em] text-white/55">{stat.label}</p>
                <p className="mt-2 text-lg font-semibold">{stat.value}</p>
              </div>
            ))}
          </div>
        </section>

        <GlassCard className="relative overflow-hidden p-5 sm:p-6 lg:p-7">
          <div className="pointer-events-none absolute inset-x-0 top-0 h-44 bg-[radial-gradient(circle_at_top_right,rgba(22,163,74,0.18),transparent_35%),radial-gradient(circle_at_top_left,rgba(249,115,22,0.12),transparent_40%)]" />
          <div className="relative z-10">
            <div className="flex items-start justify-between gap-4">
              <div>
                <p className="text-xs font-semibold uppercase tracking-[0.26em] text-slate-500">Auth Console</p>
                <h2 className="mt-3 text-2xl font-semibold text-slate-950">Connect your Zepto data</h2>
                <p className="mt-2 max-w-md text-sm leading-6 text-slate-600">{activeMode?.note}</p>
              </div>
              <div className="hidden rounded-2xl border border-emerald-950/8 bg-emerald-50 px-3 py-2 text-xs font-medium text-emerald-800 sm:flex sm:items-center sm:gap-2">
                <ShieldCheck className="h-4 w-4" />
                HTTP-only session cookie
              </div>
            </div>

            <div className="mt-6 grid gap-2 sm:grid-cols-2 xl:grid-cols-4">
              {modes.map((entry) => (
                <button
                  key={entry.id}
                  type="button"
                  onClick={() => {
                    setMode(entry.id);
                    setError("");
                  }}
                  className={cn(
                    "rounded-[20px] border px-4 py-3 text-left transition duration-200",
                    mode === entry.id
                      ? "border-emerald-900 bg-emerald-950 text-white shadow-lg"
                      : "border-slate-200 bg-white/75 text-slate-700 hover:border-slate-300 hover:bg-white",
                  )}
                >
                  <p className="text-sm font-semibold">{entry.label}</p>
                  <p className={cn("mt-1 text-xs leading-5", mode === entry.id ? "text-white/75" : "text-slate-500")}>{entry.note}</p>
                </button>
              ))}
            </div>

            <form className="mt-6 space-y-4" onSubmit={handleSubmit}>
              {mode === "curl" && (
                <label className="block">
                  <span className="mb-2 block text-sm font-medium text-slate-700">Full Zepto order cURL</span>
                  <textarea
                    value={curlInput}
                    onChange={(event) => setCurlInput(event.target.value)}
                    rows={11}
                    placeholder="curl 'https://bff-gateway.zepto.com/api/v2/order/?page_number=1' -H 'auth_from_cookie: true' -b 'accessToken=...' ..."
                    className="w-full rounded-[24px] border border-slate-200 bg-white/80 px-4 py-4 text-sm text-slate-900 outline-none transition placeholder:text-slate-400 focus:border-emerald-800 focus:ring-4 focus:ring-emerald-100"
                  />
                </label>
              )}

              {mode === "minimal" && (
                <div className="grid gap-4 sm:grid-cols-2">
                  <Field label="accessToken" value={accessToken} onChange={setAccessToken} placeholder="Required" required />
                  <Field label="refreshToken" value={refreshToken} onChange={setRefreshToken} placeholder="Optional" />
                  <Field label="user_id" value={userId} onChange={setUserId} placeholder="Optional" />
                  <div className="rounded-[22px] border border-emerald-100 bg-emerald-50 px-4 py-4 text-sm leading-6 text-emerald-900 sm:col-span-2">
                    The gateway test passed with `accessToken` alone. `refreshToken` and `user_id` are optional and only kept as extra fallback inputs.
                  </div>
                </div>
              )}

              {mode === "cookie" && (
                <label className="block">
                  <span className="mb-2 block text-sm font-medium text-slate-700">Compact Zepto cookie header</span>
                  <textarea
                    value={cookie}
                    onChange={(event) => setCookie(event.target.value)}
                    rows={7}
                    placeholder="accessToken=...; refreshToken=...; user_id=..."
                    className="w-full rounded-[24px] border border-slate-200 bg-white/80 px-4 py-4 text-sm text-slate-900 outline-none transition placeholder:text-slate-400 focus:border-emerald-800 focus:ring-4 focus:ring-emerald-100"
                  />
                </label>
              )}

              {mode === "import" && (
                <label className="block">
                  <span className="mb-2 block text-sm font-medium text-slate-700">Raw order JSON</span>
                  <textarea
                    value={importJson}
                    onChange={(event) => setImportJson(event.target.value)}
                    rows={11}
                    placeholder='Paste the raw response body from a Zepto order-history request or a previously saved JSON export.'
                    className="w-full rounded-[24px] border border-slate-200 bg-white/80 px-4 py-4 text-sm text-slate-900 outline-none transition placeholder:text-slate-400 focus:border-emerald-800 focus:ring-4 focus:ring-emerald-100"
                  />
                </label>
              )}

              {error ? <p className="rounded-2xl bg-rose-50 px-4 py-3 text-sm text-rose-700">{error}</p> : null}

              <button
                type="submit"
                disabled={loading}
                className="group inline-flex w-full items-center justify-center gap-2 rounded-[22px] bg-slate-950 px-5 py-4 text-sm font-semibold text-white transition hover:bg-emerald-950 disabled:cursor-not-allowed disabled:bg-slate-400"
              >
                {loading ? "Working..." : mode === "import" ? "Import and open dashboard" : "Store session and continue"}
                <ArrowRight className="h-4 w-4 transition group-hover:translate-x-0.5" />
              </button>
            </form>

            <div className="mt-6 rounded-[24px] border border-slate-200 bg-slate-50/90 p-4">
              <p className="text-xs font-semibold uppercase tracking-[0.22em] text-slate-500">Recommended capture flow</p>
              <ol className="mt-3 space-y-2 text-sm leading-6 text-slate-700">
                <li>1. Open Zepto in your browser while logged in.</li>
                <li>2. In DevTools Network, open the order request and use “Copy as cURL (bash)”.</li>
                <li>3. Paste that cURL into the first tab. That is the most reliable path.</li>
                <li>4. If you only want the smallest form, paste just `accessToken` into the minimal tab.</li>
                <li>5. If the live request changes, use the import tab with raw JSON.</li>
              </ol>
            </div>
          </div>
        </GlassCard>
      </div>
    </main>
  );
}

interface FieldProps {
  label: string;
  value: string;
  onChange: (value: string) => void;
  placeholder: string;
  required?: boolean;
}

function Field({ label, value, onChange, placeholder, required = false }: FieldProps) {
  return (
    <label className="block">
      <span className="mb-2 block text-sm font-medium text-slate-700">{label}</span>
      <input
        value={value}
        onChange={(event) => onChange(event.target.value)}
        placeholder={placeholder}
        required={required}
        className="w-full rounded-[18px] border border-slate-200 bg-white/80 px-4 py-3 text-sm text-slate-900 outline-none transition placeholder:text-slate-400 focus:border-emerald-800 focus:ring-4 focus:ring-emerald-100"
      />
    </label>
  );
}
