import { publicStorageUrl, supabase } from "@/lib/supabase";
import type {
  DashboardListing,
  Division,
  ListingCardModel,
  ListingDetailModel,
  ListingImage,
  ListingStatus,
  ListingType,
  PricePeriod,
  PropertyKind,
  PropertyType,
  Region,
  Subdivision,
} from "@/lib/types";
import type { ListingFormValues } from "@/lib/validation";
import { installId } from "@/lib/install-id";

export type ListingFilters = {
  query?: string;
  regionId?: string;
  divisionId?: string;
  subdivisionId?: string;
  listingType?: ListingType;
  propertyKind?: PropertyKind;
  propertyType?: PropertyType;
  minPrice?: number;
  maxPrice?: number;
  minBedrooms?: number;
  minBathrooms?: number;
  currency?: string;
  verifiedOnly?: boolean;
  sort?: "relevance" | "newest" | "price_asc" | "price_desc" | "most_viewed";
  page?: number;
  limit?: number;
};

type SearchRow = {
  id: string;
  total_count: number;
};

type JoinedListingRow = {
  id: string;
  reference: string;
  slug: string;
  title: string;
  description: string;
  listing_type: ListingType;
  property_kind: PropertyKind;
  property_type: PropertyType;
  status: ListingStatus;
  source: string;
  locality: string | null;
  price_minor: number | null;
  currency: string;
  price_period: PricePeriod;
  price_on_request: boolean;
  bedrooms: number | null;
  bathrooms: number | null;
  land_area_sqm: number | null;
  building_area_sqm: number | null;
  highlights: string[];
  amenities: string[];
  year_built: number | null;
  is_featured: boolean;
  publisher_verified: boolean;
  view_count: number;
  inquiry_count: number;
  published_at: string | null;
  created_at: string;
  region_id: string;
  division_id: string | null;
  subdivision_id: string | null;
  agent_id: string | null;
  owner_id: string | null;
  managed_by: string | null;
  created_by: string | null;
  regions: { name: string; slug: string } | null;
  agent_profiles: {
    display_name: string;
    public_email: string | null;
    public_phone: string | null;
  } | null;
  listing_media: {
    id: string;
    storage_path: string;
    alt_text: string;
    caption: string | null;
    is_primary: boolean;
    position: number;
  }[];
};

const CARD_SELECT = `
  id, reference, slug, title, description, highlights, amenities, year_built,
  listing_type, property_kind, property_type, status, source,
  locality, price_minor, currency, price_period, price_on_request, bedrooms, bathrooms,
  land_area_sqm, building_area_sqm, is_featured, publisher_verified, published_at, created_at,
  region_id, division_id, subdivision_id, agent_id, owner_id, managed_by, created_by,
  regions (name, slug),
  agent_profiles (display_name, public_email, public_phone),
  listing_media (id, storage_path, alt_text, caption, is_primary, position)
`;

const DETAIL_SELECT = `${CARD_SELECT}, view_count, inquiry_count`;

function mediaUrl(path: string): string {
  return publicStorageUrl("property-media", path);
}

function imagesFrom(row: JoinedListingRow): ListingImage[] {
  return [...row.listing_media]
    .sort((a, b) => Number(b.is_primary) - Number(a.is_primary) || a.position - b.position)
    .map((image) => ({
      id: image.id,
      path: image.storage_path,
      url: mediaUrl(image.storage_path),
      alt: image.alt_text,
      caption: image.caption,
      isPrimary: image.is_primary,
      position: image.position,
    }));
}

function cardFrom(row: JoinedListingRow): ListingCardModel {
  const images = imagesFrom(row);
  return {
    id: row.id,
    reference: row.reference,
    slug: row.slug,
    title: row.title,
    listingType: row.listing_type,
    propertyKind: row.property_kind,
    propertyType: row.property_type,
    status: row.status,
    priceMinor: row.price_minor,
    currency: row.currency,
    pricePeriod: row.price_period,
    priceOnRequest: row.price_on_request,
    bedrooms: row.bedrooms,
    bathrooms: row.bathrooms,
    landAreaSqm: row.land_area_sqm,
    buildingAreaSqm: row.building_area_sqm,
    locality: row.locality,
    regionName: row.regions?.name ?? "Cameroon",
    regionSlug: row.regions?.slug ?? "",
    imageUrl: images[0]?.url ?? null,
    isFeatured: row.is_featured,
    publisherVerified: row.publisher_verified,
    publishedAt: row.published_at,
    createdAt: row.created_at,
    agentName: row.agent_profiles?.display_name ?? null,
  };
}

