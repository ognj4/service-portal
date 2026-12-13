// Sadržaj mejla za obaveštenje (tema, tekst i HTML). Čiste funkcije, lako se testiraju.

export type EmailContent = { subject: string; text: string; html: string };

const escapeHtml = (value: string) =>
  value.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

/** Pun link: adresa portala + putanja ("https://portal.example.com" + "/service-info/abc"). */
export function absoluteUrl(baseUrl: string, path: string): string {
  return baseUrl.replace(/\/+$/, "") + (path.startsWith("/") ? path : `/${path}`);
}

export function notificationEmail({
  title,
  message,
  url,
  settingsUrl,
}: {
  title: string;
  message: string | null;
  /** Pun link do stavke u portalu. */
  url: string;
  /** Pun link do stranice gde korisnik isključuje mejlove. */
  settingsUrl: string;
}): EmailContent {
  const subject = `Service Portal: ${title}`.replace(/[\r\n]+/g, " ").slice(0, 200);
  const text = [
    title,
    message ?? "",
    `Open in the portal: ${url}`,
    "",
    `You receive this email because you have an account on the Service Portal. Turn off emails: ${settingsUrl}`,
  ]
    .filter((line, i) => i !== 1 || line)
    .join("\n\n");
  const html = `<!doctype html>
<html><body style="font-family:Arial,sans-serif;color:#1f2937;line-height:1.5">
<h2 style="margin:0 0 12px">${escapeHtml(title)}</h2>
${message ? `<p style="white-space:pre-line">${escapeHtml(message)}</p>` : ""}
<p><a href="${escapeHtml(url)}" style="display:inline-block;background:#f97316;color:#fff;padding:8px 16px;border-radius:6px;text-decoration:none">Open in the portal</a></p>
<p style="font-size:12px;color:#6b7280">You receive this email because you have an account on the Service Portal.
<a href="${escapeHtml(settingsUrl)}" style="color:#6b7280">Turn off emails</a></p>
</body></html>`;
  return { subject, text, html };
}

/** Od kada se obaveštenja broje kao nova: poslednje otvaranje stranice, a bez toga pravljenje naloga. */
export function unreadSince(user: { notificationsSeenAt: Date | null; createdAt: Date }): Date {
  return user.notificationsSeenAt && user.notificationsSeenAt > user.createdAt ? user.notificationsSeenAt : user.createdAt;
}
