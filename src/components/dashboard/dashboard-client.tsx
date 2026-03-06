"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { LogOut, RefreshCw, Search, Sparkles } from "lucide-react";
import { buildDashboardData, filterOrdersByRange } from "@/lib/analytics";
import { DashboardData, ProbeAttempt, TimeRange, ZeptoOrder } from "@/lib/types";
import { GlassCard } from "@/components/ui/card";
import { cn, formatCompact, formatCurrency, formatDate, rangeLabel } from "@/lib/utils";

const ranges: TimeRange[] = ["90d", "180d", "365d", "all"];
const trendModes = [
  { id: "daily", label: "Daily" },
  { id: "weekly", label: "Weekly" },
  { id: "monthly", label: "Monthly" },
  { id: "yearly", label: "Yearly" },
] as const;
const chartColors = ["#ff7a45", "#18776f", "#d1e95b", "#122f2a", "#f3b240", "#db5f8b"];

type TrendMode = (typeof trendModes)[number]["id"];

interface OrdersResponse {
  account?: {
    label?: string;
    source: string;
  };
  orders: ZeptoOrder[];
  attempts?: ProbeAttempt[];
  error?: string;
}

export function DashboardClient() {
  const router = useRouter();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [attempts, setAttempts] = useState<ProbeAttempt[]>([]);
  const [orders, setOrders] = useState<ZeptoOrder[]>([]);
  const [sourceLabel, setSourceLabel] = useState("Live session");
  const [range, setRange] = useState<TimeRange>("all");
  const [trendMode, setTrendMode] = useState<TrendMode>("monthly");
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [categoryFilter, setCategoryFilter] = useState("all");
  const [refreshing, setRefreshing] = useState(false);

  useEffect(() => {
    void loadDashboard();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function loadDashboard() {
    setLoading(true);
    setError("");
    setAttempts([]);

    try {
      const imported = sessionStorage.getItem("zepto_import_orders");
      if (imported) {
        const parsed = JSON.parse(imported) as ZeptoOrder[];
        if (Array.isArray(parsed) && parsed.length > 0) {
          setOrders(parsed);
          setSourceLabel("Imported JSON");
          setLoading(false);
          return;
        }
      }

      const response = await fetch("/api/me/orders", { cache: "no-store" });
      const data = (await response.json()) as OrdersResponse;

      if (!response.ok) {
        if (response.status === 401) {
          router.push("/");
          return;
        }

        setAttempts(data.attempts ?? []);
        throw new Error(data.error ?? "Unable to load Zepto orders.");
      }

      setOrders(data.orders ?? []);
      setAttempts(data.attempts ?? []);
      setSourceLabel(data.account?.source === "import" ? "Imported JSON" : data.account?.label || "Live session");
    } catch (loadError) {
      const message = loadError instanceof Error ? loadError.message : "Unknown loading error";
      setError(message);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }

  const availableCategories = useMemo(
    () => Array.from(new Set(orders.flatMap((order) => order.categories))).sort((left, right) => left.localeCompare(right)),
    [orders],
  );
  const availableStatuses = useMemo(() => Array.from(new Set(orders.map((order) => order.status))), [orders]);

  const scopedOrders = useMemo(() => {
    return filterOrdersByRange(orders, range).filter((order) => {
      const categoryMatch =
        categoryFilter === "all" ||
        order.categories.includes(categoryFilter) ||
        order.items.some((item) => item.category === categoryFilter);
      const statusMatch = statusFilter === "all" || order.status === statusFilter;
      return categoryMatch && statusMatch;
    });
  }, [orders, range, categoryFilter, statusFilter]);

  const data = useMemo<DashboardData>(() => buildDashboardData(scopedOrders), [scopedOrders]);
  const lifetime = useMemo<DashboardData>(() => buildDashboardData(orders), [orders]);

  const searchedOrders = useMemo(() => {
    const query = search.trim().toLowerCase();
    if (!query) return [...scopedOrders].sort((left, right) => right.createdAt.localeCompare(left.createdAt));

    return [...scopedOrders]
      .filter((order) => {
        const haystack = [
          order.id,
          order.status,
          order.storeName,
          ...order.categories,
          ...order.items.map((item) => item.name),
        ]
          .filter(Boolean)
          .join(" ")
          .toLowerCase();
        return haystack.includes(query);
      })
      .sort((left, right) => right.createdAt.localeCompare(left.createdAt));
  }, [scopedOrders, search]);

  const trendData =
    trendMode === "daily"
      ? data.timelineDaily
      : trendMode === "weekly"
        ? data.timelineWeekly
        : trendMode === "yearly"
          ? data.timelineYearly
          : data.timelineMonthly;

  async function handleReset() {
    sessionStorage.removeItem("zepto_import_orders");
    await fetch("/api/auth/logout", { method: "POST" }).catch(() => undefined);
    router.push("/");
  }

  async function handleRefresh() {
    setRefreshing(true);
    await loadDashboard();
  }

  if (loading) {
    return <LoadingScreen message="Pulling Zepto order intelligence..." />;
  }

  if (error) {
    return (
      <main className="mx-auto min-h-screen max-w-6xl px-4 py-8 sm:px-6 lg:px-8">
        <GlassCard className="p-6 sm:p-8">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.24em] text-slate-500">Probe failed</p>
              <h1 className="mt-3 text-3xl font-semibold text-slate-950">Couldn&apos;t load Zepto orders</h1>
              <p className="mt-3 max-w-2xl text-sm leading-7 text-slate-600">{error}</p>
            </div>
            <button
              onClick={handleReset}
              className="rounded-full border border-slate-200 px-4 py-2 text-sm font-medium text-slate-700 transition hover:border-slate-300 hover:bg-slate-50"
            >
              Back to login
            </button>
          </div>

          {attempts.length > 0 ? (
            <div className="mt-8 overflow-hidden rounded-[24px] border border-slate-200">
              <div className="grid grid-cols-[1.4fr_0.3fr_0.6fr_1.2fr] gap-3 bg-slate-50 px-4 py-3 text-xs font-semibold uppercase tracking-[0.18em] text-slate-500">
                <span>Endpoint</span>
                <span>Status</span>
                <span>Method</span>
                <span>Note</span>
              </div>
              <div className="divide-y divide-slate-200 text-sm">
                {attempts.map((attempt) => (
                  <div key={`${attempt.method}-${attempt.url}`} className="grid grid-cols-[1.4fr_0.3fr_0.6fr_1.2fr] gap-3 px-4 py-3 text-slate-700">
                    <span className="truncate">{attempt.url}</span>
                    <span>{attempt.status ?? "-"}</span>
                    <span>{attempt.method}</span>
                    <span className="text-slate-500">{attempt.note}</span>
                  </div>
                ))}
              </div>
            </div>
          ) : null}
        </GlassCard>
      </main>
    );
  }

  return (
    <main className="mx-auto max-w-[92rem] px-4 py-5 sm:px-6 lg:px-8 lg:py-8">
      <div className="space-y-6">
        <GlassCard className="relative overflow-hidden p-5 sm:p-7">
          <div className="absolute inset-0 bg-[radial-gradient(circle_at_top_left,rgba(209,233,91,0.28),transparent_28%),radial-gradient(circle_at_top_right,rgba(255,122,69,0.18),transparent_26%),linear-gradient(135deg,rgba(255,255,255,0.8),rgba(249,250,251,0.45))]" />
          <div className="relative z-10 flex flex-col gap-6 xl:flex-row xl:items-end xl:justify-between">
            <div>
              <div className="inline-flex items-center gap-2 rounded-full border border-emerald-950/8 bg-emerald-50 px-3 py-2 text-xs font-semibold uppercase tracking-[0.2em] text-emerald-900">
                <Sparkles className="h-3.5 w-3.5" />
                {sourceLabel}
              </div>
              <h1 className="mt-4 text-3xl font-semibold tracking-tight text-slate-950 sm:text-4xl">Your Zepto days dashboard</h1>
              <p className="mt-3 max-w-2xl text-sm leading-7 text-slate-600 sm:text-base">
                Filter the range, switch the chart grain, and scan the order ledger without leaving the same screen.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <button
                onClick={handleRefresh}
                className="inline-flex items-center gap-2 rounded-full border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-700 transition hover:border-slate-300"
              >
                <RefreshCw className={cn("h-4 w-4", refreshing ? "animate-spin" : "")} />
                Refresh
              </button>
              <button
                onClick={handleReset}
                className="inline-flex items-center gap-2 rounded-full bg-slate-950 px-4 py-2 text-sm font-medium text-white transition hover:bg-emerald-950"
              >
                <LogOut className="h-4 w-4" />
                Switch session
              </button>
            </div>
          </div>

          <div className="relative z-10 mt-6 flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
            <div className="flex flex-wrap gap-2">
              {ranges.map((entry) => (
                <button
                  key={entry}
                  onClick={() => setRange(entry)}
                  className={cn(
                    "rounded-full px-4 py-2 text-sm font-medium transition",
                    range === entry ? "bg-slate-950 text-white" : "bg-white text-slate-600 ring-1 ring-slate-200 hover:bg-slate-50",
                  )}
                >
                  {rangeLabel(entry)}
                </button>
              ))}
            </div>

            <div className="flex flex-wrap gap-3">
              <Select value={statusFilter} onChange={setStatusFilter}>
                <option value="all">All statuses</option>
                {availableStatuses.map((status) => (
                  <option key={status} value={status}>
                    {status}
                  </option>
                ))}
              </Select>
              <Select value={categoryFilter} onChange={setCategoryFilter}>
                <option value="all">All categories</option>
                {availableCategories.map((category) => (
                  <option key={category} value={category}>
                    {category}
                  </option>
                ))}
              </Select>
            </div>
          </div>
        </GlassCard>

        <section className="grid gap-4 md:grid-cols-2 xl:grid-cols-6">
          <MetricCard label="Lifetime spend" value={formatCurrency(lifetime.summary.totalSpend)} tone="dark" />
          <MetricCard label={`${rangeLabel(range)} spend`} value={formatCurrency(data.summary.totalSpend)} />
          <MetricCard label="Total orders" value={String(lifetime.summary.totalOrders)} />
          <MetricCard label="Avg order value" value={formatCurrency(lifetime.summary.averageOrderValue)} />
          <MetricCard label="Active months" value={String(lifetime.summary.activeMonths)} />
          <MetricCard label="Unique items" value={String(lifetime.summary.uniqueItems)} />
        </section>

        <section className="grid gap-6 xl:grid-cols-[1.35fr_0.65fr]">
          <GlassCard className="p-5 sm:p-6">
            <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
              <div>
                <p className="text-xs font-semibold uppercase tracking-[0.2em] text-slate-500">Trend engine</p>
                <h2 className="mt-2 text-2xl font-semibold text-slate-950">Spend and order volume</h2>
                <p className="mt-2 text-sm leading-6 text-slate-600">Change the grain to reveal bursts, weekly rhythm, or yearly pacing.</p>
              </div>
              <div className="flex flex-wrap gap-2">
                {trendModes.map((entry) => (
                  <button
                    key={entry.id}
                    onClick={() => setTrendMode(entry.id)}
                    className={cn(
                      "rounded-full px-4 py-2 text-sm font-medium transition",
                      trendMode === entry.id ? "bg-emerald-950 text-white" : "bg-slate-100 text-slate-600 hover:bg-slate-200",
                    )}
                  >
                    {entry.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="mt-6 h-[340px]">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={trendData} margin={{ left: 0, right: 0, top: 8, bottom: 0 }}>
                  <defs>
                    <linearGradient id="spendFill" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#ff7a45" stopOpacity={0.42} />
                      <stop offset="95%" stopColor="#ff7a45" stopOpacity={0.02} />
                    </linearGradient>
                    <linearGradient id="ordersFill" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#18776f" stopOpacity={0.16} />
                      <stop offset="95%" stopColor="#18776f" stopOpacity={0.01} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid stroke="#e5e7eb" strokeDasharray="4 8" vertical={false} />
                  <XAxis dataKey="label" tickLine={false} axisLine={false} fontSize={12} tickMargin={10} />
                  <YAxis yAxisId="left" tickLine={false} axisLine={false} width={88} tickFormatter={(value) => formatCompact(value)} />
                  <YAxis yAxisId="right" orientation="right" tickLine={false} axisLine={false} width={44} />
                  <Tooltip content={<TrendTooltip />} />
                  <Area yAxisId="left" type="monotone" dataKey="spend" stroke="#ff7a45" fill="url(#spendFill)" strokeWidth={3} />
                  <Area yAxisId="right" type="monotone" dataKey="orders" stroke="#18776f" fill="url(#ordersFill)" strokeWidth={2} />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          </GlassCard>

          <GlassCard className="p-5 sm:p-6">
            <p className="text-xs font-semibold uppercase tracking-[0.2em] text-slate-500">Status pulse</p>
            <h2 className="mt-2 text-2xl font-semibold text-slate-950">Order state mix</h2>
            <div className="mt-6 h-[260px]">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Tooltip content={<PieTooltip />} />
                  <Pie data={data.statusBreakdown} dataKey="value" nameKey="label" innerRadius={70} outerRadius={100} paddingAngle={3}>
                    {data.statusBreakdown.map((entry, index) => (
                      <Cell key={entry.label} fill={chartColors[index % chartColors.length]} />
                    ))}
                  </Pie>
                </PieChart>
              </ResponsiveContainer>
            </div>
            <div className="mt-4 space-y-3">
              {data.statusBreakdown.map((entry, index) => (
                <div key={entry.label} className="flex items-center justify-between rounded-2xl bg-slate-50 px-4 py-3">
                  <div className="flex items-center gap-3">
                    <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: chartColors[index % chartColors.length] }} />
                    <span className="text-sm font-medium capitalize text-slate-800">{entry.label}</span>
                  </div>
                  <div className="text-right text-sm text-slate-600">
                    <p className="font-semibold text-slate-900">{entry.value}</p>
                    <p>{formatCurrency(entry.spend)}</p>
                  </div>
                </div>
              ))}
            </div>
          </GlassCard>
        </section>

        <section className="grid gap-6 lg:grid-cols-2 xl:grid-cols-[0.9fr_1.1fr]">
          <GlassCard className="p-5 sm:p-6">
            <p className="text-xs font-semibold uppercase tracking-[0.2em] text-slate-500">Category spread</p>
            <h2 className="mt-2 text-2xl font-semibold text-slate-950">Where the money went</h2>
            <div className="mt-6 h-[320px]">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={data.categoryBreakdown} layout="vertical" margin={{ left: 8, right: 20 }}>
                  <CartesianGrid stroke="#edf2f7" strokeDasharray="4 8" horizontal={false} />
                  <XAxis type="number" tickFormatter={(value) => formatCompact(value)} tickLine={false} axisLine={false} />
                  <YAxis dataKey="label" type="category" width={110} tickLine={false} axisLine={false} />
                  <Tooltip content={<TrendTooltip currencyOnly />} />
                  <Bar dataKey="spend" radius={[0, 14, 14, 0]}>
                    {data.categoryBreakdown.map((entry, index) => (
                      <Cell key={entry.label} fill={chartColors[index % chartColors.length]} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          </GlassCard>

          <div className="grid gap-6 md:grid-cols-2">
            <GlassCard className="p-5 sm:p-6">
              <p className="text-xs font-semibold uppercase tracking-[0.2em] text-slate-500">Weekday rhythm</p>
              <h2 className="mt-2 text-xl font-semibold text-slate-950">When you order</h2>
              <div className="mt-5 h-[260px]">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={data.weekdayBreakdown}>
                    <CartesianGrid stroke="#edf2f7" strokeDasharray="4 8" vertical={false} />
                    <XAxis dataKey="label" tickLine={false} axisLine={false} />
                    <YAxis tickLine={false} axisLine={false} />
                    <Tooltip content={<PieTooltip />} />
                    <Bar dataKey="value" radius={[14, 14, 0, 0]} fill="#18776f" />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </GlassCard>

            <GlassCard className="p-5 sm:p-6">
              <p className="text-xs font-semibold uppercase tracking-[0.2em] text-slate-500">Top basket lines</p>
              <h2 className="mt-2 text-xl font-semibold text-slate-950">Most valuable items</h2>
              <div className="mt-5 space-y-3">
                {data.topItems.slice(0, 6).map((entry, index) => (
                  <div key={entry.label} className="rounded-[22px] bg-slate-50 px-4 py-3">
                    <div className="flex items-start justify-between gap-4">
                      <div>
                        <p className="text-xs font-semibold uppercase tracking-[0.16em] text-slate-400">#{index + 1}</p>
                        <p className="mt-1 text-sm font-medium text-slate-900">{entry.label}</p>
                      </div>
                      <div className="text-right text-sm text-slate-600">
                        <p className="font-semibold text-slate-950">{formatCurrency(entry.amount)}</p>
                        <p>{entry.count} units</p>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </GlassCard>
          </div>
        </section>

        <GlassCard className="p-5 sm:p-6">
          <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.2em] text-slate-500">Order ledger</p>
              <h2 className="mt-2 text-2xl font-semibold text-slate-950">Searchable order history</h2>
            </div>
            <label className="relative block w-full max-w-md">
              <Search className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder="Search orders, categories, or item names"
                className="w-full rounded-full border border-slate-200 bg-white px-11 py-3 text-sm text-slate-900 outline-none transition focus:border-emerald-900 focus:ring-4 focus:ring-emerald-100"
              />
            </label>
          </div>

          <div className="mt-6 overflow-hidden rounded-[24px] border border-slate-200">
            <div className="grid grid-cols-[1fr_0.6fr_0.55fr_1.2fr_1fr] gap-3 bg-slate-50 px-4 py-3 text-xs font-semibold uppercase tracking-[0.18em] text-slate-500">
              <span>Order</span>
              <span>Placed</span>
              <span>Status</span>
              <span>Items</span>
              <span className="text-right">Amount</span>
            </div>
            <div className="divide-y divide-slate-200 bg-white/80">
              {searchedOrders.slice(0, 80).map((order) => (
                <div key={order.id} className="grid grid-cols-[1fr_0.6fr_0.55fr_1.2fr_1fr] gap-3 px-4 py-4 text-sm text-slate-700">
                  <div>
                    <p className="font-semibold text-slate-950">{order.id}</p>
                    <p className="mt-1 text-xs uppercase tracking-[0.18em] text-slate-400">{order.storeName ?? "Zepto order"}</p>
                  </div>
                  <span>{formatDate(order.createdAt, { day: "numeric", month: "short", year: "2-digit" })}</span>
                  <span>
                    <span className="inline-flex rounded-full bg-slate-100 px-3 py-1 text-xs font-semibold capitalize text-slate-700">{order.status.replace("_", " ")}</span>
                  </span>
                  <div>
                    <p className="line-clamp-2">{order.items.slice(0, 3).map((item) => item.name).join(", ") || "No line items available"}</p>
                    <p className="mt-1 text-xs text-slate-400">{order.categories.join(" • ") || "Unlabeled"}</p>
                  </div>
                  <span className="text-right font-semibold text-slate-950">{formatCurrency(order.totalAmount)}</span>
                </div>
              ))}
            </div>
          </div>
        </GlassCard>
      </div>
    </main>
  );
}

function LoadingScreen({ message }: { message: string }) {
  return (
    <main className="flex min-h-screen items-center justify-center px-4 py-10">
      <GlassCard className="max-w-lg p-8 text-center">
        <div className="mx-auto h-14 w-14 animate-spin rounded-full border-4 border-slate-200 border-t-emerald-900" />
        <h1 className="mt-6 text-2xl font-semibold text-slate-950">Building your Zepto dashboard</h1>
        <p className="mt-3 text-sm leading-6 text-slate-600">{message}</p>
      </GlassCard>
    </main>
  );
}

function MetricCard({ label, value, tone = "light" }: { label: string; value: string; tone?: "light" | "dark" }) {
  return (
    <GlassCard className={cn("p-5", tone === "dark" ? "bg-slate-950 text-white" : "")}>
      <p className={cn("text-xs font-semibold uppercase tracking-[0.2em]", tone === "dark" ? "text-white/60" : "text-slate-500")}>{label}</p>
      <p className={cn("mt-4 text-3xl font-semibold tracking-tight", tone === "dark" ? "text-white" : "text-slate-950")}>{value}</p>
    </GlassCard>
  );
}

function Select({
  children,
  value,
  onChange,
}: {
  children: React.ReactNode;
  value: string;
  onChange: (value: string) => void;
}) {
  return (
    <select
      value={value}
      onChange={(event) => onChange(event.target.value)}
      className="rounded-full border border-slate-200 bg-white px-4 py-2.5 text-sm text-slate-700 outline-none transition focus:border-emerald-900 focus:ring-4 focus:ring-emerald-100"
    >
      {children}
    </select>
  );
}

function TrendTooltip({ active, payload, label, currencyOnly = false }: { active?: boolean; payload?: Array<{ value: number; name: string }>; label?: string; currencyOnly?: boolean }) {
  if (!active || !payload?.length) {
    return null;
  }

  return (
    <div className="rounded-2xl border border-slate-200 bg-white/95 px-4 py-3 shadow-lg backdrop-blur">
      <p className="text-xs font-semibold uppercase tracking-[0.16em] text-slate-500">{label}</p>
      <div className="mt-2 space-y-1 text-sm text-slate-700">
        {payload.map((entry) => (
          <p key={entry.name}>
            <span className="font-medium capitalize text-slate-900">{entry.name}:</span>{" "}
            {currencyOnly || entry.name === "spend" ? formatCurrency(entry.value) : entry.value}
          </p>
        ))}
      </div>
    </div>
  );
}

function PieTooltip({
  active,
  payload,
}: {
  active?: boolean;
  payload?: Array<{ payload: { label: string; value: number; spend: number } }>;
}) {
  if (!active || !payload?.length) {
    return null;
  }

  const item = payload[0]?.payload;
  if (!item) {
    return null;
  }

  return (
    <div className="rounded-2xl border border-slate-200 bg-white/95 px-4 py-3 text-sm shadow-lg backdrop-blur">
      <p className="font-semibold capitalize text-slate-950">{item.label}</p>
      <p className="mt-1 text-slate-600">{item.value} orders</p>
      <p className="text-slate-600">{formatCurrency(item.spend)}</p>
    </div>
  );
}
