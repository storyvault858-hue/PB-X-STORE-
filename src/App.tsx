import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { onValue, ref, runTransaction, update } from 'firebase/database';
import { AnimatePresence } from 'motion/react';
import { ArrowLeft, PackageX } from 'lucide-react';
import { copyToClipboard, db, isAppExpired, parseExpiryEndTimestamp } from './lib/firebase';
import {
  DEFAULT_STORE_APPEARANCE,
  isSystemConfigRecord,
  subscribeStoreAppearance,
} from './lib/storeAppearance';
import { ThemeProvider, useTheme } from './context/ThemeContext';
import type { StoreApp, StoreAppearanceConfig, ToastItem } from './types';
import { BrandEmblem3D } from './components/BrandEmblem3D';
import { ThemeSwitcher } from './components/ThemeSwitcher';
import { SplashScreen } from './components/SplashScreen';
import { ToastContainer } from './components/ToastContainer';
import { StoreHomeView, type StorePlatformFilter } from './components/store/StoreHomeView';
import { StoreAppDetailView } from './components/store/StoreAppDetailView';
import { StorePasswordGate } from './components/store/StorePasswordGate';
import { StoreLegalModal, type LegalDocType } from './components/store/StoreLegalModal';

function parseTimestampMs(iso?: string): number {
  if (!iso) return 0;
  const parsed = Date.parse(iso);
  return Number.isNaN(parsed) ? 0 : parsed;
}

function getSlugFromLocation(): string | null {
  try {
    const params = new URLSearchParams(window.location.search);
    const slug = params.get('app')?.trim();
    return slug && slug.length > 0 ? slug : null;
  } catch {
    return null;
  }
}

function loadCachedPolicy(): StoreAppearanceConfig {
  try {
    const raw = localStorage.getItem('pbx_cached_remote_policy_v2');
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<StoreAppearanceConfig>;
      if (parsed && typeof parsed === 'object' && parsed.defaultTheme) {
        return {
          defaultTheme: parsed.defaultTheme,
          defaultMode: parsed.defaultMode === 'dark' ? 'dark' : 'light',
          lockTheme: parsed.lockTheme === true,
          updatedAt: parsed.updatedAt,
        };
      }
    }
  } catch {
    // Ignore storage errors
  }
  return DEFAULT_STORE_APPEARANCE;
}

