import { supabase } from "@/lib/supabase";
import type { InquiryFormValues } from "@/lib/validation";

export async function submitListingInquiry(input: InquiryFormValues): Promise<{
  reference: string;
}> {
  const { data, error } = await supabase.functions.invoke("submit-inquiry", {
    body: {
      ...input,
      acquisitionPurpose: input.acquisitionPurpose || undefined,
      locale: "en",
    },
  });
  if (error) throw new Error(error.message || "The enquiry could not be sent.");
  const payload = data as { reference?: string; error?: string } | null;
  if (payload?.error) throw new Error(payload.error);
  if (!payload?.reference) throw new Error("The enquiry was not accepted.");
  return { reference: payload.reference };
}
