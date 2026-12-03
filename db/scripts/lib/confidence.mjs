// lib/confidence.mjs — the one confidence calculator (VERIFICATION-POLICY §2, PLACE-SCHEMA §7).
// Used by check-place.mjs (place files) and ingest.mjs (re-check dates). Other gates that judge sourced data
// (e.g. planner legs/constraints seeds) import confidenceOf() from here instead of writing their own.
//   high   = ≥2 independent publishers and ≥1 of them tier A
//   medium = ≥1 tier A, or ≥2 independent non-A publishers
//   low    = exactly one non-A publisher
//   unknown = none
// Same publisher = one source. Tier E (Google) never counts. A source counts only inside the field's TTL,
// measured from postedAt when the source shows one, otherwise from seenAt.

export const SOCIAL = ['facebook', 'instagram', 'line'];

// Coordinates come only from open maps, the venue itself or a field check (MAP-DATA-POLICY). Review sites,
// blogs, news and OTA pages are not sources of a pin: their maps are usually someone else's (often Google) data.
export const GEO_SOURCE_TYPES = ['osm', 'mapillary', 'official-site', 'facebook', 'instagram', 'line', 'venue-reply', 'field-check', 'gov'];

// Days a source stays valid for a field (VERIFICATION-POLICY §4). Fields the policy does not list yet
// (filters, practical, food, visit) get placeholders until the owner sets a cycle.
// Age is measured from postedAt when the source shows one (the date the information was published),
// otherwise from seenAt. Re-reading a 2025 review today does not make it fresh.
export const TTL = { status: 180, hours: 90, price: 90, geo: null, filters: 365, practical: 365, food: 730, visit: 730 };

export function isDate(s) {
  if (typeof s !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
  const d = new Date(s + 'T00:00:00Z');
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === s;
}
export const daysBetween = (a, b) => Math.round((Date.parse(b + 'T00:00:00Z') - Date.parse(a + 'T00:00:00Z')) / 86400000);

/** fieldKey: 'status' | 'hours' | 'geo' | 'filters.halal' … · srcIds: ids cited by the field · sourcesById: Map id → source
 *  ttl: days (null = never expires) · today: 'YYYY-MM-DD' → { confidence, publishers, verifiedAt } */
export function confidenceOf(fieldKey, srcIds, sourcesById, ttl, today) {
  const live = [];
  for (const id of srcIds || []) {
    const s = sourcesById.get(id);
    if (!s || s.tier === 'E' || !isDate(s.seenAt) || s.seenAt > today) continue;
    // a social page proves "open" only through a dated post: an abandoned page still exists
    if (fieldKey === 'status' && SOCIAL.includes(s.type) && !isDate(s.postedAt)) continue;
    if (fieldKey === 'geo' && !GEO_SOURCE_TYPES.includes(s.type)) continue;
    const fresh = isDate(s.postedAt) ? s.postedAt : s.seenAt;
    if (ttl != null && daysBetween(fresh, today) > ttl) continue;      // expired → does not count
    live.push(s);
  }
  const byPub = new Map();
  for (const s of live) {
    const g = byPub.get(s.publisher) || { tierA: false, newest: s.seenAt };
    g.tierA ||= s.tier === 'A';
    if (s.seenAt > g.newest) g.newest = s.seenAt;
    byPub.set(s.publisher, g);
  }
  const groups = [...byPub.values()], n = groups.length, anyA = groups.some((g) => g.tierA);
  let c = 'unknown';
  if (n >= 2 && anyA) c = 'high';
  else if (anyA || n >= 2) c = 'medium';
  else if (n === 1) c = 'low';
  const newest = live.reduce((m, s) => (s.seenAt > m ? s.seenAt : m), '');
  return { confidence: c, publishers: n, verifiedAt: newest || null };
}

/** TTL for a field key such as 'filters.halal' → TTL.filters */
export const ttlOf = (fieldKey) => TTL[String(fieldKey).split('.')[0]] ?? null;

export const addDays = (d, n) => new Date(Date.parse(d + 'T00:00:00Z') + n * 86400000).toISOString().slice(0, 10);

/** Re-check date of a field = the first day one of the sources that counts today stops counting
 *  (source date + TTL + 1, the same window confidenceOf() uses). If no source counts any more, it is the day
 *  the last one stopped (≤ today = overdue). null = the field never expires (geo) or cites no usable source.
 *  Used by ingest (facts.expires_at) and check-freshness.mjs. */
export function recheckDate(fieldKey, srcIds, sourcesById, today) {
  const ttl = ttlOf(fieldKey);
  if (ttl == null) return null;
  const ends = (srcIds || []).map((id) => sourcesById.get(id))
    .filter((s) => s && s.tier !== 'E' && isDate(s.seenAt) && !(fieldKey === 'status' && SOCIAL.includes(s.type) && !isDate(s.postedAt)))
    .map((s) => addDays(isDate(s.postedAt) ? s.postedAt : s.seenAt, ttl + 1)).sort();
  if (!ends.length) return null;
  const live = ends.filter((d) => d > today);
  return live.length ? live[0] : ends[ends.length - 1];
}
