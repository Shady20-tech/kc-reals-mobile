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
  const { data } = supabase.storage.from(bucket).getPublicUrl(path);
  return data.publicUrl;
}

export function authRedirectUrl(): string {
  return "kcreals://auth/callback";
}
