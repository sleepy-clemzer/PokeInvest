// Le « subject » VAPID doit être une URL (mailto:… ou https://…). On accepte aussi une adresse e-mail ou un domaine
// tout seuls, pour qu'un secret saisi sans « mailto: » ne bloque pas toutes les notifications.
export function vapidSubject(raw, fallback = 'mailto:pokeinvest@example.com') {
  const s = String(raw ?? '').trim().replace(/^["']|["']$/g, '');
  if (!s) return fallback;
  if (/^(mailto:|https:\/\/)/i.test(s)) return s;
  if (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s)) return `mailto:${s}`;
  if (/^[a-z0-9.-]+\.[a-z]{2,}(\/\S*)?$/i.test(s)) return `https://${s}`;
  if (/^http:\/\//i.test(s)) return s.replace(/^http:/i, 'https:');
  return fallback;
}
