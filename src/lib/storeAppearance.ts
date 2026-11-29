import { onValue, ref, set } from 'firebase/database';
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
 * Persists global User Storefront appearance policy (Default Theme, Dark Mode, Global Lock)
 * to Firebase Realtime Database. Mirrors cleanly under `/apps/__store_config__` (hidden from
 * catalog via `published: false` & `_isSystemConfig: true`) AND `/storeConfig/appearance` so
 * public storefront reads always succeed regardless of RTDB root rules.
 */
export async function saveStoreAppearance(config: StoreAppearanceConfig): Promise<void> {
  const nowIso = new Date().toISOString();
  const clean: StoreAppearanceConfig = {
    defaultTheme: VALID_THEME_IDS.has(config.defaultTheme) ? config.defaultTheme : 'titanium',
    defaultMode: config.defaultMode === 'dark' ? 'dark' : 'light',
    lockTheme: Boolean(config.lockTheme),
    updatedAt: nowIso,
  };

  const results = await Promise.allSettled([
    set(ref(db, `apps/${STORE_CONFIG_APP_KEY}`), {
      _isSystemConfig: true,
      published: false,
      ...clean,
    }),
    set(ref(db, 'storeConfig/appearance'), clean),
  ]);

  const anySuccess = results.some((r) => r.status === 'fulfilled');
  if (!anySuccess) {
    const firstErr = results.find((r) => r.status === 'rejected') as
      | PromiseRejectedResult
      | undefined;
    throw firstErr?.reason instanceof Error
      ? firstErr.reason
      : new Error('Unable to save store appearance settings to Firebase.');
  }
}

export function subscribeStoreAppearance(
  onChange: (config: StoreAppearanceConfig) => void
): () => void {
  let fromAppsNode: StoreAppearanceConfig | null = null;
  let fromRootNode: StoreAppearanceConfig | null = null;

  const emitLatest = () => {
    if (fromAppsNode && fromRootNode) {
      const tA = fromAppsNode.updatedAt ? Date.parse(fromAppsNode.updatedAt) || 0 : 0;
      const tR = fromRootNode.updatedAt ? Date.parse(fromRootNode.updatedAt) || 0 : 0;
      onChange(tR > tA ? fromRootNode : fromAppsNode);
      return;
    }
    if (fromAppsNode) {
      onChange(fromAppsNode);
      return;
    }
    if (fromRootNode) {
      onChange(fromRootNode);
      return;
    }
    onChange({ ...DEFAULT_STORE_APPEARANCE });
  };

  const unsubApps = onValue(
    ref(db, `apps/${STORE_CONFIG_APP_KEY}`),
    (snap) => {
      const val = snap.val();
      fromAppsNode = val ? normalizeStoreAppearance(val) : null;
      emitLatest();
    },
    () => {
      // Fallback silently to root node
    }
  );

  const unsubRoot = onValue(
    ref(db, 'storeConfig/appearance'),
    (snap) => {
      const val = snap.val();
      fromRootNode = val ? normalizeStoreAppearance(val) : null;
      emitLatest();
    },
    () => {
      // Fallback silently to apps node
    }
  );

  return () => {
    unsubApps();
    unsubRoot();
  };
}
