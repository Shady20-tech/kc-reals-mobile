import { supabase } from "@/lib/supabase";
import type { ListingCardModel } from "@/lib/types";
import { loadListingsByIds } from "@/features/listings/api";

export async function loadFavoriteIds(userId: string): Promise<Set<string>> {
  const { data, error } = await supabase
    .from("listing_favorites")
    .select("listing_id")
    .eq("user_id", userId);
  if (error) throw error;
  return new Set((data ?? []).map((row) => row.listing_id));
}

export async function toggleFavorite(input: {
  userId: string;
  listingId: string;
  favorite: boolean;
}): Promise<void> {
  if (input.favorite) {
    const { error } = await supabase.from("listing_favorites").insert({
      user_id: input.userId,
      listing_id: input.listingId,
    });
    if (error && error.code !== "23505") throw error;
    return;
  }
  const { error } = await supabase
    .from("listing_favorites")
    .delete()
    .eq("user_id", input.userId)
    .eq("listing_id", input.listingId);
  if (error) throw error;
}

export async function loadFavoriteListings(userId: string): Promise<ListingCardModel[]> {
  const { data, error } = await supabase
    .from("listing_favorites")
    .select("listing_id, created_at")
    .eq("user_id", userId)
    .order("created_at", { ascending: false });
  if (error) throw error;
  const ids = (data ?? []).map((row) => row.listing_id);
  if (ids.length === 0) return [];

  return loadListingsByIds(ids);
}
