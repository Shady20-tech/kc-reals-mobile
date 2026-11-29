import { Ionicons } from "@expo/vector-icons";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useRouter } from "expo-router";
import { useState } from "react";
import { Pressable, StyleSheet, View } from "react-native";

import {
  AppText,
  Avatar,
  Button,
  EmptyState,
  ErrorState,
  LoadingState,
  Notice,
  Screen,
  SectionHeader,
  TextField,
} from "@/components/ui";
import { useAuth } from "@/features/auth/AuthProvider";
import { loadFavoriteIds, toggleFavorite } from "@/features/favorites/api";
import { loadFeaturedListings } from "@/features/listings/api";
import { ListingCard } from "@/features/listings/components";
import { isSupabaseConfigured } from "@/lib/env";
import { humanError } from "@/lib/format";
import { colors, radius, spacing } from "@/lib/theme";
import { PROPERTY_CATEGORIES } from "@/lib/constants";

export default function ExploreScreen() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const { session, profile, memberships, refresh, refreshing } = useAuth();
  const [query, setQuery] = useState("");

  const listings = useQuery({
    queryKey: ["featured-listings"],
    queryFn: () => loadFeaturedListings(8),
    enabled: isSupabaseConfigured,
  });
  const favorites = useQuery({
    queryKey: ["favorite-ids", session?.user.id],
    queryFn: () => loadFavoriteIds(session?.user.id ?? ""),
    enabled: Boolean(session?.user.id) && isSupabaseConfigured,
  });
  const favoriteMutation = useMutation({
    mutationFn: toggleFavorite,
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ["favorite-ids"] });
      await queryClient.invalidateQueries({ queryKey: ["favorite-listings"] });
    },
  });

  const name = profile?.full_name ?? session?.user.email ?? "Your account";
  const membershipCount = memberships.filter((item) => item.status === "approved").length;

  return (
    <Screen refreshing={refreshing} onRefresh={refresh}>
      <View style={styles.topRow}>
        <View>
          <AppText variant="mono" color={colors.teal700}>
            KC REALS
          </AppText>
          <AppText variant="h1" style={{ marginTop: 2 }}>
            Find your next place.
          </AppText>
        </View>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Open account"
          onPress={() => router.push("/(tabs)/account")}
        >
          <Avatar name={name} />
        </Pressable>
      </View>

      {!isSupabaseConfigured ? (
        <Notice tone="warning" title="Backend not configured">
          Copy .env.example to .env and add the Supabase project URL and anon key used by the
          website.
        </Notice>
      ) : null}

      <View style={styles.searchCard}>
        <AppText variant="mono" color={colors.teal300}>
          SEARCH THE MARKETPLACE
        </AppText>
        <AppText variant="h2" color={colors.white} style={{ marginTop: 8 }}>
          Property across Cameroon, in one place.
        </AppText>
        <View style={styles.searchRow}>
          <View style={styles.searchInput}>
            <Ionicons name="search" size={18} color={colors.ink400} />
            <TextField
              label=""
              value={query}
              onChangeText={setQuery}
              placeholder="Town, quarter or property type"
              returnKeyType="search"
              onSubmitEditing={() =>
                router.push({ pathname: "/(tabs)/search", params: { q: query } })
              }
              style={{ flex: 1 }}
            />
          </View>
          <Button
            label="Search"
            variant="accent"
            fullWidth={false}
            onPress={() => router.push({ pathname: "/(tabs)/search", params: { q: query } })}
          />
        </View>
        <View style={styles.categoryGrid}>
          {PROPERTY_CATEGORIES.map((category) => (
            <Pressable
              key={category.key}
              accessibilityRole="button"
              onPress={() =>
                router.push({
                  pathname: "/(tabs)/search",
                  params: {
                    ...(category.listingType ? { type: category.listingType } : {}),
                    ...(category.propertyKind ? { kind: category.propertyKind } : {}),
                  },
                })
              }
              style={styles.categoryChip}
            >
              <AppText variant="small" color={colors.ink100}>
                {category.label}
              </AppText>
            </Pressable>
          ))}
        </View>
      </View>

      <View style={styles.statRow}>
        <View style={styles.stat}>
          <AppText variant="h2">{membershipCount}</AppText>
          <AppText variant="tiny" color={colors.ink500}>
            ACTIVE CAPABILITIES
          </AppText>
        </View>
        <View style={styles.stat}>
          <AppText variant="h2">{favorites.data?.size ?? 0}</AppText>
          <AppText variant="tiny" color={colors.ink500}>
            SAVED PROPERTIES
          </AppText>
        </View>
        <View style={styles.stat}>
          <AppText variant="h2">
            {profile?.role === "customer" ? "Buyer" : (profile?.role?.replace(/_/g, " ") ?? "—")}
          </AppText>
          <AppText variant="tiny" color={colors.ink500}>
            ACCOUNT TYPE
          </AppText>
        </View>
      </View>

      <SectionHeader
        title="Featured property"
        subtitle="Published listings from the same marketplace the website serves."
        action={
          <Pressable onPress={() => router.push("/(tabs)/search")}>
            <AppText variant="small" color={colors.teal700} style={{ fontWeight: "700" }}>
              See all
            </AppText>
          </Pressable>
        }
      />

      {!isSupabaseConfigured ? null : listings.isLoading ? (
        <LoadingState label="Loading property…" />
      ) : listings.isError ? (
        <ErrorState
          message={humanError(listings.error instanceof Error ? listings.error.message : null)}
          onRetry={() => void listings.refetch()}
        />
      ) : (listings.data ?? []).length === 0 ? (
        <EmptyState
          title="No property published yet"
          message="The marketplace is connected, but no listing is published. Nothing is invented to fill this space."
          action={
            <Button
              label="Browse the marketplace"
              variant="outline"
              onPress={() => router.push("/(tabs)/search")}
              fullWidth={false}
            />
          }
        />
      ) : (
        <View style={{ gap: spacing.md }}>
          {(listings.data ?? []).map((listing) => (
            <ListingCard
              key={listing.id}
              listing={listing}
              compact
              favorite={favorites.data?.has(listing.id)}
              onToggleFavorite={
                session
                  ? () =>
                      favoriteMutation.mutate({
                        userId: session.user.id,
                        listingId: listing.id,
                        favorite: !favorites.data?.has(listing.id),
                      })
                  : undefined
              }
            />
          ))}
        </View>
      )}

      <SectionHeader
        title="For agents and landlords"
        subtitle="Post a property, then submit it for review."
      />
      <Pressable
        accessibilityRole="button"
        onPress={() => router.push("/(tabs)/my-listings")}
        style={styles.promo}
      >
        <View style={styles.promoIcon}>
          <Ionicons name="add-circle-outline" size={24} color={colors.teal300} />
        </View>
        <View style={{ flex: 1 }}>
          <AppText variant="h3" color={colors.white}>
            List a property
          </AppText>
          <AppText variant="small" color={colors.ink300} style={{ marginTop: 2 }}>
            External agents and landlords can create an account, complete KYC and post property
            under KC Technology.
          </AppText>
        </View>
        <Ionicons name="chevron-forward" size={20} color={colors.ink300} />
      </Pressable>
    </Screen>
  );
}

