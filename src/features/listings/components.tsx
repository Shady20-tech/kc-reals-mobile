import { Ionicons } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import { useState } from "react";
import {
  Dimensions,
  FlatList,
  Image,
  Pressable,
  StyleSheet,
  Text,
  View,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
} from "react-native";
import MapView, { Marker } from "react-native-maps";

import { Badge, Card, Row, type IconName } from "@/components/ui";
import { formatArea, formatMoney, titleCase } from "@/lib/format";
import { colors, radius, spacing } from "@/lib/theme";
import type { ListingCardModel, ListingDetailModel, ListingStatus } from "@/lib/types";
import { listingStatusLabel } from "./api";

export function ListingStatusBadge({ status }: { status: ListingStatus }) {
  const tone =
    status === "published"
      ? "success"
      : status === "pending_review"
        ? "warning"
        : status === "rejected"
          ? "danger"
          : status === "under_offer"
            ? "info"
            : "neutral";
  return <Badge label={listingStatusLabel(status)} tone={tone} />;
}

export function ListingCard({
  listing,
  favorite,
  onToggleFavorite,
  compact = false,
}: {
  listing: ListingCardModel;
  favorite?: boolean;
  onToggleFavorite?: () => void;
  compact?: boolean;
}) {
  const router = useRouter();
  return (
    <Card
      style={[styles.listingCard, compact && styles.listingCardCompact]}
      onPress={() => router.push(`/listing/${listing.id}`)}
      accessibilityLabel={`View ${listing.title}`}
    >
      <View style={styles.mediaWrap}>
        {listing.imageUrl ? (
          <Image source={{ uri: listing.imageUrl }} style={styles.media} resizeMode="cover" />
        ) : (
          <View style={[styles.media, styles.mediaEmpty]}>
            <Ionicons name="image-outline" size={26} color={colors.ink400} />
          </View>
        )}
        <View style={styles.mediaTopRow}>
          <Badge label={titleCase(listing.listingType)} tone="neutral" />
          {listing.publisherVerified ? (
            <Badge label="Verified" tone="success" icon="shield-checkmark-outline" />
          ) : null}
        </View>
        {onToggleFavorite ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={favorite ? "Remove from saved properties" : "Save property"}
            accessibilityState={{ selected: Boolean(favorite) }}
            onPress={(event) => {
              event.stopPropagation();
              onToggleFavorite();
            }}
            style={styles.favoriteButton}
          >
            <Ionicons
              name={favorite ? "heart" : "heart-outline"}
              size={19}
              color={favorite ? colors.danger : colors.ink900}
            />
          </Pressable>
        ) : null}
      </View>
      <View style={styles.listingBody}>
        <View style={styles.priceRow}>
          <TextPrice listing={listing} />
          <ListingStatusBadge status={listing.status} />
        </View>
        <Pressable onPress={() => router.push(`/listing/${listing.id}`)}>
          <TextTitle title={listing.title} />
        </Pressable>
        <View style={styles.locationRow}>
          <Ionicons name="location-outline" size={13} color={colors.ink400} />
          <TextMuted>{[listing.locality, listing.regionName].filter(Boolean).join(", ")}</TextMuted>
        </View>
        <View style={styles.facts}>
          {listing.bedrooms !== null ? (
            <Fact icon="bed-outline" label={`${listing.bedrooms} bed`} />
          ) : null}
          {listing.bathrooms !== null ? (
            <Fact icon="water-outline" label={`${listing.bathrooms} bath`} />
          ) : null}
          {listing.buildingAreaSqm !== null ? (
            <Fact icon="resize-outline" label={formatArea(listing.buildingAreaSqm)} />
          ) : listing.landAreaSqm !== null ? (
            <Fact icon="resize-outline" label={formatArea(listing.landAreaSqm)} />
          ) : null}
        </View>
      </View>
    </Card>
  );
}

