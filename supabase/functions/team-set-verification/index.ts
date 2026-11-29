import { recordAudit } from "../_shared/audit.ts";
import { fail, json, preflight, text } from "../_shared/http.ts";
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
    const membershipId = text(body.membershipId, 40);
    const verified = body.verified === true;
    if (!/^[0-9a-f-]{36}$/i.test(membershipId)) return fail("invalid_membership");

    const admin = serviceClient();
    const { data: membership, error } = await admin
      .from("real_estate_memberships")
      .select("id, status")
      .eq("id", membershipId)
      .maybeSingle();
    if (error) throw error;
    if (!membership) return fail("not_found", 404);
    if (membership.status !== "approved") return fail("not_approved", 409);

    const { error: updateError } = await admin
      .from("real_estate_memberships")
      .update({
        verified_at: verified ? new Date().toISOString() : null,
        verified_by: verified ? caller.id : null,
      })
      .eq("id", membershipId);
    if (updateError) throw updateError;

    await recordAudit(admin, {
      actorId: caller.id,
      action: "membership_verification_changed",
      entityType: "real_estate_membership",
      entityId: membershipId,
      metadata: { verified },
    });

    return json({ ok: true });
  } catch (cause) {
    console.error("team-set-verification", cause);
    return fail("verification_failed", 500);
  }
});
