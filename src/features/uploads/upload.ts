import { decode } from "base64-arraybuffer";
import * as DocumentPicker from "expo-document-picker";
import * as FileSystem from "expo-file-system/legacy";
import * as ImageManipulator from "expo-image-manipulator";
import * as ImagePicker from "expo-image-picker";

import { KYC_DOCUMENT_KINDS } from "@/lib/constants";
import { supabase } from "@/lib/supabase";
import type { KycDocumentKind } from "@/lib/types";

export type UploadBucket = "property-media" | "kyc-documents" | "avatars";

export type PickedImage = {
  uri: string;
  fileName: string;
  mimeType: string;
  width: number;
  height: number;
};

export type PickedDocument = {
  uri: string;
  fileName: string;
  mimeType: string;
  size: number;
};

type SignedUpload = {
  path: string;
  token: string;
  signedUrl: string;
  maxBytes?: number;
};

async function requestUpload(input: {
  bucket: UploadBucket;
  entityId: string;
  contentType: string;
  extension: string;
}): Promise<SignedUpload> {
  const { data, error } = await supabase.functions.invoke("create-upload-url", {
    body: input,
  });
  if (error) throw new Error(error.message || "Could not prepare the upload.");
  const payload = data as Partial<SignedUpload> | null;
  if (!payload?.path || !payload.token || !payload.signedUrl) {
    throw new Error("The upload service returned an incomplete response.");
  }
  return {
    path: payload.path,
    token: payload.token,
    signedUrl: payload.signedUrl,
    maxBytes: payload.maxBytes,
  };
}

async function uploadBytes(
  bucket: UploadBucket,
  signed: SignedUpload,
  bytes: ArrayBuffer,
  contentType: string,
): Promise<string> {
  if (signed.maxBytes && bytes.byteLength > signed.maxBytes) {
    throw new Error(`This file is larger than ${Math.round(signed.maxBytes / 1024 / 1024)} MB.`);
  }
  const { error } = await supabase.storage
    .from(bucket)
    .uploadToSignedUrl(signed.path, signed.token, bytes, { contentType });
  if (error) throw new Error(error.message || "The file upload failed.");
  return signed.path;
}

export async function pickPropertyImages(limit = 10): Promise<PickedImage[]> {
  const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
  if (!permission.granted) throw new Error("Photo library permission is required.");
  const result = await ImagePicker.launchImageLibraryAsync({
    mediaTypes: ["images"],
    allowsMultipleSelection: true,
    selectionLimit: limit,
    quality: 0.9,
  });
  if (result.canceled) return [];
  return result.assets.slice(0, limit).map((asset) => ({
    uri: asset.uri,
    fileName: asset.fileName ?? `property-${Date.now()}.jpg`,
    mimeType: asset.mimeType ?? "image/jpeg",
    width: asset.width,
    height: asset.height,
  }));
}

export async function pickKycFile(input: {
  kind: "image" | "video" | "document";
}): Promise<PickedImage | PickedDocument | null> {
  if (input.kind === "document") {
    const result = await DocumentPicker.getDocumentAsync({
      type: ["application/pdf", "image/*"],
      copyToCacheDirectory: true,
    });
    if (result.canceled) return null;
    const asset = result.assets[0];
    if (!asset) return null;
    return {
      uri: asset.uri,
      fileName: asset.name,
      mimeType: asset.mimeType ?? "application/pdf",
      size: asset.size ?? 0,
    };
  }

  const permission =
    input.kind === "video"
      ? await ImagePicker.requestMediaLibraryPermissionsAsync()
      : await ImagePicker.requestMediaLibraryPermissionsAsync();
  if (!permission.granted) throw new Error("Photo library permission is required.");
  const result = await ImagePicker.launchImageLibraryAsync({
    mediaTypes: input.kind === "video" ? ["videos"] : ["images"],
    quality: 1,
  });
  if (result.canceled) return null;
  const asset = result.assets[0];
  if (!asset) return null;
  return {
    uri: asset.uri,
    fileName: asset.fileName ?? `kyc-${Date.now()}`,
    mimeType: asset.mimeType ?? (input.kind === "video" ? "video/mp4" : "image/jpeg"),
    width: asset.width,
    height: asset.height,
  };
}

export async function compressPropertyImage(image: PickedImage): Promise<{
  uri: string;
  mimeType: string;
  extension: string;
  width: number;
  height: number;
}> {
  const result = await ImageManipulator.manipulateAsync(
    image.uri,
    [{ resize: { width: Math.min(image.width || 1600, 1600) } }],
    { compress: 0.78, format: ImageManipulator.SaveFormat.JPEG },
  );
  return {
    uri: result.uri,
    mimeType: "image/jpeg",
    extension: "jpg",
    width: result.width,
    height: result.height,
  };
}

