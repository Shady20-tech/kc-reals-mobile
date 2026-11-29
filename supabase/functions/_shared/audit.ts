import type { SupabaseClient } from "https://esm.sh/@supabase/supabase-js@2.119.2";

type AuditEntry = {
  actorId: string | null;
  action: string;
  entityType: string;
  entityId: string | null;
  metadata?: Record<string, string | number | boolean | null>;
};

/** Best-effort audit write: an audit failure must not undo a completed action. */
export async function recordAudit(admin: SupabaseClient, entry: AuditEntry): Promise<void> {
  const { error } = await admin.from("audit_logs").insert({
    actor_id: entry.actorId,
    action: entry.action,
    entity_type: entry.entityType,
    entity_id: entry.entityId,
    metadata: entry.metadata ?? {},
  });
  if (error) console.error("audit", entry.action, error.message);
}
