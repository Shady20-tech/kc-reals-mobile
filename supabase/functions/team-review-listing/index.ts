import { fail, json, optionalText, preflight, text } from "../_shared/http.ts";
import { callerFrom, isAdmin, serviceClient } from "../_shared/supabase.ts";
import type { Database } from "../../../src/lib/database.types.ts";

type SubmissionStatus = Database["public"]["Enums"]["submission_status"];
const DECISIONS = ["approved", "rejected", "changes_requested"] as const;

Deno.serve(async (request) => {
  const options = preflight(request);
  if (options) return options;
  if (request.method !== "POST") return fail("method_not_allowed", 405);

  try {
    const caller = await callerFrom(request);
    if (!caller) return fail("unauthenticated", 401);
    if (!isAdmin(caller.role)) return fail("forbidden", 403);

    const body = await request.json();
    const submissionId = text(body.submissionId, 40);
    const decision = text(body.decision, 30);
    const notes = optionalText(body.notes, 4000);
    const publish = body.publish === true;

    if (!/^[0-9a-f-]{36}$/i.test(submissionId)) return fail("invalid_submission");
    if (!(DECISIONS as readonly string[]).includes(decision)) {
      return fail("invalid_decision");
    }
    const decided = decision as SubmissionStatus;
    if ((decided === "rejected" || decided === "changes_requested") && (!notes || notes.length < 3)) {
      return fail("reason_required");
    }

    const admin = serviceClient();
    const { data: submission, error } = await admin
      .from("listing_submissions")
      .select("id, listing_id, status")
      .eq("id", submissionId)
      .maybeSingle();
    if (error) throw error;
    if (!submission) return fail("not_found", 404);
    if (submission.status !== "pending_review") return fail("already_decided", 409);

    const { error: updateError } = await admin
      .from("listing_submissions")
      .update({
        status: decided,
        reviewed_by: caller.id,
        reviewed_at: new Date().toISOString(),
        review_notes: notes,
      })
      .eq("id", submissionId);
    if (updateError) throw updateError;

    if (decided === "approved" && publish) {
      const { error: publishError } = await admin
        .from("property_listings")
        .update({ status: "published" })
        .eq("id", submission.listing_id)
        .eq("status", "pending_review");
      if (publishError) throw publishError;
    }

    if (decided === "rejected" || decided === "changes_requested") {
      const { error: draftError } = await admin
        .from("property_listings")
        .update({ status: "draft" })
        .eq("id", submission.listing_id)
        .eq("status", "pending_review");
      if (draftError) throw draftError;
    }

    return json({ ok: true });
  } catch (cause) {
    console.error("team-review-listing", cause);
    return fail("review_failed", 500);
  }
});