const styles = StyleSheet.create({
  topRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "flex-start",
    paddingTop: spacing.md,
    marginBottom: spacing.lg,
    gap: spacing.md,
  },
  searchCard: {
    backgroundColor: colors.ink950,
    borderRadius: radius.xl,
    padding: spacing.lg,
    gap: spacing.md,
  },
  searchRow: { flexDirection: "row", alignItems: "flex-end", gap: spacing.sm },
  searchInput: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: colors.surface,
    borderRadius: radius.md,
    paddingLeft: spacing.md,
    paddingRight: spacing.sm,
  },
  categoryGrid: { flexDirection: "row", flexWrap: "wrap", gap: spacing.sm },
  categoryChip: {
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderRadius: radius.pill,
    backgroundColor: "rgba(255,255,255,0.10)",
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.16)",
  },
  statRow: { flexDirection: "row", gap: spacing.sm, marginTop: spacing.lg },
  stat: {
    flex: 1,
    backgroundColor: colors.surface,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.ink100,
    padding: spacing.md,
    gap: 2,
  },
  promo: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.md,
    backgroundColor: colors.ink950,
    borderRadius: radius.lg,
    padding: spacing.lg,
  },
  promoIcon: {
    width: 44,
    height: 44,
    borderRadius: radius.md,
    backgroundColor: "rgba(78,217,212,0.14)",
    alignItems: "center",
    justifyContent: "center",
  },
});
