import { supabase } from "@/lib/supabase";
import type {
  AgentProfile,
  KycApplication,
  KycDocument,
  Membership,
  MembershipType,
} from "@/lib/types";
import type { KycFormValues } from "@/lib/validation";

export async function loadAgentProfile(userId: string): Promise<AgentProfile | null> {
  const { data, error } = await supabase
    .from("agent_profiles")
    .select("*")
    .eq("user_id", userId)
    .maybeSingle();
  if (error) throw error;
  return data;
}

export async function ensureAgentProfile(): Promise<AgentProfile> {
  const { data, error } = await supabase.functions.invoke("ensure-agent-profile", {
    body: {},
  });
  if (error) throw new Error(error.message || "Could not prepare your agent profile.");
  const payload = data as { profile?: AgentProfile; error?: string } | null;
  if (payload?.error) throw new Error(payload.error);
  if (!payload?.profile) throw new Error("The agent profile was not returned.");
  return payload.profile;
}

export async function loadKycState(userId: string): Promise<{
  applications: KycApplication[];
  documents: KycDocument[];
}> {
  const { data: applications, error } = await supabase
    .from("real_estate_kyc_applications")
    .select("*")
    .eq("user_id", userId)
    .order("created_at", { ascending: false });
  if (error) throw error;
  const ids = (applications ?? []).map((application) => application.id);
  if (ids.length === 0) return { applications: applications ?? [], documents: [] };
  const { data: documents, error: documentError } = await supabase
    .from("real_estate_kyc_documents")
    .select("*")
    .in("application_id", ids);
  if (documentError) throw documentError;
  return { applications: applications ?? [], documents: documents ?? [] };
}

export async function saveKycApplication(input: {
  userId: string;
  values: KycFormValues;
  submit: boolean;
}): Promise<KycApplication> {
  const values = input.values;
  const now = new Date().toISOString();
  const { data, error } = await supabase
    .from("real_estate_kyc_applications")
    .upsert(
      {
        user_id: input.userId,
        membership_type: values.membershipType,
        company_name: values.companyName || null,
        status: input.submit ? "submitted" : "draft",
        full_legal_name: values.fullLegalName,
        email: values.email,
        phone: values.phone,
        country_of_residence: values.countryOfResidence,
        current_location: values.currentLocation,
        residency_status: values.residencyStatus,
        date_of_birth: values.dateOfBirth,
        id_type: values.idType,
        id_issuing_country: values.idIssuingCountry,
        id_number_last4: values.idNumberLast4,
        decision_reason: null,
        reviewed_by: null,
        reviewed_at: null,
        ...(input.submit
          ? {
              submitted_at: now,
              video_consent_at: now,
              declaration_accepted_at: now,
            }
          : {}),
      },
      { onConflict: "user_id,membership_type" },
    )
    .select("*")
    .single();
  if (error || !data) throw error ?? new Error("The KYC application could not be saved.");
  return data;
}

export async function applyForMembership(input: {
  userId: string;
  type: MembershipType;
  kycReference?: string;
}): Promise<Membership> {
  const existing = await supabase
    .from("real_estate_memberships")
    .select("*")
    .eq("user_id", input.userId)
    .eq("membership_type", input.type)
    .maybeSingle();
  if (existing.error) throw existing.error;
  if (existing.data) {
    if (existing.data.status === "approved") return existing.data;
    const { data, error } = await supabase
      .from("real_estate_memberships")
      .update({
        status: "pending_review",
        kyc_reference: input.kycReference ?? existing.data.kyc_reference,
      })
      .eq("id", existing.data.id)
      .select("*")
      .single();
    if (error || !data) throw error ?? new Error("Could not update the application.");
    return data;
  }
  const { data, error } = await supabase
    .from("real_estate_memberships")
    .insert({
      user_id: input.userId,
      membership_type: input.type,
      status: "pending_review",
      kyc_reference: input.kycReference ?? null,
    })
    .select("*")
    .single();
  if (error || !data) throw error ?? new Error("Could not submit the application.");
  return data;
}

export async function updateAgentProfile(input: {
  userId: string;
  displayName: string;
  agencyName: string;
  title: string;
  bio: string;
  publicPhone: string;
  licenseNumber: string;
}): Promise<void> {
  const { error } = await supabase
    .from("agent_profiles")
    .update({
      display_name: input.displayName,
      agency_name: input.agencyName || null,
      title: input.title || null,
      bio: input.bio || null,
      public_phone: input.publicPhone || null,
      license_number: input.licenseNumber || null,
    })
    .eq("user_id", input.userId);
  if (error) throw error;
}
