import type {
  KycDocumentKind,
  KycIdType,
  ListingStatus,
  ListingType,
  PricePeriod,
  PropertyKind,
  PropertyType,
} from "./types";

export const LISTING_TYPES: readonly ListingType[] = ["sale", "rent", "lease", "short_term"];

export const PROPERTY_KINDS: readonly PropertyKind[] = [
  "house",
  "apartment",
  "villa",
  "duplex",
  "studio",
  "bungalow",
  "land",
  "farm",
  "office",
  "shop",
  "warehouse",
  "hotel",
  "guesthouse",
  "restaurant",
  "mixed_use",
  "other",
];

export const PROPERTY_TYPES: readonly PropertyType[] = ["residential", "commercial", "industrial"];

export const PRICE_PERIODS: readonly PricePeriod[] = [
  "total",
  "monthly",
  "quarterly",
  "yearly",
  "weekly",
  "nightly",
];

export const PRICE_PERIODS_BY_TYPE: Record<ListingType, readonly PricePeriod[]> = {
  sale: ["total"],
  rent: ["monthly", "quarterly", "yearly"],
  lease: ["monthly", "quarterly", "yearly"],
  short_term: ["nightly", "weekly", "monthly"],
};

export const LISTING_STATUSES: readonly ListingStatus[] = [
  "draft",
  "pending_review",
  "published",
  "under_offer",
  "sold",
  "rented",
  "archived",
  "rejected",
];

export const KYC_ID_TYPES: readonly KycIdType[] = [
  "national_id_card",
  "drivers_license",
  "international_passport",
  "other_government_id",
];

export const KYC_DOCUMENT_KINDS: readonly KycDocumentKind[] = [
  "id_front",
  "id_back",
  "passport",
  "drivers_license",
  "face_video",
  "proof_of_address",
  "other",
];

export const RESIDENCY_STATUSES = ["permanent", "temporary"] as const;

export const ACQUISITION_PURPOSES = ["residence", "investment", "business", "other"] as const;

export const PROPERTY_CATEGORIES = [
  { key: "all", label: "All properties", listingType: undefined, propertyKind: undefined },
  { key: "sale", label: "For sale", listingType: "sale" as const, propertyKind: undefined },
  { key: "rent", label: "For rent", listingType: "rent" as const, propertyKind: undefined },
  { key: "land", label: "Land", listingType: "sale" as const, propertyKind: "land" as const },
  {
    key: "short",
    label: "Short stay",
    listingType: "short_term" as const,
    propertyKind: undefined,
  },
  { key: "house", label: "Houses", listingType: undefined, propertyKind: "house" as const },
  {
    key: "apartment",
    label: "Apartments",
    listingType: undefined,
    propertyKind: "apartment" as const,
  },
] as const;

export const CURRENCIES = ["XAF", "USD", "EUR", "NGN"] as const;
export const DEFAULT_CURRENCY = "XAF";
