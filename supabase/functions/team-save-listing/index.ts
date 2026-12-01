import { recordAudit } from "../_shared/audit.ts";
import { fail, json, optionalText, preflight, text } from "../_shared/http.ts";
import { callerFrom, isAdmin, serviceClient } from "../_shared/supabase.ts";
import type { Database } from "../../../src/lib/database.types.ts";

type ListingType = Database["public"]["Enums"]["listing_type"];
type PropertyKind = Database["public"]["Enums"]["listing_property_kind"];
type PropertyType = Database["public"]["Enums"]["property_type"];
type PricePeriod = Database["public"]["Enums"]["price_period"];
type ListingStatus = Database["public"]["Enums"]["listing_status"];

const LISTING_TYPES = ["sale", "rent", "lease", "short_term"] as const satisfies readonly ListingType[];
const PROPERTY_KINDS = [
  "house", "apartment", "villa", "duplex", "studio", "bungalow", "land", "farm",
  "office", "shop", "warehouse", "hotel", "guesthouse", "restaurant", "mixed_use", "other",
] as const satisfies readonly PropertyKind[];
const PROPERTY_TYPES = ["residential", "commercial", "industrial"] as const satisfies readonly PropertyType[];
const PRICE_PERIODS = ["total", "monthly", "quarterly", "yearly", "weekly", "nightly"] as const satisfies readonly PricePeriod[];
const LISTING_STATUSES = [
  "draft", "pending_review", "published", "under_offer", "sold", "rented", "archived",
] as const satisfies readonly ListingStatus[];

/** Narrows a client-supplied string to a schema enum, or null when it is not one. */
function oneOf<T extends string>(value: string, allowed: readonly T[]): T | null {
  return (allowed as readonly string[]).includes(value) ? (value as T) : null;
}

function slugify(value: string): string {
  return value
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 120) || "property";
}

function num(value: unknown): number | null {
  if (value === null || value === undefined || value === "") return null;
  const parsed = Number(String(value).replace(/[^\d.-]/g, ""));
  return Number.isFinite(parsed) ? parsed : null;
}

function int(value: unknown): number | null {
  const parsed = num(value);
  return parsed === null ? null : Math.trunc(parsed);
}

function list(value: unknown): string[] {
  if (Array.isArray(value)) return value.map(String).map((item) => item.trim()).filter(Boolean);
  return text(value, 4000)
    .split(/\r?\n/)
    .map((item) => item.trim())
    .filter(Boolean);
}

function columns(values: Record<string, unknown>) {
  const onRequest = values.priceOnRequest === true;
  return {
    title: text(values.title, 200),
    description: text(values.description, 20000),
    listing_type: oneOf(text(values.listingType, 20), LISTING_TYPES),
    property_kind: oneOf(text(values.propertyKind, 30), PROPERTY_KINDS),
    property_type: oneOf(text(values.propertyType, 30), PROPERTY_TYPES),
    region_id: text(values.regionId, 40),
    division_id: optionalText(values.divisionId, 40),
    subdivision_id: optionalText(values.subdivisionId, 40),
    locality: optionalText(values.locality, 160),
    highlights: list(values.highlights),
    amenities: list(values.amenities),
    price_minor: onRequest ? null : int(values.price),
    price_period: oneOf(text(values.pricePeriod, 20) || "total", PRICE_PERIODS),
    price_on_request: onRequest,
    land_area_sqm: int(values.landAreaSqm),
    building_area_sqm: int(values.buildingAreaSqm),
    bedrooms: int(values.bedrooms),
    bathrooms: int(values.bathrooms),
    year_built: int(values.yearBuilt),
  };
}

/** A create or update needs every enum column to have been a real member. */
type ValidColumns = ReturnType<typeof columns> & {
  listing_type: ListingType;
  property_kind: PropertyKind;
  property_type: PropertyType;
  price_period: PricePeriod;
};

function validColumns(payload: ReturnType<typeof columns>): payload is ValidColumns {
  return Boolean(
    payload.title &&
      payload.description &&
      payload.region_id &&
      payload.listing_type &&
      payload.property_kind &&
      payload.property_type &&
      payload.price_period,
  );
}

async function uniqueSlug(admin: ReturnType<typeof serviceClient>, title: string): Promise<string> {
  const base = slugify(title);
  for (let attempt = 0; attempt < 8; attempt += 1) {
    const candidate = attempt === 0 ? base : `${base}-${crypto.randomUUID().slice(0, 6)}`;
    const { data } = await admin.from("property_listings").select("id").eq("slug", candidate).maybeSingle();
    if (!data) return candidate;
  }
  return `${base}-${Date.now().toString(36)}`;
}

async function ownsListing(
  admin: ReturnType<typeof serviceClient>,
  listingId: string,
  callerId: string,
): Promise<boolean> {
  const { data, error } = await admin
    .from("property_listings")
    .select("owner_id, managed_by, created_by")
    .eq("id", listingId)
    .maybeSingle();
  if (error) throw error;
  if (!data) return false;
  return (
    data.owner_id === callerId ||
    data.managed_by === callerId ||
    data.created_by === callerId
  );
}

