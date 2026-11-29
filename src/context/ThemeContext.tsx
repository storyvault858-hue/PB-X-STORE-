import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { Capacitor } from '@capacitor/core';
import { StatusBar, Style } from '@capacitor/status-bar';
import type { ColorMode, StoreAppearanceConfig, ThemeId } from '../types';
import { playTactileSound, unlockAudioEngine, type SoundEffect } from '../lib/sound';

export interface ThemeOption {
  id: ThemeId;
  name: string;
  swatch: string;
  swatchEnd: string;
  darkCanvas: string;
  lightCanvas: string;
}

export const THEME_OPTIONS: ThemeOption[] = [
  {
    id: 'titanium',
    name: 'Titanium',
    swatch: '#3f3f46',
    swatchEnd: '#94a3b8',
    darkCanvas: '#0b0c0f',
    lightCanvas: '#eceef2',
  },
  {
    id: 'sapphire',
    name: 'Sapphire',
    swatch: '#2563eb',
    swatchEnd: '#0ea5e9',
    darkCanvas: '#081020',
    lightCanvas: '#e8f0fe',
  },
  {
    id: 'mint',
    name: 'Mint',
    swatch: '#009975',
    swatchEnd: '#10d4a4',
    darkCanvas: '#071713',
    lightCanvas: '#e5f7f1',
  },
  {
    id: 'sakura',
    name: 'Sakura',
    swatch: '#db2777',
    swatchEnd: '#f472b6',
    darkCanvas: '#1a0b15',
    lightCanvas: '#fce9f3',
  },
  {
    id: 'orchid',
    name: 'Orchid',
    swatch: '#7c3aed',
    swatchEnd: '#c084fc',
    darkCanvas: '#120b20',
    lightCanvas: '#f0e9fe',
  },
  {
    id: 'gold',
    name: 'Gold',
    swatch: '#ca8a04',
    swatchEnd: '#facc15',
    darkCanvas: '#171207',
    lightCanvas: '#faf2dc',
  },
  {
    id: 'coral',
    name: 'Coral',
    swatch: '#ea580c',
    swatchEnd: '#fb7185',
    darkCanvas: '#1b0d0a',
    lightCanvas: '#fdece6',
  },
  {
    id: 'arctic',
    name: 'Arctic',
    swatch: '#0284c7',
    swatchEnd: '#22d3ee',
    darkCanvas: '#07141b',
    lightCanvas: '#e4f5fb',
  },
  {
    id: 'matcha',
    name: 'Matcha',
    swatch: '#4d7c0f',
    swatchEnd: '#84cc16',
    darkCanvas: '#0e1609',
    lightCanvas: '#eef5e4',
  },
  {
    id: 'ruby',
    name: 'Ruby',
    swatch: '#be123c',
    swatchEnd: '#f43f5e',
    darkCanvas: '#1a080e',
    lightCanvas: '#fbe8ed',
  },
  {
    id: 'mocha',
    name: 'Mocha',
    swatch: '#9a5b35',
    swatchEnd: '#d08c60',
    darkCanvas: '#160f0b',
    lightCanvas: '#f4ece6',
  },
  {
    id: 'lavender',
    name: 'Lavender',
    swatch: '#4f46e5',
    swatchEnd: '#818cf8',
    darkCanvas: '#0d0e20',
    lightCanvas: '#ebecfe',
  },
];

export function getThemeCanvasColor(mode: ColorMode, theme: ThemeId): string {
  const option = THEME_OPTIONS.find((t) => t.id === theme) || THEME_OPTIONS[0];
  return mode === 'dark' ? option.darkCanvas : option.lightCanvas;
}

interface ThemeContextValue {
  mode: ColorMode;
  theme: ThemeId;
  soundEnabled: boolean;
  isThemeLocked: boolean;
  setMode: (mode: ColorMode) => void;
  toggleMode: () => void;
  setTheme: (theme: ThemeId) => void;
  toggleSound: () => void;
  playSound: (effect?: SoundEffect) => void;
}

const ThemeContext = createContext<ThemeContextValue | null>(null);

interface ThemeProviderProps {
  children: React.ReactNode;
  remotePolicy?: StoreAppearanceConfig | null;
}

