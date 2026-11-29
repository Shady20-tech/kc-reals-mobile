import { Ionicons } from "@expo/vector-icons";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useEffect, useState } from "react";
import { Linking, Modal, Pressable, ScrollView, Share, StyleSheet, View } from "react-native";

import {
  AppText,
  Avatar,
  Badge,
  Button,
  Card,
  EmptyState,
  ErrorState,
  LoadingState,
  Notice,
  Screen,
  TextField,
} from "@/components/ui";
import { useAuth } from "@/features/auth/AuthProvider";
import { isListingOwnedBy } from "@/features/listings/access";
import { loadFavoriteIds, toggleFavorite } from "@/features/favorites/api";
import { submitListingInquiry } from "@/features/inquiries/api";
import { loadListing, recordListingView } from "@/features/listings/api";
import {
  ImageGallery,
  ListingFacts,
  ListingStatusBadge,
  LocationMap,
} from "@/features/listings/components";
import { formatMoney, humanError, titleCase } from "@/lib/format";
import { colors, radius, spacing } from "@/lib/theme";
import { inquiryFormSchema } from "@/lib/validation";

export default function ListingDetailScreen() {
  const params = useLocalSearchParams<{ id?: string }>();
  const id = typeof params.id === "string" ? params.id : "";
  const router = useRouter();
  const queryClient = useQueryClient();
  const { session, profile } = useAuth();
  const [inquiryOpen, setInquiryOpen] = useState(false);
  const [fullName, setFullName] = useState(profile?.full_name ?? "");
  const [email, setEmail] = useState(profile?.email ?? session?.user.email ?? "");
  const [phone, setPhone] = useState(profile?.phone ?? "");
  const [message, setMessage] = useState("I would like more information about this property.");
  const [purpose, setPurpose] = useState("");
  const [viewing, setViewing] = useState(false);
  const [consent, setConsent] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [sentReference, setSentReference] = useState<string | null>(null);
  const [successOpen, setSuccessOpen] = useState(false);

  const listing = useQuery({
    queryKey: ["listing", id],
    queryFn: () => loadListing(id),
    enabled: Boolean(id),
  });
  const favorites = useQuery({
    queryKey: ["favorite-ids", session?.user.id],
    queryFn: () => loadFavoriteIds(session?.user.id ?? ""),
    enabled: Boolean(session?.user.id),
  });
  const favoriteMutation = useMutation({
    mutationFn: toggleFavorite,
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ["favorite-ids"] });
      await queryClient.invalidateQueries({ queryKey: ["favorite-listings"] });
    },
  });
  const inquiryMutation = useMutation({ mutationFn: submitListingInquiry });

  useEffect(() => {
    if (id) void recordListingView(id);
  }, [id]);

  async function submitInquiry() {
    const parsed = inquiryFormSchema.safeParse({
      listingId: id,
      fullName,
      email,
      phone,
      message,
      acquisitionPurpose: purpose,
      viewingRequest: viewing,
      consent,
    });
    if (!parsed.success) {
      setFieldErrors(
        Object.fromEntries(
          parsed.error.issues.map((issue) => [String(issue.path[0]), issue.message]),
        ),
      );
      return;
    }
    if (!parsed.data.consent) {
      setError("Confirm that KC Technology may contact you about this property.");
      return;
    }
    setFieldErrors({});
    setError(null);
    try {
      const result = await inquiryMutation.mutateAsync(parsed.data);
      setSentReference(result.reference);
      setInquiryOpen(false);
      setSuccessOpen(true);
    } catch (cause) {
      setError(humanError(cause instanceof Error ? cause.message : null));
    }
  }

  if (listing.isLoading) {
    return (
      <Screen>
        <LoadingState label="Loading this property…" />
      </Screen>
    );
  }
  if (listing.isError) {
    return (
      <Screen>
        <ErrorState
          message={humanError(listing.error instanceof Error ? listing.error.message : null)}
          onRetry={() => void listing.refetch()}
        />
      </Screen>
    );
  }
  if (!listing.data) {
    return (
      <Screen>
        <EmptyState
          title="Property not available"
          message="This listing may have been withdrawn, sold or rented. Browse the marketplace for current property."
          action={
            <Button
              label="Back to search"
              onPress={() => router.push("/(tabs)/search")}
              fullWidth={false}
            />
          }
        />
      </Screen>
    );
  }

  const item = listing.data;
  const favorite = favorites.data?.has(item.id) ?? false;
  const isOwner = isListingOwnedBy(item, session?.user.id);

  return (
    <Screen>
      <View style={styles.topBar}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Go back"
          onPress={() => router.back()}
          style={styles.iconButton}
        >
          <Ionicons name="arrow-back" size={21} color={colors.ink900} />
        </Pressable>
        <View style={{ flex: 1 }} />
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Share property"
          onPress={() =>
            void Share.share({
              message: `${item.title} — ${formatMoney(item.priceMinor, item.currency, { onRequest: item.priceOnRequest, period: item.pricePeriod })}`,
            })
          }
          style={styles.iconButton}
        >
          <Ionicons name="share-outline" size={21} color={colors.ink900} />
        </Pressable>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={favorite ? "Remove from saved" : "Save property"}
          accessibilityState={{ selected: favorite }}
          onPress={() => {
            if (!session) {
              router.push("/(auth)/login");
              return;
            }
            favoriteMutation.mutate({
              userId: session.user.id,
              listingId: item.id,
              favorite: !favorite,
            });
          }}
          style={styles.iconButton}
        >
          <Ionicons
            name={favorite ? "heart" : "heart-outline"}
            size={21}
            color={favorite ? colors.danger : colors.ink900}
          />
        </Pressable>
      </View>

      <ImageGallery images={item.images} />

      <View style={styles.titleBlock}>
        <View style={styles.badgeRow}>
          <ListingStatusBadge status={item.status} />
          <Badge label={titleCase(item.listingType)} tone="info" />
          {item.publisherVerified ? (
            <Badge label="Verified publisher" tone="success" icon="shield-checkmark-outline" />
          ) : null}
        </View>
        <AppText variant="h1" style={{ marginTop: spacing.sm }}>
          {item.title}
        </AppText>
        <AppText variant="h2" color={colors.teal700} style={{ marginTop: 4 }}>
          {formatMoney(item.priceMinor, item.currency, {
            onRequest: item.priceOnRequest,
            period: item.pricePeriod,
          })}
        </AppText>
        <View style={styles.locationRow}>
          <Ionicons name="location-outline" size={16} color={colors.ink500} />
          <AppText variant="body" color={colors.ink500}>
            {[item.locality, item.regionName].filter(Boolean).join(", ")}
          </AppText>
        </View>
      </View>

      {isOwner ? (
        <Button
          label="Edit this listing"
          variant="outline"
          icon="create-outline"
          onPress={() => router.push(`/listing/${item.id}/edit`)}
        />
      ) : null}

      <Card style={{ marginTop: spacing.lg }}>
        <AppText variant="h2">About this property</AppText>
        <AppText
          variant="body"
          color={colors.ink600}
          style={{ marginTop: spacing.sm, lineHeight: 23 }}
        >
          {item.description}
        </AppText>
      </Card>

      {item.highlights.length > 0 ? (
        <Card style={{ marginTop: spacing.md }}>
          <AppText variant="h2">Highlights</AppText>
          <View style={{ marginTop: spacing.sm, gap: 7 }}>
            {item.highlights.map((highlight) => (
              <View key={highlight} style={styles.bulletRow}>
                <Ionicons name="checkmark-circle" size={16} color={colors.teal700} />
                <AppText variant="small" color={colors.ink600} style={{ flex: 1 }}>
                  {highlight}
                </AppText>
              </View>
            ))}
          </View>
        </Card>
      ) : null}

      {item.amenities.length > 0 ? (
        <Card style={{ marginTop: spacing.md }}>
          <AppText variant="h2">Amenities</AppText>
          <View style={styles.amenities}>
            {item.amenities.map((amenity) => (
              <Badge key={amenity} label={titleCase(amenity)} tone="neutral" />
            ))}
          </View>
        </Card>
      ) : null}

      <View style={{ marginTop: spacing.md }}>
        <ListingFacts listing={item} />
      </View>

      <View style={{ marginTop: spacing.md }}>
        <LocationMap location={item.location} title={item.title} />
      </View>

      <Card style={{ marginTop: spacing.md }}>
        <View style={styles.agentRow}>
          <Avatar name={item.agentName ?? "KC Real Estate"} size={50} />
          <View style={{ flex: 1 }}>
            <AppText variant="h3">{item.agentName ?? "KC Real Estate"}</AppText>
            <AppText variant="small" color={colors.ink500}>
              {item.agentName ? "Listing agent" : "KC Technology real estate team"}
            </AppText>
          </View>
          {item.publisherVerified ? (
            <Ionicons name="shield-checkmark" size={22} color={colors.success} />
          ) : null}
        </View>
        <View style={styles.contactRow}>
          {item.agentPhone ? (
            <Button
              label="Call"
              icon="call-outline"
              variant="outline"
              fullWidth={false}
              onPress={() => void Linking.openURL(`tel:${item.agentPhone}`)}
            />
          ) : null}
          {item.agentEmail ? (
            <Button
              label="Email"
              icon="mail-outline"
              variant="outline"
              fullWidth={false}
              onPress={() => void Linking.openURL(`mailto:${item.agentEmail}`)}
            />
          ) : null}
          <Button
            label="Enquire"
            icon="chatbubble-outline"
            fullWidth={false}
            onPress={() => setInquiryOpen(true)}
          />
        </View>
        <AppText variant="tiny" color={colors.ink400} style={{ marginTop: spacing.sm }}>
          KC Technology reviewed the publisher’s identity where a verified badge is shown. This is
          not a government guarantee of land title. Inspect documents and the property before
          paying.
        </AppText>
      </Card>

      <Modal
        visible={inquiryOpen}
        transparent
        animationType="slide"
        onRequestClose={() => setInquiryOpen(false)}
      >
        <View style={styles.modalBackdrop}>
          <View style={styles.modalSheet}>
            <View style={styles.modalHeader}>
              <View style={{ flex: 1 }}>
                <AppText variant="h2">Enquire about this property</AppText>
                <AppText variant="small" color={colors.ink500}>
                  {item.reference}
                </AppText>
              </View>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Close enquiry form"
                onPress={() => setInquiryOpen(false)}
              >
                <Ionicons name="close" size={24} color={colors.ink700} />
              </Pressable>
            </View>
            <ScrollView
              showsVerticalScrollIndicator={false}
              contentContainerStyle={{ gap: spacing.md, paddingBottom: spacing.xl }}
            >
              {error ? <Notice tone="danger">{error}</Notice> : null}
              <TextField
                label="Full name"
                value={fullName}
                onChangeText={setFullName}
                error={fieldErrors.fullName}
              />
              <TextField
                label="Email"
                value={email}
                onChangeText={setEmail}
                autoCapitalize="none"
                keyboardType="email-address"
                error={fieldErrors.email}
              />
              <TextField
                label="Phone"
                value={phone}
                onChangeText={setPhone}
                keyboardType="phone-pad"
                error={fieldErrors.phone}
              />
              <TextField
                label="Message"
                value={message}
                onChangeText={setMessage}
                multiline
                numberOfLines={5}
                error={fieldErrors.message}
              />
              <View style={styles.purposeRow}>
                {["residence", "investment", "business", "other"].map((value) => (
                  <Pressable
                    key={value}
                    onPress={() => setPurpose(purpose === value ? "" : value)}
                    style={[styles.purposeChip, purpose === value && styles.purposeChipActive]}
                  >
                    <AppText
                      variant="tiny"
                      color={purpose === value ? colors.white : colors.ink600}
                    >
                      {titleCase(value)}
                    </AppText>
                  </Pressable>
                ))}
              </View>
              <Pressable
                accessibilityRole="checkbox"
                accessibilityState={{ checked: viewing }}
                onPress={() => setViewing((value) => !value)}
                style={styles.checkRow}
              >
                <View style={[styles.checkbox, viewing && styles.checkboxOn]}>
                  {viewing ? <Ionicons name="checkmark" size={15} color={colors.white} /> : null}
                </View>
                <AppText variant="small" color={colors.ink600}>
                  I would like to arrange a viewing.
                </AppText>
              </Pressable>
              <Pressable
                accessibilityRole="checkbox"
                accessibilityState={{ checked: consent }}
                onPress={() => setConsent((value) => !value)}
                style={styles.checkRow}
              >
                <View style={[styles.checkbox, consent && styles.checkboxOn]}>
                  {consent ? <Ionicons name="checkmark" size={15} color={colors.white} /> : null}
                </View>
                <AppText variant="small" color={colors.ink600}>
                  KC Technology may contact me about this property.
                </AppText>
              </Pressable>
              <Button
                label="Send enquiry"
                onPress={submitInquiry}
                loading={inquiryMutation.isPending}
              />
            </ScrollView>
          </View>
        </View>
      </Modal>

      <Modal
        visible={successOpen}
        transparent
        animationType="fade"
        onRequestClose={() => setSuccessOpen(false)}
      >
        <View style={styles.successBackdrop}>
          <View style={styles.successCard}>
            <View style={styles.successIcon}>
              <Ionicons name="checkmark" size={30} color={colors.white} />
            </View>
            <AppText variant="h2" style={{ textAlign: "center" }}>
              Enquiry Sent
            </AppText>
            <AppText variant="small" color={colors.ink500} style={{ textAlign: "center" }}>
              {sentReference ? `Reference ${sentReference}. ` : ""}
              The KC Technology team will contact you about this property.
            </AppText>
            <Button label="Done" onPress={() => setSuccessOpen(false)} />
          </View>
        </View>
      </Modal>
    </Screen>
  );
}

