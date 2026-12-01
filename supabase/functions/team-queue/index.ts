import { fail, json, preflight } from "../_shared/http.ts";
import { callerFrom, isSuper, isTeam, publicUrl, serviceClient, userClient } from "../_shared/supabase.ts";

type ListingRow = {
  id: string;
  reference: string;
  title: string;
  slug: string;
  description: string | null;
  highlights: string[] | null;
  amenities: string[] | null;
  status: string;
  price_minor: number | null;
  currency: string;
  regions: { name: string } | null;
  listing_media: { storage_path: string; is_primary: boolean; position: number }[] | null;
};

type SubmissionRow = {
  id: string;
  listing_id: string;
  status: string;
  submitter_name: string;
  submitter_email: string | null;
  submitter_phone: string | null;
  notes: string | null;
  review_notes: string | null;
  created_at: string;
  property_listings: ListingRow | ListingRow[] | null;
};

function one<T>(value: T | T[] | null): T | null {
  return Array.isArray(value) ? value[0] ?? null : value;
}

function media(row: ListingRow | null): string[] {
  return [...(row?.listing_media ?? [])]
    .sort((a, b) => Number(b.is_primary) - Number(a.is_primary) || a.position - b.position)
    .map((item) => publicUrl(item.storage_path));
}

Deno.serve(async (request) => {
  const options = preflight(request);
  if (options) return options;
  if (request.method !== "POST") return fail("method_not_allowed", 405);

  try {
    const caller = await callerFrom(request);
    if (!caller) return fail("unauthenticated", 401);
    if (!isTeam(caller.role)) return fail("forbidden", 403);

    // Scoped reads run as the caller, so RLS is the boundary rather than a role
    // list repeated here: `is_inquiry_manager()` deliberately excludes
    // real_estate_staff, and the submission and membership policies are
    // administrator-only. The service client is kept for the two lookups that
    // resolve an inquiry's listing, which the caller has already been allowed to
    // read.
    const admin = serviceClient();
    const scoped = userClient(request.headers.get("Authorization") ?? "");
    const [submissionResult, kycResult, membershipResult, inquiryResult] = await Promise.all([
      scoped
        .from("listing_submissions")
        .select(`
          id, listing_id, status, submitter_name, submitter_email, submitter_phone,
          notes, review_notes, created_at,
          property_listings (
            id, reference, title, slug, description, highlights, amenities, status,
            price_minor, currency,
            regions (name),
            listing_media (storage_path, is_primary, position)
          )
        `)
        .order("created_at", { ascending: false })
        .limit(100),
      isSuper(caller.role)
        ? scoped
            .from("real_estate_kyc_applications")
            .select("*, real_estate_kyc_documents (*)")
            .order("created_at", { ascending: false })
            .limit(100)
        : Promise.resolve({ data: [], error: null }),
      scoped
        .from("real_estate_memberships")
        .select("*")
        .eq("status", "approved")
        .order("created_at", { ascending: false })
        .limit(200),
      scoped.from("inquiries").select("*").order("created_at", { ascending: false }).limit(100),
    ]);

    if (submissionResult.error) throw submissionResult.error;
    if (kycResult.error) throw kycResult.error;
    if (membershipResult.error) throw membershipResult.error;
    if (inquiryResult.error) throw inquiryResult.error;

    const kycRows = kycResult.data ?? [];
    const membershipRows = membershipResult.data ?? [];
    const inquiryRows = inquiryResult.data ?? [];

    const profileIds = [
      ...new Set([
        ...kycRows.map((row) => row.user_id),
        ...membershipRows.map((row) => row.user_id),
      ]),
    ];
    const { data: profiles } = profileIds.length
      ? await scoped.from("profiles").select("id, full_name, email").in("id", profileIds)
      : { data: [] as { id: string; full_name: string | null; email: string | null }[] };
    const profileById = new Map((profiles ?? []).map((profile) => [profile.id, profile]));

    const inquiryIds = inquiryRows.map((row) => row.id);
    const { data: events } = inquiryIds.length
      ? await admin
          .from("listing_events")
          .select("inquiry_id, listing_id")
          .in("inquiry_id", inquiryIds)
          .eq("event_type", "inquiry")
      : { data: [] as { inquiry_id: string | null; listing_id: string }[] };
    const listingIds = [...new Set((events ?? []).map((event) => event.listing_id))];
    const { data: inquiryListings } = listingIds.length
      ? await admin.from("property_listings").select("id, reference, title").in("id", listingIds)
      : { data: [] as { id: string; reference: string; title: string }[] };
    const listingById = new Map((inquiryListings ?? []).map((listing) => [listing.id, listing]));
    const eventByInquiry = new Map(
      (events ?? [])
        .filter((event) => event.inquiry_id)
        .map((event) => [event.inquiry_id as string, event.listing_id]),
    );

    const submissions = ((submissionResult.data ?? []) as unknown as SubmissionRow[])
      .map((row) => {
        const listing = one(row.property_listings);
        if (!listing) return null;
        const images = media(listing);
        return {
          id: row.id,
          listingId: row.listing_id,
          status: row.status,
          submitterName: row.submitter_name,
          submitterEmail: row.submitter_email,
          submitterPhone: row.submitter_phone,
          notes: row.notes,
          reviewNotes: row.review_notes,
          createdAt: row.created_at,
          listing: {
            id: listing.id,
            reference: listing.reference,
            title: listing.title,
            slug: listing.slug,
            description: listing.description ?? "",
            highlights: listing.highlights ?? [],
            amenities: listing.amenities ?? [],
            status: listing.status,
            priceMinor: listing.price_minor,
            currency: listing.currency,
            regionName: listing.regions?.name ?? "Cameroon",
            imageUrl: images[0] ?? null,
            images,
          },
        };
      })
      .filter((row): row is NonNullable<typeof row> => Boolean(row));

    const kycApplications = kycRows.map((row) => ({
      ...row,
      documents: row.real_estate_kyc_documents ?? [],
      profileName: profileById.get(row.user_id)?.full_name ?? null,
      profileEmail: profileById.get(row.user_id)?.email ?? null,
    }));

    const memberships = membershipRows.map((row) => ({
      ...row,
      profileName: profileById.get(row.user_id)?.full_name ?? null,
      profileEmail: profileById.get(row.user_id)?.email ?? null,
    }));

    const inquiries = inquiryRows.map((row) => {
      const listingId = eventByInquiry.get(row.id);
      const listing = listingId ? listingById.get(listingId) : null;
      return {
        ...row,
        listingReference: listing?.reference ?? null,
        listingTitle: listing?.title ?? null,
      };
    });

    return json({
      submissions,
      kycApplications,
      memberships,
      inquiries,
      counts: {
        pendingSubmissions: submissions.filter((row) => row.status === "pending_review").length,
        pendingKyc: kycApplications.filter((row) => row.status === "submitted" || row.status === "under_review").length,
        unverifiedApproved: memberships.filter((row) => !row.verified_at).length,
        newInquiries: inquiries.filter((row) => row.status === "new").length,
      },
    });
  } catch (cause) {
    console.error("team-queue", cause);
    return fail("queue_failed", 500);
  }
});
