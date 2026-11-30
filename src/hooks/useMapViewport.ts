import {useEffect, useState} from 'react';
import {useMap} from '@vis.gl/react-google-maps';
import type {BBox} from 'geojson';

interface MapViewportOptions {
  padding?: number;
}

function degreesPerPixel(zoomLevel: number): number {
  return 360 / (Math.pow(2, zoomLevel) * 256);
}

export function useMapViewport({padding = 100}: MapViewportOptions = {}) {
  const map = useMap();
  const [bbox, setBbox] = useState<BBox>([-180, -85, 180, 85]);
  const [zoom, setZoom] = useState(12);

  useEffect(() => {
    if (!map) return;

    const updateViewport = () => {
      const bounds = map.getBounds();
      const currentZoom = map.getZoom();
      if (!bounds || currentZoom === undefined) return;

      const sw = bounds.getSouthWest();
      const ne = bounds.getNorthEast();
      const paddingDegrees = degreesPerPixel(currentZoom) * padding;

      const n = Math.min(85, ne.lat() + paddingDegrees);
      const s = Math.max(-85, sw.lat() - paddingDegrees);
      const w = Math.max(-180, sw.lng() - paddingDegrees);
      const e = Math.min(180, ne.lng() + paddingDegrees);

      setBbox([w, s, e, n]);
      setZoom(currentZoom);
    };

    updateViewport();
    const listener = map.addListener('idle', updateViewport);

    return () => listener.remove();
  }, [map, padding]);

  return {bbox, zoom};
}