const styles = StyleSheet.create({
  topBar: {
    flexDirection: "row",
    gap: spacing.sm,
    alignItems: "center",
    paddingTop: spacing.sm,
    marginBottom: spacing.sm,
  },
  iconButton: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.ink100,
    alignItems: "center",
    justifyContent: "center",
  },
  titleBlock: { marginTop: spacing.lg, gap: 4 },
  badgeRow: { flexDirection: "row", gap: 6, flexWrap: "wrap" },
  locationRow: { flexDirection: "row", alignItems: "center", gap: 4, marginTop: 2 },
  bulletRow: { flexDirection: "row", alignItems: "flex-start", gap: 7 },
  amenities: { flexDirection: "row", flexWrap: "wrap", gap: 6, marginTop: spacing.sm },
  agentRow: { flexDirection: "row", alignItems: "center", gap: spacing.md },
  contactRow: { flexDirection: "row", flexWrap: "wrap", gap: spacing.sm, marginTop: spacing.md },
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
    gap: spacing.md,
    alignItems: "flex-start",
    marginBottom: spacing.md,
  },
  purposeRow: { flexDirection: "row", flexWrap: "wrap", gap: spacing.sm },
  purposeChip: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: colors.ink200,
    backgroundColor: colors.surface,
  },
  purposeChipActive: { backgroundColor: colors.teal700, borderColor: colors.teal700 },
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
  successBackdrop: {
    flex: 1,
    backgroundColor: "rgba(6,9,11,0.45)",
    alignItems: "center",
    justifyContent: "center",
    padding: spacing.lg,
  },
  successCard: {
    width: "100%",
    maxWidth: 360,
    backgroundColor: colors.paper,
    borderRadius: radius.xl,
    padding: spacing.lg,
    alignItems: "center",
    gap: spacing.md,
  },
  successIcon: {
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: colors.teal700,
    alignItems: "center",
    justifyContent: "center",
  },
});
