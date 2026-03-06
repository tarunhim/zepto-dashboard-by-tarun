import { clsx, type ClassValue } from "clsx";

export function cn(...inputs: ClassValue[]) {
  return clsx(...inputs);
}

export function formatCurrency(value: number): string {
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 0,
  }).format(value);
}

export function formatCompact(value: number): string {
  return new Intl.NumberFormat("en-IN", {
    notation: "compact",
    maximumFractionDigits: value >= 1000 ? 1 : 0,
  }).format(value);
}

export function formatDate(value: string | undefined, options?: Intl.DateTimeFormatOptions): string {
  if (!value) {
    return "-";
  }

  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    return value;
  }

  return new Intl.DateTimeFormat(
    "en-IN",
    options ?? {
      day: "numeric",
      month: "short",
      year: "numeric",
    },
  ).format(date);
}

export function rangeLabel(range: string): string {
  if (range === "90d") return "Last 90 days";
  if (range === "180d") return "Last 6 months";
  if (range === "365d") return "Last 12 months";
  return "All time";
}
