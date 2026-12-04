import React, {useCallback, useEffect, useRef, useState} from 'react';
import {APIProvider} from '@vis.gl/react-google-maps';
import {onAuthStateChanged, type User} from 'firebase/auth';
import {List, Map as MapIcon, WifiOff} from 'lucide-react';
import {AuthGate} from './components/AuthGate';
import {ErrorBoundary} from './components/ErrorBoundary';
import {FacilityListSidebar} from './components/FacilityListSidebar';
import {
  FacilityMap,
  type PickedLocationResult,
} from './components/FacilityMap';
import {FacilityModal} from './components/FacilityModal';
import {TopBar} from './components/TopBar';
import {
  FIELD_NOTES_BATCH_KEY,
  PREPARED_FIELD_NOTES,
} from './data/fieldNotesBatch';
import {useOnlineStatus} from './hooks/useOnlineStatus';
import {
  auth,
  bindFacilityToLocation,
  createFacility,
  deleteFacility,
  importFacilitiesBatch,
  loadCachedFacilities,
  loadOfflineSession,
  type OfflineSession,
  saveOfflineSession,
  signOutUser,
  subscribeFacilities,
  updateFacility,
} from './lib/firebase';
import {type Facility, type FacilityInput} from './types';

const MAPS_API_KEY = import.meta.env.VITE_GOOGLE_MAPS_API_KEY || '';

