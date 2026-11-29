type ListingOwnership = {
  ownerId?: string | null;
  managedBy?: string | null;
  createdBy?: string | null;
};

/** True only for the account that owns, manages or created the listing. */
export function isListingOwnedBy(
  listing: ListingOwnership | null | undefined,
  userId: string | null | undefined,
): boolean {
  if (!listing || !userId) return false;
  return listing.ownerId === userId || listing.managedBy === userId || listing.createdBy === userId;
}
