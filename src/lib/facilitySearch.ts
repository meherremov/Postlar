import {type Facility} from '../types';

const SUPERSCRIPT_MAP: Record<string, string> = {
  'ᵃ': 'a',
  'ᴬ': 'a',
  'ᵇ': 'b',
  'ᴮ': 'b',
  'ᶜ': 'c',
  'ᵈ': 'd',
  'ᵉ': 'e',
  'ᶠ': 'f',
  '⁰': '0',
  '¹': '1',
  '²': '2',
  '³': '3',
  '⁴': '4',
  '⁵': '5',
  '⁶': '6',
  '⁷': '7',
  '⁸': '8',
  '⁹': '9',
};

const AZ_FOLD_MAP: Record<string, string> = {
  ə: 'e',
  ı: 'i',
  ö: 'o',
  ü: 'u',
  ç: 'c',
  ş: 's',
  ğ: 'g',
  î: 'i',
  â: 'a',
  û: 'u',
};

const STREET_ALIAS_GROUPS: string[][] = [
  ['həsən əliyev', 'h əliyev', 'həsən əliyev küçəsi'],
  ['paşa dadaşov', 'p dadaşov', 'i p dadaşov', 'i p dadasov', 'dadaşov'],
  ['ceyhun hacıbəyli', 'c hacıbəyli', 'hacıbəyli', 'hacıbəyov', 'c hacıbəyov'],
  ['sabit rəhman', 's rəhman', 'rəhman'],
  ['maqsud əlizadə', 'm əlizadə', 'əlizadə'],
  ['nəsib bəy yusifbəyli', 'n b yusifbəyli', 'n yusifbəyli', 'yusifbəyli'],
  ['teymur əliyev', 't əliyev'],
  ['məmməd araz', 'm araz'],
  ['şəmsi rəhimov', 'ş rəhimov'],
  ['süleyman rəhimov', 's rəhimov'],
  ['fətəli xan xoyski', 'f x xoyski', 'xan xoyski', 'xoyski'],
  ['yusif vəzir çəmənzəminli', 'y v çəmənzəminli', 'çəmənzəminli', 'vəzirov'],
  ['xan şuşinski', 'şuşinski'],
  ['hacı murad', 'h murad'],
  ['azadlıq', 'azadlıq prospekti', 'azadlıq pr'],
  ['atatürk', 'atatürk prospekti', 'atatürk pr'],
  ['cəlil məmmədquluzadə', 'c məmmədquluzadə', 'məmmədquluzadə'],
  ['elşən qocayev', 'e qocayev', 'qocayev'],
  ['sülh döngəsi', 'sülh dön', 'sülh'],
  ['abbas səhhət', 'a səhhət', 'səhhət'],
  ['rəşid muxtarov', 'r muxtarov', 'muxtarov'],
  ['oqtay kazımov', 'oktay kazımov', 'o kazımov', 'kazımov'],
  ['ziya bünyadov', 'z bünyadov', 'bünyadov'],
  ['yusif hüseynov', 'y hüseynov', 'hüseynov'],
  ['abdulvahab salamzadə', 'salamzadə'],
  ['mirəli qaşqay', 'm qaşqay', 'qaşqay'],
  ['rafiq hacıyev', 'r hacıyev'],
  ['möhsün sənani', 'm sənani', 'sənani'],
  ['cıdır döngəsi', 'cıdır'],
  ['nəriman nərimanov', 'n nərimanov', 'nərimanov'],
  ['gəraybəyli'],
  ['hüseyn arif', 'h arif'],
  ['akademik mirqasımov', 'mirqasımov'],
];

const ADDRESS_ABBR_GROUPS: string[][] = [
  ['küç', 'küçə', 'küçəsi'],
  ['pr', 'prospekt', 'prospekti'],
  ['mən', 'mənzil'],
  ['dön', 'döngə', 'döngəsi'],
  ['mərt', 'mərtəbə'],
];