function AppContent() {
  const isOnline = useOnlineStatus();
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [offlineSession, setOfflineSession] = useState<OfflineSession | null>(
    () => loadOfflineSession(),
  );

  const [facilities, setFacilities] = useState<Facility[]>(() => {
    const initialSession = loadOfflineSession();
    return initialSession ? loadCachedFacilities(initialSession.uid) : [];
  });
  const [isLoadingData, setIsLoadingData] = useState(() => {
    const initialSession = loadOfflineSession();
    return initialSession
      ? loadCachedFacilities(initialSession.uid).length === 0
      : true;
  });
  const [dataError, setDataError] = useState<string | null>(null);

  const [mobilePane, setMobilePane] = useState<'list' | 'map'>('list');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedFacilityId, setSelectedFacilityId] = useState<string | null>(
    null,
  );

  // Modal & map location picker state
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingFacility, setEditingFacility] = useState<Facility | null>(null);
  const [isPickingLocation, setIsPickingLocation] = useState(false);
  const [pickedLocation, setPickedLocation] =
    useState<PickedLocationResult | null>(null);

  // Case A Demo Key quota banner state
  const [quotaExceeded, setQuotaExceeded] = useState(false);
  const [mapFocusRequest, setMapFocusRequest] = useState<{
    id: string;
    seq: number;
  } | null>(null);
  const importedUidRef = useRef<string | null>(null);

  useEffect(() => {
    const onQuotaExceeded = () => setQuotaExceeded(true);
    window.addEventListener('gmp-quota-exceeded', onQuotaExceeded);
    return () =>
      window.removeEventListener('gmp-quota-exceeded', onQuotaExceeded);
  }, []);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (currentUser) => {
      setUser(currentUser);
      setAuthReady(true);
      if (currentUser) {
        const session = {
          uid: currentUser.uid,
          email: currentUser.email ?? 'Operator',
        };
        saveOfflineSession(session);
        setOfflineSession(session);
      } else {
        importedUidRef.current = null;
        if (navigator.onLine) {
          setFacilities([]);
          setIsLoadingData(false);
        }
      }
    });
    return unsub;
  }, []);

  const activeSession: OfflineSession | null = user
    ? {uid: user.uid, email: user.email ?? 'Operator'}
    : !isOnline
      ? offlineSession
      : null;
  const activeUid = activeSession?.uid ?? null;

  useEffect(() => {
    if (!activeUid) return;

    const cached = loadCachedFacilities(activeUid);
    if (cached.length > 0) {
      setFacilities(cached);
      setIsLoadingData(false);
    } else {
      setIsLoadingData(Boolean(user));
    }
    setDataError(null);

    if (!user) {
      // Offline fallback viewer mode using cached local data
      setIsLoadingData(false);
      return;
    }

    const unsubFacilities = subscribeFacilities(
      user.uid,
      (items) => {
        setFacilities(items);
        setIsLoadingData(false);

        const storageKey = `${FIELD_NOTES_BATCH_KEY}_${user.uid}`;
        if (
          isOnline &&
          importedUidRef.current !== user.uid &&
          window.localStorage.getItem(storageKey) !== '1'
        ) {
          importedUidRef.current = user.uid;

          const normalizeKeyPart = (value: string) =>
            value
              .trim()
              .toLowerCase()
              .replace(/\bmən\b\.?/g, 'mənzil')
              .replace(/[.,;:()|/\-]/g, ' ')
              .replace(/\s+/g, ' ')
              .trim();

          const existingKeys = new Set(
            items.map(
              (item) =>
                `${normalizeKeyPart(item.name)}||${normalizeKeyPart(item.address)}`,
            ),
          );
          const missing = PREPARED_FIELD_NOTES.filter(
            (note) =>
              !existingKeys.has(
                `${normalizeKeyPart(note.name)}||${normalizeKeyPart(note.address)}`,
              ) &&
              !(
                note.name.startsWith('Bayramov Rizvan') &&
                existingKeys.has(
                  `bayramov rizvan güloğlan oğlu||${normalizeKeyPart(note.address)}`,
                )
              ),
          );

          if (missing.length > 0) {
            void importFacilitiesBatch(user.uid, missing)
              .then(() => {
                window.localStorage.setItem(storageKey, '1');
              })
              .catch((err) => {
                importedUidRef.current = null;
                setDataError(
                  err instanceof Error ? err.message : String(err),
                );
              });
          } else {
            window.localStorage.setItem(storageKey, '1');
          }
        }
      },
      (err) => {
        setDataError(err.message);
        setIsLoadingData(false);
      },
    );

    return () => {
      unsubFacilities();
    };
  }, [activeUid, user, isOnline]);

  const handleOpenAddModal = useCallback(() => {
    setEditingFacility(null);
    setPickedLocation(null);
    setIsPickingLocation(false);
    setIsModalOpen(true);
  }, []);

  const handleOpenEditModal = useCallback((facility: Facility) => {
    setEditingFacility(facility);
    setPickedLocation(null);
    setIsPickingLocation(false);
    setIsModalOpen(true);
  }, []);

  const handleRequestPickOnMap = useCallback(() => {
    setIsModalOpen(false);
    setMobilePane('map');
    setIsPickingLocation(true);
  }, []);

  const handleLocationPicked = useCallback((result: PickedLocationResult) => {
    setIsPickingLocation(false);
    setPickedLocation(result);
    setIsModalOpen(true);
  }, []);

  const handleCancelPickLocation = useCallback(() => {
    setIsPickingLocation(false);
    setIsModalOpen(true);
  }, []);

  const handleSaveFacility = useCallback(
    async (input: FacilityInput, existingId?: string) => {
      if (!user) {
        throw new Error(
          'Offline keş rejimində dəyişiklik etmək üçün əvvəlcə internetlə aktiv sessiya bərpa olunmalıdır.',
        );
      }
      if (existingId) {
        await updateFacility(existingId, input);
        setSelectedFacilityId(existingId);
      } else {
        const newId = await createFacility(user.uid, input);
        setSelectedFacilityId(newId);
      }
    },
    [user],
  );

  const handleDeleteFacility = useCallback(
    async (facility: Facility) => {
      if (!user) return;
      await deleteFacility(facility.id);
      if (selectedFacilityId === facility.id) {
        setSelectedFacilityId(null);
      }
    },
    [user, selectedFacilityId],
  );

  const handleSelectFacility = useCallback((facility: Facility | null) => {
    setSelectedFacilityId(facility?.id ?? null);
  }, []);

  const handleShowOnMap = useCallback((facility: Facility) => {
    if (facility.showOnMap === false) return;
    setSelectedFacilityId(facility.id);
    setMapFocusRequest((prev) => ({
      id: facility.id,
      seq: (prev?.seq ?? 0) + 1,
    }));
    setMobilePane('map');
  }, []);

  const handleBindCurrentLocation = useCallback(
    async (facility: Facility) => {
      if (!user) {
        throw new Error(
          'Offline keş rejimində xəritəyə bağlamaq üçün əvvəlcə aktiv sessiya tələb olunur.',
        );
      }
      if (!navigator.geolocation) {
        throw new Error('Bu cihazda məkan xidməti (GPS) dəstəklənmir.');
      }

      const coords = await new Promise<{lat: number; lng: number}>(
        (resolve, reject) => {
          navigator.geolocation.getCurrentPosition(
            (pos) => {
              resolve({
                lat: pos.coords.latitude,
                lng: pos.coords.longitude,
              });
            },
            (geoErr) => {
              if (geoErr.code === geoErr.PERMISSION_DENIED) {
                reject(
                  new Error(
                    'Məkan icazəsi verilmədi. Brauzer ayarlarından GPS icazəsi verin.',
                  ),
                );
              } else {
                reject(
                  new Error(
                    'Cari GPS konumu alınmadı. Açıq havada və ya məkan xidməti aktiv ikən yenidən yoxlayın.',
                  ),
                );
              }
            },
            {enableHighAccuracy: true, timeout: 12000, maximumAge: 0},
          );
        },
      );

      await bindFacilityToLocation(facility.id, coords.lat, coords.lng);
      setSelectedFacilityId(facility.id);
      setMapFocusRequest((prev) => ({
        id: facility.id,
        seq: (prev?.seq ?? 0) + 1,
      }));
    },
    [user],
  );

  const handleResetView = useCallback(() => {
    setSelectedFacilityId(null);
    setSearchQuery('');
  }, []);

  const handleSignOut = useCallback(async () => {
    saveOfflineSession(null);
    setOfflineSession(null);
    setFacilities([]);
    setSelectedFacilityId(null);
    if (user) {
      await signOutUser();
    }
  }, [user]);

  if (!authReady && (isOnline || !offlineSession)) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center">
        <span className="text-sm font-medium text-slate-600">
          Sistem yüklənir...
        </span>
      </div>
    );
  }

  if (!activeSession) {
    return <AuthGate />;
  }

  return (
    <APIProvider
      apiKey={MAPS_API_KEY}
      language="az"
      region="AZ"
      libraries={['marker', 'places']}
    >
      <div className="h-screen flex flex-col bg-slate-50 overflow-hidden">
        {quotaExceeded && isOnline && (
          <div className="bg-amber-50 border-b border-amber-200 text-amber-900 px-4 py-2.5 text-xs md:text-sm text-center sticky top-0 z-50 shadow-sm shrink-0">
            <span>
              Google Maps Platform quota reached. If you are the app owner,
              visit{' '}
              <a
                href="https://developers.google.com/maps/ai/ai-studio?utm_campaign=gmp_mcp_codeassist_v1_aistudio#quota_exceeded_errors"
                target="_blank"
                rel="noopener noreferrer"
                className="underline font-semibold text-amber-950 hover:text-amber-800"
              >
                maps developer site
              </a>{' '}
              for instructions to update your account.
            </span>
          </div>
        )}

        <TopBar
          onResetView={handleResetView}
          onAddFacility={handleOpenAddModal}
          totalCount={facilities.length}
        />

        {!isOnline && (
          <div
            role="status"
            className="bg-amber-50 border-b border-amber-200 text-amber-950 px-4 sm:px-6 py-2 text-xs flex items-center justify-center gap-2 shrink-0"
          >
            <WifiOff className="w-3.5 h-3.5 text-amber-700 shrink-0" />
            <span>
              Offline rejim aktivdir — Bütün obyektlər, ünvanlar və qeydlər
              internetsiz işləyir. Dəyişikliklər internet bərpa olduqda
              sinxronizasiya olunacaq.
            </span>
          </div>
        )}

        {dataError && (isOnline || facilities.length === 0) && (
          <div
            role="alert"
            className="bg-red-50 border-b border-red-200 px-6 py-2 text-xs text-red-800 shrink-0"
          >
            Məlumatların oxunması zamanı xəta baş verdi. Zəhmət olmasa səhifəni
            yeniləyin.
          </div>
        )}

        <div className="flex-1 flex flex-col lg:flex-row min-h-0 relative">
          {/* Mobile view switcher */}
          <div className="lg:hidden bg-white border-b border-slate-200 px-4 py-2 flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setMobilePane('list')}
              className={`flex-1 inline-flex items-center justify-center gap-2 py-2 text-xs font-semibold rounded-lg transition-colors cursor-pointer ${
                mobilePane === 'list'
                  ? 'bg-slate-900 text-white'
                  : 'bg-slate-100 text-slate-700'
              }`}
            >
              <List className="w-4 h-4" />
              <span>Obyektlər və Ünvanlar</span>
            </button>
            <button
              type="button"
              onClick={() => setMobilePane('map')}
              className={`flex-1 inline-flex items-center justify-center gap-2 py-2 text-xs font-semibold rounded-lg transition-colors cursor-pointer ${
                mobilePane === 'map'
                  ? 'bg-slate-900 text-white'
                  : 'bg-slate-100 text-slate-700'
              }`}
            >
              <MapIcon className="w-4 h-4" />
              <span>Xəritə</span>
            </button>
          </div>

          {/* Sidebar */}
          <div
            className={`${
              mobilePane === 'list' ? 'flex' : 'hidden'
            } lg:flex h-full min-h-0`}
          >
            <FacilityListSidebar
              facilities={facilities}
              selectedFacilityId={selectedFacilityId}
              searchQuery={searchQuery}
              onSearchChange={setSearchQuery}
              onSelectFacility={handleSelectFacility}
              onShowOnMap={handleShowOnMap}
              onBindCurrentLocation={handleBindCurrentLocation}
              onEditFacility={handleOpenEditModal}
              onDeleteFacility={(f) => void handleDeleteFacility(f)}
              onAddFacility={handleOpenAddModal}
              userEmail={activeSession.email}
              onSignOut={() => void handleSignOut()}
              isLoading={isLoadingData}
            />
          </div>

          {/* Map Canvas */}
          <main
            className={`${
              mobilePane === 'map' ? 'flex' : 'hidden'
            } lg:flex flex-1 h-full min-h-0`}
          >
            <FacilityMap
              facilities={facilities}
              selectedFacilityId={selectedFacilityId}
              focusRequest={mapFocusRequest}
              onSelectFacility={handleSelectFacility}
              onEditFacility={handleOpenEditModal}
              isPickingLocation={isPickingLocation}
              onCancelPickLocation={handleCancelPickLocation}
              onLocationPicked={handleLocationPicked}
            />
          </main>
        </div>

        <FacilityModal
          isOpen={isModalOpen}
          editingFacility={editingFacility}
          pickedLocation={pickedLocation}
          onRequestPickOnMap={handleRequestPickOnMap}
          onClose={() => setIsModalOpen(false)}
          onSave={handleSaveFacility}
        />
      </div>
    </APIProvider>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <AppContent />
    </ErrorBoundary>
  );
}
