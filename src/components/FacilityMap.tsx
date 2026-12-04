import React, {useCallback, useEffect, useMemo, useRef, useState} from 'react';
import {
  AdvancedMarker,
  type AdvancedMarkerProps,
  APILoadingStatus,
  InfoWindow,
  Map as GoogleMapView,
  useAdvancedMarkerRef,
  useApiIsLoaded,
  useApiLoadingStatus,
  useMap,
  useMapsLibrary,
} from '@vis.gl/react-google-maps';
import type {FeatureCollection, Point} from 'geojson';
import {
  Check,
  Copy,
  Crosshair,
  ExternalLink,
  LocateFixed,
  MapPin,
  Maximize2,
  Phone,
  WifiOff,
  X,
} from 'lucide-react';
import type {ClusterProperties} from 'supercluster';
import {notifyQuotaExceededIfNeeded} from '../hooks/useAutocompleteSuggestions';
import {useOnlineStatus} from '../hooks/useOnlineStatus';
import {useSupercluster} from '../hooks/useSupercluster';
import {
  getGoogleMapsNavUrl,
  getWazeNavUrl,
  parseContactPhones,
  splitTextWithPhones,
} from '../lib/facilityActions';
import {
  BAKU_DEFAULT_CENTER,
  CATEGORY_LABELS,
  type Facility,
} from '../types';

type AdvancedMarkerInstance = google.maps.marker.AdvancedMarkerElement;

interface AdvancedMarkerWithRefProps extends AdvancedMarkerProps {
  onMarkerClick: (marker: AdvancedMarkerInstance) => void;
  onInstanceReady?: (marker: AdvancedMarkerInstance | null) => void;
}

const AdvancedMarkerWithRef: React.FC<AdvancedMarkerWithRefProps> = ({
  children,
  onMarkerClick,
  onInstanceReady,
  ...advancedMarkerProps
}) => {
  const [markerRef, marker] = useAdvancedMarkerRef();
  const onInstanceReadyRef = useRef(onInstanceReady);
  onInstanceReadyRef.current = onInstanceReady;

  useEffect(() => {
    onInstanceReadyRef.current?.(marker);
    return () => {
      onInstanceReadyRef.current?.(null);
    };
  }, [marker]);

  return (
    <AdvancedMarker
      ref={markerRef}
      onClick={() => {
        if (marker) {
          onMarkerClick(marker);
        }
      }}
      {...advancedMarkerProps}
    >
      {children}
    </AdvancedMarker>
  );
};

export interface PickedLocationResult {
  lat: number;
  lng: number;
  suggestedAddress: string;
  suggestedName: string;
  placeId: string;
}

interface FacilityFeatureProps {
  facility: Facility;
}

interface FacilityMapProps {
  facilities: Facility[];
  selectedFacilityId: string | null;
  focusRequest?: {id: string; seq: number} | null;
  onSelectFacility: (facility: Facility | null) => void;
  onEditFacility: (facility: Facility) => void;
  isPickingLocation: boolean;
  onCancelPickLocation: () => void;
  onLocationPicked: (result: PickedLocationResult) => void;
}

const SUPERCLUSTER_OPTIONS = {
  radius: 64,
  maxZoom: 17,
  minPoints: 2,
};

