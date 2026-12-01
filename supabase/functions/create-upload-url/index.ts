import { fail, json, preflight, text } from "../_shared/http.ts";
import { callerFrom, isAdmin, serviceClient } from "../_shared/supabase.ts";

const BUCKETS = {
  "property-media": { max: 10 * 1024 * 1024, types: ["image/jpeg", "image/png", "image/webp"] },
  "kyc-documents": { max: 10 * 1024 * 1024, types: ["image/jpeg", "image/png", "image/webp", "video/mp4", "video/quicktime", "application/pdf"] },
  // Matches the bucket's own `file_size_limit` (2 MiB). Advertising more made the
  // client accept a file Storage then refused, with nothing the user could act on.
  avatars: { max: 2 * 1024 * 1024, types: ["image/jpeg", "image/png", "image/webp"] },
} as const;

type Bucket = keyof typeof BUCKETS;

Deno.serve(async (request) => {
  const options = preflight(request);
  if (options) return options;
  if (request.method !== "POST") return fail("method_not_allowed", 405);

  try {
    const caller = await callerFrom(request);
    if (!caller) return fail("unauthenticated", 401);

    const body = await request.json();
    const bucket = text(body.bucket, 40) as Bucket;
    const entityId = text(body.entityId, 40);
    const contentType = text(body.contentType, 80).toLowerCase();
    const rawExtension = text(body.extension, 10).toLowerCase().replace(/[^a-z0-9]/g, "");

    const config = BUCKETS[bucket];
    if (!config) return fail("invalid_bucket");
    if (!(config.types as readonly string[]).includes(contentType)) return fail("type_not_allowed");
    if (!/^[0-9a-f-]{36}$/i.test(entityId)) return fail("invalid_entity");
    const extension = rawExtension || (contentType === "application/pdf" ? "pdf" : contentType === "video/mp4" ? "mp4" : "jpg");
    if (extension.length > 5) return fail("invalid_extension");

    const admin = serviceClient();
    let path = "";

    if (bucket === "property-media") {
      const { data: listing } = await admin
        .from("property_listings")
        .select("id, owner_id, managed_by, agent_id, agent_profiles (user_id)")
        .eq("id", entityId)
        .maybeSingle();
      if (!listing) return fail("listing_not_found", 404);
      const agentUserId =
        (listing.agent_profiles as { user_id?: string | null } | null)?.user_id ?? null;
      const allowed =
        isAdmin(caller.role) ||
        listing.owner_id === caller.id ||
        listing.managed_by === caller.id ||
        agentUserId === caller.id;
      if (!allowed) return fail("forbidden", 403);
      path = `listings/${entityId}/${crypto.randomUUID()}.${extension}`;
    }

    if (bucket === "kyc-documents") {
      const { data: application } = await admin
        .from("real_estate_kyc_applications")
        .select("id, user_id, status")
        .eq("id", entityId)
        .maybeSingle();
      if (!application) return fail("application_not_found", 404);
      if (application.user_id !== caller.id) return fail("forbidden", 403);
      if (application.status === "approved") return fail("application_locked", 409);
      path = `applications/${entityId}/${crypto.randomUUID()}.${extension}`;
    }

    if (bucket === "avatars") {
      if (entityId !== caller.id) return fail("forbidden", 403);
      path = `${caller.id}/${crypto.randomUUID()}.${extension}`;
    }

    const { data, error } = await admin.storage.from(bucket).createSignedUploadUrl(path);
    if (error || !data) throw error ?? new Error("signed_upload_failed");

    return json({
      path: data.path ?? path,
      token: data.token,
      signedUrl: data.signedUrl,
      maxBytes: config.max,
    });
  } catch (cause) {
    console.error("create-upload-url", cause);
    return fail("upload_url_failed", 500);
  }
});
