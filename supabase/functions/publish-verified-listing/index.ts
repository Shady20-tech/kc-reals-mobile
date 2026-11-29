import { recordAudit } from "../_shared/audit.ts";
import { fail, json, preflight, text } from "../_shared/http.ts";
import { approvedMembership, callerFrom, serviceClient } from "../_shared/supabase.ts";

Deno.serve(async (request) => {
  const options = preflight(request);
  if (options) return options;
  if (request.method !== "POST") return fail("method_not_allowed", 405);

  try {
    const caller = await callerFrom(request);
    if (!caller) return fail("unauthenticated", 401);

    const body = await request.json();
    const listingId = text(body.listingId, 40);
    if (!/^[0-9a-f-]{36}$/i.test(listingId)) return fail("invalid_listing");

    const reviewerId = Deno.env.get("VERIFIED_AUTO_REVIEWER_ID") ?? "";
    if (!/^[0-9a-f-]{36}$/i.test(reviewerId)) {
      return fail("not_configured", 503);
    }

    const membership = await approvedMembership(serviceClient(), caller.id);
    if (!membership || !membership.verified_at) return fail("verified_publisher_required", 403);

    const admin = serviceClient();
    const { data: reviewer } = await admin
      .from("profiles")
      .select("role")
      .eq("id", reviewerId)
      .maybeSingle();
    if (reviewer?.role !== "super_admin") return fail("not_configured", 503);

    const { data: listing, error } = await admin
      .from("property_listings")
      .select("id, owner_id, managed_by, agent_id, agent_profiles (user_id), status, source")
      .eq("id", listingId)
      .maybeSingle();
    if (error) throw error;
    if (!listing) return fail("not_found", 404);

    const agentUserId =
      (listing.agent_profiles as { user_id?: string | null } | null)?.user_id ?? null;
    const owns =
      listing.owner_id === caller.id ||
      listing.managed_by === caller.id ||
      agentUserId === caller.id;
    if (!owns) return fail("forbidden", 403);
    if (listing.status !== "draft" && listing.status !== "rejected") {
      return fail("not_publishable", 409);
    }

    const { count: imageCount, error: mediaError } = await admin
      .from("listing_media")
      .select("id", { count: "exact", head: true })
      .eq("listing_id", listingId);
    if (mediaError) throw mediaError;
    if (!imageCount) return fail("listing_requires_image", 400);

    if (listing.status === "rejected") {
      const { error: reopenError } = await admin
        .from("property_listings")
        .update({ status: "draft" })
        .eq("id", listingId);
      if (reopenError) throw reopenError;
    }

    const now = new Date().toISOString();
    const { data: existing } = await admin
      .from("listing_submissions")
      .select("id")
      .eq("listing_id", listingId)
      .in("status", ["pending_review", "approved"])
      .maybeSingle();

    if (existing) {
      const { error: updateError } = await admin
        .from("listing_submissions")
        .update({
          status: "approved",
          reviewed_by: reviewerId,
          reviewed_at: now,
          review_notes: "Auto-approved for a verified publisher.",
        })
        .eq("id", existing.id);
      if (updateError) throw updateError;
    } else {
      const { error: insertError } = await admin.from("listing_submissions").insert({
        listing_id: listingId,
        status: "approved",
        submitted_by: caller.id,
        submitter_name:
          (caller.profile?.full_name as string | null) ?? caller.email ?? "Verified publisher",
        submitter_email: caller.email,
        submitter_phone: (caller.profile?.phone as string | null) ?? null,
        reviewed_by: reviewerId,
        reviewed_at: now,
        review_notes: "Auto-approved for a verified publisher.",
      });
      if (insertError) throw insertError;
    }

    const { error: publishError } = await admin
      .from("property_listings")
      .update({ status: "published" })
      .eq("id", listingId);
    if (publishError) throw publishError;

    await recordAudit(admin, {
      actorId: caller.id,
      action: "property_auto_published",
      entityType: "property_listing",
      entityId: listingId,
      metadata: { reviewerId },
    });

    return json({ ok: true });
  } catch (cause) {
    console.error("publish-verified-listing", cause);
    return fail("publish_failed", 500);
  }
});
