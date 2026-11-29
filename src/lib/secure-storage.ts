import AsyncStorage from "@react-native-async-storage/async-storage";
import * as SecureStore from "expo-secure-store";
import { Platform } from "react-native";

/**
 * SecureStore has a per-item size ceiling on Android. Supabase sessions can
 * exceed it, so values are chunked under one logical key.
 */
const CHUNK_SIZE = 1800;
const MANIFEST_SUFFIX = "__manifest";

const canUseSecureStore = Platform.OS !== "web";

async function readManifest(key: string): Promise<number> {
  const raw = await SecureStore.getItemAsync(key + MANIFEST_SUFFIX);
  const count = raw ? Number(raw) : 0;
  return Number.isFinite(count) ? count : 0;
}

export const authStorage = {
  async getItem(key: string): Promise<string | null> {
    if (!canUseSecureStore) return AsyncStorage.getItem(key);
    const count = await readManifest(key);
    if (count === 0) return null;
    const parts = await Promise.all(
      Array.from({ length: count }, (_, index) => SecureStore.getItemAsync(`${key}__${index}`)),
    );
    if (parts.some((part) => part === null)) return null;
    return parts.join("");
  },

  async setItem(key: string, value: string): Promise<void> {
    if (!canUseSecureStore) {
      await AsyncStorage.setItem(key, value);
      return;
    }
    const previous = await readManifest(key);
    const chunks: string[] = [];
    for (let index = 0; index < value.length; index += CHUNK_SIZE) {
      chunks.push(value.slice(index, index + CHUNK_SIZE));
    }
    await Promise.all(
      chunks.map((chunk, index) => SecureStore.setItemAsync(`${key}__${index}`, chunk)),
    );
    await SecureStore.setItemAsync(key + MANIFEST_SUFFIX, String(chunks.length));
    if (previous > chunks.length) {
      await Promise.all(
        Array.from({ length: previous - chunks.length }, (_, offset) =>
          SecureStore.deleteItemAsync(`${key}__${chunks.length + offset}`),
        ),
      );
    }
  },

  async removeItem(key: string): Promise<void> {
    if (!canUseSecureStore) {
      await AsyncStorage.removeItem(key);
      return;
    }
    const count = await readManifest(key);
    await Promise.all([
      ...Array.from({ length: count }, (_, index) =>
        SecureStore.deleteItemAsync(`${key}__${index}`),
      ),
      SecureStore.deleteItemAsync(key + MANIFEST_SUFFIX),
    ]);
  },
};
