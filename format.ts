// Datum/Zahlen immer deutsch und in der Zeitzone Europe/Berlin

const TZ = "Europe/Berlin";

const fDate = new Intl.DateTimeFormat("de-DE", { timeZone: TZ, day: "2-digit", month: "2-digit", year: "numeric" });
const fDateTime = new Intl.DateTimeFormat("de-DE", {
  timeZone: TZ, day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit",
});
const fShort = new Intl.DateTimeFormat("de-DE", { timeZone: TZ, day: "2-digit", month: "2-digit" });
const fTime = new Intl.DateTimeFormat("de-DE", { timeZone: TZ, hour: "2-digit", minute: "2-digit" });
const fParts = new Intl.DateTimeFormat("en-US", {
  timeZone: TZ, hourCycle: "h23", year: "numeric", month: "2-digit", day: "2-digit",
  hour: "2-digit", minute: "2-digit", second: "2-digit",
});
const fNum = new Intl.NumberFormat("de-DE", { maximumFractionDigits: 2 });
const fEuro = new Intl.NumberFormat("de-DE", { style: "currency", currency: "EUR" });

function toDate(v: string | Date) {
  return v instanceof Date ? v : new Date(v);
}

/** 30.11.2026 */
export function fmtDate(v: string | Date | null | undefined) {
  if (!v) return "";
  return fDate.format(toDate(v));
}
/** 30.11.2026, 14:05 */
export function fmtDateTime(v: string | Date | null | undefined) {
  if (!v) return "";
  return fDateTime.format(toDate(v)) + " Uhr";
}
/** 30.11. */
export function fmtShort(v: string | Date | null | undefined) {
  if (!v) return "";
  return fShort.format(toDate(v)) + ".";
}
export function fmtTime(v: string | Date | null | undefined) {
  if (!v) return "";
  return fTime.format(toDate(v));
}
/** "2027-03-01" (reines Datum ohne Uhrzeit) → 01.03.2027 */
export function fmtDay(d: string | null | undefined) {
  if (!d) return "";
  const [y, m, day] = d.slice(0, 10).split("-");
  return `${day}.${m}.${y}`;
}
export function fmtNum(n: number | null | undefined) {
  return fNum.format(Number(n || 0));
}
export function fmtEuro(n: number | null | undefined) {
  return fEuro.format(Number(n || 0));
}
/** "2,5" → 2.5 ; leer → null */
export function parseNum(s: string | number | null | undefined): number | null {
  if (s === null || s === undefined) return null;
  const t = String(s).trim().replace(/\s/g, "").replace(",", ".");
  if (t === "") return null;
  const n = Number(t);
  return Number.isFinite(n) ? n : null;
}

function parts(d: Date) {
  const p: Record<string, string> = {};
  for (const x of fParts.formatToParts(d)) p[x.type] = x.value;
  return p;
}
function offsetMs(d: Date) {
  const p = parts(d);
  const asUtc = Date.UTC(+p.year, +p.month - 1, +p.day, +p.hour, +p.minute, +p.second);
  return asUtc - Math.floor(d.getTime() / 1000) * 1000;
}
/** Berliner Uhrzeit → echtes Date */
export function berlinToDate(y: number, m: number, d: number, h = 0, mi = 0) {
  const guess = Date.UTC(y, m - 1, d, h, mi, 0);
  const off1 = offsetMs(new Date(guess));
  let ts = guess - off1;
  const off2 = offsetMs(new Date(ts));
  if (off2 !== off1) ts = guess - off2;
  return new Date(ts);
}
/** "2026-11-30" → Beginn dieses Tages in Berlin (ISO) */
export function dayStartIso(day: string) {
  const [y, m, d] = day.split("-").map(Number);
  return berlinToDate(y, m, d).toISOString();
}
/** "2026-11-30" → Beginn des Folgetages in Berlin (ISO), zum Filtern mit "kleiner als" */
export function dayEndExclusiveIso(day: string) {
  const [y, m, d] = day.split("-").map(Number);
  const next = new Date(Date.UTC(y, m - 1, d + 1));
  return berlinToDate(next.getUTCFullYear(), next.getUTCMonth() + 1, next.getUTCDate()).toISOString();
}
/** Heute in Berlin als "YYYY-MM-DD" */
export function todayBerlin() {
  const p = parts(new Date());
  return `${p.year}-${p.month}-${p.day}`;
}
/** Datum (YYYY-MM-DD) + n Monate */
export function addMonthsDay(day: string, n: number) {
  const [y, m, d] = day.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1 + n, d));
  return dt.toISOString().slice(0, 10);
}
/** Datum (YYYY-MM-DD) + n Tage */
export function addDaysDay(day: string, n: number) {
  const [y, m, d] = day.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + n));
  return dt.toISOString().slice(0, 10);
}
/** Monatsschlüssel "2026-11" in Berliner Zeit */
export function monthKey(v: string | Date) {
  const p = parts(toDate(v));
  return `${p.year}-${p.month}`;
}
/** "2026-11" → "11/2026" */
export function monthLabel(key: string) {
  const [y, m] = key.split("-");
  return `${m}/${y}`;
}
const MONTHS = ["Januar", "Februar", "März", "April", "Mai", "Juni", "Juli", "August", "September", "Oktober", "November", "Dezember"];
export function monthLong(key: string) {
  const [y, m] = key.split("-");
  return `${MONTHS[Number(m) - 1]} ${y}`;
}
/** Alle Monate zwischen zwei Tagen */
export function monthsBetween(from: string, to: string) {
  const out: string[] = [];
  let [y, m] = from.split("-").map(Number);
  const [ty, tm] = to.split("-").map(Number);
  while (y < ty || (y === ty && m <= tm)) {
    out.push(`${y}-${String(m).padStart(2, "0")}`);
    m++;
    if (m > 12) { m = 1; y++; }
    if (out.length > 240) break;
  }
  return out;
}
/** Erster und letzter Tag eines Monats */
export function monthRange(key: string) {
  const [y, m] = key.split("-").map(Number);
  const last = new Date(Date.UTC(y, m, 0)).getUTCDate();
  return { von: `${key}-01`, bis: `${key}-${String(last).padStart(2, "0")}` };
}
