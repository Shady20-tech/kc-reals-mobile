import "react-native-url-polyfill/auto";
import "react-native-get-random-values";
import { createClient } from "@supabase/supabase-js";

import type { Database } from "./database.types";
import { ENV, isSupabaseConfigured } from "./env";
import { authStorage } from "./secure-storage";

const fallbackUrl = "https://placeholder.supabase.co";
const fallbackKey = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.placeholder.placeholder";

export const supabase = createClient<Database>(
  isSupabaseConfigured ? ENV.supabaseUrl : fallbackUrl,
  isSupabaseConfigured ? ENV.supabaseAnonKey : fallbackKey,
  {
    auth: {
      storage: authStorage,
      autoRefreshToken: true,
      persistSession: true,
      detectSessionInUrl: false,
      flowType: "pkce",
    },
  },
);

export function publicStorageUrl(bucket: string, path: string): string {
  const value = path.trim();
  if (!value) return "";
  if (/^(https?:|blob:|data:|file:)/i.test(value)) return value;

  // Older rows stored the bucket prefix in the path. Strip it so one object has
  // one URL regardless of which upload path wrote the row.
  const withoutLeadingSlash = value.replace(/^\/+/, "");
  const objectPath = withoutLeadingSlash.startsWith(`${bucket}/`)
    ? withoutLeadingSlash.slice(bucket.length + 1)
    : withoutLeadingSlash;

  const { data } = supabase.storage.from(bucket).getPublicUrl(objectPath);
  return data.publicUrl;
}

export function authRedirectUrl(): string {
  return "kcreals://auth/callback";
}
