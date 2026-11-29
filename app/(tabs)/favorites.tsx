import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useRouter } from "expo-router";
import { View } from "react-native";

import { AppText, Button, EmptyState, ErrorState, LoadingState, Screen } from "@/components/ui";
import { useAuth } from "@/features/auth/AuthProvider";
import { loadFavoriteIds, loadFavoriteListings, toggleFavorite } from "@/features/favorites/api";
import { ListingCard } from "@/features/listings/components";
import { humanError } from "@/lib/format";
import { colors, spacing } from "@/lib/theme";

export default function FavoritesScreen() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const { session, refresh, refreshing } = useAuth();
  const userId = session?.user.id ?? "";

  const favorites = useQuery({
    queryKey: ["favorite-listings", userId],
    queryFn: () => loadFavoriteListings(userId),
    enabled: Boolean(userId),
  });
  const ids = useQuery({
    queryKey: ["favorite-ids", userId],
    queryFn: () => loadFavoriteIds(userId),
    enabled: Boolean(userId),
  });
  const mutation = useMutation({
    mutationFn: toggleFavorite,
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ["favorite-listings"] });
      await queryClient.invalidateQueries({ queryKey: ["favorite-ids"] });
    },
  });

  return (
    <Screen refreshing={refreshing} onRefresh={refresh}>
      <AppText variant="mono" color={colors.teal700}>
        YOUR SHORTLIST
      </AppText>
      <AppText variant="h1" style={{ marginTop: 2, marginBottom: spacing.lg }}>
        Saved property
      </AppText>
      {favorites.isLoading ? (
        <LoadingState label="Loading your saved property…" />
      ) : favorites.isError ? (
        <ErrorState
          message={humanError(favorites.error instanceof Error ? favorites.error.message : null)}
          onRetry={() => void favorites.refetch()}
        />
      ) : (favorites.data ?? []).length === 0 ? (
        <EmptyState
          title="Nothing saved yet"
          message="Tap the heart on any property to keep it here. Saved property is private to your account."
          icon="heart-outline"
          action={
            <Button
              label="Browse property"
              variant="outline"
              onPress={() => router.push("/(tabs)/search")}
              fullWidth={false}
            />
          }
        />
      ) : (
        <Button
          label="Open search"
          variant="outline"
          size="sm"
          fullWidth={false}
          onPress={() => router.push("/(tabs)/search")}
          style={{ alignSelf: "flex-end", marginBottom: spacing.md }}
        />
      )}
      <View style={{ gap: spacing.md }}>
        {(favorites.data ?? []).map((listing) => (
          <ListingCard
            key={listing.id}
            listing={listing}
            compact
            favorite={ids.data?.has(listing.id)}
            onToggleFavorite={() =>
              mutation.mutate({
                userId,
                listingId: listing.id,
                favorite: !ids.data?.has(listing.id),
              })
            }
          />
        ))}
      </View>
    </Screen>
  );
}
