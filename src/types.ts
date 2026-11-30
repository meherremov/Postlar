export type FacilityCategory =
  | 'office'
  | 'retail'
  | 'warehouse'
  | 'bank'
  | 'residential'
  | 'other';

export interface Facility {
  id: string;
  ownerId: string;
  name: string;
  address: string;
  district: string;
  category: FacilityCategory;
  objectCode: string;
  contactName: string;
  contactPhone: string;
  notes: string;
  lat: number;
  lng: number;
  placeId: string;
  showOnMap: boolean;
  createdAt: Date | null;
  updatedAt: Date | null;
}

export interface FacilityInput {
  name: string;
  address: string;
  district: string;
  category: FacilityCategory;
  objectCode: string;
  contactName: string;
  contactPhone: string;
  notes: string;
  lat: number;
  lng: number;
  placeId: string;
  showOnMap: boolean;
}

export const FIELD_LIMITS = {
  NAME_MAX: 120,
  ADDRESS_MAX: 300,
  DISTRICT_MAX: 80,
  CODE_MAX: 40,
  CONTACT_NAME_MAX: 100,
  CONTACT_PHONE_MAX: 40,
  NOTES_MAX: 500,
  PLACE_ID_MAX: 200,
} as const;

export const CATEGORY_LABELS: Record<FacilityCategory, string> = {
  office: 'Ofis və Biznes Mərkəzi',
  retail: 'Mağaza və Ticarət',
  warehouse: 'Anbar və İstehsalat',
  bank: 'Bank və Maliyyə',
  residential: 'Yaşayış və Villa',
  other: 'Digər Obyekt',
};

export const BAKU_DEFAULT_CENTER = {
  lat: 40.4093,
  lng: 49.8671,
};
