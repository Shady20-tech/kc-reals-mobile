import { supabase } from "@/lib/supabase";
import type { SubmissionStatus, TeamQueue } from "@/lib/types";
import type { ListingFormValues } from "@/lib/validation";

async function invoke<T>(name: string, body: Record<string, unknown>): Promise<T> {
  const { data, error } = await supabase.functions.invoke(name, { body });
  if (error) throw new Error(error.message || "The team service is unavailable.");
  const payload = data as { error?: string } & T;
  if (payload?.error) throw new Error(payload.error);
  return payload;
}

export async function loadTeamQueue(): Promise<TeamQueue> {
  return invoke<TeamQueue>("team-queue", {});
}

export async function reviewSubmission(input: {
  submissionId: string;
  decision: Extract<SubmissionStatus, "approved" | "rejected" | "changes_requested">;
  notes?: string;
  publish?: boolean;
}): Promise<void> {
  await invoke("team-review-listing", input);
}

export async function reviewKyc(input: {
  applicationId: string;
  decision: "approve" | "reject" | "request_changes";
  reason?: string;
}): Promise<void> {
  await invoke("team-review-kyc", input);
}

export async function getKycDocumentUrl(documentId: string): Promise<string> {
  const result = await invoke<{ url?: string }>("team-document-url", {
    documentId,
  });
  if (!result.url) throw new Error("The document link could not be created.");
  return result.url;
}

export async function setPublisherVerification(input: {
  membershipId: string;
  verified: boolean;
}): Promise<void> {
  await invoke("team-set-verification", input);
}

export async function saveTeamListing(input: {
  action: "create" | "update" | "set_status" | "attach_media" | "remove_media" | "set_primary";
  listingId?: string;
  values?: ListingFormValues;
  status?: string;
  media?: {
    storagePath: string;
    altText: string;
    position: number;
    isPrimary: boolean;
    width?: number;
    height?: number;
  };
  mediaId?: string;
}): Promise<{ listingId?: string }> {
  return invoke<{ listingId?: string }>("team-save-listing", input);
}