export async function searchListings(filters: ListingFilters): Promise<{
  items: ListingCardModel[];
  total: number;
}> {
  const page = filters.page ?? 1;
  const limit = filters.limit ?? 12;
  const { data, error } = await supabase.rpc("search_property_listings", {
    p_query: filters.query?.trim() || undefined,
    p_region_id: filters.regionId || undefined,
    p_division_id: filters.divisionId || undefined,
    p_subdivision_id: filters.subdivisionId || undefined,
    p_listing_type: filters.listingType,
    p_property_kind: filters.propertyKind,
    p_property_type: filters.propertyType,
    p_min_price: filters.minPrice,
    p_max_price: filters.maxPrice,
    p_min_bedrooms: filters.minBedrooms,
    p_min_bathrooms: filters.minBathrooms,
    p_currency: filters.currency,
    p_verified_only: filters.verifiedOnly,
    p_sort: filters.sort ?? "newest",
    p_limit: limit,
    p_offset: (page - 1) * limit,
    p_locale: "en",
    p_statuses: ["published"],
  });
  if (error) throw error;
  const rows = (data ?? []) as SearchRow[];
  if (rows.length === 0) return { items: [], total: 0 };

  const ids = rows.map((row) => row.id);
  const { data: detailRows, error: detailError } = await supabase
    .from("property_listings")
    .select(CARD_SELECT)
    .in("id", ids)
    .eq("status", "published");
  if (detailError) throw detailError;

  const byId = new Map(
    ((detailRows ?? []) as unknown as JoinedListingRow[]).map((row) => [row.id, cardFrom(row)]),
  );
  const items = rows
    .map((row) => byId.get(row.id))
    .filter((item): item is ListingCardModel => Boolean(item));
  return { items, total: rows[0]?.total_count ?? items.length };
}

export async function loadListingsByIds(ids: readonly string[]): Promise<ListingCardModel[]> {
  if (ids.length === 0) return [];
  const { data, error } = await supabase
    .from("property_listings")
    .select(CARD_SELECT)
    .in("id", [...ids]);
  if (error) throw error;
  const order = new Map(ids.map((id, index) => [id, index]));
  return ((data ?? []) as unknown as JoinedListingRow[])
    .map(cardFrom)
    .sort((a, b) => (order.get(a.id) ?? 0) - (order.get(b.id) ?? 0));
}

export async function loadFeaturedListings(limit = 6): Promise<ListingCardModel[]> {
  const { data, error } = await supabase
    .from("property_listings")
    .select(CARD_SELECT)
    .eq("status", "published")
    .order("is_featured", { ascending: false })
    .order("published_at", { ascending: false })
    .limit(limit);
  if (error) throw error;
  return ((data ?? []) as unknown as JoinedListingRow[]).map(cardFrom);
}

export async function loadListing(id: string): Promise<ListingDetailModel | null> {
  const { data, error } = await supabase
    .from("property_listings")
    .select(DETAIL_SELECT)
    .eq("id", id)
    .maybeSingle();
  if (error) throw error;
  if (!data) return null;
  const row = data as unknown as JoinedListingRow;
  const card = cardFrom(row);
  const { data: location } = await supabase
    .from("listing_locations_api")
    .select("latitude, longitude, precision_metres")
    .eq("listing_id", id)
    .maybeSingle();
  return {
    ...card,
    description: row.description,
    highlights: row.highlights ?? [],
    amenities: row.amenities ?? [],
    images: imagesFrom(row),
    agentId: row.agent_id,
    agentPhone: row.agent_profiles?.public_phone ?? null,
    agentEmail: row.agent_profiles?.public_email ?? null,
    regionId: row.region_id,
    divisionId: row.division_id,
    subdivisionId: row.subdivision_id,
    location:
      location?.latitude != null && location.longitude != null
        ? {
            latitude: location.latitude,
            longitude: location.longitude,
            precisionMetres: location.precision_metres ?? 0,
          }
        : null,
    viewCount: row.view_count,
    inquiryCount: row.inquiry_count,
    source: row.source,
    ownerId: row.owner_id,
    managedBy: row.managed_by,
    createdBy: row.created_by,
  };
}

