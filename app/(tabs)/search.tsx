import { Ionicons } from "@expo/vector-icons";
import { useQuery } from "@tanstack/react-query";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useMemo, useState } from "react";
import { Modal, Pressable, ScrollView, StyleSheet, View } from "react-native";

import {
  AppText,
  Badge,
  Button,
  EmptyState,
  ErrorState,
  LoadingState,
  Notice,
  Screen,
  SelectField,
  TextField,
} from "@/components/ui";
import { useAuth } from "@/features/auth/AuthProvider";
import { loadFavoriteIds, toggleFavorite } from "@/features/favorites/api";
import {
  loadDivisions,
  loadRegions,
  loadSubdivisions,
  searchListings,
  type ListingFilters,
} from "@/features/listings/api";
import { ListingCard } from "@/features/listings/components";
import { CURRENCIES, DEFAULT_CURRENCY, LISTING_TYPES, PROPERTY_KINDS } from "@/lib/constants";
import { humanError, titleCase } from "@/lib/format";
import { colors, radius, spacing } from "@/lib/theme";
import type { ListingType, PropertyKind } from "@/lib/types";

const SORTS = [
  { value: "newest", label: "Newest first" },
  { value: "price_asc", label: "Price: low to high" },
  { value: "price_desc", label: "Price: high to low" },
  { value: "most_viewed", label: "Most viewed" },
  { value: "relevance", label: "Relevance" },
] as const;

function asListingType(value: string | string[] | undefined): ListingType | undefined {
  const raw = Array.isArray(value) ? value[0] : value;
  return LISTING_TYPES.find((item) => item === raw);
}

function asPropertyKind(value: string | string[] | undefined): PropertyKind | undefined {
  const raw = Array.isArray(value) ? value[0] : value;
  return PROPERTY_KINDS.find((item) => item === raw);
}

function asInteger(value: string): number | undefined {
  const parsed = Number(value.replace(/[^\d]/g, ""));
  return value.trim() && Number.isFinite(parsed) ? Math.trunc(parsed) : undefined;
}

