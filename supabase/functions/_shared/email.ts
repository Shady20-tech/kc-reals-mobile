type EmailInput = {
  to: string[];
  subject: string;
  html: string;
  replyTo?: string | null;
};

export async function sendEmail(input: EmailInput): Promise<{ ok: boolean; error?: string }> {
  const key = Deno.env.get("RESEND_API_KEY") ?? "";
  const from = Deno.env.get("EMAIL_FROM") ?? "";
  if (!key || !from) return { ok: false, error: "unconfigured" };

  try {
    const response = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${key}`,
        "Content-Type": "application/json",
      },
      signal: AbortSignal.timeout(8000),
      body: JSON.stringify({
        from,
        to: input.to,
        subject: input.subject,
        html: input.html,
        ...(input.replyTo ? { reply_to: input.replyTo } : {}),
      }),
    });
    if (!response.ok) {
      console.error("resend", response.status, await response.text());
      return { ok: false, error: "send_failed" };
    }
    return { ok: true };
  } catch (cause) {
    console.error("resend", cause);
    return { ok: false, error: "send_failed" };
  }
}

export function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}
