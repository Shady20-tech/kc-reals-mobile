import { createClient, type SupabaseClient, type User } from "https://esm.sh/@supabase/supabase-js@2.119.2";

import type { Database } from "../../../src/lib/database.types.ts";

const url = Deno.env.get("SUPABASE_URL") ?? "";
const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
const anonKey = Deno.env.get("SUPABASE_ANON_KEY") ?? "";

// Typed against the generated schema so a query naming a column that does not
// exist fails `deno check` instead of returning 42703 at request time.
export function serviceClient(): SupabaseClient<Database> {
  if (!url || !serviceKey) throw new Error("Supabase service credentials are not configured.");
  return createClient<Database>(url, serviceKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

export function userClient(authorization: string): SupabaseClient<Database> {
  if (!url || !anonKey) throw new Error("Supabase public credentials are not configured.");
  return createClient<Database>(url, anonKey, {
    global: { headers: { Authorization: authorization } },
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

export type Caller = {
  id: string;
  email: string | null;
  role: string;
  profile: Record<string, unknown> | null;
};

export async function callerFrom(request: Request): Promise<Caller | null> {
  const authorization = request.headers.get("Authorization") ?? "";
  if (!authorization.startsWith("Bearer ")) return null;
  const admin = serviceClient();
  const token = authorization.slice("Bearer ".length);
  const { data, error } = await admin.auth.getUser(token);
  if (error || !data.user) return null;
  const { data: profile } = await admin
    .from("profiles")
    .select("id, email, role, full_name, phone")
    .eq("id", data.user.id)
    .maybeSingle();
  return {
    id: data.user.id,
    email: data.user.email ?? null,
    role: (profile?.role as string | undefined) ?? "customer",
    profile: (profile as Record<string, unknown> | null) ?? null,
  };
}

export function isTeam(role: string): boolean {
  return role === "real_estate_staff" || role === "real_estate_admin" || role === "super_admin";
}

export function isAdmin(role: string): boolean {
  return role === "real_estate_admin" || role === "super_admin";
}

export function isSuper(role: string): boolean {
  return role === "super_admin";
}

export async function approvedMembership(
  admin: SupabaseClient,
  userId: string,
  type?: "landlord" | "agent",
): Promise<Record<string, unknown> | null> {
  let query = admin
    .from("real_estate_memberships")
    .select("*")
    .eq("user_id", userId)
    .eq("status", "approved");
  if (type) query = query.eq("membership_type", type);
  const { data } = await query.maybeSingle();
  return (data as Record<string, unknown> | null) ?? null;
}

export async function generateReference(admin: SupabaseClient, prefix: "KC" | "KC-ORD"): Promise<string> {
  const now = new Date();
  const date = `${now.getUTCFullYear()}${String(now.getUTCMonth() + 1).padStart(2, "0")}${String(now.getUTCDate()).padStart(2, "0")}`;
  const suffix = crypto.randomUUID().replace(/-/g, "").slice(0, 6).toUpperCase();
  return prefix === "KC" ? `KC-${date}-${suffix}` : `KC-ORD-${date}-${suffix}`;
}

export function publicUrl(path: string, bucket = "property-media"): string {
  return `${url}/storage/v1/object/public/${bucket}/${path}`;
}