export default function SearchScreen() {
  const params = useLocalSearchParams<{ q?: string; type?: string; kind?: string }>();
  const router = useRouter();
  const { session } = useAuth();
  const [query, setQuery] = useState(typeof params.q === "string" ? params.q : "");
  const [regionId, setRegionId] = useState("");
  const [divisionId, setDivisionId] = useState("");
  const [subdivisionId, setSubdivisionId] = useState("");
  const [listingType, setListingType] = useState<ListingType | undefined>(
    asListingType(params.type),
  );
  const [propertyKind, setPropertyKind] = useState<PropertyKind | undefined>(
    asPropertyKind(params.kind),
  );
  const [minPrice, setMinPrice] = useState("");
  const [maxPrice, setMaxPrice] = useState("");
  const [bedrooms, setBedrooms] = useState("");
  const [bathrooms, setBathrooms] = useState("");
  const [currency, setCurrency] = useState(DEFAULT_CURRENCY);
  const [verifiedOnly, setVerifiedOnly] = useState(false);
  const [sort, setSort] = useState<NonNullable<ListingFilters["sort"]>>("newest");
  const [filterOpen, setFilterOpen] = useState(false);

  const filterKey = JSON.stringify({
    query,
    regionId,
    divisionId,
    subdivisionId,
    listingType,
    propertyKind,
    minPrice,
    maxPrice,
    bedrooms,
    bathrooms,
    verifiedOnly,
    sort,
  });
  const [pageState, setPageState] = useState({ key: filterKey, page: 1 });
  const page = pageState.key === filterKey ? pageState.page : 1;
  function setPage(next: number | ((current: number) => number)) {
    setPageState((current) => {
      const currentPage = current.key === filterKey ? current.page : 1;
      return { key: filterKey, page: typeof next === "function" ? next(currentPage) : next };
    });
  }

  const regions = useQuery({ queryKey: ["regions"], queryFn: loadRegions });
  const divisions = useQuery({
    queryKey: ["divisions", regionId],
    queryFn: () => loadDivisions(regionId),
    enabled: Boolean(regionId),
  });
  const subdivisions = useQuery({
    queryKey: ["subdivisions", divisionId],
    queryFn: () => loadSubdivisions(divisionId),
    enabled: Boolean(divisionId),
  });
  const favorites = useQuery({
    queryKey: ["favorite-ids", session?.user.id],
    queryFn: () => loadFavoriteIds(session?.user.id ?? ""),
    enabled: Boolean(session?.user.id),
  });

  const filters: ListingFilters = useMemo(
    () => ({
      query: query.trim() || undefined,
      regionId: regionId || undefined,
      divisionId: divisionId || undefined,
      subdivisionId: subdivisionId || undefined,
      listingType,
      propertyKind,
      minPrice: asInteger(minPrice),
      maxPrice: asInteger(maxPrice),
      minBedrooms: asInteger(bedrooms),
      minBathrooms: asInteger(bathrooms),
      currency: minPrice || maxPrice ? currency : undefined,
      verifiedOnly,
      sort,
      page,
      limit: 12,
    }),
    [
      query,
      regionId,
      divisionId,
      subdivisionId,
      listingType,
      propertyKind,
      minPrice,
      maxPrice,
      bedrooms,
      bathrooms,
      currency,
      verifiedOnly,
      sort,
      page,
    ],
  );

  const results = useQuery({
    queryKey: ["listing-search", filters],
    queryFn: () => searchListings(filters),
  });

  const activeCount = [
    regionId,
    divisionId,
    subdivisionId,
    listingType,
    propertyKind,
    minPrice,
    maxPrice,
    bedrooms,
    bathrooms,
    verifiedOnly ? "true" : "",
  ].filter(Boolean).length;

  async function toggleSaved(listingId: string) {
    if (!session) {
      router.push("/(auth)/login");
      return;
    }
    await toggleFavorite({
      userId: session.user.id,
      listingId,
      favorite: !favorites.data?.has(listingId),
    });
    await favorites.refetch();
  }

  function clearFilters() {
    setRegionId("");
    setDivisionId("");
    setSubdivisionId("");
    setListingType(undefined);
    setPropertyKind(undefined);
    setMinPrice("");
    setMaxPrice("");
    setBedrooms("");
    setBathrooms("");
    setVerifiedOnly(false);
    setSort("newest");
  }

  return (
    <Screen refreshing={results.isFetching} onRefresh={() => void results.refetch()}>
      <View style={styles.headingRow}>
        <View style={{ flex: 1 }}>
          <AppText variant="mono" color={colors.teal700}>
            MARKETPLACE
          </AppText>
          <AppText variant="h1" style={{ marginTop: 2 }}>
            Search property
          </AppText>
        </View>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Open filters"
          onPress={() => setFilterOpen(true)}
          style={styles.filterButton}
        >
          <Ionicons name="options-outline" size={19} color={colors.ink900} />
          {activeCount > 0 ? <Badge label={String(activeCount)} tone="info" /> : null}
        </Pressable>
      </View>

      <View style={styles.searchRow}>
        <TextField
          label="Keyword"
          value={query}
          onChangeText={setQuery}
          placeholder="Town, quarter or property type"
          returnKeyType="search"
          style={{ flex: 1 }}
        />
        <Button label="Search" onPress={() => void results.refetch()} fullWidth={false} />
      </View>

      <View style={styles.toolbar}>
        <AppText variant="small" color={colors.ink500}>
          {results.data
            ? `${results.data.total} propert${results.data.total === 1 ? "y" : "ies"}`
            : "Searching…"}
        </AppText>
        <SelectField
          label="Sort"
          value={sort}
          options={SORTS}
          onChange={(value) => setSort(value as NonNullable<ListingFilters["sort"]>)}
        />
      </View>

      {activeCount > 0 ? (
        <View style={styles.chips}>
          {regionId ? (
            <Chip
              label={regions.data?.find((region) => region.id === regionId)?.name ?? "Region"}
              onClear={() => {
                setRegionId("");
                setDivisionId("");
                setSubdivisionId("");
              }}
            />
          ) : null}
          {divisionId ? (
            <Chip
              label={
                divisions.data?.find((division) => division.id === divisionId)?.name ?? "Division"
              }
              onClear={() => {
                setDivisionId("");
                setSubdivisionId("");
              }}
            />
          ) : null}
          {subdivisionId ? (
            <Chip
              label={
                subdivisions.data?.find((item) => item.id === subdivisionId)?.name ?? "Subdivision"
              }
              onClear={() => setSubdivisionId("")}
            />
          ) : null}
          {listingType ? (
            <Chip label={titleCase(listingType)} onClear={() => setListingType(undefined)} />
          ) : null}
          {propertyKind ? (
            <Chip label={titleCase(propertyKind)} onClear={() => setPropertyKind(undefined)} />
          ) : null}
          {minPrice || maxPrice ? (
            <Chip
              label={`${currency} ${minPrice || "0"} – ${maxPrice || "any"}`}
              onClear={() => {
                setMinPrice("");
                setMaxPrice("");
              }}
            />
          ) : null}
          {bedrooms ? <Chip label={`${bedrooms}+ bed`} onClear={() => setBedrooms("")} /> : null}
          {bathrooms ? (
            <Chip label={`${bathrooms}+ bath`} onClear={() => setBathrooms("")} />
          ) : null}
          {verifiedOnly ? (
            <Chip label="Verified publishers" onClear={() => setVerifiedOnly(false)} />
          ) : null}
          <Pressable onPress={clearFilters}>
            <AppText variant="small" color={colors.danger} style={{ fontWeight: "700" }}>
              Clear all
            </AppText>
          </Pressable>
        </View>
      ) : null}

      {results.isLoading ? (
        <LoadingState label="Searching the marketplace…" />
      ) : results.isError ? (
        <ErrorState
          message={humanError(results.error instanceof Error ? results.error.message : null)}
          onRetry={() => void results.refetch()}
        />
      ) : (results.data?.items ?? []).length === 0 ? (
        <EmptyState
          title="No properties match your filters"
          message="Try a wider location, a different property type, or clear one of the filters."
          icon="search-outline"
          action={
            <Button
              label="Clear filters"
              variant="outline"
              onPress={clearFilters}
              fullWidth={false}
            />
          }
        />
      ) : (
        <View style={{ gap: spacing.md }}>
          {(results.data?.items ?? []).map((listing) => (
            <ListingCard
              key={listing.id}
              listing={listing}
              compact
              favorite={favorites.data?.has(listing.id)}
              onToggleFavorite={() => void toggleSaved(listing.id)}
            />
          ))}
        </View>
      )}

      <View style={styles.pagination}>
        <Button
          label="Previous"
          variant="outline"
          size="sm"
          fullWidth={false}
          disabled={page === 1}
          onPress={() => setPage((value) => Math.max(1, value - 1))}
        />
        <AppText variant="small" color={colors.ink500}>
          Page {page}
        </AppText>
        <Button
          label="Next"
          variant="outline"
          size="sm"
          fullWidth={false}
          disabled={!results.data || results.data.items.length < 12}
          onPress={() => setPage((value) => value + 1)}
        />
      </View>

      <Modal
        visible={filterOpen}
        transparent
        animationType="slide"
        onRequestClose={() => setFilterOpen(false)}
      >
        <View style={styles.modalBackdrop}>
          <View style={styles.modalSheet}>
            <View style={styles.modalHeader}>
              <AppText variant="h2">Filters</AppText>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Close filters"
                onPress={() => setFilterOpen(false)}
              >
                <Ionicons name="close" size={24} color={colors.ink700} />
              </Pressable>
            </View>
            <ScrollView
              showsVerticalScrollIndicator={false}
              contentContainerStyle={{ gap: spacing.md, paddingBottom: spacing.xl }}
            >
              <SelectField
                label="Region"
                value={regionId}
                options={(regions.data ?? []).map((region) => ({
                  value: region.id,
                  label: region.name,
                }))}
                onChange={(value) => {
                  setRegionId(value);
                  setDivisionId("");
                  setSubdivisionId("");
                }}
                placeholder="All regions"
              />
              <SelectField
                label="Division"
                value={divisionId}
                options={(divisions.data ?? []).map((division) => ({
                  value: division.id,
                  label: division.name,
                }))}
                onChange={(value) => {
                  setDivisionId(value);
                  setSubdivisionId("");
                }}
                placeholder={regionId ? "All divisions" : "Choose a region first"}
                disabled={!regionId}
              />
              <SelectField
                label="Subdivision"
                value={subdivisionId}
                options={(subdivisions.data ?? []).map((subdivision) => ({
                  value: subdivision.id,
                  label: subdivision.name,
                }))}
                onChange={setSubdivisionId}
                placeholder={divisionId ? "All subdivisions" : "Choose a division first"}
                disabled={!divisionId}
              />
              <SelectField
                label="Listing type"
                value={listingType ?? ""}
                options={LISTING_TYPES.map((value) => ({ value, label: titleCase(value) }))}
                onChange={(value) => setListingType(value)}
                placeholder="Any type"
              />
              <SelectField
                label="Property kind"
                value={propertyKind ?? ""}
                options={PROPERTY_KINDS.map((value) => ({ value, label: titleCase(value) }))}
                onChange={(value) => setPropertyKind(value)}
                placeholder="Any kind"
              />
              <SelectField
                label="Currency"
                value={currency}
                options={CURRENCIES.map((value) => ({ value, label: value }))}
                onChange={setCurrency}
              />
              <View style={styles.twoColumns}>
                <TextField
                  label="Min price"
                  value={minPrice}
                  onChangeText={setMinPrice}
                  keyboardType="number-pad"
                  placeholder="No minimum"
                  style={{ flex: 1 }}
                />
                <TextField
                  label="Max price"
                  value={maxPrice}
                  onChangeText={setMaxPrice}
                  keyboardType="number-pad"
                  placeholder="No maximum"
                  style={{ flex: 1 }}
                />
              </View>
              <View style={styles.twoColumns}>
                <TextField
                  label="Bedrooms (min)"
                  value={bedrooms}
                  onChangeText={setBedrooms}
                  keyboardType="number-pad"
                  placeholder="Any"
                  style={{ flex: 1 }}
                />
                <TextField
                  label="Bathrooms (min)"
                  value={bathrooms}
                  onChangeText={setBathrooms}
                  keyboardType="number-pad"
                  placeholder="Any"
                  style={{ flex: 1 }}
                />
              </View>
              <Pressable
                accessibilityRole="checkbox"
                accessibilityState={{ checked: verifiedOnly }}
                onPress={() => setVerifiedOnly((value) => !value)}
                style={styles.checkRow}
              >
                <View style={[styles.checkbox, verifiedOnly && styles.checkboxOn]}>
                  {verifiedOnly ? (
                    <Ionicons name="checkmark" size={15} color={colors.white} />
                  ) : null}
                </View>
                <View style={{ flex: 1 }}>
                  <AppText variant="h3">Verified publishers only</AppText>
                  <AppText variant="small" color={colors.ink500}>
                    KC Technology reviewed the publisher’s identity.
                  </AppText>
                </View>
              </Pressable>
              <Notice tone="info">
                A verified badge is not a government guarantee of land title. Always inspect
                documents and the property before paying.
              </Notice>
            </ScrollView>
            <View style={styles.modalActions}>
              <Button label="Clear" variant="outline" onPress={clearFilters} fullWidth={false} />
              <Button label="Show results" onPress={() => setFilterOpen(false)} fullWidth={false} />
            </View>
          </View>
        </View>
      </Modal>
    </Screen>
  );
}

