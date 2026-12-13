import React, {useMemo, useState} from 'react';
import {
  Check,
  ChevronDown,
  ChevronUp,
  Copy,
  Edit3,
  ExternalLink,
  LocateFixed,
  LogOut,
  MapPin,
  Navigation,
  Phone,
  Plus,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import {
  getGoogleMapsNavUrl,
  getWazeNavUrl,
  parseContactPhones,
  splitTextWithPhones,
} from '../lib/facilityActions';
import {
  extractStreetCatalog,
  getMatchingStreets,
  matchesFacilitySearch,
  resolveFacilityStreetLabel,
} from '../lib/facilitySearch';
import {
  CATEGORY_LABELS,
  type Facility,
  type FacilityCategory,
} from '../types';

interface FacilityListSidebarProps {
  facilities: Facility[];
  selectedFacilityId: string | null;
  searchQuery: string;
  onSearchChange: (q: string) => void;
  onSelectFacility: (facility: Facility | null) => void;
  onShowOnMap: (facility: Facility) => void;
  onBindCurrentLocation: (facility: Facility) => Promise<void>;
  onEditFacility: (facility: Facility) => void;
  onDeleteFacility: (facility: Facility) => void;
  onAddFacility: () => void;
  userEmail: string;
  onSignOut: () => void;
  isLoading: boolean;
}

const SHORT_CATEGORY_LABELS: Record<FacilityCategory, string> = {
  office: 'Ofis',
  retail: 'Mağaza',
  warehouse: 'Anbar',
  bank: 'Bank',
  residential: 'Yaşayış',
  other: 'Digər',
};

const CATEGORY_ORDER: FacilityCategory[] = [
  'office',
  'retail',
  'warehouse',
  'bank',
  'residential',
  'other',
];

export const FacilityListSidebar: React.FC<FacilityListSidebarProps> = ({
  facilities,
  selectedFacilityId,
  searchQuery,
  onSearchChange,
  onSelectFacility,
  onShowOnMap,
  onBindCurrentLocation,
  onEditFacility,
  onDeleteFacility,
  onAddFacility,
  userEmail,
  onSignOut,
  isLoading,
}) => {
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [bindingId, setBindingId] = useState<string | null>(null);
  const [bindFeedback, setBindFeedback] = useState<{
    id: string;
    type: 'success' | 'error';
    message: string;
  } | null>(null);
  const [categoryFilter, setCategoryFilter] = useState<FacilityCategory | 'all'>(
    'all',
  );
  const [streetFilter, setStreetFilter] = useState<string>('all');
  const [isSearchFocused, setIsSearchFocused] = useState(false);
  const [mapScopeFilter, setMapScopeFilter] = useState<
    'all' | 'mapped' | 'listOnly'
  >('all');

  const handleBindLocation = async (
    e: React.MouseEvent,
    facility: Facility,
  ) => {
    e.stopPropagation();
    setBindingId(facility.id);
    setBindFeedback(null);
    try {
      await onBindCurrentLocation(facility);
      setBindFeedback({
        id: facility.id,
        type: 'success',
        message: 'Cari konum xəritəyə bağlandı.',
      });
      window.setTimeout(() => {
        setBindFeedback((prev) =>
          prev?.id === facility.id && prev.type === 'success' ? null : prev,
        );
      }, 3200);
    } catch (err) {
      setBindFeedback({
        id: facility.id,
        type: 'error',
        message:
          err instanceof Error
            ? err.message
            : 'Konumu xəritəyə bağlamaq mümkün olmadı.',
      });
    } finally {
      setBindingId((prev) => (prev === facility.id ? null : prev));
    }
  };

  const handleCopyAddress = async (e: React.MouseEvent, facility: Facility) => {
    e.stopPropagation();
    try {
      await navigator.clipboard.writeText(facility.address);
      setCopiedId(facility.id);
      window.setTimeout(() => {
        setCopiedId((prev) => (prev === facility.id ? null : prev));
      }, 1800);
    } catch {
      // Fallback ignored if clipboard denied
    }
  };

  const hasListOnlyFacilities = useMemo(
    () => facilities.some((f) => f.showOnMap === false),
    [facilities],
  );

  const availableCategories = useMemo(() => {
    const present = new Set(facilities.map((f) => f.category));
    return CATEGORY_ORDER.filter((cat) => present.has(cat));
  }, [facilities]);

  const streetCatalog = useMemo(
    () => extractStreetCatalog(facilities),
    [facilities],
  );

  const matchingStreets = useMemo(
    () => getMatchingStreets(streetCatalog, searchQuery, 6),
    [streetCatalog, searchQuery],
  );

  const showStreetSuggestions = useMemo(() => {
    if (!isSearchFocused || !searchQuery.trim() || matchingStreets.length === 0) {
      return false;
    }
    if (
      matchingStreets.length === 1 &&
      matchingStreets[0].label.toLocaleLowerCase('az-AZ') ===
        searchQuery.trim().toLocaleLowerCase('az-AZ')
    ) {
      return false;
    }
    return true;
  }, [isSearchFocused, searchQuery, matchingStreets]);

  const filtered = useMemo(() => {
    const trimmed = searchQuery.trim();
    const matched: {facility: Facility; score: number}[] = [];

    for (const f of facilities) {
      if (mapScopeFilter === 'mapped' && f.showOnMap === false) {
        continue;
      }
      if (mapScopeFilter === 'listOnly' && f.showOnMap !== false) {
        continue;
      }
      if (categoryFilter !== 'all' && f.category !== categoryFilter) {
        continue;
      }
      if (
        streetFilter !== 'all' &&
        resolveFacilityStreetLabel(f) !== streetFilter
      ) {
        continue;
      }
      if (!trimmed) {
        matched.push({facility: f, score: 0});
        continue;
      }
      const res = matchesFacilitySearch(f, trimmed);
      if (res.matched) {
        matched.push({facility: f, score: res.score});
      }
    }

    if (trimmed) {
      matched.sort((a, b) => b.score - a.score);
    }

    return matched.map((m) => m.facility);
  }, [
    facilities,
    searchQuery,
    categoryFilter,
    streetFilter,
    mapScopeFilter,
  ]);

  return (
    <aside className="w-full lg:w-[430px] xl:w-[450px] bg-white border-r border-slate-200 flex flex-col h-full shrink-0">
      {/* Search & Filter Header */}
      <div className="p-4 border-b border-slate-200 space-y-3 shrink-0 bg-white">
        <div className="relative">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={searchQuery}
            onFocus={() => setIsSearchFocused(true)}
            onBlur={() => setIsSearchFocused(false)}
            onKeyDown={(e) => {
              if (e.key === 'Escape') {
                setIsSearchFocused(false);
              }
            }}
            onChange={(e) => {
              onSearchChange(e.target.value);
              setIsSearchFocused(true);
            }}
            placeholder="Küçə adı, obyekt, ünvan, kod və ya telefon axtar..."
            aria-label="Küçə, obyekt və ünvan axtarışı"
            className="w-full pl-9 pr-8 py-2 text-sm bg-slate-50 border border-slate-200 rounded-lg text-slate-900 placeholder:text-slate-400 focus:outline-none focus:bg-white focus:border-teal-600 focus:ring-2 focus:ring-teal-600/15 transition-colors"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => onSearchChange('')}
              title="Axtarışı təmizlə"
              aria-label="Axtarışı təmizlə"
              className="absolute right-2 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-700 rounded-md transition-colors cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}

          {showStreetSuggestions && (
            <div
              role="listbox"
              aria-label="Küçə adları üzrə təkliflər"
              className="absolute left-0 right-0 top-full mt-1.5 bg-white border border-slate-200 rounded-xl shadow-lg z-30 overflow-hidden"
            >
              <div className="px-3 py-1.5 bg-slate-50 border-b border-slate-100 text-[11px] font-semibold text-slate-500">
                Küçə adları
              </div>
              <div className="max-h-56 overflow-y-auto divide-y divide-slate-100">
                {matchingStreets.map((street) => (
                  <button
                    key={street.label}
                    type="button"
                    role="option"
                    aria-selected={false}
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => {
                      setStreetFilter('all');
                      onSearchChange(street.label);
                      setIsSearchFocused(false);
                    }}
                    className="w-full px-3 py-2 text-left flex items-center justify-between gap-2 hover:bg-teal-50/70 transition-colors cursor-pointer"
                  >
                    <span className="inline-flex items-center gap-2 text-xs font-medium text-slate-900 min-w-0 truncate">
                      <MapPin className="w-3.5 h-3.5 text-teal-700 shrink-0" />
                      <span className="truncate">{street.label}</span>
                    </span>
                    <span className="text-[11px] font-mono text-slate-500 shrink-0">
                      {street.count} obyekt
                    </span>
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>

        {streetCatalog.length > 0 && (
          <div className="flex items-center gap-2">
            <label
              htmlFor="street-filter-select"
              className="text-xs font-medium text-slate-600 shrink-0"
            >
              Küçə:
            </label>
            <select
              id="street-filter-select"
              value={streetFilter}
              onChange={(e) => setStreetFilter(e.target.value)}
              className="flex-1 min-w-0 px-2.5 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-lg text-slate-800 focus:outline-none focus:bg-white focus:border-teal-600 focus:ring-2 focus:ring-teal-600/15 transition-colors cursor-pointer"
            >
              <option value="all">
                Bütün küçələr ({facilities.length})
              </option>
              {streetCatalog.map((street) => (
                <option key={street.label} value={street.label}>
                  {street.label} ({street.count})
                </option>
              ))}
            </select>
            {streetFilter !== 'all' && (
              <button
                type="button"
                onClick={() => setStreetFilter('all')}
                className="px-2 py-1 text-[11px] font-medium text-teal-800 bg-teal-50 hover:bg-teal-100 rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                Sıfırla
              </button>
            )}
          </div>
        )}

        {availableCategories.length > 1 && (
          <div
            role="tablist"
            aria-label="Obyekt növü üzrə filtr"
            className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg overflow-x-auto"
          >
            <button
              type="button"
              role="tab"
              aria-selected={categoryFilter === 'all'}
              onClick={() => setCategoryFilter('all')}
              className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                categoryFilter === 'all'
                  ? 'bg-white text-teal-800 shadow-xs font-semibold'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Hamısı
            </button>
            {availableCategories.map((cat) => (
              <button
                key={cat}
                type="button"
                role="tab"
                aria-selected={categoryFilter === cat}
                onClick={() => setCategoryFilter(cat)}
                className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  categoryFilter === cat
                    ? 'bg-white text-teal-800 shadow-xs font-semibold'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {SHORT_CATEGORY_LABELS[cat]}
              </button>
            ))}
          </div>
        )}

        <div className="flex items-center justify-between gap-2 text-xs text-slate-500">
          {hasListOnlyFacilities ? (
            <div className="flex items-center gap-2.5">
              <button
                type="button"
                onClick={() => setMapScopeFilter('all')}
                className={`cursor-pointer transition-colors ${
                  mapScopeFilter === 'all'
                    ? 'font-semibold text-teal-800 underline underline-offset-4'
                    : 'hover:text-slate-900'
                }`}
              >
                Hamısı
              </button>
              <button
                type="button"
                onClick={() => setMapScopeFilter('mapped')}
                className={`cursor-pointer transition-colors ${
                  mapScopeFilter === 'mapped'
                    ? 'font-semibold text-teal-800 underline underline-offset-4'
                    : 'hover:text-slate-900'
                }`}
              >
                Xəritədə
              </button>
              <button
                type="button"
                onClick={() => setMapScopeFilter('listOnly')}
                className={`cursor-pointer transition-colors ${
                  mapScopeFilter === 'listOnly'
                    ? 'font-semibold text-teal-800 underline underline-offset-4'
                    : 'hover:text-slate-900'
                }`}
              >
                Yalnız siyahıda
              </button>
            </div>
          ) : (
            <span>Ümumi obyekt siyahısı</span>
          )}
          <span className="font-mono tabular-nums text-slate-700 font-medium">
            {filtered.length} / {facilities.length}
          </span>
        </div>
      </div>

      {/* Distinct Card List on Neutral Canvas */}
      <div className="flex-1 overflow-y-auto bg-slate-100/80 p-3.5 space-y-3">
        {isLoading ? (
          <>
            {[1, 2, 3, 4].map((item) => (
              <div
                key={item}
                className="bg-white p-4 border border-slate-200 rounded-xl space-y-3 animate-pulse"
              >
                <div className="h-3 bg-slate-100 rounded w-1/3" />
                <div className="h-4 bg-slate-200 rounded w-3/4" />
                <div className="pt-2.5 border-t border-slate-100 space-y-2">
                  <div className="h-3.5 bg-slate-100 rounded w-full" />
                  <div className="h-3 bg-slate-100 rounded w-2/3" />
                </div>
              </div>
            ))}
          </>
        ) : facilities.length === 0 ? (
          <div className="bg-white border border-slate-200 rounded-xl p-8 text-center space-y-4">
            <div className="w-11 h-11 rounded-full bg-slate-100 text-slate-500 flex items-center justify-center mx-auto">
              <MapPin className="w-5 h-5" />
            </div>
            <div className="space-y-1.5">
              <h3 className="font-display text-sm font-semibold text-slate-900">
                Hələ mühafizə obyekti əlavə edilməyib
              </h3>
              <p className="text-xs text-slate-600 leading-relaxed">
                Ərazidəki obyektləri ünvan axtarışı ilə və ya xəritədən nöqtə
                seçərək sistemə daxil edin.
              </p>
            </div>
            <button
              type="button"
              onClick={onAddFacility}
              className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-teal-700 rounded-lg hover:bg-teal-800 transition-colors cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>İlk obyekti əlavə et</span>
            </button>
          </div>
        ) : filtered.length === 0 ? (
          <div className="bg-white border border-slate-200 rounded-xl p-8 text-center space-y-3">
            <p className="text-sm font-medium text-slate-900">
              Uyğun obyekt tapılmadı
            </p>
            <p className="text-xs text-slate-500">
              Axtarış sözünü, küçə seçimini və ya kateqoriya filtrini dəyişərək
              yenidən yoxlayın.
            </p>
            {(categoryFilter !== 'all' ||
              streetFilter !== 'all' ||
              mapScopeFilter !== 'all' ||
              searchQuery.trim() !== '') && (
              <button
                type="button"
                onClick={() => {
                  setCategoryFilter('all');
                  setStreetFilter('all');
                  setMapScopeFilter('all');
                  onSearchChange('');
                }}
                className="px-3 py-1.5 text-xs font-medium text-teal-800 bg-teal-50 hover:bg-teal-100 rounded-lg transition-colors cursor-pointer"
              >
                Bütün obyektləri göstər
              </button>
            )}
          </div>
        ) : (
          filtered.map((facility, idx) => {
            const isSelected = facility.id === selectedFacilityId;
            const orderLabel = String(idx + 1).padStart(2, '0');

            return (
              <article
                key={facility.id}
                onClick={() => onSelectFacility(isSelected ? null : facility)}
                role="button"
                tabIndex={0}
                aria-expanded={isSelected}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    onSelectFacility(isSelected ? null : facility);
                  }
                }}
                className={`rounded-xl border transition-all duration-150 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-600 ${
                  isSelected
                    ? 'p-5 bg-teal-50/45 border-teal-700 ring-1 ring-teal-700/20 shadow-md'
                    : 'p-4 bg-white border-slate-200/90 shadow-[0_1px_2px_rgba(15,23,42,0.04)] hover:border-slate-300 hover:shadow-sm'
                }`}
              >
                {/* Header: Editorial sequence + unboxed metadata + actions */}
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-slate-500">
                      <span
                        className={`font-mono tabular-nums font-semibold ${
                          isSelected ? 'text-teal-700' : 'text-slate-400'
                        }`}
                      >
                        {orderLabel}
                      </span>
                      {facility.objectCode && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="font-mono font-medium text-slate-700">
                            {facility.objectCode}
                          </span>
                        </>
                      )}
                      {facility.district && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="text-slate-700 font-medium">
                            {facility.district}
                          </span>
                        </>
                      )}
                      <span aria-hidden="true">·</span>
                      <span className="text-slate-600">
                        {CATEGORY_LABELS[facility.category]}
                      </span>
                      {facility.showOnMap === false && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="text-slate-500">Yalnız siyahıda</span>
                        </>
                      )}
                    </div>

                    <h3
                      className={`font-display font-bold text-slate-900 leading-snug break-words ${
                        isSelected ? 'text-base' : 'text-[15px]'
                      }`}
                    >
                      {facility.name}
                    </h3>
                  </div>

                  <div className="flex items-center gap-1 shrink-0 -mr-1">
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onEditFacility(facility);
                      }}
                      title="Düzəliş et"
                      aria-label={`${facility.name} düzəliş et`}
                      className="p-1.5 text-slate-500 hover:text-slate-900 hover:bg-slate-100 rounded-lg transition-colors cursor-pointer"
                    >
                      <Edit3 className="w-3.5 h-3.5" />
                    </button>

                    {confirmDeleteId === facility.id ? (
                      <div
                        className="flex items-center gap-1"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <button
                          type="button"
                          onClick={() => {
                            setConfirmDeleteId(null);
                            onDeleteFacility(facility);
                          }}
                          className="px-2 py-1 text-xs font-semibold text-white bg-red-600 rounded-md hover:bg-red-700 transition-colors whitespace-nowrap cursor-pointer"
                        >
                          Sil
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(null)}
                          className="px-2 py-1 text-xs font-medium text-slate-600 bg-slate-100 rounded-md hover:bg-slate-200 transition-colors whitespace-nowrap cursor-pointer"
                        >
                          Ləğv
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setConfirmDeleteId(facility.id);
                        }}
                        title="Obyekti sil"
                        aria-label={`${facility.name} sil`}
                        className="p-1.5 text-slate-500 hover:text-red-700 hover:bg-red-50 rounded-lg transition-colors cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}

                    <span
                      aria-hidden="true"
                      className="p-1 text-slate-400"
                    >
                      {isSelected ? (
                        <ChevronUp className="w-4 h-4 text-teal-700" />
                      ) : (
                        <ChevronDown className="w-4 h-4" />
                      )}
                    </span>
                  </div>
                </div>

                {/* Address Section */}
                <div
                  className={`mt-3 pt-2.5 border-t flex items-start justify-between gap-2.5 ${
                    isSelected ? 'border-teal-200/70' : 'border-slate-100'
                  }`}
                >
                  <p className="text-[13px] font-medium text-slate-800 leading-relaxed break-words min-w-0">
                    {facility.address}
                  </p>
                  <button
                    type="button"
                    onClick={(e) => void handleCopyAddress(e, facility)}
                    title="Ünvanı kopyala"
                    aria-label={`${facility.name} ünvanını kopyala`}
                    className={`inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium rounded-md border transition-colors shrink-0 cursor-pointer ${
                      copiedId === facility.id
                        ? 'bg-emerald-50 border-emerald-200 text-emerald-700'
                        : 'bg-white border-slate-200 text-slate-600 hover:text-slate-900 hover:bg-slate-100'
                    }`}
                  >
                    {copiedId === facility.id ? (
                      <>
                        <Check className="w-3 h-3" />
                        <span>Kopyalandı</span>
                      </>
                    ) : (
                      <>
                        <Copy className="w-3 h-3" />
                        <span>Kopyala</span>
                      </>
                    )}
                  </button>
                </div>

                {/* Collapsed Preview vs Expanded Detail Card */}
                {!isSelected ? (
                  (facility.contactPhone || facility.notes) && (
                    <div className="mt-2.5 pt-2 border-t border-slate-100 flex items-center justify-between gap-2 text-xs text-slate-500">
                      <p className="truncate">
                        {facility.notes || facility.contactName}
                      </p>
                      {facility.contactPhone && (
                        <span className="font-mono text-slate-700 shrink-0">
                          {facility.contactPhone.split('/')[0].trim()}
                        </span>
                      )}
                    </div>
                  )
                ) : (
                  <div className="mt-3.5 pt-3 border-t border-teal-200/70 space-y-3">
                    {/* Full Notes Section with clickable phone numbers */}
                    <div className="space-y-1">
                      <span className="block text-[11px] font-semibold text-teal-800">
                        Qeyd və blok / giriş məlumatı
                      </span>
                      <p className="text-[13px] text-slate-900 leading-relaxed whitespace-pre-line break-words">
                        {facility.notes ? (
                          splitTextWithPhones(facility.notes).map((seg, i) =>
                            seg.telHref ? (
                              <a
                                key={`${seg.telHref}-${i}`}
                                href={seg.telHref}
                                onClick={(e) => e.stopPropagation()}
                                title={`${seg.text} nömrəsinə zəng et`}
                                className="inline-flex items-center gap-0.5 font-mono font-semibold text-teal-700 underline underline-offset-2 hover:text-teal-900"
                              >
                                {seg.text}
                              </a>
                            ) : (
                              <React.Fragment key={i}>{seg.text}</React.Fragment>
                            ),
                          )
                        ) : (
                          'Əlavə qeyd daxil edilməyib.'
                        )}
                      </p>
                    </div>

                    {/* Contact & Reference Details */}
                    {(facility.contactName ||
                      facility.contactPhone ||
                      facility.objectCode) && (
                      <div className="pt-2.5 border-t border-teal-200/60 space-y-2 text-xs">
                        {facility.contactName && (
                          <div className="flex items-baseline justify-between gap-3">
                            <span className="text-slate-500 shrink-0">
                              Məsul şəxs / Sakin:
                            </span>
                            <span className="font-medium text-slate-900 text-right break-words">
                              {facility.contactName}
                            </span>
                          </div>
                        )}
                        {facility.contactPhone && (
                          <div className="flex items-start justify-between gap-3">
                            <span className="text-slate-500 shrink-0 pt-0.5">
                              Əlaqə telefonu:
                            </span>
                            <div className="flex flex-wrap items-center justify-end gap-1.5">
                              {parseContactPhones(facility.contactPhone).length >
                              0 ? (
                                parseContactPhones(facility.contactPhone).map(
                                  (phone, pIdx) => (
                                    <a
                                      key={`${phone.href}-${pIdx}`}
                                      href={phone.href}
                                      onClick={(e) => e.stopPropagation()}
                                      title={`${phone.display} nömrəsinə zəng et`}
                                      className="inline-flex items-center gap-1 px-2 py-0.5 font-mono font-semibold text-teal-800 bg-white border border-teal-200 rounded-md hover:bg-teal-50 hover:border-teal-300 transition-colors"
                                    >
                                      <Phone className="w-3 h-3 text-teal-700 shrink-0" />
                                      <span>{phone.display}</span>
                                    </a>
                                  ),
                                )
                              ) : (
                                <span className="inline-flex items-center gap-1.5 font-mono font-medium text-slate-900">
                                  <Phone className="w-3 h-3 text-teal-700 shrink-0" />
                                  {facility.contactPhone}
                                </span>
                              )}
                            </div>
                          </div>
                        )}
                        {facility.objectCode && (
                          <div className="flex items-baseline justify-between gap-3">
                            <span className="text-slate-500 shrink-0">
                              Dairə / Obyekt kodu:
                            </span>
                            <span className="font-mono font-semibold text-slate-900">
                              {facility.objectCode}
                            </span>
                          </div>
                        )}
                      </div>
                    )}

                    {/* Direct Navigation Links: Google Maps & Waze */}
                    <div className="pt-2.5 border-t border-teal-200/60 flex flex-wrap items-center gap-2">
                      <a
                        href={getGoogleMapsNavUrl(facility)}
                        target="_blank"
                        rel="noopener noreferrer"
                        onClick={(e) => e.stopPropagation()}
                        className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 hover:text-slate-900 transition-colors whitespace-nowrap"
                      >
                        <Navigation className="w-3.5 h-3.5 text-teal-700 shrink-0" />
                        <span>Google Maps</span>
                        <ExternalLink className="w-3 h-3 text-slate-400 shrink-0" />
                      </a>

                      <a
                        href={getWazeNavUrl(facility)}
                        target="_blank"
                        rel="noopener noreferrer"
                        onClick={(e) => e.stopPropagation()}
                        className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 hover:text-slate-900 transition-colors whitespace-nowrap"
                      >
                        <Navigation className="w-3.5 h-3.5 text-sky-600 shrink-0" />
                        <span>Waze</span>
                        <ExternalLink className="w-3 h-3 text-slate-400 shrink-0" />
                      </a>

                      {facility.showOnMap === false && (
                        <button
                          type="button"
                          disabled={bindingId === facility.id}
                          onClick={(e) => void handleBindLocation(e, facility)}
                          title="Hazırda olduğunuz GPS koordinatlarını bu obyektə bağla"
                          className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 disabled:opacity-60 rounded-lg transition-colors whitespace-nowrap cursor-pointer"
                        >
                          <LocateFixed className="w-3.5 h-3.5 text-teal-400 shrink-0" />
                          <span>
                            {bindingId === facility.id
                              ? 'Konum alınır...'
                              : 'Yerimi xəritəyə bağla'}
                          </span>
                        </button>
                      )}
                    </div>

                    {bindFeedback?.id === facility.id && (
                      <div
                        role={
                          bindFeedback.type === 'error' ? 'alert' : 'status'
                        }
                        className={`text-xs rounded-lg px-3 py-2 border ${
                          bindFeedback.type === 'error'
                            ? 'bg-red-50 border-red-200 text-red-700'
                            : 'bg-emerald-50 border-emerald-200 text-emerald-800'
                        }`}
                      >
                        {bindFeedback.message}
                      </div>
                    )}

                    {/* Expanded Card Quick Actions */}
                    <div className="pt-2.5 border-t border-teal-200/60 flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          aria-disabled={facility.showOnMap === false}
                          tabIndex={facility.showOnMap === false ? -1 : 0}
                          onClick={(e) => {
                            e.stopPropagation();
                            if (facility.showOnMap !== false) {
                              onShowOnMap(facility);
                            }
                          }}
                          title={
                            facility.showOnMap === false
                              ? 'Xəritəyə əlavə edilməyib'
                              : 'Xəritədə dəqiq yerini göstər'
                          }
                          className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg border transition-colors whitespace-nowrap shrink-0 ${
                            facility.showOnMap !== false
                              ? 'bg-teal-700 text-white border-teal-700 hover:bg-teal-800 cursor-pointer'
                              : 'bg-slate-100 text-slate-400 border-slate-200 cursor-default'
                          }`}
                        >
                          <MapPin className="w-3.5 h-3.5 shrink-0" />
                          <span>Xəritədə göstər</span>
                        </button>

                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onEditFacility(facility);
                          }}
                          className="px-3 py-1.5 text-xs font-semibold text-teal-800 bg-white border border-teal-200 rounded-lg hover:bg-teal-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                        >
                          Düzəliş et
                        </button>
                      </div>

                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onSelectFacility(null);
                        }}
                        className="px-3 py-1.5 text-xs font-medium text-slate-600 hover:text-slate-900 hover:bg-white/80 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                      >
                        Bağla
                      </button>
                    </div>
                  </div>
                )}
              </article>
            );
          })
        )}
      </div>

      {/* Operator Account Footer */}
      <div className="px-4 py-3 border-t border-slate-200 bg-white flex items-center justify-between gap-3 shrink-0">
        <span className="text-xs text-slate-600 truncate">{userEmail}</span>
        <button
          type="button"
          onClick={onSignOut}
          className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 hover:text-slate-900 whitespace-nowrap shrink-0 cursor-pointer"
        >
          <LogOut className="w-3.5 h-3.5" />
          <span>Çıxış</span>
        </button>
      </div>
    </aside>
  );
};
