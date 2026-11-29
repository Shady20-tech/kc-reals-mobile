const value = (key: string): string => (process.env[key] ?? "").trim();

export const ENV = {
  supabaseUrl: value("EXPO_PUBLIC_SUPABASE_URL"),
  supabaseAnonKey: value("EXPO_PUBLIC_SUPABASE_ANON_KEY"),
  oauthProviders: value("EXPO_PUBLIC_AUTH_OAUTH_PROVIDERS")
    .split(",")
    .map((provider) => provider.trim().toLowerCase())
    .filter(
      (provider): provider is "google" | "facebook" =>
        provider === "google" || provider === "facebook",
    ),
  mapStyleUrl: value("EXPO_PUBLIC_MAP_STYLE_URL") || "https://tiles.openfreemap.org/styles/liberty",
  verifiedDirectPublish: value("EXPO_PUBLIC_ENABLE_VERIFIED_DIRECT_PUBLISH") === "true",
  supportEmail: value("EXPO_PUBLIC_SUPPORT_EMAIL") || "kcrealestate@kctechc.com",
  privacyUrl: value("EXPO_PUBLIC_PRIVACY_URL") || "https://www.kctechc.com/en/privacy",
  termsUrl: value("EXPO_PUBLIC_TERMS_URL") || "https://www.kctechc.com/en/terms",
} as const;

export const isSupabaseConfigured =
  ENV.supabaseUrl.startsWith("http") &&
  ENV.supabaseAnonKey.length > 20 &&
  !ENV.supabaseUrl.includes("your-project-ref");
