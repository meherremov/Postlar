import React, {useCallback, useEffect, useRef, useState} from 'react';
import {APIProvider} from '@vis.gl/react-google-maps';
import {onAuthStateChanged, type User} from 'firebase/auth';
import {List, Map as MapIcon} from 'lucide-react';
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
import {
  auth,
  createFacility,
  deleteFacility,
  importFacilitiesBatch,
  signOutUser,
  subscribeFacilities,
  updateFacility,
} from './lib/firebase';
import {type Facility, type FacilityInput} from './types';

const MAPS_API_KEY = import.meta.env.VITE_GOOGLE_MAPS_API_KEY || '';

function AppContent() {
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);

  const [facilities, setFacilities] = useState<Facility[]>([]);
  const [isLoadingData, setIsLoadingData] = useState(true);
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
      if (!currentUser) {
        setFacilities([]);
        setIsLoadingData(false);
        importedUidRef.current = null;
      }
    });
    return unsub;
  }, []);

  useEffect(() => {
    if (!authReady || !user) return;

    setIsLoadingData(true);
    setDataError(null);

    const unsubFacilities = subscribeFacilities(
      user.uid,
      (items) => {
        setFacilities(items);
        setIsLoadingData(false);

        const storageKey = `${FIELD_NOTES_BATCH_KEY}_${user.uid}`;
        if (
          importedUidRef.current !== user.uid &&
          window.localStorage.getItem(storageKey) !== '1'
        ) {
          importedUidRef.current = user.uid;

          const existingKeys = new Set(
            items.map(
              (item) =>
                `${item.name.trim().toLowerCase()}||${item.address.trim().toLowerCase()}`,
            ),
          );
          const missing = PREPARED_FIELD_NOTES.filter(
            (note) =>
              !existingKeys.has(
                `${note.name.trim().toLowerCase()}||${note.address.trim().toLowerCase()}`,
              ) &&
              !(
                note.name.startsWith('Bayramov Rizvan') &&
                existingKeys.has(
                  `bayramov rizvan güloğlan oğlu||${note.address.trim().toLowerCase()}`,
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
  }, [authReady, user]);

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
      if (!user) return;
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
      await deleteFacility(facility.id);
      if (selectedFacilityId === facility.id) {
        setSelectedFacilityId(null);
      }
    },
    [selectedFacilityId],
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

  const handleResetView = useCallback(() => {
    setSelectedFacilityId(null);
    setSearchQuery('');
  }, []);

  if (!authReady) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center">
        <span className="text-sm font-medium text-slate-600">
          Sistem yüklənir...
        </span>
      </div>
    );
  }

  if (!user) {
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
        {quotaExceeded && (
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

        {dataError && (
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
              onEditFacility={handleOpenEditModal}
              onDeleteFacility={(f) => void handleDeleteFacility(f)}
              onAddFacility={handleOpenAddModal}
              userEmail={user.email ?? 'Operator'}
              onSignOut={() => void signOutUser()}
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
