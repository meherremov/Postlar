import {useCallback, useEffect, useMemo, useReducer} from 'react';
import type {FeatureCollection, GeoJsonProperties, Point} from 'geojson';
import Supercluster, {type ClusterProperties, type Options} from 'supercluster';
import {useMapViewport} from './useMapViewport';

export function useSupercluster<T extends GeoJsonProperties>(
  geojson: FeatureCollection<Point, T>,
  superclusterOptions: Options<T, ClusterProperties>,
) {
  const clusterer = useMemo(() => {
    return new Supercluster<T, ClusterProperties>(superclusterOptions);
  }, [superclusterOptions]);

  const [version, dataWasUpdated] = useReducer((x: number) => x + 1, 0);

  useEffect(() => {
    clusterer.load(geojson.features);
    dataWasUpdated();
  }, [clusterer, geojson]);

  const {bbox, zoom} = useMapViewport({padding: 100});

  const clusters = useMemo(() => {
    if (!clusterer || version === 0) return [];
    return clusterer.getClusters(bbox, Math.floor(zoom));
  }, [version, clusterer, bbox, zoom]);

  const getLeaves = useCallback(
    (clusterId: number) => clusterer.getLeaves(clusterId, Infinity),
    [clusterer],
  );

  const getClusterExpansionZoom = useCallback(
    (clusterId: number) => clusterer.getClusterExpansionZoom(clusterId),
    [clusterer],
  );

  return {
    clusters,
    zoom,
    getLeaves,
    getClusterExpansionZoom,
  };
}