export async function recordListingView(id: string): Promise<void> {
  try {
    // The digest is what makes the RPC de-duplicate; without it every mount
    // counted as a new view.
    await supabase.rpc("record_listing_view", {
      p_listing_id: id,
      p_visitor_digest: await installId(),
    });
  } catch {
    // A view counter is not worth blocking the page for.
  }
}

export async function loadRegions(): Promise<Region[]> {
  const { data, error } = await supabase.from("regions").select("*").order("sort_order");
  if (error) throw error;
  return data ?? [];
}

export async function loadDivisions(regionId: string): Promise<Division[]> {
  if (!regionId) return [];
  const { data, error } = await supabase
    .from("divisions")
    .select("*")
    .eq("region_id", regionId)
    .order("name");
  if (error) throw error;
  return data ?? [];
}

export async function loadSubdivisions(divisionId: string): Promise<Subdivision[]> {
  if (!divisionId) return [];
  const { data, error } = await supabase
    .from("subdivisions")
    .select("*")
    .eq("division_id", divisionId)
    .order("name");
  if (error) throw error;
  return data ?? [];
}

export async function loadMyListings(userId: string): Promise<DashboardListing[]> {
  if (!userId) return [];
  const { data, error } = await supabase
    .from("property_listings")
    .select(`${CARD_SELECT}, listing_submissions (id, status)`)
    .or(`owner_id.eq.${userId},managed_by.eq.${userId},created_by.eq.${userId}`)
    .order("updated_at", { ascending: false });
  if (error) throw error;
  return (
    (data ?? []) as unknown as (JoinedListingRow & {
      listing_submissions: {
        id: string;
        status: DashboardListing["submissionStatus"];
      }[];
    })[]
  ).map((row) => {
    const submission = row.listing_submissions?.[0] ?? null;
    return {
      ...cardFrom(row),
      description: row.description ?? "",
      highlights: row.highlights ?? [],
      amenities: row.amenities ?? [],
      yearBuilt: row.year_built ?? null,
      regionId: row.region_id,
      divisionId: row.division_id,
      subdivisionId: row.subdivision_id,
      source: row.source,
      ownerId: row.owner_id,
      managedBy: row.managed_by,
      agentId: row.agent_id,
      createdBy: row.created_by,
      submissionStatus: submission?.status ?? null,
      submissionId: submission?.id ?? null,
    };
  });
}

export async function loadDashboardListing(id: string): Promise<DashboardListing | null> {
  const { data, error } = await supabase
    .from("property_listings")
    .select(`${DETAIL_SELECT}, listing_submissions (id, status)`)
    .eq("id", id)
    .maybeSingle();
  if (error) throw error;
  if (!data) return null;
  const row = data as unknown as JoinedListingRow & {
    listing_submissions: {
      id: string;
      status: DashboardListing["submissionStatus"];
    }[];
  };
  const submission = row.listing_submissions?.[0] ?? null;
  return {
    ...cardFrom(row),
    description: row.description ?? "",
    highlights: row.highlights ?? [],
    amenities: row.amenities ?? [],
    yearBuilt: row.year_built ?? null,
    regionId: row.region_id,
    divisionId: row.division_id,
    subdivisionId: row.subdivision_id,
    source: row.source,
    ownerId: row.owner_id,
    managedBy: row.managed_by,
    agentId: row.agent_id,
    createdBy: row.created_by,
    submissionStatus: submission?.status ?? null,
    submissionId: submission?.id ?? null,
  };
}

export async function loadListingMedia(listingId: string): Promise<ListingImage[]> {
  const { data, error } = await supabase
    .from("listing_media")
    .select("id, storage_path, alt_text, caption, is_primary, position")
    .eq("listing_id", listingId)
    .order("is_primary", { ascending: false })
    .order("position");
  if (error) throw error;
  return (data ?? []).map((image) => ({
    id: image.id,
    path: image.storage_path,
    url: mediaUrl(image.storage_path),
    alt: image.alt_text,
    caption: image.caption,
    isPrimary: image.is_primary,
    position: image.position,
  }));
}

