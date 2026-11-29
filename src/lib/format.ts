import type { ListingStatus, PricePeriod } from "./types";

const CURRENCY_LOCALE: Record<string, string> = {
  XAF: "fr-CM",
  USD: "en-US",
  EUR: "fr-FR",
  NGN: "en-NG",
};

export function formatMoney(
  minor: number | null,
  currency: string,
  options?: { onRequest?: boolean; period?: PricePeriod },
): string {
  if (options?.onRequest || minor === null) return "Price on request";
  const divisor = currency === "XAF" ? 1 : 100;
  const amount = minor / divisor;
  const formatted = new Intl.NumberFormat(CURRENCY_LOCALE[currency] ?? "en-US", {
    style: "currency",
    currency,
    maximumFractionDigits: 0,
  }).format(amount);
  const suffix = periodSuffix(options?.period);
  return suffix ? `${formatted} ${suffix}` : formatted;
}

export function periodSuffix(period?: PricePeriod): string {
  switch (period) {
    case "monthly":
      return "/ month";
    case "quarterly":
      return "/ quarter";
    case "yearly":
      return "/ year";
    case "weekly":
      return "/ week";
    case "nightly":
      return "/ night";
    default:
      return "";
  }
}

export function formatDate(value: string | null | undefined): string {
  if (!value) return "—";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "—";
  return new Intl.DateTimeFormat("en-CM", {
    day: "numeric",
    month: "short",
    year: "numeric",
  }).format(date);
}

export function formatArea(value: number | null): string {
  if (value === null) return "—";
  return `${new Intl.NumberFormat("en-CM").format(value)} m²`;
}

export function titleCase(value: string): string {
  return value.replace(/_/g, " ").replace(/\b\w/g, (character) => character.toUpperCase());
}

export function listingStatusTone(
  status: ListingStatus,
): "neutral" | "success" | "warning" | "danger" | "info" {
  switch (status) {
    case "published":
      return "success";
    case "pending_review":
      return "warning";
    case "rejected":
      return "danger";
    case "under_offer":
      return "info";
    case "sold":
    case "rented":
    case "archived":
      return "neutral";
    default:
      return "neutral";
  }
}

export function listingPath(id: string): string {
  return `/listing/${id}`;
}

export function humanError(message: string | null | undefined): string {
  if (!message) return "Something went wrong. Please try again.";
  const normalised = message.toLowerCase();
  if (normalised.includes("row-level security") || normalised.includes("permission")) {
    return "You do not have permission to do that.";
  }
  if (normalised.includes("duplicate key")) {
    return "That record already exists.";
  }
  if (normalised.includes("failed to fetch") || normalised.includes("network")) {
    return "The network is unavailable. Check your connection and try again.";
  }
  if (normalised.includes("function") && normalised.includes("not found")) {
    return "This feature needs a backend function that has not been deployed yet.";
  }
  if (normalised.includes("listing_requires_image")) {
    return "Add at least 1 photograph before submitting or publishing this listing.";
  }
  if (normalised.includes("not_your_listing")) {
    return "You can only edit property that you posted or manage.";
  }
  return message;
}