function TextPrice({ listing }: { listing: ListingCardModel }) {
  return (
    <View style={{ flex: 1 }}>
      <View style={{ flexDirection: "row", alignItems: "baseline", gap: 4 }}>
        <TextStrong>
          {formatMoney(listing.priceMinor, listing.currency, {
            onRequest: listing.priceOnRequest,
            period: listing.pricePeriod,
          })}
        </TextStrong>
      </View>
    </View>
  );
}

function TextTitle({ title }: { title: string }) {
  return <TextTitleBase>{title}</TextTitleBase>;
}

function TextTitleBase({ children }: { children: string }) {
  return (
    <TextBase style={styles.title} numberOfLines={2}>
      {children}
    </TextBase>
  );
}

function TextMuted({ children }: { children: string }) {
  return (
    <TextBase style={styles.muted} numberOfLines={1}>
      {children}
    </TextBase>
  );
}

function TextStrong({ children }: { children: string }) {
  return <TextBase style={styles.price}>{children}</TextBase>;
}

function TextBase({
  children,
  style,
  numberOfLines,
}: {
  children: string;
  style: object;
  numberOfLines?: number;
}) {
  return (
    <Text numberOfLines={numberOfLines} style={style}>
      {children}
    </Text>
  );
}

function Fact({ icon, label }: { icon: IconName; label: string }) {
  return (
    <View style={styles.fact}>
      <Ionicons name={icon} size={13} color={colors.ink500} />
      <TextBase style={styles.factLabel}>{label}</TextBase>
    </View>
  );
}

export function ImageGallery({ images }: { images: ListingDetailModel["images"] }) {
  const [index, setIndex] = useState(0);
  const width = Dimensions.get("window").width - spacing.lg * 2;
  if (images.length === 0) {
    return (
      <View style={[styles.galleryEmpty, { width }]}>
        <Ionicons name="image-outline" size={32} color={colors.ink400} />
        <TextBase style={styles.muted}>No photograph was supplied for this property.</TextBase>
      </View>
    );
  }
  const onScroll = (event: NativeSyntheticEvent<NativeScrollEvent>) => {
    const next = Math.round(event.nativeEvent.contentOffset.x / width);
    if (next !== index) setIndex(next);
  };
  return (
    <View>
      <FlatList
        horizontal
        pagingEnabled
        showsHorizontalScrollIndicator={false}
        data={images}
        keyExtractor={(item) => item.id}
        onScroll={onScroll}
        scrollEventThrottle={16}
        renderItem={({ item }) => (
          <Image
            source={{ uri: item.url }}
            style={{ width, height: width * 0.72, borderRadius: radius.lg }}
            resizeMode="cover"
            accessibilityLabel={item.alt}
          />
        )}
      />
      {images.length > 1 ? (
        <View style={styles.dots}>
          {images.map((image, dotIndex) => (
            <View key={image.id} style={[styles.dot, dotIndex === index && styles.dotActive]} />
          ))}
        </View>
      ) : null}
    </View>
  );
}

export function LocationMap({
  location,
  title,
}: {
  location: ListingDetailModel["location"];
  title: string;
}) {
  if (!location) {
    return (
      <Card style={styles.mapUnavailable}>
        <Ionicons name="map-outline" size={24} color={colors.ink400} />
        <TextBase style={styles.muted}>
          This property has no public map position. The listing still has a verified locality.
        </TextBase>
      </Card>
    );
  }
  return (
    <View style={styles.mapWrap}>
      <MapView
        style={styles.map}
        initialRegion={{
          latitude: location.latitude,
          longitude: location.longitude,
          latitudeDelta: 0.035,
          longitudeDelta: 0.035,
        }}
        pitchEnabled={false}
        rotateEnabled={false}
      >
        <Marker
          coordinate={{ latitude: location.latitude, longitude: location.longitude }}
          title={title}
          description={`Approximate location, within ${location.precisionMetres || 0}m`}
        />
      </MapView>
      <View style={styles.mapNote}>
        <Ionicons name="information-circle-outline" size={14} color={colors.ink500} />
        <TextBase style={styles.mapNoteText}>
          Approximate position only. Exact coordinates are private.
        </TextBase>
      </View>
    </View>
  );
}

