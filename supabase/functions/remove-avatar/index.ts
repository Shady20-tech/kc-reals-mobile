import { fail, json, preflight } from "../_shared/http.ts";
import { callerFrom, serviceClient } from "../_shared/supabase.ts";

Deno.serve(async (request) => {
  const options = preflight(request);
  if (options) return options;
  if (request.method !== "POST") return fail("method_not_allowed", 405);

  try {
    const caller = await callerFrom(request);
    if (!caller) return fail("unauthenticated", 401);

    const admin = serviceClient();
    const { data: profile, error: readError } = await admin
      .from("profiles")
      .select("avatar_path")
      .eq("id", caller.id)
      .maybeSingle();
    if (readError) throw readError;

    const stored = typeof profile?.avatar_path === "string" ? profile.avatar_path.trim() : "";
    if (stored && !/^https?:\/\//i.test(stored)) {
      const objectPath = stored
        .replace(/^\/+/, "")
        .replace(/^avatars\//, "");
      const { error: removeError } = await admin.storage.from("avatars").remove([objectPath]);
      if (removeError) throw removeError;
    }

    const { error: updateError } = await admin
      .from("profiles")
      .update({ avatar_path: null })
      .eq("id", caller.id);
    if (updateError) throw updateError;

    return json({ ok: true });
  } catch (cause) {
    console.error("remove-avatar", cause);
    return fail("remove_failed", 500);
  }
});
