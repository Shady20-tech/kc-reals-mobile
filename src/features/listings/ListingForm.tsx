import { Ionicons } from "@expo/vector-icons";
import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { Image, Pressable, StyleSheet, View } from "react-native";

import { AppText, Button, Card, Notice, SelectField, TextField } from "@/components/ui";
import { loadDivisions, loadRegions, loadSubdivisions } from "@/features/listings/api";
import { pickPropertyImages, type PickedImage } from "@/features/uploads/upload";
import {
  LISTING_TYPES,
  PRICE_PERIODS,
  PRICE_PERIODS_BY_TYPE,
  PROPERTY_KINDS,
  PROPERTY_TYPES,
} from "@/lib/constants";
import { humanError, titleCase } from "@/lib/format";
import { colors, radius, spacing } from "@/lib/theme";
import type { DashboardListing } from "@/lib/types";
import { listingFormSchema, type ListingFormValues } from "@/lib/validation";

export type ListingSubmitIntent = "draft" | "review" | "publish";

export type ListingPrivateDetails = {
  exactAddress: string | null;
  exactLongitude: number | null;
  exactLatitude: number | null;
  ownerName: string | null;
  ownerPhone: string | null;
  ownerEmail: string | null;
  internalNotes: string | null;
};

const EMPTY: ListingFormValues = {
  title: "",
  description: "",
  listingType: "sale",
  propertyKind: "house",
  propertyType: "residential",
  regionId: "",
  divisionId: "",
  subdivisionId: "",
  locality: "",
  highlights: "",
  amenities: "",
  price: "",
  pricePeriod: "total",
  priceOnRequest: false,
  landAreaSqm: "",
  buildingAreaSqm: "",
  bedrooms: "",
  bathrooms: "",
  yearBuilt: "",
  longitude: "",
  latitude: "",
  exactAddress: "",
  ownerName: "",
  ownerPhone: "",
  ownerEmail: "",
  internalNotes: "",
};

function text(value: number | null | undefined): string {
  return value === null || value === undefined ? "" : String(value);
}

