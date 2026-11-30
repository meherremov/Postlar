import React, {useEffect, useState} from 'react';
import {useMapsLibrary} from '@vis.gl/react-google-maps';
import {Crosshair, LocateFixed, MapPin, Search, WifiOff, X} from 'lucide-react';
import {
  notifyQuotaExceededIfNeeded,
  useAutocompleteSuggestions,
} from '../hooks/useAutocompleteSuggestions';
import {useOnlineStatus} from '../hooks/useOnlineStatus';
import {
  BAKU_DEFAULT_CENTER,
  CATEGORY_LABELS,
  type Facility,
  type FacilityCategory,
  type FacilityInput,
  FIELD_LIMITS,
} from '../types';
import {type PickedLocationResult} from './FacilityMap';

interface FacilityModalProps {
  isOpen: boolean;
  editingFacility: Facility | null;
  pickedLocation: PickedLocationResult | null;
  onRequestPickOnMap: () => void;
  onClose: () => void;
  onSave: (input: FacilityInput, existingId?: string) => Promise<void>;
}

const CATEGORIES: FacilityCategory[] = [
  'office',
  'retail',
  'warehouse',
  'bank',
  'residential',
  'other',
];

export const FacilityModal: React.FC<FacilityModalProps> = ({
  isOpen,
  editingFacility,
  pickedLocation,
  onRequestPickOnMap,
  onClose,
  onSave,
}) => {
  const placesLib = useMapsLibrary('places');
  const isOnline = useOnlineStatus();

  const [placeSearch, setPlaceSearch] = useState('');
  const [name, setName] = useState('');
  const [address, setAddress] = useState('');
  const [district, setDistrict] = useState('');
  const [category, setCategory] = useState<FacilityCategory>('office');
  const [objectCode, setObjectCode] = useState('');
  const [contactName, setContactName] = useState('');
  const [contactPhone, setContactPhone] = useState('');
  const [notes, setNotes] = useState('');
  const [lat, setLat] = useState<number>(BAKU_DEFAULT_CENTER.lat);
  const [lng, setLng] = useState<number>(BAKU_DEFAULT_CENTER.lng);
  const [placeId, setPlaceId] = useState('');
  const [showOnMap, setShowOnMap] = useState(true);

  const [isSaving, setIsSaving] = useState(false);
  const [isLocating, setIsLocating] = useState(false);
  const [locationNotice, setLocationNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [showSuggestions, setShowSuggestions] = useState(false);

  const {suggestions, isLoading: isSearchingPlaces, resetSession} =
    useAutocompleteSuggestions(placeSearch, isOpen && showSuggestions);

  useEffect(() => {
    if (!isOpen) return;
    setError(null);
    setLocationNotice(null);
    setIsLocating(false);
    setPlaceSearch('');
    setShowSuggestions(false);

    if (editingFacility) {
      setName(editingFacility.name);
      setAddress(editingFacility.address);
      setDistrict(editingFacility.district);
      setCategory(editingFacility.category);
      setObjectCode(editingFacility.objectCode);
      setContactName(editingFacility.contactName);
      setContactPhone(editingFacility.contactPhone);
      setNotes(editingFacility.notes);
      setLat(editingFacility.lat);
      setLng(editingFacility.lng);
      setPlaceId(editingFacility.placeId);
      setShowOnMap(editingFacility.showOnMap !== false);
    } else {
      setName('');
      setAddress('');
      setDistrict('');
      setCategory('office');
      setObjectCode('');
      setContactName('');
      setContactPhone('');
      setNotes('');
      setLat(BAKU_DEFAULT_CENTER.lat);
      setLng(BAKU_DEFAULT_CENTER.lng);
      setPlaceId('');
      setShowOnMap(true);
    }
  }, [isOpen, editingFacility]);

  useEffect(() => {
    if (!pickedLocation) return;
    setLat(pickedLocation.lat);
    setLng(pickedLocation.lng);
    setShowOnMap(true);
    if (pickedLocation.suggestedAddress) {
      setAddress(pickedLocation.suggestedAddress);
    }
    if (pickedLocation.suggestedName && !name.trim()) {
      setName(pickedLocation.suggestedName);
    }
    if (pickedLocation.placeId) {
      setPlaceId(pickedLocation.placeId);
    }
  }, [pickedLocation]);

  const handleUseCurrentLocation = () => {
    setError(null);
    setLocationNotice(null);

    if (!navigator.geolocation) {
      setError('Bu cihazda və ya brauzerdə məkan xidməti dəstəklənmir.');
      return;
    }

    setIsLocating(true);
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        const nextLat = pos.coords.latitude;
        const nextLng = pos.coords.longitude;
        setLat(nextLat);
        setLng(nextLng);

        let resolvedAddress = '';
        let resolvedPlaceId = '';
        let resolvedDistrict = '';

        try {
          if (placesLib?.Place?.searchNearby) {
            const {places} = await placesLib.Place.searchNearby({
              locationRestriction: {
                center: {lat: nextLat, lng: nextLng},
                radius: 75,
              },
              fields: ['formattedAddress', 'id', 'addressComponents'],
              maxResultCount: 1,
            });
            const nearest = places?.[0];
            if (nearest) {
              if (nearest.formattedAddress) {
                resolvedAddress = nearest.formattedAddress.slice(
                  0,
                  FIELD_LIMITS.ADDRESS_MAX,
                );
              }
              if (nearest.id) {
                resolvedPlaceId = nearest.id.slice(
                  0,
                  FIELD_LIMITS.PLACE_ID_MAX,
                );
              }
              const sublocality = nearest.addressComponents?.find(
                (c) =>
                  c.types.includes('sublocality_level_1') ||
                  c.types.includes('sublocality') ||
                  c.types.includes('administrative_area_level_2'),
              );
              if (sublocality?.longText) {
                resolvedDistrict = sublocality.longText.slice(
                  0,
                  FIELD_LIMITS.DISTRICT_MAX,
                );
              }
            }
          }
        } catch (err) {
          notifyQuotaExceededIfNeeded(err);
        }

        if (resolvedAddress) {
          setAddress(resolvedAddress);
        } else if (!address.trim()) {
          setAddress(`${nextLat.toFixed(5)}, ${nextLng.toFixed(5)}`);
        }

        if (resolvedPlaceId) {
          setPlaceId(resolvedPlaceId);
        }
        if (resolvedDistrict && !district.trim()) {
          setDistrict(resolvedDistrict);
        }

        setLocationNotice('Olduğunuz yerin konumu əlavə edildi.');
        setIsLocating(false);
      },
      (geoErr) => {
        setIsLocating(false);
        if (geoErr.code === geoErr.PERMISSION_DENIED) {
          setError(
            'Məkan icazəsi verilmədi. Brauzer ayarlarından icazə verin və ya xəritədən nöqtə seçin.',
          );
        } else {
          setError(
            'Cari konumu təyin etmək mümkün olmadı. Yenidən cəhd edin və ya xəritədən nöqtə seçin.',
          );
        }
      },
      {
        enableHighAccuracy: true,
        timeout: 10000,
        maximumAge: 0,
      },
    );
  };

  const handleSelectSuggestion = async (
    suggestion: google.maps.places.AutocompleteSuggestion,
  ) => {
    if (!placesLib || !suggestion.placePrediction) return;

    try {
      const place = suggestion.placePrediction.toPlace();
      await place.fetchFields({
        fields: [
          'displayName',
          'formattedAddress',
          'location',
          'id',
          'addressComponents',
        ],
      });

      if (place.formattedAddress) {
        setAddress(place.formattedAddress.slice(0, FIELD_LIMITS.ADDRESS_MAX));
      } else if (suggestion.placePrediction.text?.text) {
        setAddress(
          suggestion.placePrediction.text.text.slice(0, FIELD_LIMITS.ADDRESS_MAX),
        );
      }

      if (!name.trim() && place.displayName) {
        setName(place.displayName.slice(0, FIELD_LIMITS.NAME_MAX));
      }

      if (place.location) {
        setLat(place.location.lat());
        setLng(place.location.lng());
      }

      if (place.id) {
        setPlaceId(place.id.slice(0, FIELD_LIMITS.PLACE_ID_MAX));
      }

      const sublocality = place.addressComponents?.find(
        (c) =>
          c.types.includes('sublocality_level_1') ||
          c.types.includes('sublocality') ||
          c.types.includes('administrative_area_level_2'),
      );
      if (sublocality?.longText && !district.trim()) {
        setDistrict(sublocality.longText.slice(0, FIELD_LIMITS.DISTRICT_MAX));
      }

      setPlaceSearch('');
      setShowSuggestions(false);
      resetSession();
    } catch (err) {
      notifyQuotaExceededIfNeeded(err);
      setError('Seçilmiş ünvanın koordinatları oxunmadı. Xəritədən nöqtə seçə bilərsiniz.');
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    const trimmedName = name.trim();
    const trimmedAddress = address.trim();
    if (!trimmedName) {
      setError('Obyektin adını daxil edin.');
      return;
    }
    if (!trimmedAddress) {
      setError('Obyektin tam ünvanını daxil edin.');
      return;
    }

    setIsSaving(true);
    try {
      await onSave(
        {
          name: trimmedName,
          address: trimmedAddress,
          district: district.trim(),
          category,
          objectCode: objectCode.trim(),
          contactName: contactName.trim(),
          contactPhone: contactPhone.trim(),
          notes: notes.trim(),
          lat,
          lng,
          placeId,
          showOnMap,
        },
        editingFacility?.id,
      );
      onClose();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Məlumat saxlanarkən xəta baş verdi.',
      );
    } finally {
      setIsSaving(false);
    }
  };

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-[1px] flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="facility-modal-title"
    >
      <div className="bg-white border border-slate-200 rounded-xl shadow-xl w-full max-w-2xl max-h-[92vh] flex flex-col overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between gap-4 shrink-0">
          <h2
            id="facility-modal-title"
            className="font-display text-lg font-bold text-slate-900"
          >
            {editingFacility
              ? 'Mühafizə obyektinə düzəliş'
              : 'Yeni mühafizə obyekti əlavə et'}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Bağla"
            className="p-1.5 text-slate-500 hover:text-slate-900 hover:bg-slate-100 rounded-lg transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form
          onSubmit={(e) => void handleSubmit(e)}
          className="flex-1 overflow-y-auto p-6 space-y-5"
        >
          <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-semibold text-slate-700">
                Ünvan və xəritə mövqeyi
              </span>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={handleUseCurrentLocation}
                  disabled={isLocating}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-teal-700 rounded-lg hover:bg-teal-800 disabled:opacity-60 transition-colors cursor-pointer whitespace-nowrap"
                >
                  <LocateFixed className="w-3.5 h-3.5" />
                  <span>
                    {isLocating ? 'Konum alınır...' : 'Olduğum yeri təyin et'}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={onRequestPickOnMap}
                  disabled={!isOnline}
                  title={
                    !isOnline
                      ? 'Xəritə seçimi üçün internet tələb olunur'
                      : undefined
                  }
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-teal-800 bg-white border border-teal-200 rounded-lg hover:bg-teal-50 disabled:opacity-50 disabled:cursor-not-allowed transition-colors cursor-pointer whitespace-nowrap"
                >
                  <Crosshair className="w-3.5 h-3.5" />
                  <span>Xəritədən nöqtə seç</span>
                </button>
              </div>
            </div>

            {!isOnline && (
              <div className="flex items-start gap-2 text-xs text-amber-900 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2">
                <WifiOff className="w-3.5 h-3.5 text-amber-700 shrink-0 mt-0.5" />
                <span>
                  Offline rejim: ünvan axtarışı internet tələb edir, lakin
                  ünvanı və qeydləri əl ilə daxil edib saxlaya bilərsiniz.
                </span>
              </div>
            )}

            <div className="relative">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={placeSearch}
                disabled={!isOnline}
                onChange={(e) => {
                  setPlaceSearch(e.target.value);
                  setShowSuggestions(true);
                }}
                placeholder={
                  isOnline
                    ? 'Google Xəritələrdə ünvan və ya obyekt axtarın...'
                    : 'Offline rejimdə Google ünvan axtarışı əlçatan deyil'
                }
                className="w-full pl-9 pr-3 py-2 text-sm bg-white border border-slate-200 rounded-lg text-slate-900 placeholder:text-slate-400 disabled:bg-slate-100 disabled:text-slate-500 focus:outline-none focus:border-teal-600 focus:ring-2 focus:ring-teal-600/15"
              />

              {showSuggestions &&
                (isSearchingPlaces || suggestions.length > 0) && (
                  <div className="absolute left-0 right-0 top-full mt-1 bg-white border border-slate-200 rounded-lg shadow-lg z-30 max-h-56 overflow-y-auto divide-y divide-slate-100">
                    {isSearchingPlaces && suggestions.length === 0 ? (
                      <div className="px-3 py-2.5 text-xs text-slate-500">
                        Ünvanlar axtarılır...
                      </div>
                    ) : (
                      suggestions.map((s, idx) => (
                        <button
                          key={s.placePrediction?.placeId || idx}
                          type="button"
                          onClick={() => void handleSelectSuggestion(s)}
                          className="w-full text-left px-3 py-2.5 hover:bg-teal-50 transition-colors flex items-start gap-2.5 cursor-pointer"
                        >
                          <MapPin className="w-4 h-4 text-teal-700 shrink-0 mt-0.5" />
                          <span className="text-xs text-slate-800 leading-snug">
                            {s.placePrediction?.text?.text}
                          </span>
                        </button>
                      ))
                    )}
                  </div>
                )}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
              <span>
                Koordinatlar:{' '}
                <span className="font-mono text-slate-700">
                  {lat.toFixed(5)}, {lng.toFixed(5)}
                </span>
              </span>
              {(locationNotice || placeId) && (
                <span className="text-emerald-700 font-medium">
                  {locationNotice ?? 'Ünvan xəritəyə bağlandı'}
                </span>
              )}
            </div>

            <label className="flex items-center gap-2 pt-1 text-xs text-slate-700 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={showOnMap}
                onChange={(e) => setShowOnMap(e.target.checked)}
                className="w-4 h-4 rounded border-slate-300 text-teal-700 focus:ring-teal-600 cursor-pointer"
              />
              <span>
                Xəritədə göstər (işarə götürülərsə obyekt yalnız ümumi siyahıda qalacaq)
              </span>
            </label>
          </div>

          {error && (
            <div
              role="alert"
              className="text-xs text-red-700 bg-red-50 border border-red-200 rounded-lg px-3.5 py-2.5"
            >
              {error}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="sm:col-span-2">
              <label
                htmlFor="facility-name"
                className="block text-xs font-semibold text-slate-700 mb-1.5"
              >
                Obyektin adı *
              </label>
              <input
                id="facility-name"
                type="text"
                required
                maxLength={FIELD_LIMITS.NAME_MAX}
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Məs: Nizami küçəsi Ticarət Mərkəzi"
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg text-slate-900 focus:outline-none focus:border-teal-600 focus:ring-2 focus:ring-teal-600/15"
              />
            </div>

            <div className="sm:col-span-2">
              <label
                htmlFor="facility-address"
                className="block text-xs font-semibold text-slate-700 mb-1.5"
              >
                Tam ünvan *
              </label>
              <input
                id="facility-address"
                type="text"
                required
                maxLength={FIELD_LIMITS.ADDRESS_MAX}
                value={address}
                onChange={(e) => setAddress(e.target.value)}
                placeholder="Məs: Bakı ş., Nəsimi r., Rəşid Behbudov küç. 45"
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg text-slate-900 focus:outline-none focus:border-teal-600 focus:ring-2 focus:ring-teal-600/15"
              />
            </div>

            <div>
              <label
                htmlFor="facility-district"
                className="block text-xs font-semibold text-slate-700 mb-1.5"
              >
                Rayon / Ərazi
              </label>
              <input
                id="facility-district"
                type="text"
                maxLength={FIELD_LIMITS.DISTRICT_MAX}
                value={district}
                onChange={(e) => setDistrict(e.target.value)}
                placeholder="Məs: Nəsimi, Yasamal, Xətai"
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg text-slate-900 focus:outline-none focus:border-teal-600 focus:ring-2 focus:ring-teal-600/15"
              />
            </div>

            <div>
              <label
                htmlFor="facility-category"
                className="block text-xs font-semibold text-slate-700 mb-1.5"
              >
                Obyekt növü
              </label>
              <select
                id="facility-category"
                value={category}
                onChange={(e) =>
                  setCategory(e.target.value as FacilityCategory)
                }
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white text-slate-900 focus:outline-none focus:border-teal-600 focus:ring-2 focus:ring-teal-600/15"
              >
                {CATEGORIES.map((cat) => (
                  <option key={cat} value={cat}>
                    {CATEGORY_LABELS[cat]}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label
                htmlFor="facility-code"
                className="block text-xs font-semibold text-slate-700 mb-1.5"
              >
                Obyekt kodu / Müqavilə №
              </label>
              <input
                id="facility-code"
                type="text"
                maxLength={FIELD_LIMITS.CODE_MAX}
                value={objectCode}
                onChange={(e) => setObjectCode(e.target.value)}
                placeholder="Məs: OBJ-104"
                className="w-full px-3 py-2 text-sm font-mono border border-slate-200 rounded-lg text-slate-900 focus:outline-none focus:border-teal-600 focus:ring-2 focus:ring-teal-600/15"
              />
            </div>

            <div>
              <label
                htmlFor="facility-phone"
                className="block text-xs font-semibold text-slate-700 mb-1.5"
              >
                Əlaqə telefonu
              </label>
              <input
                id="facility-phone"
                type="tel"
                maxLength={FIELD_LIMITS.CONTACT_PHONE_MAX}
                value={contactPhone}
                onChange={(e) => setContactPhone(e.target.value)}
                placeholder="+994 50 000 00 00"
                className="w-full px-3 py-2 text-sm font-mono border border-slate-200 rounded-lg text-slate-900 focus:outline-none focus:border-teal-600 focus:ring-2 focus:ring-teal-600/15"
              />
            </div>

            <div className="sm:col-span-2">
              <label
                htmlFor="facility-contact"
                className="block text-xs font-semibold text-slate-700 mb-1.5"
              >
                Məsul şəxs
              </label>
              <input
                id="facility-contact"
                type="text"
                maxLength={FIELD_LIMITS.CONTACT_NAME_MAX}
                value={contactName}
                onChange={(e) => setContactName(e.target.value)}
                placeholder="Ad və soyad"
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg text-slate-900 focus:outline-none focus:border-teal-600 focus:ring-2 focus:ring-teal-600/15"
              />
            </div>

            <div className="sm:col-span-2">
              <label
                htmlFor="facility-notes"
                className="block text-xs font-semibold text-slate-700 mb-1.5"
              >
                Giriş və mühafizə qeydləri
              </label>
              <textarea
                id="facility-notes"
                rows={2}
                maxLength={FIELD_LIMITS.NOTES_MAX}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Məs: Arxa həyətdən giriş, şlaqbaum kodu, ehtiyat açar və s."
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg text-slate-900 focus:outline-none focus:border-teal-600 focus:ring-2 focus:ring-teal-600/15"
              />
            </div>
          </div>

          <div className="pt-2 border-t border-slate-200 flex items-center justify-end gap-3">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 transition-colors cursor-pointer"
            >
              Ləğv et
            </button>
            <button
              type="submit"
              disabled={isSaving}
              className="px-5 py-2 text-sm font-semibold text-white bg-teal-700 rounded-lg hover:bg-teal-800 disabled:opacity-60 transition-colors cursor-pointer"
            >
              {isSaving
                ? 'Saxlanılır...'
                : editingFacility
                  ? 'Yadda saxla'
                  : 'Obyekti əlavə et'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
