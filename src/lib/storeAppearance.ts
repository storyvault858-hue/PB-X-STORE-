import { onValue, ref } from 'firebase/database';
import { db } from './firebase';
import { THEME_OPTIONS } from '../context/ThemeContext';
import type { ColorMode, StoreAppearanceConfig, ThemeId } from '../types';

export const STORE_CONFIG_APP_KEY = '__store_config__';

export const DEFAULT_STORE_APPEARANCE: StoreAppearanceConfig = {
  defaultTheme: 'titanium',
  defaultMode: 'light',
  lockTheme: false,
};

const VALID_THEME_IDS = new Set<string>(THEME_OPTIONS.map((t) => t.id));

export function isSystemConfigRecord(id: string, val: unknown): boolean {
  if (id === STORE_CONFIG_APP_KEY || id.startsWith('__')) return true;
  if (val && typeof val === 'object' && '_isSystemConfig' in val) {
    return Boolean((val as { _isSystemConfig?: unknown })._isSystemConfig);
  }
  return false;
}

export function normalizeStoreAppearance(raw: unknown): StoreAppearanceConfig {
  if (!raw || typeof raw !== 'object') {
    return { ...DEFAULT_STORE_APPEARANCE };
  }

  const obj = raw as Record<string, unknown>;
  const rawTheme = typeof obj.defaultTheme === 'string' ? obj.defaultTheme : 'titanium';
  const defaultTheme: ThemeId = VALID_THEME_IDS.has(rawTheme)
    ? (rawTheme as ThemeId)
    : 'titanium';
  const defaultMode: ColorMode = obj.defaultMode === 'dark' ? 'dark' : 'light';
  const lockTheme = obj.lockTheme === true;
  const updatedAt = typeof obj.updatedAt === 'string' ? obj.updatedAt : undefined;

  return {
    defaultTheme,
    defaultMode,
    lockTheme,
    updatedAt,
  };
}

/**
 * Subscribes live to Admin's Global Theme & Dark Mode Control saved under
 * `/apps/__store_config__` (100% publicly readable with zero Firebase rule changes).
 */
export function subscribeStoreAppearance(
  onChange: (config: StoreAppearanceConfig) => void
): () => void {
  return onValue(
    ref(db, `apps/${STORE_CONFIG_APP_KEY}`),
    (snap) => {
      const val = snap.val();
      onChange(val ? normalizeStoreAppearance(val) : { ...DEFAULT_STORE_APPEARANCE });
    },
    () => {
      onChange({ ...DEFAULT_STORE_APPEARANCE });
    }
  );
}
