// Google Places API (New) for vendors, Geocoding API for the area name.
import { config, requireKey } from './config.js';

const FIELD_MASK = [
  'places.id',
  'places.displayName',
  'places.formattedAddress',
  'places.location',
  'places.rating',
  'places.userRatingCount',
  'places.nationalPhoneNumber',
  'places.internationalPhoneNumber',
  'places.businessStatus',
].join(',');

export function distanceKm(a, b) {
  if (!a || !b) return null;
  const R = 6371;
  const toRad = (d) => (d * Math.PI) / 180;
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return Math.round(2 * R * Math.asin(Math.sqrt(h)) * 10) / 10;
}

/** "+91 98480 12345" / "098480 12345" -> "+919848012345" */
export function toE164(phone) {
  if (!phone) return null;
  const digits = phone.replace(/[^\d+]/g, '');
  if (digits.startsWith('+')) return digits;
  const d = digits.replace(/^0+/, '');
  return d.length === 10 ? `+91${d}` : d.length === 12 && d.startsWith('91') ? `+${d}` : null;
}

/** Returns up to `limit` open vendors that have a phone number. */
export async function searchVendors(query, { location, limit = 4, fallbackQuery } = {}) {
  const found = await searchOnce(query, location, limit);
  if (found.length || !fallbackQuery || fallbackQuery === query) return found;
  return searchOnce(fallbackQuery, location, limit);
}

async function searchOnce(query, location, limit) {
  requireKey(config.google.apiKey, 'GOOGLE_MAPS_API_KEY');
  // No city is added here: the user may say "Kokapet" or "Anakapalli, Warangal". Google + GPS bias work it out.
  const body = { textQuery: query, pageSize: 10, regionCode: 'IN', languageCode: 'en' };
  if (location?.lat && location?.lng) {
    body.locationBias = { circle: { center: { latitude: location.lat, longitude: location.lng }, radius: 8000 } };
  }
  const res = await fetch('https://places.googleapis.com/v1/places:searchText', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'X-Goog-Api-Key': config.google.apiKey,
      'X-Goog-FieldMask': FIELD_MASK,
    },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(15_000),
  });
  if (!res.ok) {
    const err = new Error(`Places search failed: ${res.status} ${(await res.text()).slice(0, 300)}`);
    err.status = 502;
    throw err;
  }
  const data = await res.json();
  return (data.places ?? [])
    .filter((p) => p.businessStatus !== 'CLOSED_PERMANENTLY')
    .map((p) => {
      const loc = p.location ? { lat: p.location.latitude, lng: p.location.longitude } : null;
      return {
        id: p.id,
        placeId: p.id,
        name: p.displayName?.text ?? 'Unknown vendor',
        address: p.formattedAddress ?? '',
        rating: p.rating ?? null,
        ratingCount: p.userRatingCount ?? 0,
        distanceKm: distanceKm(location, loc),
        phone: toE164(p.internationalPhoneNumber ?? p.nationalPhoneNumber),
      };
    })
    .filter((v) => v.phone)
    .slice(0, limit);
}

/** lat/lng -> "Kukatpally" (sublocality, falling back to locality). */
export async function reverseGeocode(lat, lng) {
  requireKey(config.google.apiKey, 'GOOGLE_MAPS_API_KEY');
  const url = new URL('https://maps.googleapis.com/maps/api/geocode/json');
  url.searchParams.set('latlng', `${lat},${lng}`);
  url.searchParams.set('key', config.google.apiKey);
  const res = await fetch(url, { signal: AbortSignal.timeout(10_000) });
  const data = await res.json();
  const components = data.results?.flatMap((r) => r.address_components) ?? [];
  const pick = (type) => components.find((c) => c.types.includes(type))?.long_name;
  return pick('sublocality_level_1') ?? pick('sublocality') ?? pick('locality') ?? null;
}