async function privateDetails(
  admin: ReturnType<typeof serviceClient>,
  listingId: string,
  values: Record<string, unknown>,
): Promise<void> {
  const longitude = text(values.longitude, 30);
  const latitude = text(values.latitude, 30);
  const hasCoordinates = Boolean(longitude && latitude);
  const hasAny =
    hasCoordinates ||
    text(values.exactAddress, 300) ||
    text(values.ownerName, 200) ||
    text(values.ownerPhone, 40) ||
    text(values.ownerEmail, 254) ||
    text(values.internalNotes, 4000);
  if (!hasAny) return;
  const { error } = await admin.rpc("set_listing_private_details", {
    p_listing_id: listingId,
    p_longitude: hasCoordinates ? Number(longitude) : undefined,
    p_latitude: hasCoordinates ? Number(latitude) : undefined,
    p_exact_address: optionalText(values.exactAddress, 300) ?? undefined,
    p_owner_name: optionalText(values.ownerName, 200) ?? undefined,
    p_owner_phone: optionalText(values.ownerPhone, 40) ?? undefined,
    p_owner_email: optionalText(values.ownerEmail, 254) ?? undefined,
    p_owner_notes: undefined,
    p_internal_notes: optionalText(values.internalNotes, 4000) ?? undefined,
  });
  if (error) throw error;
}

Deno.serve(async (request) => {
  const options = preflight(request);
  if (options) return options;
  if (request.method !== "POST") return fail("method_not_allowed", 405);

  try {
    const caller = await callerFrom(request);
    if (!caller) return fail("unauthenticated", 401);
    if (!isAdmin(caller.role)) return fail("forbidden", 403);

    const body = await request.json();
    const action = text(body.action, 30);
    const listingId = optionalText(body.listingId, 40);
    const values = (body.values ?? {}) as Record<string, unknown>;
    const admin = serviceClient();

    if (action === "create") {
      const payload = columns(values);
      if (!validColumns(payload)) return fail("invalid_listing");
      if (!payload.price_on_request && payload.price_minor === null) return fail("invalid_listing");
      const slug = await uniqueSlug(admin, payload.title);
      const { data, error } = await admin
        .from("property_listings")
        .insert({
          ...payload,
          slug,
          status: "draft",
          source: "admin",
          created_by: caller.id,
          managed_by: caller.id,
        })
        .select("id")
        .single();
      if (error || !data) throw error ?? new Error("create_failed");
      await privateDetails(admin, data.id, values);
      await recordAudit(admin, {
        actorId: caller.id,
        action: "listing_created",
        entityType: "property_listing",
        entityId: data.id,
        metadata: { source: "mobile" },
      });
      return json({ listingId: data.id });
    }

    if (!listingId || !/^[0-9a-f-]{36}$/i.test(listingId)) return fail("invalid_listing_id");

    if (!(await ownsListing(admin, listingId, caller.id))) {
      return fail("not_your_listing", 403);
    }

    if (action === "update") {
      const payload = columns(values);
      if (!validColumns(payload)) return fail("invalid_listing");
      if (!payload.price_on_request && payload.price_minor === null) return fail("invalid_listing");
      const { data: updated, error } = await admin
        .from("property_listings")
        .update(payload)
        .eq("id", listingId)
        .select("id")
        .maybeSingle();
      if (error) throw error;
      if (!updated) return fail("not_found", 404);
      await privateDetails(admin, listingId, values);
      await recordAudit(admin, {
        actorId: caller.id,
        action: "listing_updated",
        entityType: "property_listing",
        entityId: listingId,
        metadata: { source: "mobile" },
      });
      return json({ listingId });
    }

    if (action === "set_status") {
      const status = oneOf(text(body.status, 30), LISTING_STATUSES);
      if (!status) return fail("invalid_status");
      if (status === "pending_review" || status === "published") {
        const { count, error: mediaError } = await admin
          .from("listing_media")
          .select("id", { count: "exact", head: true })
          .eq("listing_id", listingId);
        if (mediaError) throw mediaError;
        if (!count) return fail("listing_requires_image", 400);
      }
      const { data: updated, error } = await admin
        .from("property_listings")
        .update({ status })
        .eq("id", listingId)
        .select("id")
        .maybeSingle();
      if (error) throw error;
      if (!updated) return fail("not_found", 404);
      await recordAudit(admin, {
        actorId: caller.id,
        action: "listing_status_changed",
        entityType: "property_listing",
        entityId: listingId,
        metadata: { to: status, source: "mobile" },
      });
      return json({ listingId });
    }

    if (action === "attach_media") {
      const media = (body.media ?? {}) as Record<string, unknown>;
      const storagePath = text(media.storagePath, 500);
      if (!storagePath) return fail("invalid_media");
      const { error } = await admin.from("listing_media").insert({
        listing_id: listingId,
        storage_path: storagePath,
        alt_text: text(media.altText, 300) || "Property photograph",
        position: int(media.position) ?? 0,
        is_primary: media.isPrimary === true,
        width: int(media.width),
        height: int(media.height),
      });
      if (error) throw error;
      return json({ listingId });
    }

    if (action === "remove_media") {
      const mediaId = text(body.mediaId, 40);
      const { data: media } = await admin
        .from("listing_media")
        .select("storage_path")
        .eq("id", mediaId)
        .eq("listing_id", listingId)
        .maybeSingle();
      const { error } = await admin.from("listing_media").delete().eq("id", mediaId).eq("listing_id", listingId);
      if (error) throw error;
      if (media?.storage_path) await admin.storage.from("property-media").remove([media.storage_path]);
      return json({ listingId });
    }

    if (action === "set_primary") {
      const mediaId = text(body.mediaId, 40);
      const { data: target } = await admin
        .from("listing_media")
        .select("id")
        .eq("id", mediaId)
        .eq("listing_id", listingId)
        .maybeSingle();
      if (!target) return fail("not_found", 404);
      const { error: demote } = await admin.from("listing_media").update({ is_primary: false }).eq("listing_id", listingId);
      if (demote) throw demote;
      const { error } = await admin.from("listing_media").update({ is_primary: true }).eq("id", mediaId).eq("listing_id", listingId);
      if (error) throw error;
      return json({ listingId });
    }

    return fail("invalid_action");
  } catch (cause) {
    console.error("team-save-listing", cause);
    return fail("save_failed", 500);
  }
});
