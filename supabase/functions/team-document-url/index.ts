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
    const documentId = text(body.documentId, 40);
    if (!/^[0-9a-f-]{36}$/i.test(documentId)) return fail("invalid_document");

    const admin = serviceClient();
    const { data: document, error } = await admin
      .from("real_estate_kyc_documents")
      .select("id, application_id, storage_path")
      .eq("id", documentId)
      .maybeSingle();
    if (error) throw error;
    if (!document) return fail("not_found", 404);

    const { data: signed, error: signError } = await admin.storage
      .from("kyc-documents")
      .createSignedUrl(document.storage_path, 300);
    if (signError || !signed) throw signError ?? new Error("sign_failed");

    await admin.from("real_estate_kyc_review_events").insert({
      application_id: document.application_id,
      action: "document_viewed",
      actor_id: caller.id,
      document_id: document.id,
    });

    return json({ url: signed.signedUrl });
  } catch (cause) {
    console.error("team-document-url", cause);
    return fail("document_url_failed", 500);
  }
});