export async function loadListingPrivateDetails(id: string): Promise<{
  exactAddress: string | null;
  exactLongitude: number | null;
  exactLatitude: number | null;
  ownerName: string | null;
  ownerPhone: string | null;
  ownerEmail: string | null;
  internalNotes: string | null;
} | null> {
  const { data, error } = await supabase
    .from("listing_private_details_api")
    .select("*")
    .eq("listing_id", id)
    .maybeSingle();
  if (error || !data) return null;
  return {
    exactAddress: data.exact_address,
    exactLongitude: data.exact_longitude,
    exactLatitude: data.exact_latitude,
    ownerName: data.owner_name,
    ownerPhone: data.owner_phone,
    ownerEmail: data.owner_email,
    internalNotes: data.internal_notes,
  };
}

function slugify(value: string): string {
  const base = value
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 120);
  return base || "property";
}

async function uniqueSlug(title: string): Promise<string> {
  const base = slugify(title);
  for (let attempt = 0; attempt < 8; attempt += 1) {
    const candidate = attempt === 0 ? base : `${base}-${Math.random().toString(36).slice(2, 7)}`;
    const { data } = await supabase
      .from("property_listings")
      .select("id")
      .eq("slug", candidate)
      .maybeSingle();
    if (!data) return candidate;
  }
  return `${base}-${Date.now().toString(36)}`;
}

function nullIfBlank(value: string): string | null {
  const trimmed = value.trim();
  return trimmed ? trimmed : null;
}

function numberOrNull(value: string): number | null {
  if (!value.trim()) return null;
  const parsed = Number(value.replace(/[\s\u00a0,]/g, ""));
  return Number.isFinite(parsed) ? parsed : null;
}

function integerOrNull(value: string): number | null {
  const parsed = numberOrNull(value);
  return parsed === null ? null : Math.trunc(parsed);
}

function splitLines(value: string): string[] {
  return value
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);
}

function listingColumns(values: ListingFormValues) {
  return {
    title: values.title.trim(),
    description: values.description.trim(),
    listing_type: values.listingType,
    property_kind: values.propertyKind,
    property_type: values.propertyType,
    region_id: values.regionId,
    division_id: nullIfBlank(values.divisionId),
    subdivision_id: nullIfBlank(values.subdivisionId),
    locality: nullIfBlank(values.locality),
    highlights: splitLines(values.highlights),
    amenities: splitLines(values.amenities),
    price_minor: values.priceOnRequest ? null : integerOrNull(values.price),
    price_period: values.pricePeriod,
    price_on_request: values.priceOnRequest,
    land_area_sqm: integerOrNull(values.landAreaSqm),
    building_area_sqm: integerOrNull(values.buildingAreaSqm),
    bedrooms: integerOrNull(values.bedrooms),
    bathrooms: integerOrNull(values.bathrooms),
    year_built: integerOrNull(values.yearBuilt),
  };
}

async function writePrivateDetails(listingId: string, values: ListingFormValues): Promise<void> {
  const hasCoordinates = values.longitude !== "" && values.latitude !== "";
  const hasAny =
    hasCoordinates ||
    values.exactAddress !== "" ||
    values.ownerName !== "" ||
    values.ownerPhone !== "" ||
    values.ownerEmail !== "" ||
    values.internalNotes !== "";
  if (!hasAny) return;
  const { error } = await supabase.rpc("set_listing_private_details", {
    p_listing_id: listingId,
    p_longitude: hasCoordinates ? Number(values.longitude) : undefined,
    p_latitude: hasCoordinates ? Number(values.latitude) : undefined,
    p_exact_address: nullIfBlank(values.exactAddress) ?? undefined,
    p_owner_name: nullIfBlank(values.ownerName) ?? undefined,
    p_owner_phone: nullIfBlank(values.ownerPhone) ?? undefined,
    p_owner_email: nullIfBlank(values.ownerEmail) ?? undefined,
    p_internal_notes: nullIfBlank(values.internalNotes) ?? undefined,
  });
  if (error) throw error;
}

