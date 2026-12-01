import { escapeHtml, sendEmail } from "../_shared/email.ts";
import { fail, isEmail, json, optionalText, preflight, text } from "../_shared/http.ts";
import { generateReference, serviceClient } from "../_shared/supabase.ts";
import type { Database } from "../../../src/lib/database.types.ts";

Deno.serve(async (request) => {
  const options = preflight(request);
  if (options) return options;
  if (request.method !== "POST") return fail("method_not_allowed", 405);

  try {
    const body = await request.json();
    const listingId = text(body.listingId, 40);
    const fullName = text(body.fullName, 200);
    const email = text(body.email, 254).toLowerCase();
    const phone = optionalText(body.phone, 40);
    const message = text(body.message, 5000);
    const purpose = text(body.acquisitionPurpose, 30);
    const viewing = body.viewingRequest === true;
    const consent = body.consent === true;

    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(listingId)) {
      return fail("invalid_listing");
    }
    if (fullName.length < 1) return fail("invalid_name");
    if (!isEmail(email)) return fail("invalid_email");
    if (message.length < 10) return fail("invalid_message");
    if (!consent) return fail("consent_required");
    if (purpose && !["residence", "investment", "business", "other"].includes(purpose)) {
      return fail("invalid_purpose");
    }

    const admin = serviceClient();
    const { data: listing, error: listingError } = await admin
      .from("property_listings")
      .select("id, reference, title, status, region_id, owner_id, managed_by, agent_id")
      .eq("id", listingId)
      .maybeSingle();
    if (listingError) throw listingError;
    if (!listing || !["published", "under_offer"].includes(listing.status)) {
      return fail("listing_unavailable", 404);
    }

    // `property_listings` has no department column: every listing belongs to Real
    // Estate. The inquiry still records the department so the CRM routes it.
    const { data: department } = await admin
      .from("departments")
      .select("id")
      .eq("slug", "real-estate")
      .maybeSingle();
    const departmentId = department?.id ?? null;

    const { count } = await admin
      .from("inquiries")
      .select("id", { count: "exact", head: true })
      .eq("email", email)
      .gte("created_at", new Date(Date.now() - 10 * 60_000).toISOString());
    if ((count ?? 0) >= 5) return fail("rate_limited", 429);

    const reference = await generateReference(admin, "KC");
    const { data: inquiry, error: inquiryError } = await admin
      .from("inquiries")
      .insert({
        reference,
        inquiry_type: viewing ? "viewing" : "property",
        source: viewing ? "viewing_request" : "property_inquiry",
        status: "new",
        priority: "normal",
        full_name: fullName,
        email,
        phone,
        message,
        subject: `${viewing ? "Viewing request" : "Property enquiry"} — ${listing.title}`.slice(0, 200),
        locale: "en",
        department_id: departmentId,
        region_id: listing.region_id ?? null,
        consent_given: true,
        consent_at: new Date().toISOString(),
        last_activity_at: new Date().toISOString(),
        acquisition_purpose: (purpose || null) as Database["public"]["Enums"]["acquisition_purpose"] | null,
      })
      .select("id, reference")
      .single();
    if (inquiryError || !inquiry) throw inquiryError ?? new Error("inquiry_insert_failed");

    await admin.from("listing_events").insert({
      listing_id: listingId,
      inquiry_id: inquiry.id,
      event_type: "inquiry",
    });

    const recipients = (Deno.env.get("INQUIRY_NOTIFY_TO") ?? "kcrealestate@kctechc.com")
      .split(",")
      .map((address) => address.trim())
      .filter(Boolean);
    const safe = (value: string) => escapeHtml(value).replace(/\n/g, "<br />");
    const notification = await sendEmail({
      to: recipients,
      replyTo: email,
      subject: `${viewing ? "Viewing request" : "Property enquiry"} ${inquiry.reference}`,
      html: `
        <h2>${viewing ? "Viewing request" : "Property enquiry"}</h2>
        <p><strong>Reference:</strong> ${escapeHtml(inquiry.reference)}</p>
        <p><strong>Property:</strong> ${safe(listing.title)}</p>
        <p><strong>From:</strong> ${safe(fullName)} &lt;${safe(email)}&gt;</p>
        ${phone ? `<p><strong>Phone:</strong> ${safe(phone)}</p>` : ""}
        ${purpose ? `<p><strong>Purpose of acquisition:</strong> ${safe(purpose)}</p>` : ""}
        <p><strong>Message:</strong></p>
        <p>${safe(message)}</p>
      `,
    });
    if (!notification.ok) console.error("inquiry notification", notification.error);

    return json({ reference: inquiry.reference });
  } catch (cause) {
    console.error("submit-inquiry", cause);
    return fail("inquiry_failed", 500);
  }
});
