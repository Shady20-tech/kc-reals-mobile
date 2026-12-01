import AsyncStorage from "@react-native-async-storage/async-storage";

const KEY = "kc-reals:install-id";
let cached: string | null = null;

/**
 * A stable, opaque id for this installation, used as the visitor digest that
 * `record_listing_view` de-duplicates on.
 *
 * Without one the RPC de-duplicates nothing, so every screen mount counted as a
 * fresh view and `view_count`, the "most viewed" sort and the console metrics
 * all inflated. It is a random value with no personal data in it, which is why
 * it lives in AsyncStorage rather than SecureStore.
 */
export async function installId(): Promise<string> {
  if (cached) return cached;
  const stored = await AsyncStorage.getItem(KEY);
  if (stored) {
    cached = stored;
    return stored;
  }
  const created = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 12)}`;
  await AsyncStorage.setItem(KEY, created);
  cached = created;
  return created;
}
