// Paysage de la région en bas de page, en pixel art façon GBA (voir pixelScenes.js).
import { useMemo } from 'react';
import { REGION_NAMES, useCurrentRegion } from './region.js';
import { sceneUrl } from './pixelScenes.js';
import { useTheme } from './theme.js';

export default function RegionScene() {
  const region = useCurrentRegion();
  const night = useTheme() === 'dark';
  const url = useMemo(() => (region ? sceneUrl(region, night) : null), [region, night]);
  if (!url) return null;
  return (
    <div className={`region-scene rg-${region}`} aria-hidden="true" style={{ backgroundImage: `url(${url})` }}>
      <span className="region-label">{REGION_NAMES[region]}</span>
    </div>
  );
}
