import { fail, json, optionalText, preflight, text } from "../_shared/http.ts";
import { callerFrom, isSuper, serviceClient } from "../_shared/supabase.ts";

Deno.serve(async (request) => {
  const options = preflight(request);
  if (options) return options;
  if (request.method !== "POST") return fail("method_not_allowed", 405);

  try {
    const caller = await callerFrom(request);
    if (!caller) return fail("unauthenticated", 401);
    if (!isSuper(caller.role)) return fail("forbidden", 403);

    const body = await request.json();
    const applicationId = text(body.applicationId, 40);
    const decision = text(body.decision, 30);
    const reason = optionalText(body.reason, 4000);

    if (!/^[0-9a-f-]{36}$/i.test(applicationId)) return fail("invalid_application");
    if (!["approve", "reject", "request_changes"].includes(decision)) return fail("invalid_decision");
    if ((decision === "reject" || decision === "request_changes") && (!reason || reason.length < 3)) {
      return fail("reason_required");
    }

    const admin = serviceClient();
    const { data: application, error } = await admin
      .from("real_estate_kyc_applications")
      .select("id, status, user_id")
      .eq("id", applicationId)
      .maybeSingle();
    if (error) throw error;
    if (!application) return fail("not_found", 404);
    if (!["submitted", "under_review"].includes(application.status)) return fail("already_decided", 409);

    if (decision === "approve") {
      const { error: approveError } = await admin.rpc("approve_kyc_application", {
        p_application_id: applicationId,
        p_reviewer: caller.id,
        p_note: reason ?? undefined,
      });
      if (approveError) throw approveError;
    } else {
      const status = decision === "reject" ? "rejected" : "changes_requested";
      const { error: updateError } = await admin
        .from("real_estate_kyc_applications")
        .update({
          status,
          decision_reason: reason,
          reviewed_by: caller.id,
          reviewed_at: new Date().toISOString(),
        })
        .eq("id", applicationId);
      if (updateError) throw updateError;

      await admin.from("real_estate_kyc_review_events").insert({
        application_id: applicationId,
        action: decision === "reject" ? "rejected" : "changes_requested",
        actor_id: caller.id,
        note: reason,
      });
    }

    return json({ ok: true });
  } catch (cause) {
    console.error("team-review-kyc", cause);
    return fail("review_failed", 500);
  }
});
