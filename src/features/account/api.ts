import { supabase } from "@/lib/supabase";
import type { AccountDashboard, ListingStatus } from "@/lib/types";

export async function loadAccountDashboard(userId: string): Promise<AccountDashboard> {
  const [profile, memberships, agent, kyc, listings] = await Promise.all([
    supabase.from("profiles").select("*").eq("id", userId).single(),
    supabase.from("real_estate_memberships").select("*").eq("user_id", userId),
    supabase.from("agent_profiles").select("*").eq("user_id", userId).maybeSingle(),
    supabase
      .from("real_estate_kyc_applications")
      .select("*")
      .eq("user_id", userId)
      .order("created_at", { ascending: false }),
    supabase
      .from("property_listings")
      .select("status")
      .or(`owner_id.eq.${userId},managed_by.eq.${userId}`),
  ]);
  if (profile.error) throw profile.error;
  const statuses = (listings.data ?? []).map((row) => row.status as ListingStatus);
  return {
    profile: profile.data,
    memberships: memberships.data ?? [],
    agentProfile: agent.data ?? null,
    kycApplications: kyc.data ?? [],
    listingCounts: {
      total: statuses.length,
      draft: statuses.filter((status) => status === "draft").length,
      pending: statuses.filter((status) => status === "pending_review").length,
      published: statuses.filter((status) => status === "published").length,
      archived: statuses.filter((status) => status === "archived").length,
    },
  };
}

export async function updateProfile(input: {
  userId: string;
  fullName: string;
  phone: string;
  city: string;
}): Promise<void> {
  const { error } = await supabase
    .from("profiles")
    .update({
      full_name: input.fullName.trim() || null,
      phone: input.phone.trim() || null,
      city: input.city.trim() || null,
    })
    .eq("id", input.userId);
  if (error) throw error;
}

export async function setAvatarPath(userId: string, path: string | null): Promise<void> {
  const { data, error } = await supabase
    .from("profiles")
    .update({ avatar_path: path })
    .eq("id", userId)
    .select("id, avatar_path")
    .maybeSingle();
  if (error) throw error;
  if (!data || data.avatar_path !== path) {
    throw new Error("Your profile picture could not be saved. Please try again.");
  }
}

export async function removeAvatarPhoto(userId: string): Promise<void> {
  // The object is private to the service role, so the Edge Function removes the
  // stored object. Clearing the row is the part the customer sees and must work
  // even when the function has not been deployed yet.
  const { error } = await supabase.functions.invoke("remove-avatar", { body: {} });
  if (error) console.warn("remove-avatar", error.message);
  await setAvatarPath(userId, null);
}