export function ListingForm({
  initial,
  privateDetails,
  mode,
  submitting,
  onSubmit,
}: {
  initial?: DashboardListing;
  privateDetails?: ListingPrivateDetails | null;
  mode: "agent" | "team";
  submitting?: boolean;
  onSubmit: (
    values: ListingFormValues,
    images: PickedImage[],
    intent: ListingSubmitIntent,
  ) => Promise<void>;
}) {
  const [values, setValues] = useState<ListingFormValues>(() => ({
    ...EMPTY,
    ...(initial
      ? {
          title: initial.title,
          description: initial.description,
          listingType: initial.listingType,
          propertyKind: initial.propertyKind,
          propertyType: initial.propertyType,
          regionId: initial.regionId,
          divisionId: initial.divisionId ?? "",
          subdivisionId: initial.subdivisionId ?? "",
          locality: initial.locality ?? "",
          highlights: initial.highlights.join("\n"),
          amenities: initial.amenities.join("\n"),
          price: initial.priceOnRequest ? "" : text(initial.priceMinor),
          pricePeriod: (PRICE_PERIODS_BY_TYPE[initial.listingType] ?? PRICE_PERIODS).includes(
            initial.pricePeriod,
          )
            ? initial.pricePeriod
            : ((PRICE_PERIODS_BY_TYPE[initial.listingType] ?? PRICE_PERIODS)[0] ?? "total"),
          priceOnRequest: initial.priceOnRequest,
          landAreaSqm: text(initial.landAreaSqm),
          buildingAreaSqm: text(initial.buildingAreaSqm),
          bedrooms: text(initial.bedrooms),
          bathrooms: text(initial.bathrooms),
          yearBuilt: text(initial.yearBuilt),
          longitude: text(privateDetails?.exactLongitude),
          latitude: text(privateDetails?.exactLatitude),
          exactAddress: privateDetails?.exactAddress ?? "",
          ownerName: privateDetails?.ownerName ?? "",
          ownerPhone: privateDetails?.ownerPhone ?? "",
          ownerEmail: privateDetails?.ownerEmail ?? "",
          internalNotes: privateDetails?.internalNotes ?? "",
        }
      : {}),
  }));
  const [images, setImages] = useState<PickedImage[]>([]);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);

  const regions = useQuery({ queryKey: ["regions"], queryFn: loadRegions });
  const divisions = useQuery({
    queryKey: ["divisions", values.regionId],
    queryFn: () => loadDivisions(values.regionId),
    enabled: Boolean(values.regionId),
  });
  const subdivisions = useQuery({
    queryKey: ["subdivisions", values.divisionId],
    queryFn: () => loadSubdivisions(values.divisionId),
    enabled: Boolean(values.divisionId),
  });

  const periods = PRICE_PERIODS_BY_TYPE[values.listingType] ?? PRICE_PERIODS;

  const showRooms = !["land", "farm"].includes(values.propertyKind);
  const showBuilding = !["land", "farm"].includes(values.propertyKind);
  const showYear = !["land", "farm", "office", "shop", "warehouse"].includes(values.propertyKind);

  function update<K extends keyof ListingFormValues>(key: K, value: ListingFormValues[K]) {
    setValues((current) => ({ ...current, [key]: value }));
  }

  async function chooseImages() {
    try {
      const picked = await pickPropertyImages(10 - images.length);
      setImages((current) => [...current, ...picked].slice(0, 10));
    } catch (cause) {
      setError(humanError(cause instanceof Error ? cause.message : null));
    }
  }

  async function submit(intent: ListingSubmitIntent) {
    if (intent !== "draft" && images.length === 0 && !initial?.imageUrl) {
      setError("Add at least 1 photograph before submitting or publishing this listing.");
      return;
    }
    const parsed = listingFormSchema.safeParse(values);
    if (!parsed.success) {
      setErrors(
        Object.fromEntries(
          parsed.error.issues.map((issue) => [String(issue.path[0]), issue.message]),
        ),
      );
      setError("Review the highlighted fields.");
      return;
    }
    setErrors({});
    setError(null);
    try {
      await onSubmit(parsed.data, images, intent);
    } catch (cause) {
      setError(humanError(cause instanceof Error ? cause.message : null));
    }
  }

  return (
    <View style={{ gap: spacing.md }}>
      {error ? <Notice tone="danger">{error}</Notice> : null}

      <Card style={{ gap: spacing.md }}>
        <AppText variant="h2">Identity</AppText>
        <TextField
          label="Listing title"
          value={values.title}
          onChangeText={(value) => update("title", value)}
          error={errors.title}
          placeholder="4-bedroom family house in Buea"
        />
        <TextField
          label="Description"
          value={values.description}
          onChangeText={(value) => update("description", value)}
          multiline
          numberOfLines={6}
          error={errors.description}
          hint="Describe the property, its condition and what is included. Do not invent certifications or guarantees."
        />
        <SelectField
          label="Listing type"
          value={values.listingType}
          options={LISTING_TYPES.map((value) => ({ value, label: titleCase(value) }))}
          onChange={(value) =>
            setValues((current) => {
              const nextPeriods = PRICE_PERIODS_BY_TYPE[value] ?? PRICE_PERIODS;
              return {
                ...current,
                listingType: value,
                pricePeriod: nextPeriods.includes(current.pricePeriod)
                  ? current.pricePeriod
                  : (nextPeriods[0] ?? "total"),
              };
            })
          }
        />
        <SelectField
          label="Property kind"
          value={values.propertyKind}
          options={PROPERTY_KINDS.map((value) => ({ value, label: titleCase(value) }))}
          onChange={(value) => update("propertyKind", value)}
        />
        <SelectField
          label="Property class"
          value={values.propertyType}
          options={PROPERTY_TYPES.map((value) => ({ value, label: titleCase(value) }))}
          onChange={(value) => update("propertyType", value)}
        />
      </Card>

      <Card style={{ gap: spacing.md }}>
        <AppText variant="h2">Location</AppText>
        <SelectField
          label="Region"
          value={values.regionId}
          options={(regions.data ?? []).map((region) => ({ value: region.id, label: region.name }))}
          onChange={(value) => {
            update("regionId", value);
            update("divisionId", "");
            update("subdivisionId", "");
          }}
          error={errors.regionId}
        />
        <SelectField
          label="Division"
          value={values.divisionId}
          options={(divisions.data ?? []).map((division) => ({
            value: division.id,
            label: division.name,
          }))}
          onChange={(value) => {
            update("divisionId", value);
            update("subdivisionId", "");
          }}
          placeholder={values.regionId ? "Optional" : "Choose a region first"}
          disabled={!values.regionId}
        />
        <SelectField
          label="Subdivision"
          value={values.subdivisionId}
          options={(subdivisions.data ?? []).map((subdivision) => ({
            value: subdivision.id,
            label: subdivision.name,
          }))}
          onChange={(value) => update("subdivisionId", value)}
          placeholder={values.divisionId ? "Optional" : "Choose a division first"}
          disabled={!values.divisionId}
        />
        <TextField
          label="Locality or quarter"
          value={values.locality}
          onChangeText={(value) => update("locality", value)}
          placeholder="Molyko, Bonapriso, Bastos…"
          error={errors.locality}
        />
      </Card>

      <Card style={{ gap: spacing.md }}>
        <AppText variant="h2">Price and size</AppText>
        <TextField
          label="Price"
          value={values.price}
          onChangeText={(value) => update("price", value)}
          keyboardType="number-pad"
          error={errors.price}
          hint="Whole francs. Leave blank only when the price is on request."
        />
        <SelectField
          label="Price period"
          value={values.pricePeriod}
          options={periods.map((value) => ({ value, label: titleCase(value) }))}
          onChange={(value) => update("pricePeriod", value)}
        />
        <Pressable
          accessibilityRole="checkbox"
          accessibilityState={{ checked: values.priceOnRequest }}
          onPress={() => update("priceOnRequest", !values.priceOnRequest)}
          style={styles.checkRow}
        >
          <View style={[styles.checkbox, values.priceOnRequest && styles.checkboxOn]}>
            {values.priceOnRequest ? (
              <Ionicons name="checkmark" size={15} color={colors.white} />
            ) : null}
          </View>
          <AppText variant="small" color={colors.ink600}>
            Price on request
          </AppText>
        </Pressable>
        <View style={styles.twoColumns}>
          <TextField
            label="Land area (m²)"
            value={values.landAreaSqm}
            onChangeText={(value) => update("landAreaSqm", value)}
            keyboardType="number-pad"
            error={errors.landAreaSqm}
            style={{ flex: 1 }}
          />
          {showBuilding ? (
            <TextField
              label="Building area (m²)"
              value={values.buildingAreaSqm}
              onChangeText={(value) => update("buildingAreaSqm", value)}
              keyboardType="number-pad"
              error={errors.buildingAreaSqm}
              style={{ flex: 1 }}
            />
          ) : null}
        </View>
        {showRooms ? (
          <View style={styles.twoColumns}>
            <TextField
              label="Bedrooms"
              value={values.bedrooms}
              onChangeText={(value) => update("bedrooms", value)}
              keyboardType="number-pad"
              error={errors.bedrooms}
              style={{ flex: 1 }}
            />
            <TextField
              label="Bathrooms"
              value={values.bathrooms}
              onChangeText={(value) => update("bathrooms", value)}
              keyboardType="number-pad"
              error={errors.bathrooms}
              style={{ flex: 1 }}
            />
          </View>
        ) : null}
        {showYear ? (
          <TextField
            label="Year built"
            value={values.yearBuilt}
            onChangeText={(value) => update("yearBuilt", value)}
            keyboardType="number-pad"
            error={errors.yearBuilt}
            hint="Optional."
          />
        ) : null}
      </Card>

      <Card style={{ gap: spacing.md }}>
        <AppText variant="h2">Content</AppText>
        <TextField
          label="Highlights"
          value={values.highlights}
          onChangeText={(value) => update("highlights", value)}
          multiline
          numberOfLines={4}
          hint="One highlight per line."
        />
        <TextField
          label="Amenities"
          value={values.amenities}
          onChangeText={(value) => update("amenities", value)}
          multiline
          numberOfLines={3}
          hint="One amenity per line, e.g. borehole, solar backup, parking."
        />
      </Card>

      <Card style={{ gap: spacing.md }}>
        <AppText variant="h2">Private details</AppText>
        <AppText variant="small" color={colors.ink500}>
          Exact coordinates and the owner’s contact are private. Only the approximate position is
          shown publicly.
        </AppText>
        <View style={styles.twoColumns}>
          <TextField
            label="Longitude"
            value={values.longitude}
            onChangeText={(value) => update("longitude", value)}
            keyboardType="numbers-and-punctuation"
            error={errors.longitude}
            style={{ flex: 1 }}
          />
          <TextField
            label="Latitude"
            value={values.latitude}
            onChangeText={(value) => update("latitude", value)}
            keyboardType="numbers-and-punctuation"
            error={errors.latitude}
            style={{ flex: 1 }}
          />
        </View>
        <TextField
          label="Exact address"
          value={values.exactAddress}
          onChangeText={(value) => update("exactAddress", value)}
        />
        <TextField
          label="Owner name"
          value={values.ownerName}
          onChangeText={(value) => update("ownerName", value)}
        />
        <TextField
          label="Owner phone"
          value={values.ownerPhone}
          onChangeText={(value) => update("ownerPhone", value)}
          keyboardType="phone-pad"
        />
        <TextField
          label="Owner email"
          value={values.ownerEmail}
          onChangeText={(value) => update("ownerEmail", value)}
          autoCapitalize="none"
          keyboardType="email-address"
        />
        {mode === "team" ? (
          <TextField
            label="Internal notes"
            value={values.internalNotes}
            onChangeText={(value) => update("internalNotes", value)}
            multiline
            numberOfLines={3}
          />
        ) : null}
      </Card>

      <Card style={{ gap: spacing.md }}>
        <View style={styles.rowBetween}>
          <AppText variant="h2">Photographs</AppText>
          <Button
            label="Add"
            icon="images-outline"
            variant="outline"
            size="sm"
            fullWidth={false}
            onPress={() => void chooseImages()}
          />
        </View>
        <AppText variant="small" color={colors.ink500}>
          Add up to 10 photographs. At least 1 is required before review or publication; 2 or more
          are recommended. The first is used as the card image.
        </AppText>
        {images.length > 0 ? (
          <View style={styles.thumbs}>
            {images.map((image, index) => (
              <View key={`${image.uri}-${index}`} style={styles.thumbWrap}>
                <Image source={{ uri: image.uri }} style={styles.thumb} />
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Remove photograph"
                  onPress={() =>
                    setImages((current) => current.filter((_, itemIndex) => itemIndex !== index))
                  }
                  style={styles.thumbRemove}
                >
                  <Ionicons name="close" size={13} color={colors.white} />
                </Pressable>
              </View>
            ))}
          </View>
        ) : null}
      </Card>

      <View style={styles.actions}>
        <Button
          label="Save draft"
          variant="outline"
          onPress={() => void submit("draft")}
          loading={submitting}
        />
        {mode === "team" ? (
          <Button
            label="Publish now"
            variant="accent"
            onPress={() => void submit("publish")}
            loading={submitting}
          />
        ) : (
          <Button
            label="Submit for review"
            onPress={() => void submit("review")}
            loading={submitting}
          />
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  twoColumns: { flexDirection: "row", gap: spacing.sm },
  checkRow: { flexDirection: "row", alignItems: "center", gap: spacing.sm, minHeight: 44 },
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
  rowBetween: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    gap: spacing.sm,
  },
  thumbs: { flexDirection: "row", flexWrap: "wrap", gap: spacing.sm },
  thumbWrap: { position: "relative" },
  thumb: { width: 78, height: 78, borderRadius: radius.sm, backgroundColor: colors.ink100 },
  thumbRemove: {
    position: "absolute",
    top: -5,
    right: -5,
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: colors.danger,
    alignItems: "center",
    justifyContent: "center",
  },
  actions: { flexDirection: "row", gap: spacing.sm, marginTop: spacing.md },
});