export function normalizeAzText(input: string): string {
  if (!input) return '';
  let out = '';
  for (const ch of input) {
    out += SUPERSCRIPT_MAP[ch] ?? ch;
  }
  return out
    .toLocaleLowerCase('az-AZ')
    .replace(/[.,;:()|/\-'"“”«»]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function foldAzText(input: string): string {
  const normalized = normalizeAzText(input);
  let out = '';
  for (const ch of normalized) {
    out += AZ_FOLD_MAP[ch] ?? ch;
  }
  return out;
}

function foldDigraphs(folded: string): string {
  return folded
    .replace(/sh/g, 's')
    .replace(/ch/g, 'c')
    .replace(/gh/g, 'g');
}

const NORMALIZED_STREET_GROUPS = STREET_ALIAS_GROUPS.map((group) => {
  const foldedTerms = group.map(foldAzText);
  return {
    canonical: group[0],
    foldedTerms,
    joined: foldedTerms.join(' '),
  };
});

const NORMALIZED_ABBR_GROUPS = ADDRESS_ABBR_GROUPS.map((group) => ({
  foldedTerms: group.map(foldAzText),
  joined: group.map(foldAzText).join(' '),
}));

function expandStreetAndAddressTerms(text: string): string {
  const folded = foldAzText(text);
  if (!folded) return '';
  const extras: string[] = [];

  for (const group of NORMALIZED_STREET_GROUPS) {
    if (
      group.foldedTerms.some((term) => {
        if (term.length < 3) return false;
        const escaped = term.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
        return new RegExp(`(^|\\s)${escaped}(\\s|$)`).test(folded);
      })
    ) {
      extras.push(group.joined);
    }
  }

  for (const group of NORMALIZED_ABBR_GROUPS) {
    if (
      group.foldedTerms.some((term) =>
        new RegExp(`(^|\\s)${term}(\\s|$)`).test(folded),
      )
    ) {
      extras.push(group.joined);
    }
  }

  return extras.length > 0 ? `${folded} ${extras.join(' ')}` : folded;
}

export interface StreetOption {
  label: string;
  count: number;
  foldedSearch: string;
}

const CANONICAL_STREET_DISPLAY: {pattern: RegExp; label: string}[] = [
  {pattern: /\bh\.?\s*əliyev|\bhəsən\s+əliyev/i, label: 'Həsən Əliyev'},
  {pattern: /\b(i\.?\s*)?p\.?\s*dadaşov|\bdadaşov/i, label: 'İ. P. Dadaşov'},
  {
    pattern: /\bc\.?\s*hacıbəy(li|ov)|\bceyhun\s+hacıbəyli/i,
    label: 'Ceyhun Hacıbəyli',
  },
  {pattern: /\bs\.?\s*rəhman|\bsabit\s+rəhman/i, label: 'Sabit Rəhman'},
  {pattern: /\bm\.?\s*əlizadə|\bmaqsud\s+əlizadə/i, label: 'Maqsud Əlizadə'},
  {
    pattern: /\bn\.?\s*(b\.?\s*)?yusifbəyli|\bnəsib\s+bəy\s+yusifbəyli/i,
    label: 'N. B. Yusifbəyli',
  },
  {pattern: /\bt\.?\s*əliyev|\bteymur\s+əliyev/i, label: 'Teymur Əliyev'},
  {pattern: /\bm\.?\s*araz|\bməmməd\s+araz/i, label: 'Məmməd Araz'},
  {pattern: /\bş\.?\s*rəhimov|\bşəmsi\s+rəhimov/i, label: 'Şəmsi Rəhimov'},
  {pattern: /\bs\.?\s*rəhimov|\bsüleyman\s+rəhimov/i, label: 'S. Rəhimov'},
  {pattern: /\bxoyski\b/i, label: 'Xoyski'},
  {pattern: /\bçəmənzəminli\b|\bvəzirov\b/i, label: 'Çəmənzəminli'},
  {pattern: /\b(xan\s+)?şuşinski\b/i, label: 'Xan Şuşinski'},
  {pattern: /\bhacı\s+murad\b/i, label: 'Hacı Murad'},
  {pattern: /\bazadlıq\b/i, label: 'Azadlıq'},
  {pattern: /\batatürk\b/i, label: 'Atatürk'},
  {pattern: /\b(c\.?\s*)?məmmədquluzadə\b/i, label: 'C. Məmmədquluzadə'},
  {pattern: /\b(e\.?\s*)?qocayev\b/i, label: 'E. Qocayev'},
  {pattern: /\bsülh\s+dön/i, label: 'Sülh döngəsi'},
  {pattern: /\b(a\.?\s*)?səhhət\b/i, label: 'A. Səhhət'},
  {pattern: /\b(r\.?\s*)?muxtarov\b/i, label: 'R. Muxtarov'},
  {pattern: /\b(o\.?\s*)?kazımov\b/i, label: 'O. Kazımov'},
  {pattern: /\b(z\.?\s*)?bünyadov\b/i, label: 'Z. Bünyadov'},
  {pattern: /\b(y\.?\s*)?hüseynov\b/i, label: 'Y. Hüseynov'},
  {pattern: /\bsalamzadə\b/i, label: 'Salamzadə'},
  {pattern: /\b(mirəli\s+)?qaşqay\b/i, label: 'Mirəli Qaşqay'},
  {pattern: /\brafiq\s+hacıyev\b/i, label: 'Rafiq Hacıyev'},
  {pattern: /\b(m\.?\s*)?sənani\b/i, label: 'M. Sənani'},
  {pattern: /\bcıdır\s+dön/i, label: 'Cıdır döngəsi'},
  {pattern: /\b(n\.?\s*)?nərimanov\b/i, label: 'N. Nərimanov'},
  {pattern: /\bgəraybəyli\b/i, label: 'Gəraybəyli'},
  {pattern: /\bhüseyn\s+arif\b|\bh\.?\s*arif\b/i, label: 'Hüseyn Arif'},
  {pattern: /\bmirqasımov\b/i, label: 'Mirqasımov'},
];

export function resolveFacilityStreetLabel(facility: Facility): string {
  const district = facility.district.trim();
  if (district) return district;

  const addr = facility.address.trim();
  for (const entry of CANONICAL_STREET_DISPLAY) {
    if (entry.pattern.test(addr)) {
      return entry.label;
    }
  }
  return '';
}

export function extractStreetCatalog(facilities: Facility[]): StreetOption[] {
  const counts = new Map<string, number>();

  for (const facility of facilities) {
    const label = resolveFacilityStreetLabel(facility);
    if (!label) continue;
    counts.set(label, (counts.get(label) ?? 0) + 1);
  }

  return [...counts.entries()]
    .map(([label, count]) => ({
      label,
      count,
      foldedSearch: expandStreetAndAddressTerms(label),
    }))
    .sort((a, b) => a.label.localeCompare(b.label, 'az'));
}

function tokenMatchesText(target: string, token: string): boolean {
  if (target.includes(token)) return true;
  const digraphToken = foldDigraphs(token);
  if (digraphToken !== token && target.includes(digraphToken)) return true;
  return false;
}

export function getMatchingStreets(
  streets: StreetOption[],
  query: string,
  limit = 6,
): StreetOption[] {
  const foldedQuery = foldAzText(query);
  if (!foldedQuery) return [];

  const tokens = foldedQuery.split(' ').filter(Boolean);
  if (tokens.length === 0) return [];

  const matched: {street: StreetOption; score: number}[] = [];

  for (const street of streets) {
    const allMatch = tokens.every((tok) =>
      tokenMatchesText(street.foldedSearch, tok),
    );
    if (!allMatch) continue;

    const foldedLabel = foldAzText(street.label);
    let score = 1;
    if (foldedLabel.startsWith(foldedQuery)) {
      score = 4;
    } else if (foldedLabel.includes(foldedQuery)) {
      score = 3;
    } else if (tokens.every((tok) => tokenMatchesText(foldedLabel, tok))) {
      score = 2;
    }

    matched.push({street, score});
  }

  return matched
    .sort((a, b) => {
      if (b.score !== a.score) return b.score - a.score;
      if (b.street.count !== a.street.count) {
        return b.street.count - a.street.count;
      }
      return a.street.label.localeCompare(b.street.label, 'az');
    })
    .slice(0, limit)
    .map((m) => m.street);
}

export function matchesFacilitySearch(
  facility: Facility,
  query: string,
): {matched: boolean; score: number} {
  const foldedQuery = foldAzText(query);
  if (!foldedQuery) return {matched: true, score: 0};

  const tokens = foldedQuery.split(' ').filter(Boolean);
  if (tokens.length === 0) return {matched: true, score: 0};

  const streetRaw = `${facility.district} ${facility.address}`;
  const streetExpanded = expandStreetAndAddressTerms(streetRaw);
  const nameExpanded = expandStreetAndAddressTerms(facility.name);
  const codeFolded = foldAzText(facility.objectCode);
  const contactFolded = foldAzText(
    `${facility.contactName} ${facility.contactPhone}`,
  );
  const notesExpanded = expandStreetAndAddressTerms(facility.notes);

  const combined = `${streetExpanded} ${nameExpanded} ${codeFolded} ${contactFolded} ${notesExpanded}`;

  const allTokensMatch = tokens.every((tok) => tokenMatchesText(combined, tok));
  if (!allTokensMatch) {
    return {matched: false, score: 0};
  }

  const foldedDistrict = foldAzText(facility.district);
  const foldedAddress = foldAzText(facility.address);
  const foldedName = foldAzText(facility.name);

  let score = 1;

  if (
    foldedDistrict.startsWith(foldedQuery) ||
    foldedAddress.startsWith(foldedQuery) ||
    foldedName.startsWith(foldedQuery)
  ) {
    score += 6;
  } else if (
    tokens.every((tok) => tokenMatchesText(streetExpanded, tok))
  ) {
    score += 4;
  } else if (tokens.every((tok) => tokenMatchesText(nameExpanded, tok))) {
    score += 3;
  }

  if (codeFolded && tokens.some((tok) => codeFolded === tok)) {
    score += 5;
  }

  return {matched: true, score};
}
