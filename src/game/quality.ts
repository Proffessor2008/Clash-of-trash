export type GraphicsQuality = 'low' | 'medium' | 'high';

export interface QualityPreset {
  particleFactor: number;
  particleCap: number;
  trails: boolean;
  decals: boolean;
  beams: boolean;
  muzzle: boolean;
}

export const QUALITY_PRESETS: Record<GraphicsQuality, QualityPreset> = {
  low: { particleFactor: 0.2, particleCap: 120, trails: false, decals: false, beams: false, muzzle: false },
  medium: { particleFactor: 0.6, particleCap: 420, trails: true, decals: true, beams: true, muzzle: true },
  high: { particleFactor: 1, particleCap: 1200, trails: true, decals: true, beams: true, muzzle: true },
};

const KEY = 'trash_manal_quality_v1';

export function loadQuality(): GraphicsQuality {
  try {
    const value = localStorage.getItem(KEY);
    if (value === 'low' || value === 'medium' || value === 'high') return value;
  } catch {
    // storage can be unavailable
  }
  return 'high';
}

export function saveQuality(quality: GraphicsQuality): void {
  try {
    localStorage.setItem(KEY, quality);
  } catch {
    // ignore
  }
}
