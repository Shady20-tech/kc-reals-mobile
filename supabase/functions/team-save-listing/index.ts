import { fail, json, optionalText, preflight, text } from "../_shared/http.ts";
import { callerFrom, isAdmin, serviceClient } from "../_shared/supabase.ts";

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
    listing_type: text(values.listingType, 20),
    property_kind: text(values.propertyKind, 30),
    property_type: text(values.propertyType, 30),
    region_id: text(values.regionId, 40),
    division_id: optionalText(values.divisionId, 40),
    subdivision_id: optionalText(values.subdivisionId, 40),
    locality: optionalText(values.locality, 160),
    highlights: list(values.highlights),
    amenities: list(values.amenities),
    price_minor: onRequest ? null : int(values.price),
    price_period: text(values.pricePeriod, 20) || "total",
    price_on_request: onRequest,
    land_area_sqm: int(values.landAreaSqm),
    building_area_sqm: int(values.buildingAreaSqm),
    bedrooms: int(values.bedrooms),
    bathrooms: int(values.bathrooms),
    year_built: int(values.yearBuilt),
  };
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
    p_longitude: hasCoordinates ? Number(longitude) : null,
    p_latitude: hasCoordinates ? Number(latitude) : null,
    p_exact_address: optionalText(values.exactAddress, 300),
    p_owner_name: optionalText(values.ownerName, 200),
    p_owner_phone: optionalText(values.ownerPhone, 40),
    p_owner_email: optionalText(values.ownerEmail, 254),
    p_owner_notes: null,
    p_internal_notes: optionalText(values.internalNotes, 4000),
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
      if (!payload.title || !payload.description || !payload.region_id) return fail("invalid_listing");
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
      return json({ listingId: data.id });
    }

    if (!listingId || !/^[0-9a-f-]{36}$/i.test(listingId)) return fail("invalid_listing_id");

    if (!(await ownsListing(admin, listingId, caller.id))) {
      return fail("not_your_listing", 403);
    }

    if (action === "update") {
      const payload = columns(values);
      if (!payload.title || !payload.description || !payload.region_id) return fail("invalid_listing");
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
      return json({ listingId });
    }

    if (action === "set_status") {
      const status = text(body.status, 30);
      if (!["draft", "pending_review", "published", "under_offer", "sold", "rented", "archived"].includes(status)) {
        return fail("invalid_status");
      }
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