export async function createListing(input: {
  values: ListingFormValues;
  userId: string;
  agentProfileId: string | null;
  kind: "landlord" | "agent";
}): Promise<string> {
  const slug = await uniqueSlug(input.values.title);
  const { data, error } = await supabase
    .from("property_listings")
    .insert({
      ...listingColumns(input.values),
      slug,
      status: "draft",
      owner_id: input.kind === "landlord" ? input.userId : null,
      managed_by: input.kind === "agent" ? input.userId : null,
      agent_id: input.kind === "agent" ? input.agentProfileId : null,
    })
    .select("id")
    .single();
  if (error || !data) throw error ?? new Error("The listing could not be created.");
  await writePrivateDetails(data.id, input.values);
  return data.id;
}

export async function updateListing(input: {
  listingId: string;
  values: ListingFormValues;
}): Promise<void> {
  const { error } = await supabase
    .from("property_listings")
    .update(listingColumns(input.values))
    .eq("id", input.listingId);
  if (error) throw error;
  await writePrivateDetails(input.listingId, input.values);
}

const LISTING_IMAGE_REQUIRED =
  "Add at least 1 photograph before submitting or publishing this listing.";

async function assertListingHasImage(listingId: string): Promise<void> {
  const { count, error } = await supabase
    .from("listing_media")
    .select("id", { count: "exact", head: true })
    .eq("listing_id", listingId);
  if (error) throw error;
  if (!count) throw new Error(LISTING_IMAGE_REQUIRED);
}

export async function submitListingForReview(input: {
  listingId: string;
  userId: string;
  fullName: string;
  email: string | null;
  phone: string | null;
  notes?: string;
}): Promise<void> {
  await assertListingHasImage(input.listingId);
  const { data: open } = await supabase
    .from("listing_submissions")
    .select("id")
    .eq("listing_id", input.listingId)
    .eq("status", "pending_review")
    .maybeSingle();
  if (open) throw new Error("This listing is already waiting for review.");

  const { error: submissionError } = await supabase.from("listing_submissions").insert({
    listing_id: input.listingId,
    status: "pending_review",
    submitted_by: input.userId,
    submitter_name: input.fullName.slice(0, 200),
    submitter_email: input.email,
    submitter_phone: input.phone,
    notes: input.notes?.trim() ? input.notes.trim().slice(0, 4000) : null,
  });
  if (submissionError) throw submissionError;

  const { error: statusError } = await supabase
    .from("property_listings")
    .update({ status: "pending_review" })
    .eq("id", input.listingId);
  if (statusError) throw statusError;
}

export async function publishVerifiedListing(listingId: string): Promise<void> {
  await assertListingHasImage(listingId);
  const { error } = await supabase.functions.invoke("publish-verified-listing", {
    body: { listingId },
  });
  if (error) throw new Error(error.message || "The listing could not be published.");
}

export async function archiveListing(listingId: string): Promise<void> {
  const { error } = await supabase
    .from("property_listings")
    .update({ status: "archived" })
    .eq("id", listingId);
  if (error) throw error;
}

export async function restoreListingToDraft(listingId: string): Promise<void> {
  const { error } = await supabase
    .from("property_listings")
    .update({ status: "draft" })
    .eq("id", listingId);
  if (error) throw error;
}

export async function removeListingImage(mediaId: string): Promise<void> {
  const { data, error } = await supabase
    .from("listing_media")
    .select("storage_path")
    .eq("id", mediaId)
    .maybeSingle();
  if (error) throw error;
  const { error: deleteError } = await supabase.from("listing_media").delete().eq("id", mediaId);
  if (deleteError) throw deleteError;
  if (data?.storage_path) {
    await supabase.storage.from("property-media").remove([data.storage_path]);
  }
}

export async function setPrimaryImage(listingId: string, mediaId: string): Promise<void> {
  const { error: demote } = await supabase
    .from("listing_media")
    .update({ is_primary: false })
    .eq("listing_id", listingId);
  if (demote) throw demote;
  const { error } = await supabase
    .from("listing_media")
    .update({ is_primary: true })
    .eq("id", mediaId);
  if (error) throw error;
}

export function listingStatusLabel(status: ListingStatus): string {
  return status.replace(/_/g, " ").replace(/\b\w/g, (character) => character.toUpperCase());
}
