/** Montant en centimes → « 8,50 € ». */
export function euro(cents: number): string {
  return (cents / 100).toLocaleString("fr-FR", { style: "currency", currency: "EUR" });
}

/** Heure courte « 12:30 ». */
export function hourMinute(date: Date | string): string {
  return new Date(date).toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" });
}

/** Distance à vol d'oiseau entre deux points GPS, en kilomètres. */
export function haversineKm(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const R = 6371;
  const rad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = rad(lat2 - lat1);
  const dLng = rad(lng2 - lng1);
  const a = Math.sin(dLat / 2) ** 2 + Math.cos(rad(lat1)) * Math.cos(rad(lat2)) * Math.sin(dLng / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

/** Valeur attendue par un champ « datetime-local », à l'heure locale. */
export function toDateTimeInput(date: Date | string): string {
  const d = new Date(date);
  return new Date(d.getTime() - d.getTimezoneOffset() * 60_000).toISOString().slice(0, 16);
}

/** Temps écoulé, en abrégé : « 4 min », « 2 h », « 3 j ». */
export function elapsed(since: Date | string, now = Date.now()): string {
  const minutes = Math.max(0, Math.floor((now - new Date(since).getTime()) / 60_000));
  if (minutes < 60) return `${minutes} min`;
  if (minutes < 60 * 24) return `${Math.floor(minutes / 60)} h`;
  return `${Math.floor(minutes / 1440)} j`;
}

/** Date courte « 18/12 · 13:43 ». */
export function shortDateTime(date: Date | string): string {
  const d = new Date(date);
  return `${d.toLocaleDateString("fr-FR", { day: "2-digit", month: "2-digit" })} · ${hourMinute(d)}`;
}

/** « 1 commande », « 3 commandes ». */
export function plural(count: number, word: string, many = `${word}s`): string {
  return `${count.toLocaleString("fr-FR")} ${count > 1 ? many : word}`;
}
