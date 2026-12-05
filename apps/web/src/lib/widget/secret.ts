import "server-only";

/** HMAC secret for widget session tokens. Without it the widget API refuses to start sessions. */
export function sessionSecret(): string | null {
  const s = process.env.WIDGET_SESSION_SECRET;
  return s && s.length >= 32 ? s : null;
}
