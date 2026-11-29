import { fail, json, preflight } from "../_shared/http.ts";
import { approvedMembership, callerFrom, serviceClient } from "../_shared/supabase.ts";

function slugify(value: string): string {
  return value
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 100) || "agent";
}

async function uniqueSlug(admin: ReturnType<typeof serviceClient>, base: string): Promise<string> {
  const slug = slugify(base);
  for (let attempt = 0; attempt < 8; attempt += 1) {
    const candidate = attempt === 0 ? slug : `${slug}-${crypto.randomUUID().slice(0, 5)}`;
    const { data } = await admin.from("agent_profiles").select("id").eq("slug", candidate).maybeSingle();
    if (!data) return candidate;
  }
  return `${slug}-${Date.now().toString(36)}`;
}

Deno.serve(async (request) => {
  const options = preflight(request);
  if (options) return options;
  if (request.method !== "POST") return fail("method_not_allowed", 405);

  try {
    const caller = await callerFrom(request);
    if (!caller) return fail("unauthenticated", 401);

    const admin = serviceClient();
    const { data: existing } = await admin
      .from("agent_profiles")
      .select("*")
      .eq("user_id", caller.id)
      .maybeSingle();
    if (existing) return json({ profile: existing });

    const membership = await approvedMembership(admin, caller.id, "agent");
    if (!membership && caller.role !== "real_estate_agent") {
      return fail("agent_membership_required", 403);
    }

    const { data: profile } = await admin
      .from("profiles")
      .select("full_name, email, phone, city, region_id")
      .eq("id", caller.id)
      .maybeSingle();
    const { data: kyc } = await admin
      .from("real_estate_kyc_applications")
      .select("company_name, full_legal_name")
      .eq("user_id", caller.id)
      .eq("membership_type", "agent")
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle();

    const displayName =
      (kyc?.full_legal_name as string | null) ||
      (profile?.full_name as string | null) ||
      caller.email?.split("@")[0] ||
      "KC Reals agent";
    const slug = await uniqueSlug(admin, displayName);

    const { data: created, error } = await admin
      .from("agent_profiles")
      .insert({
        user_id: caller.id,
        display_name: displayName,
        agency_name: (kyc?.company_name as string | null) ?? null,
        slug,
        title: "Real estate agent",
        public_email: profile?.email ?? caller.email,
        public_phone: profile?.phone ?? null,
        region_id: profile?.region_id ?? null,
        is_active: true,
      })
      .select("*")
      .single();
    if (error || !created) throw error ?? new Error("profile_create_failed");

    return json({ profile: created });
  } catch (cause) {
    console.error("ensure-agent-profile", cause);
    return fail("profile_failed", 500);
  }
});