export function ListingFacts({ listing }: { listing: ListingDetailModel }) {
  return (
    <Card>
      <Row label="Reference" value={listing.reference} icon="barcode-outline" />
      <Row label="Type" value={titleCase(listing.listingType)} icon="pricetag-outline" />
      <Row label="Property" value={titleCase(listing.propertyKind)} icon="home-outline" />
      <Row label="Class" value={titleCase(listing.propertyType)} icon="business-outline" />
      <Row
        label="Bedrooms"
        value={listing.bedrooms !== null ? String(listing.bedrooms) : "—"}
        icon="bed-outline"
      />
      <Row
        label="Bathrooms"
        value={listing.bathrooms !== null ? String(listing.bathrooms) : "—"}
        icon="water-outline"
      />
      <Row
        label="Building area"
        value={formatArea(listing.buildingAreaSqm)}
        icon="resize-outline"
      />
      <Row label="Land area" value={formatArea(listing.landAreaSqm)} icon="leaf-outline" />
      <Row
        label="Published"
        value={listing.publishedAt ? new Date(listing.publishedAt).toLocaleDateString() : "—"}
        icon="calendar-outline"
      />
      <Row label="Views" value={String(listing.viewCount)} icon="eye-outline" />
    </Card>
  );
}

const styles = StyleSheet.create({
  listingCard: { padding: 0, overflow: "hidden" },
  listingCardCompact: { marginBottom: spacing.md },
  mediaWrap: { position: "relative" },
  media: { width: "100%", aspectRatio: 1.55, backgroundColor: colors.ink100 },
  mediaEmpty: { alignItems: "center", justifyContent: "center" },
  mediaTopRow: {
    position: "absolute",
    top: 10,
    left: 10,
    right: 10,
    flexDirection: "row",
    justifyContent: "space-between",
    gap: 8,
  },
  favoriteButton: {
    position: "absolute",
    right: 10,
    bottom: 10,
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: "rgba(255,255,255,0.94)",
    alignItems: "center",
    justifyContent: "center",
  },
  listingBody: { padding: spacing.md, gap: 5 },
  priceRow: { flexDirection: "row", alignItems: "center", gap: 8 },
  price: { fontSize: 18, fontWeight: "800", color: colors.ink950, flex: 1 },
  title: { fontSize: 15, fontWeight: "700", color: colors.ink900, lineHeight: 20 },
  locationRow: { flexDirection: "row", alignItems: "center", gap: 4 },
  muted: { fontSize: 12, color: colors.ink500, flexShrink: 1 },
  facts: { flexDirection: "row", flexWrap: "wrap", gap: 10, marginTop: 2 },
  fact: { flexDirection: "row", alignItems: "center", gap: 4 },
  factLabel: { fontSize: 11, color: colors.ink500, fontWeight: "600" },
  galleryEmpty: {
    height: 220,
    borderRadius: radius.lg,
    backgroundColor: colors.ink50,
    alignItems: "center",
    justifyContent: "center",
    gap: spacing.sm,
  },
  dots: { flexDirection: "row", justifyContent: "center", gap: 5, marginTop: 8 },
  dot: { width: 6, height: 6, borderRadius: 3, backgroundColor: colors.ink200 },
  dotActive: { width: 18, backgroundColor: colors.teal700 },
  mapWrap: {
    borderRadius: radius.lg,
    overflow: "hidden",
    borderWidth: 1,
    borderColor: colors.ink100,
  },
  map: { width: "100%", height: 230 },
  mapNote: {
    flexDirection: "row",
    gap: 6,
    padding: spacing.sm,
    backgroundColor: colors.ink50,
    alignItems: "center",
  },
  mapNoteText: { fontSize: 11, color: colors.ink500, flex: 1 },
  mapUnavailable: { alignItems: "center", gap: spacing.sm, paddingVertical: spacing.xl },
});
