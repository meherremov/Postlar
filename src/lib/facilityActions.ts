import {type Facility} from '../types';

export interface ParsedPhone {
  display: string;
  href: string;
}

const PHONE_SEGMENT_REGEX =
  /(?:\+?994[\s.-]?(?:\(?\d{2}\)?[\s.-]?)|0(?:12|50|51|55|70|77|99|10)[\s.-]?)\d{3}[\s.-]?\d{2}[\s.-]?\d{2}|\b\d{3}[-\s]\d{2}[-\s]\d{2}\b/g;

export function toTelHref(rawPhone: string): string | null {
  const trimmed = rawPhone.trim();
  const hasPlus = trimmed.startsWith('+');
  const digits = trimmed.replace(/\D/g, '');
  if (digits.length < 7) return null;
  return `tel:${hasPlus ? `+${digits}` : digits}`;
}

export function parseContactPhones(raw: string): ParsedPhone[] {
  if (!raw.trim()) return [];
  const parts = raw
    .split(/[\/,;]+/)
    .map((p) => p.trim())
    .filter(Boolean);

  const results: ParsedPhone[] = [];
  for (const part of parts) {
    const href = toTelHref(part);
    if (href) {
      results.push({display: part, href});
    }
  }
  return results;
}

export interface TextSegment {
  text: string;
  telHref: string | null;
}

export function splitTextWithPhones(text: string): TextSegment[] {
  if (!text) return [];
  const segments: TextSegment[] = [];
  let lastIndex = 0;

  for (const match of text.matchAll(PHONE_SEGMENT_REGEX)) {
    const idx = match.index ?? 0;
    const raw = match[0];
    const href = toTelHref(raw);
    if (!href) continue;

    if (idx > lastIndex) {
      segments.push({text: text.slice(lastIndex, idx), telHref: null});
    }
    segments.push({text: raw, telHref: href});
    lastIndex = idx + raw.length;
  }

  if (lastIndex < text.length) {
    segments.push({text: text.slice(lastIndex), telHref: null});
  }

  return segments.length > 0 ? segments : [{text, telHref: null}];
}

export function getGoogleMapsNavUrl(facility: Facility): string {
  if (facility.showOnMap !== false) {
    return `https://www.google.com/maps/dir/?api=1&destination=${facility.lat},${facility.lng}`;
  }
  const query = encodeURIComponent(`${facility.address}, Bakı`);
  return `https://www.google.com/maps/search/?api=1&query=${query}`;
}

export function getWazeNavUrl(facility: Facility): string {
  if (facility.showOnMap !== false) {
    return `https://waze.com/ul?ll=${facility.lat},${facility.lng}&navigate=yes`;
  }
  const query = encodeURIComponent(`${facility.address}, Bakı`);
  return `https://waze.com/ul?q=${query}&navigate=yes`;
}
