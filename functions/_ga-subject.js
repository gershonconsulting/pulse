// Gershon.AI email subject standard (Olivier, 2026-12-01):
//   TOOL by Gershon.AI - CLIENT - What the email is about - Major elements
// Parts joined by " - ", major elements by " · ". Problems start the major elements with "⚠ ".
const clean = (s) => String(s ?? '').replace(/\s+/g, ' ').trim();

export function gaSubject(client, what, elements = []) {
  const els = elements.map(clean).filter(Boolean).join(' · ');
  return ['Pulse by Gershon.AI', clean(client) || 'Gershon Consulting', clean(what), els].filter(Boolean).join(' - ');
}