async function readArrayBuffer(uri: string): Promise<ArrayBuffer> {
  // Expo ImageManipulator returns a data URI on web and a file URI on native.
  // FileSystem cannot read the web forms, and treating a data URI as base64
  // would upload the URI text instead of the image bytes.
  if (uri.startsWith("data:")) {
    const base64 = uri.slice(uri.indexOf(",") + 1);
    return decode(base64);
  }
  if (uri.startsWith("blob:") || /^https?:\/\//i.test(uri)) {
    const response = await fetch(uri);
    if (!response.ok) throw new Error("The image could not be read.");
    return response.arrayBuffer();
  }
  const base64 = await FileSystem.readAsStringAsync(uri, {
    encoding: FileSystem.EncodingType.Base64,
  });
  return decode(base64);
}

export async function uploadPropertyImageOnly(input: {
  listingId: string;
  image: PickedImage;
}): Promise<{ storagePath: string; width: number; height: number; contentType: string }> {
  const compressed = await compressPropertyImage(input.image);
  const signed = await requestUpload({
    bucket: "property-media",
    entityId: input.listingId,
    contentType: compressed.mimeType,
    extension: compressed.extension,
  });
  const bytes = await readArrayBuffer(compressed.uri);
  const storagePath = await uploadBytes("property-media", signed, bytes, compressed.mimeType);
  return {
    storagePath,
    width: compressed.width,
    height: compressed.height,
    contentType: compressed.mimeType,
  };
}

export async function uploadPropertyImage(input: {
  listingId: string;
  image: PickedImage;
  altText: string;
  position: number;
  isPrimary: boolean;
}): Promise<{ storagePath: string; width: number; height: number }> {
  const compressed = await compressPropertyImage(input.image);
  const signed = await requestUpload({
    bucket: "property-media",
    entityId: input.listingId,
    contentType: compressed.mimeType,
    extension: compressed.extension,
  });
  const bytes = await readArrayBuffer(compressed.uri);
  const storagePath = await uploadBytes("property-media", signed, bytes, compressed.mimeType);

  const { error } = await supabase.from("listing_media").insert({
    listing_id: input.listingId,
    storage_path: storagePath,
    alt_text: input.altText.slice(0, 300),
    position: input.position,
    is_primary: input.isPrimary,
    width: compressed.width,
    height: compressed.height,
  });
  if (error) {
    await supabase.storage.from("property-media").remove([storagePath]);
    throw new Error(error.message || "The image could not be attached.");
  }
  return { storagePath, width: compressed.width, height: compressed.height };
}

export async function uploadKycFile(input: {
  applicationId: string;
  file: PickedImage | PickedDocument;
  kind: string;
  contentType: string;
  extension: string;
  issuingCountry?: string;
  note?: string;
}): Promise<void> {
  if (!KYC_DOCUMENT_KINDS.includes(input.kind as KycDocumentKind)) {
    throw new Error("Unsupported identity document type.");
  }

  let file = input.file;
  let contentType = input.contentType;
  let extension = input.extension;
  if (
    file.mimeType.startsWith("image/") &&
    !["image/jpeg", "image/png", "image/webp"].includes(file.mimeType)
  ) {
    const compressed = await compressPropertyImage(file as PickedImage);
    file = { ...file, uri: compressed.uri, mimeType: compressed.mimeType };
    contentType = compressed.mimeType;
    extension = compressed.extension;
  }

  const signed = await requestUpload({
    bucket: "kyc-documents",
    entityId: input.applicationId,
    contentType,
    extension,
  });
  const bytes = await readArrayBuffer(file.uri);
  const storagePath = await uploadBytes("kyc-documents", signed, bytes, contentType);

  const { error } = await supabase.from("real_estate_kyc_documents").insert({
    application_id: input.applicationId,
    kind: input.kind as KycDocumentKind,
    storage_path: storagePath,
    original_filename: file.fileName.slice(0, 200),
    detected_mime: contentType,
    byte_size: bytes.byteLength,
    issuing_country: input.issuingCountry || null,
    note: input.note || null,
  });
  if (error) {
    await supabase.storage.from("kyc-documents").remove([storagePath]);
    throw new Error(error.message || "The document could not be attached.");
  }
}

export async function uploadAvatar(input: { userId: string; image: PickedImage }): Promise<string> {
  const compressed = await compressPropertyImage(input.image);
  const signed = await requestUpload({
    bucket: "avatars",
    entityId: input.userId,
    contentType: compressed.mimeType,
    extension: compressed.extension,
  });
  const bytes = await readArrayBuffer(compressed.uri);
  return uploadBytes("avatars", signed, bytes, compressed.mimeType);
}