export const FacilityMap: React.FC<FacilityMapProps> = ({
  facilities,
  selectedFacilityId,
  focusRequest,
  onSelectFacility,
  onEditFacility,
  isPickingLocation,
  onCancelPickLocation,
  onLocationPicked,
}) => {
  const map = useMap();
  const placesLib = useMapsLibrary('places');
  const isLoaded = useApiIsLoaded();
  const loadingStatus = useApiLoadingStatus();
  const isOnline = useOnlineStatus();

  const [hoveredId, setHoveredId] = useState<string | null>(null);
  const [activeMarker, setActiveMarker] =
    useState<AdvancedMarkerInstance | null>(null);
  const [markerRefs, setMarkerRefs] = useState<
    Record<string, AdvancedMarkerInstance>
  >({});
  const [clusterInfo, setClusterInfo] = useState<{
    anchor: AdvancedMarkerInstance;
    facilities: Facility[];
  } | null>(null);

  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [isResolvingPick, setIsResolvingPick] = useState(false);
  const [myPosition, setMyPosition] = useState<{
    lat: number;
    lng: number;
  } | null>(null);
  const [isCenteringMe, setIsCenteringMe] = useState(false);

  const mapFacilities = useMemo(
    () => facilities.filter((f) => f.showOnMap !== false),
    [facilities],
  );

  const selectedFacility =
    mapFacilities.find((f) => f.id === selectedFacilityId) ?? null;

  const geojson: FeatureCollection<Point, FacilityFeatureProps> = useMemo(
    () => ({
      type: 'FeatureCollection',
      features: mapFacilities.map((facility) => ({
        type: 'Feature',
        id: facility.id,
        geometry: {
          type: 'Point',
          coordinates: [facility.lng, facility.lat],
        },
        properties: {facility},
      })),
    }),
    [mapFacilities],
  );

  const {clusters, zoom, getLeaves, getClusterExpansionZoom} = useSupercluster(
    geojson,
    SUPERCLUSTER_OPTIONS,
  );

  const registerMarkerRef = useCallback(
    (facilityId: string, marker: AdvancedMarkerInstance | null) => {
      setMarkerRefs((prev) => {
        if (marker && prev[facilityId] === marker) return prev;
        if (!marker && !(facilityId in prev)) return prev;
        if (marker) {
          return {...prev, [facilityId]: marker};
        }
        const next = {...prev};
        delete next[facilityId];
        return next;
      });
    },
    [],
  );

  // Pan & zoom to selected facility when chosen or explicitly focused
  useEffect(() => {
    if (!map || !selectedFacility) return;
    setClusterInfo(null);
    map.panTo({lat: selectedFacility.lat, lng: selectedFacility.lng});
    const currentZoom = map.getZoom() ?? 12;
    if (currentZoom < 18) {
      map.setZoom(18);
    }
  }, [map, selectedFacility, focusRequest]);

  // Anchor InfoWindow whenever selectedFacility's marker becomes visible (unclustered)
  useEffect(() => {
    if (!selectedFacility) {
      setActiveMarker((prev) => (prev === null ? prev : null));
      return;
    }
    const knownMarker = markerRefs[selectedFacility.id] ?? null;
    if (knownMarker) {
      setActiveMarker((prev) => (prev === knownMarker ? prev : knownMarker));
    }
  }, [selectedFacility, markerRefs, focusRequest]);

  const handleFitAll = useCallback(() => {
    if (!map || mapFacilities.length === 0) return;
    setClusterInfo(null);
    if (mapFacilities.length === 1) {
      map.panTo({lat: mapFacilities[0].lat, lng: mapFacilities[0].lng});
      map.setZoom(15);
      return;
    }
    const bounds = new google.maps.LatLngBounds();
    mapFacilities.forEach((f) => bounds.extend({lat: f.lat, lng: f.lng}));
    map.fitBounds(bounds, 64);
  }, [map, mapFacilities]);

  const handleCenterOnMe = useCallback(() => {
    if (!map || !navigator.geolocation) return;
    setIsCenteringMe(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const coords = {
          lat: pos.coords.latitude,
          lng: pos.coords.longitude,
        };
        setMyPosition(coords);
        map.panTo(coords);
        map.setZoom(16);
        setIsCenteringMe(false);
      },
      () => {
        setIsCenteringMe(false);
      },
      {enableHighAccuracy: true, timeout: 10000, maximumAge: 0},
    );
  }, [map]);

  const handleClusterClick = useCallback(
    (
      marker: AdvancedMarkerInstance,
      clusterId: number,
      position: {lat: number; lng: number},
    ) => {
      if (!map) return;
      onSelectFacility(null);
      setActiveMarker(null);

      const expansionZoom = Math.min(
        getClusterExpansionZoom(clusterId),
        18,
      );

      if (zoom < 17 && expansionZoom > Math.floor(zoom)) {
        setClusterInfo(null);
        map.panTo(position);
        map.setZoom(expansionZoom);
      } else {
        const leaves = getLeaves(clusterId).map((l) => l.properties.facility);
        setClusterInfo({anchor: marker, facilities: leaves});
      }
    },
    [map, zoom, getClusterExpansionZoom, getLeaves, onSelectFacility],
  );

  const handleMapClick = useCallback(
    async (event: {detail?: {latLng?: {lat: number; lng: number} | null}}) => {
      if (!isPickingLocation) {
        setClusterInfo(null);
        return;
      }
      if (!event.detail?.latLng) return;

      const {lat, lng} = event.detail.latLng;
      setIsResolvingPick(true);
      let suggestedAddress = `${lat.toFixed(5)}, ${lng.toFixed(5)}`;
      let suggestedName = '';
      let placeId = '';

      try {
        if (placesLib?.Place?.searchNearby) {
          const {places} = await placesLib.Place.searchNearby({
            locationRestriction: {
              center: {lat, lng},
              radius: 75,
            },
            fields: ['displayName', 'formattedAddress', 'id'],
            maxResultCount: 1,
          });
          const nearest = places?.[0];
          if (nearest) {
            if (nearest.formattedAddress) {
              suggestedAddress = nearest.formattedAddress;
            }
            if (nearest.displayName) {
              suggestedName = nearest.displayName;
            }
            if (nearest.id) {
              placeId = nearest.id;
            }
          }
        }
      } catch (err) {
        notifyQuotaExceededIfNeeded(err);
      } finally {
        setIsResolvingPick(false);
        onLocationPicked({
          lat,
          lng,
          suggestedAddress,
          suggestedName,
          placeId,
        });
      }
    },
    [isPickingLocation, placesLib, onLocationPicked],
  );

  const handleCopyAddress = async (facility: Facility) => {
    try {
      await navigator.clipboard.writeText(facility.address);
      setCopiedId(facility.id);
      window.setTimeout(() => {
        setCopiedId((prev) => (prev === facility.id ? null : prev));
      }, 1800);
    } catch {
      // Ignore clipboard failure
    }
  };

  if (
    (!isOnline && !isLoaded) ||
    loadingStatus === APILoadingStatus.FAILED ||
    loadingStatus === APILoadingStatus.AUTH_FAILURE
  ) {
    return (
      <div className="w-full h-full bg-slate-100 flex items-center justify-center p-6">
        <div className="max-w-md bg-white border border-slate-200 rounded-xl p-6 text-center space-y-3 shadow-xs">
          <div className="w-11 h-11 rounded-full bg-slate-100 text-slate-600 flex items-center justify-center mx-auto">
            <WifiOff className="w-5 h-5" />
          </div>
          <h3 className="font-display text-base font-semibold text-slate-900">
            {!isOnline
              ? 'Xəritə offline rejimdə əlçatan deyil'
              : 'Xəritə yüklənmədi'}
          </h3>
          <p className="text-sm text-slate-600 leading-relaxed">
            {!isOnline
              ? 'İnternet bağlantısı bərpa olduqda xəritə avtomatik açılacaq. Sol paneldən bütün obyektlərə, ünvanlara və qeydlərə internetsiz baxa bilərsiniz.'
              : 'Google Xəritələr xidmətinə qoşulmaq mümkün olmadı. Sol paneldən obyektlərin ünvanlarına baxmağa davam edə bilərsiniz.'}
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="relative w-full h-full min-h-[420px] bg-slate-100">
      {!isLoaded && (
        <div className="absolute inset-0 z-10 bg-slate-100 flex items-center justify-center">
          <span className="text-sm font-medium text-slate-600">
            Xəritə yüklənir...
          </span>
        </div>
      )}

      {isPickingLocation && (
        <div className="absolute top-4 left-1/2 -translate-x-1/2 z-20 bg-slate-900 text-white px-4 py-2.5 rounded-lg shadow-lg flex items-center gap-3 max-w-[92vw]">
          <Crosshair className="w-4 h-4 text-teal-400 shrink-0" />
          <span className="text-xs sm:text-sm font-medium">
            {isResolvingPick
              ? 'Nöqtənin ünvanı müəyyən edilir...'
              : 'Xəritədə obyektin yerləşdiyi nöqtəyə klikləyin'}
          </span>
          <button
            type="button"
            onClick={onCancelPickLocation}
            className="p-1 text-slate-300 hover:text-white rounded transition-colors cursor-pointer"
            aria-label="Seçimi ləğv et"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {!isPickingLocation && (
        <div className="absolute top-4 right-4 z-20 flex items-center gap-2">
          <button
            type="button"
            onClick={handleCenterOnMe}
            disabled={isCenteringMe}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-slate-800 bg-white border border-slate-200 rounded-lg shadow-sm hover:bg-slate-50 disabled:opacity-60 transition-colors cursor-pointer"
          >
            <LocateFixed className="w-3.5 h-3.5 text-teal-700" />
            <span>{isCenteringMe ? 'Tapılır...' : 'Mənim yerim'}</span>
          </button>

          {mapFacilities.length > 0 && (
            <button
              type="button"
              onClick={handleFitAll}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-slate-800 bg-white border border-slate-200 rounded-lg shadow-sm hover:bg-slate-50 transition-colors cursor-pointer"
            >
              <Maximize2 className="w-3.5 h-3.5 text-slate-600" />
              <span>Bütün obyektləri göstər</span>
            </button>
          )}
        </div>
      )}

      <GoogleMapView
        mapId="DEMO_MAP_ID"
        defaultCenter={BAKU_DEFAULT_CENTER}
        defaultZoom={12}
        gestureHandling="greedy"
        streetViewControl={false}
        mapTypeControl={false}
        fullscreenControl={false}
        internalUsageAttributionIds={['gmp_mcp_codeassist_v1_aistudio']}
        onClick={(ev) => void handleMapClick(ev)}
        className="w-full h-full"
      >
        {myPosition && (
          <AdvancedMarker position={myPosition} title="Mənim cari yerim">
            <div className="w-4 h-4 rounded-full bg-teal-600 border-2 border-white shadow-md" />
          </AdvancedMarker>
        )}

        {clusters.map((feature, index) => {
          const [lng, lat] = feature.geometry.coordinates;
          const props = feature.properties as
            | ClusterProperties
            | FacilityFeatureProps;

          if ('cluster' in props && props.cluster) {
            const count = props.point_count;
            const sizePx =
              count >= 50 ? 48 : count >= 15 ? 42 : count >= 5 ? 38 : 34;

            return (
              <AdvancedMarkerWithRef
                key={`cluster-${props.cluster_id}`}
                position={{lat, lng}}
                zIndex={800 + count}
                title={`${count} obyekt qrupu — yaxınlaşdırmaq üçün klikləyin`}
                onMarkerClick={(marker) =>
                  handleClusterClick(marker, props.cluster_id, {lat, lng})
                }
              >
                <div
                  style={{width: sizePx, height: sizePx}}
                  className="rounded-full bg-teal-700 hover:bg-teal-800 text-white border-2 border-white shadow-lg flex items-center justify-center font-mono text-xs font-semibold tabular-nums cursor-pointer transition-transform hover:scale-110 select-none"
                >
                  {props.point_count_abbreviated}
                </div>
              </AdvancedMarkerWithRef>
            );
          }

          const facility = (props as FacilityFeatureProps).facility;
          const isSelected = facility.id === selectedFacilityId;
          const isHovered = facility.id === hoveredId;

          let zIndex = index;
          if (isHovered) zIndex = 900;
          if (isSelected) zIndex = 1000;

          return (
            <AdvancedMarkerWithRef
              key={facility.id}
              position={{lat: facility.lat, lng: facility.lng}}
              zIndex={zIndex}
              title={`${facility.name} — ${facility.address}`}
              onInstanceReady={(marker) =>
                registerMarkerRef(facility.id, marker)
              }
              onMarkerClick={(marker) => {
                setClusterInfo(null);
                setActiveMarker(marker);
                onSelectFacility(facility);
              }}
            >
              <div
                onMouseEnter={() => setHoveredId(facility.id)}
                onMouseLeave={() => setHoveredId(null)}
                className="relative flex flex-col items-center cursor-pointer select-none"
              >
                <div
                  className={`relative flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border shadow-md transition-transform ${
                    isSelected ? 'scale-110' : 'hover:scale-105'
                  } ${
                    isSelected
                      ? 'bg-teal-700 text-white border-teal-900'
                      : 'bg-slate-900 text-white border-slate-700'
                  }`}
                >
                  <MapPin className="w-3.5 h-3.5 shrink-0 text-teal-300" />
                  <span className="text-xs font-semibold max-w-[140px] truncate">
                    {facility.objectCode || facility.name}
                  </span>
                </div>
                <div
                  className={`w-2.5 h-2.5 rotate-45 -mt-1.5 border-r border-b ${
                    isSelected
                      ? 'bg-teal-700 border-teal-900'
                      : 'bg-slate-900 border-slate-700'
                  }`}
                />
              </div>
            </AdvancedMarkerWithRef>
          );
        })}

        {clusterInfo && (
          <InfoWindow
            anchor={clusterInfo.anchor}
            pixelOffset={[0, -8]}
            onCloseClick={() => setClusterInfo(null)}
          >
            <div className="min-w-[260px] max-w-[320px] p-1 text-slate-900 space-y-2">
              <div className="flex items-center justify-between border-b border-slate-200 pb-1.5">
                <h4 className="font-display text-xs font-bold text-slate-900">
                  Bu nöqtədəki obyektlər ({clusterInfo.facilities.length})
                </h4>
              </div>
              <div className="max-h-56 overflow-y-auto divide-y divide-slate-100">
                {clusterInfo.facilities.map((fac) => (
                  <button
                    key={fac.id}
                    type="button"
                    onClick={() => {
                      setClusterInfo(null);
                      onSelectFacility(fac);
                    }}
                    className="w-full text-left py-2 px-1.5 hover:bg-teal-50 rounded transition-colors cursor-pointer space-y-0.5"
                  >
                    <p className="text-xs font-semibold text-slate-900">
                      {fac.name}
                    </p>
                    <p className="text-xs text-slate-600 leading-snug">
                      {fac.address}
                    </p>
                  </button>
                ))}
              </div>
            </div>
          </InfoWindow>
        )}

        {selectedFacility && activeMarker && !clusterInfo && (
          <InfoWindow
            anchor={activeMarker}
            pixelOffset={[0, -10]}
            onCloseClick={() => {
              setActiveMarker(null);
              onSelectFacility(null);
            }}
          >
            <div className="min-w-[260px] max-w-[320px] p-1 text-slate-900 space-y-2.5">
              <div>
                <h4 className="font-display text-sm font-bold text-slate-900 leading-snug">
                  {selectedFacility.name}
                </h4>
                <p className="text-xs text-slate-500 mt-0.5">
                  {[
                    selectedFacility.objectCode,
                    selectedFacility.district,
                    CATEGORY_LABELS[selectedFacility.category],
                  ]
                    .filter(Boolean)
                    .join(' · ')}
                </p>
              </div>

              <div className="bg-slate-50 border border-slate-200 rounded-lg p-2.5 flex items-start justify-between gap-2">
                <p className="text-xs font-semibold text-slate-900 leading-relaxed">
                  {selectedFacility.address}
                </p>
                <button
                  type="button"
                  onClick={() => void handleCopyAddress(selectedFacility)}
                  title="Ünvanı kopyala"
                  className="p-1 text-slate-500 hover:text-slate-900 rounded hover:bg-slate-200/70 shrink-0 cursor-pointer"
                >
                  {copiedId === selectedFacility.id ? (
                    <Check className="w-3.5 h-3.5 text-emerald-700" />
                  ) : (
                    <Copy className="w-3.5 h-3.5" />
                  )}
                </button>
              </div>

              {(selectedFacility.contactName ||
                selectedFacility.contactPhone ||
                selectedFacility.notes) && (
                <div className="text-xs text-slate-600 space-y-1.5">
                  {selectedFacility.contactName && (
                    <p className="font-medium text-slate-800">
                      {selectedFacility.contactName}
                    </p>
                  )}
                  {selectedFacility.contactPhone && (
                    <div className="flex flex-wrap items-center gap-1.5">
                      {parseContactPhones(selectedFacility.contactPhone)
                        .length > 0 ? (
                        parseContactPhones(selectedFacility.contactPhone).map(
                          (phone, pIdx) => (
                            <a
                              key={`${phone.href}-${pIdx}`}
                              href={phone.href}
                              title={`${phone.display} nömrəsinə zəng et`}
                              className="inline-flex items-center gap-1 px-2 py-0.5 font-mono font-semibold text-teal-800 bg-teal-50 border border-teal-200 rounded hover:bg-teal-100 transition-colors"
                            >
                              <Phone className="w-3 h-3 text-teal-700 shrink-0" />
                              <span>{phone.display}</span>
                            </a>
                          ),
                        )
                      ) : (
                        <p className="flex items-center gap-1.5">
                          <Phone className="w-3 h-3 text-slate-400 shrink-0" />
                          <span>{selectedFacility.contactPhone}</span>
                        </p>
                      )}
                    </div>
                  )}
                  {selectedFacility.notes && (
                    <p className="text-slate-600 leading-relaxed">
                      {splitTextWithPhones(selectedFacility.notes).map(
                        (seg, i) =>
                          seg.telHref ? (
                            <a
                              key={`${seg.telHref}-${i}`}
                              href={seg.telHref}
                              className="font-mono font-semibold text-teal-700 underline underline-offset-2 hover:text-teal-900"
                            >
                              {seg.text}
                            </a>
                          ) : (
                            <React.Fragment key={i}>{seg.text}</React.Fragment>
                          ),
                      )}
                    </p>
                  )}
                </div>
              )}

              <div className="flex items-center justify-between gap-2 pt-1.5 border-t border-slate-200">
                <button
                  type="button"
                  onClick={() => onEditFacility(selectedFacility)}
                  className="px-2.5 py-1 text-xs font-medium text-slate-700 bg-slate-100 rounded-md hover:bg-slate-200 cursor-pointer"
                >
                  Düzəliş et
                </button>

                <div className="flex items-center gap-3">
                  <a
                    href={getWazeNavUrl(selectedFacility)}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 text-xs font-semibold text-sky-700 hover:text-sky-800"
                  >
                    <span>Waze</span>
                    <ExternalLink className="w-3 h-3" />
                  </a>

                  <a
                    href={getGoogleMapsNavUrl(selectedFacility)}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 text-xs font-semibold text-teal-700 hover:text-teal-800"
                  >
                    <span>Maps</span>
                    <ExternalLink className="w-3 h-3" />
                  </a>
                </div>
              </div>
            </div>
          </InfoWindow>
        )}
      </GoogleMapView>
    </div>
  );
};