export function ThemeProvider({ children, remotePolicy = null }: ThemeProviderProps) {
  const [localMode, setLocalModeState] = useState<ColorMode>(() => {
    try {
      const saved = localStorage.getItem('pbx_store_mode_v2');
      return saved === 'dark' ? 'dark' : 'light';
    } catch {
      return 'light';
    }
  });

  const [localTheme, setLocalThemeState] = useState<ThemeId>(() => {
    try {
      const saved = localStorage.getItem('pbx_store_theme_v2') as ThemeId | null;
      if (saved && THEME_OPTIONS.some((t) => t.id === saved)) {
        return saved;
      }
      return 'titanium';
    } catch {
      return 'titanium';
    }
  });

  const [hasUserOverride, setHasUserOverride] = useState<boolean>(() => {
    try {
      return localStorage.getItem('pbx_store_user_custom_v2') === '1';
    } catch {
      return false;
    }
  });

  const [soundEnabled, setSoundEnabled] = useState<boolean>(() => {
    try {
      const saved = localStorage.getItem('pbx_store_sound_v2');
      return saved === null ? true : saved === 'true';
    } catch {
      return true;
    }
  });

  const isThemeLocked = Boolean(remotePolicy?.lockTheme);

  const mode: ColorMode = remotePolicy
    ? remotePolicy.lockTheme || !hasUserOverride
      ? remotePolicy.defaultMode
      : localMode
    : localMode;

  const theme: ThemeId = remotePolicy
    ? remotePolicy.lockTheme || !hasUserOverride
      ? remotePolicy.defaultTheme
      : localTheme
    : localTheme;

  useEffect(() => {
    const root = document.documentElement;
    if (mode === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    root.setAttribute('data-theme', theme);

    const canvasColor = getThemeCanvasColor(mode, theme);
    root.style.backgroundColor = canvasColor;
    document.body.style.backgroundColor = canvasColor;

    let meta = document.querySelector('meta[name="theme-color"]');
    if (!meta) {
      meta = document.createElement('meta');
      meta.setAttribute('name', 'theme-color');
      document.head.appendChild(meta);
    }
    meta.setAttribute('content', canvasColor);

    if (Capacitor.isNativePlatform()) {
      void (async () => {
        try {
          await StatusBar.setOverlaysWebView({ overlay: false });
          await StatusBar.setBackgroundColor({ color: canvasColor });
          await StatusBar.setStyle({
            style: mode === 'dark' ? Style.Dark : Style.Light,
          });
        } catch {
          // Ignore on platforms where StatusBar API is restricted
        }
      })();
    }

    if (!remotePolicy || (!remotePolicy.lockTheme && hasUserOverride)) {
      try {
        localStorage.setItem('pbx_store_mode_v2', mode);
        localStorage.setItem('pbx_store_theme_v2', theme);
      } catch {
        // Ignore storage failures
      }
    }
  }, [mode, theme, remotePolicy, hasUserOverride]);

  useEffect(() => {
    try {
      localStorage.setItem('pbx_store_sound_v2', String(soundEnabled));
    } catch {
      // Ignore storage failures
    }
  }, [soundEnabled]);

  // Listen on trusted `click` events for tactile feedback on buttons, links, & controls
  useEffect(() => {
    const handleClick = (event: MouseEvent) => {
      if (!soundEnabled) return;
      unlockAudioEngine();

      const target = event.target as HTMLElement | null;
      if (!target) return;
      if (target.closest('[data-no-tap-sound="true"]')) return;

      const interactive = target.closest(
        'button:not(:disabled), a[href], [role="button"], select'
      );
      if (interactive) {
        playTactileSound('tap');
      }
    };

    document.addEventListener('click', handleClick, { capture: true });

    return () => {
      document.removeEventListener('click', handleClick, true);
    };
  }, [soundEnabled]);

  const markCustomOverride = () => {
    setHasUserOverride(true);
    try {
      localStorage.setItem('pbx_store_user_custom_v2', '1');
    } catch {
      // Ignore storage failures
    }
  };

  const playSound = useCallback(
    (effect: SoundEffect = 'tap') => {
      if (soundEnabled) {
        unlockAudioEngine();
        playTactileSound(effect);
      }
    },
    [soundEnabled]
  );

  const setMode = (next: ColorMode) => {
    if (isThemeLocked) return;
    markCustomOverride();
    setLocalModeState(next);
    if (soundEnabled) {
      unlockAudioEngine();
      playTactileSound('toggle');
    }
  };

  const toggleMode = () => {
    if (isThemeLocked) return;
    markCustomOverride();
    setLocalModeState((prev) => {
      const current = remotePolicy && !hasUserOverride ? remotePolicy.defaultMode : prev;
      return current === 'dark' ? 'light' : 'dark';
    });
    if (soundEnabled) {
      unlockAudioEngine();
      playTactileSound('toggle');
    }
  };

  const setTheme = (next: ThemeId) => {
    if (isThemeLocked) return;
    markCustomOverride();
    setLocalThemeState(next);
    if (soundEnabled) {
      unlockAudioEngine();
      playTactileSound('toggle');
    }
  };

  const toggleSound = () => {
    setSoundEnabled((prev) => {
      const next = !prev;
      if (next) {
        unlockAudioEngine();
        playTactileSound('toggle');
      }
      return next;
    });
  };

  return (
    <ThemeContext.Provider
      value={{
        mode,
        theme,
        soundEnabled,
        isThemeLocked,
        setMode,
        toggleMode,
        setTheme,
        toggleSound,
        playSound,
      }}
    >
      {children}
    </ThemeContext.Provider>
  );
}

export function useTheme(): ThemeContextValue {
  const ctx = useContext(ThemeContext);
  if (!ctx) {
    throw new Error('useTheme must be used inside ThemeProvider');
  }
  return ctx;
}