function Chip({ label, onClear }: { label: string; onClear: () => void }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`Remove ${label} filter`}
      onPress={onClear}
      style={styles.chip}
    >
      <AppText variant="tiny" color={colors.teal700}>
        {label}
      </AppText>
      <Ionicons name="close" size={13} color={colors.teal700} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  headingRow: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: spacing.md,
    paddingTop: spacing.md,
  },
  filterButton: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    minHeight: 44,
    paddingHorizontal: spacing.md,
    borderRadius: radius.md,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.ink200,
  },
  searchRow: {
    flexDirection: "row",
    alignItems: "flex-end",
    gap: spacing.sm,
    marginTop: spacing.md,
  },
  toolbar: {
    marginTop: spacing.md,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: spacing.md,
  },
  chips: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: spacing.sm,
    alignItems: "center",
    marginVertical: spacing.md,
  },
  chip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    borderRadius: radius.pill,
    backgroundColor: colors.teal100,
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  pagination: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginTop: spacing.xl,
  },
  modalBackdrop: { flex: 1, backgroundColor: "rgba(6,9,11,0.45)", justifyContent: "flex-end" },
  modalSheet: {
    backgroundColor: colors.paper,
    borderTopLeftRadius: radius.xl,
    borderTopRightRadius: radius.xl,
    padding: spacing.lg,
    maxHeight: "92%",
  },
  modalHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: spacing.md,
  },
  twoColumns: { flexDirection: "row", gap: spacing.sm },
  checkRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
    minHeight: 52,
    backgroundColor: colors.surface,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.ink100,
    padding: spacing.md,
  },
  checkbox: {
    width: 24,
    height: 24,
    borderRadius: 6,
    borderWidth: 1,
    borderColor: colors.ink300,
    alignItems: "center",
    justifyContent: "center",
  },
  checkboxOn: { backgroundColor: colors.teal700, borderColor: colors.teal700 },
  modalActions: {
    flexDirection: "row",
    justifyContent: "space-between",
    gap: spacing.sm,
    paddingTop: spacing.md,
  },
});