function StorefrontContent() {
  const { playSound } = useTheme();

  const [allApps, setAllApps] = useState<StoreApp[]>([]);
  const [loaded, setLoaded] = useState(false);

  const [activeSlug, setActiveSlug] = useState<string | null>(() => getSlugFromLocation());
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('All');
  const [selectedPlatform, setSelectedPlatform] = useState<StorePlatformFilter>('All');

  const [unlockedIds, setUnlockedIds] = useState<Record<string, boolean>>({});
  const [legalDoc, setLegalDoc] = useState<LegalDocType>(null);
  const [toasts, setToasts] = useState<ToastItem[]>([]);

  // Firebase server-time sync for exact expiry checks
  const [serverOffset, setServerOffset] = useState(0);
  const [serverNow, setServerNow] = useState(() => Date.now());
  const trackedOpensRef = useRef<Set<string>>(new Set());

  const addToast = useCallback(
    (message: string, type: ToastItem['type'] = 'info') => {
      const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      setToasts((prev) => [...prev.slice(-2), { id, message, type }]);
      if (type === 'success') playSound('success');
      if (type === 'error') playSound('error');

      window.setTimeout(() => {
        setToasts((prev) => prev.filter((item) => item.id !== id));
      }, 3400);
    },
    [playSound]
  );

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((item) => item.id !== id));
  }, []);

  // 1. Sync Firebase server time offset
  useEffect(() => {
    const offsetRef = ref(db, '.info/serverTimeOffset');
    const unsub = onValue(
      offsetRef,
      (snap) => {
        const offset = Number(snap.val()) || 0;
        setServerOffset(offset);
        setServerNow(Date.now() + offset);
      },
      () => {
        // Fallback to local clock if offset unavailable
      }
    );
    return () => unsub();
  }, []);

  const hasImminentExpiry = useMemo(() => {
    return allApps.some((item) => {
      if (item.isLifetime) return false;
      const endTs = parseExpiryEndTimestamp(
        item.expiryDate,
        item.isLifetime,
        item.expiryTimestamp,
        item.expiryTime
      );
      if (endTs === null) return false;
      const remaining = endTs - serverNow;
      return remaining > -5000 && remaining < 86400_000;
    });
  }, [allApps, serverNow]);

  useEffect(() => {
    const intervalMs = hasImminentExpiry ? 1000 : 30000;
    const timer = window.setInterval(() => {
      setServerNow(Date.now() + serverOffset);
    }, intervalMs);
    return () => window.clearInterval(timer);
  }, [serverOffset, hasImminentExpiry]);

  // 2. Live Firebase RTDB catalog subscription
  useEffect(() => {
    const offlineGuard = window.setTimeout(() => {
      setLoaded(true);
    }, 6000);

    const appsRef = ref(db, 'apps');
    const unsub = onValue(
      appsRef,
      (snapshot) => {
        window.clearTimeout(offlineGuard);
        const raw = snapshot.val() as Record<string, Record<string, unknown>> | null;
        if (!raw || typeof raw !== 'object') {
          setAllApps([]);
          setLoaded(true);
          return;
        }

        const list: StoreApp[] = Object.entries(raw)
          .filter(
            ([id, val]) => val && typeof val === 'object' && !isSystemConfigRecord(id, val)
          )
          .map(([id, val]) => {
            const record = val as Partial<StoreApp>;
            const hasExpiry = Boolean(
              record.isLifetime !== true &&
                ((typeof record.expiryTimestamp === 'number' && record.expiryTimestamp > 0) ||
                  (typeof record.expiryDate === 'string' && record.expiryDate.trim().length > 0))
            );
            return {
              ...record,
              id,
              name: String(record.name || 'Untitled App'),
              slug: String(record.slug || id),
              version: String(record.version || '1.0.0'),
              apkUrl: String(record.apkUrl || ''),
              published: record.published !== false,
              isLifetime: record.isLifetime === true ? true : !hasExpiry,
              downloads: Number(record.downloads) || 0,
              linkOpens: Number(record.linkOpens) || 0,
              uniqueDevices: Number(record.uniqueDevices) || 0,
            } as StoreApp;
          })
          .sort((a, b) => {
            const timeA = parseTimestampMs(a.updatedAt || a.createdAt);
            const timeB = parseTimestampMs(b.updatedAt || b.createdAt);
            return timeB - timeA;
          });

        setAllApps(list);
        setLoaded(true);
      },
      () => {
        window.clearTimeout(offlineGuard);
        setLoaded(true);
        addToast('Unable to reach PB X Store catalog. Please check your connection.', 'error');
      }
    );

    return () => {
      window.clearTimeout(offlineGuard);
      unsub();
    };
  }, [addToast]);

  // 3. Browser Back / Forward sync for deep links (?app=slug)
  useEffect(() => {
    const handlePopState = () => {
      setActiveSlug(getSlugFromLocation());
    };
    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, []);

  // Only show published & non-expired builds to storefront users
  const visibleApps = useMemo(
    () => allApps.filter((app) => app.published && !isAppExpired(app, serverNow)),
    [allApps, serverNow]
  );

  const activeApp = useMemo(() => {
    if (!activeSlug) return null;
    const normalized = activeSlug.toLowerCase();
    return (
      visibleApps.find(
        (app) =>
          app.slug.toLowerCase() === normalized || app.id.toLowerCase() === normalized
      ) || null
    );
  }, [visibleApps, activeSlug]);

  const isAppUnlocked = useCallback(
    (app: StoreApp): boolean => {
      if (!app.password || String(app.password).trim().length === 0) return true;
      if (unlockedIds[app.id]) return true;
      try {
        return sessionStorage.getItem(`pbx_unlocked_${app.id}`) === '1';
      } catch {
        return false;
      }
    },
    [unlockedIds]
  );

  // Track link open & unique device once per app visit
  useEffect(() => {
    if (!activeApp || !isAppUnlocked(activeApp)) return;
    if (trackedOpensRef.current.has(activeApp.id)) return;
    trackedOpensRef.current.add(activeApp.id);

    void runTransaction(
      ref(db, `apps/${activeApp.id}/linkOpens`),
      (cur) => (Number(cur) || 0) + 1
    ).catch(() => {});

    try {
      const seenKey = `pbx_device_seen_${activeApp.id}`;
      if (!localStorage.getItem(seenKey)) {
        localStorage.setItem(seenKey, '1');
        void runTransaction(
          ref(db, `apps/${activeApp.id}/uniqueDevices`),
          (cur) => (Number(cur) || 0) + 1
        ).catch(() => {});
      }
    } catch {
      // Ignore storage errors
    }
  }, [activeApp, isAppUnlocked]);

  const scrollToTop = () => {
    window.scrollTo(0, 0);
  };

  const navigateToApp = (slug: string) => {
    setActiveSlug(slug);
    try {
      const url = new URL(window.location.href);
      url.searchParams.set('app', slug);
      window.history.pushState({ app: slug }, '', url.toString());
    } catch {
      // Ignore history API errors inside restricted WebViews
    }
    scrollToTop();
  };

  const navigateHome = () => {
    setActiveSlug(null);
    try {
      const url = new URL(window.location.href);
      url.searchParams.delete('app');
      window.history.pushState({}, '', url.toString());
    } catch {
      // Ignore history API errors
    }
    scrollToTop();
  };

  const handleUnlockApp = (app: StoreApp) => {
    setUnlockedIds((prev) => ({ ...prev, [app.id]: true }));
    try {
      sessionStorage.setItem(`pbx_unlocked_${app.id}`, '1');
    } catch {
      // Ignore storage restrictions
    }
    addToast(`${app.name} unlocked.`, 'success');
  };

  const handleCopyLink = async (url: string) => {
    const ok = await copyToClipboard(url);
    if (ok) {
      addToast('Link copied to clipboard.', 'success');
    } else {
      addToast('Could not copy link automatically.', 'error');
    }
  };

  const handleDownloadApp = (app: StoreApp) => {
    addToast(`Starting download for ${app.name}...`, 'success');

    void runTransaction(ref(db, `apps/${app.id}/downloads`), (cur) => (Number(cur) || 0) + 1)
      .then((res) => {
        const nextDownloads = Number(res.snapshot.val()) || (app.downloads || 0) + 1;
        const opens = Math.max(nextDownloads, Number(app.linkOpens) || nextDownloads);
        const rate = Math.min(100, Math.round((nextDownloads / opens) * 100));
        void update(ref(db, `apps/${app.id}`), {
          successRate: `${rate}%`,
        }).catch(() => {});
      })
      .catch(() => {
        // Silently ignore if RTDB rules restrict public counter writes
      });
  };

  return (
    <div className="min-h-[100dvh] w-full canvas-bg flex flex-col relative">
      {/* Initial Store Sync Splash */}
      <AnimatePresence>
        {!loaded && (
          <SplashScreen
            message="Loading PB X Store"
            subMessage="Fetching latest verified builds..."
          />
        )}
      </AnimatePresence>

      {/* Sticky Top Brand Header */}
      <header
        className="sticky top-0 z-30 border-b border-[var(--border-subtle)] backdrop-blur-xl"
        style={{
          backgroundColor: 'color-mix(in srgb, var(--canvas) 90%, transparent)',
          paddingTop: 'max(0.65rem, env(safe-area-inset-top, 0px))',
        }}
      >
        <div className="w-full max-w-5xl mx-auto px-4 sm:px-6 pb-2.5 flex items-center justify-between gap-3">
          <button
            type="button"
            onClick={navigateHome}
            className="flex items-center gap-2.5 min-w-0 cursor-pointer text-left"
          >
            <BrandEmblem3D size="sm" />
            <div className="min-w-0">
              <p className="text-sm font-extrabold tracking-tight text-[var(--text-primary)] truncate leading-tight">
                PB X Store
              </p>
              <p className="text-[10px] font-semibold text-[var(--text-muted)] truncate leading-tight">
                Official Storefront
              </p>
            </div>
          </button>

          <ThemeSwitcher compact align="right" />
        </div>
      </header>

      {/* Main Content Stage */}
      <main className="flex-1 w-full max-w-5xl mx-auto px-4 sm:px-6 pt-5 sm:pt-7 pb-14">
        {!activeSlug ? (
          <StoreHomeView
            apps={visibleApps}
            serverNow={serverNow}
            searchQuery={searchQuery}
            selectedCategory={selectedCategory}
            selectedPlatform={selectedPlatform}
            onSearchChange={setSearchQuery}
            onCategoryChange={setSelectedCategory}
            onPlatformChange={setSelectedPlatform}
            onOpenApp={navigateToApp}
          />
        ) : activeApp ? (
          isAppUnlocked(activeApp) ? (
            <StoreAppDetailView
              app={activeApp}
              serverNow={serverNow}
              onBack={navigateHome}
              onCopyLink={handleCopyLink}
              onDownload={handleDownloadApp}
              onNotify={addToast}
            />
          ) : (
            <StorePasswordGate
              app={activeApp}
              onUnlock={() => handleUnlockApp(activeApp)}
              onBack={navigateHome}
            />
          )
        ) : (
          <div className="py-12 flex items-center justify-center">
            <div className="surface-3d-lg rounded-3xl p-7 sm:p-9 max-w-sm w-full text-center space-y-4">
              <div
                className="w-14 h-14 rounded-2xl mx-auto flex items-center justify-center border border-[var(--border-subtle)]"
                style={{
                  background: 'var(--surface-inset)',
                  boxShadow: 'var(--shadow-inset)',
                }}
              >
                <PackageX className="w-6 h-6 text-[var(--text-muted)]" />
              </div>
              <div className="space-y-1.5">
                <h1 className="text-lg font-extrabold text-[var(--text-primary)]">
                  App Not Found
                </h1>
                <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
                  This build link may have expired, been moved to draft, or removed by the
                  publisher.
                </p>
              </div>
              <button
                type="button"
                onClick={navigateHome}
                className="btn-3d-primary w-full min-h-[44px] rounded-xl text-xs font-bold inline-flex items-center justify-center gap-2 cursor-pointer"
              >
                <ArrowLeft className="w-4 h-4" />
                <span>Browse All Apps</span>
              </button>
            </div>
          </div>
        )}
      </main>

      {/* Minimal Store Footer */}
      <footer
        className="border-t border-[var(--border-subtle)] py-5 px-4"
        style={{
          paddingBottom: 'max(1.25rem, env(safe-area-inset-bottom, 0px))',
        }}
      >
        <div className="w-full max-w-5xl mx-auto flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-[var(--text-muted)]">
          <p className="font-semibold text-[var(--text-secondary)]">
            PB X Store · Direct Verified Distribution
          </p>
          <div className="flex items-center gap-4">
            <button
              type="button"
              onClick={() => setLegalDoc('privacy')}
              className="hover:text-[var(--text-primary)] transition-colors cursor-pointer"
            >
              Privacy
            </button>
            <button
              type="button"
              onClick={() => setLegalDoc('terms')}
              className="hover:text-[var(--text-primary)] transition-colors cursor-pointer"
            >
              Terms
            </button>
            <button
              type="button"
              onClick={() => setLegalDoc('support')}
              className="hover:text-[var(--text-primary)] transition-colors cursor-pointer"
            >
              Help
            </button>
          </div>
        </div>
      </footer>

      <StoreLegalModal doc={legalDoc} onClose={() => setLegalDoc(null)} />
      <ToastContainer toasts={toasts} onDismiss={dismissToast} />
    </div>
  );
}

export default function App() {
  const [remotePolicy, setRemotePolicy] = useState<StoreAppearanceConfig>(() => loadCachedPolicy());

  // Subscribe live to Admin's Global Store Theme & Dark Mode Control from Firebase RTDB
  useEffect(() => {
    const unsub = subscribeStoreAppearance((cfg) => {
      setRemotePolicy(cfg);
    });
    return () => unsub();
  }, []);

  return (
    <ThemeProvider remotePolicy={remotePolicy}>
      <StorefrontContent />
    </ThemeProvider>
  );
}
