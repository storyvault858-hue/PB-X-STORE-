import React, { useEffect, useState } from 'react';
import { Check, Lock, Moon, Palette, Save, Sun, Unlock } from 'lucide-react';
import { THEME_OPTIONS } from '../context/ThemeContext';
import type { ColorMode, StoreAppearanceConfig, ThemeId } from '../types';

interface StoreThemeControlCardProps {
  config: StoreAppearanceConfig;
  saving: boolean;
  onSave: (next: StoreAppearanceConfig) => Promise<void>;
}

export function StoreThemeControlCard({
  config,
  saving,
  onSave,
}: StoreThemeControlCardProps) {
  const [draftTheme, setDraftTheme] = useState<ThemeId>(config.defaultTheme);
  const [draftMode, setDraftMode] = useState<ColorMode>(config.defaultMode);
  const [draftLock, setDraftLock] = useState<boolean>(config.lockTheme);

  // Sync draft whenever live Firebase config changes
  useEffect(() => {
    setDraftTheme(config.defaultTheme);
    setDraftMode(config.defaultMode);
    setDraftLock(config.lockTheme);
  }, [config.defaultTheme, config.defaultMode, config.lockTheme, config.updatedAt]);

  const hasChanges =
    draftTheme !== config.defaultTheme ||
    draftMode !== config.defaultMode ||
    draftLock !== config.lockTheme;

  const selectedThemeInfo =
    THEME_OPTIONS.find((opt) => opt.id === draftTheme) || THEME_OPTIONS[0];

  const handleApply = async () => {
    await onSave({
      defaultTheme: draftTheme,
      defaultMode: draftMode,
      lockTheme: draftLock,
    });
  };

  return (
    <section className="surface-3d rounded-3xl p-4 sm:p-6 space-y-4">
      {/* Header Row */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
        <div className="flex items-center gap-3 min-w-0">
          <div
            className="w-10 h-10 rounded-2xl flex items-center justify-center shrink-0 border border-white/20"
            style={{
              background: `linear-gradient(135deg, ${selectedThemeInfo.swatchEnd} 0%, ${selectedThemeInfo.swatch} 100%)`,
              boxShadow: '0 6px 14px -4px rgba(0, 0, 0, 0.25)',
            }}
          >
            {draftLock ? (
              <Lock className="w-4 h-4 text-white drop-shadow" />
            ) : (
              <Palette className="w-4 h-4 text-white drop-shadow" />
            )}
          </div>
          <div className="min-w-0">
            <h2 className="text-sm sm:text-base font-bold text-[var(--text-primary)] truncate">
              User Store Theme Control
            </h2>
            <p className="text-xs text-[var(--text-muted)] truncate">
              {draftLock
                ? `Global Lock: ${selectedThemeInfo.name} · Dark Mode ${draftMode === 'dark' ? 'On' : 'Off'}`
                : `Default: ${selectedThemeInfo.name} · ${draftMode === 'dark' ? 'Dark' : 'Light'} · User Choice`}
            </p>
          </div>
        </div>

        <span
          className={`self-start sm:self-auto text-[11px] font-bold px-2.5 py-1 rounded-lg border ${
            draftLock
              ? 'bg-amber-500/12 text-amber-600 dark:text-amber-400 border-amber-500/25'
              : 'bg-emerald-500/12 text-emerald-600 dark:text-emerald-400 border-emerald-500/25'
          }`}
        >
          {draftLock ? 'Global Theme Locked' : 'User Choice Active'}
        </span>
      </div>

      {/* Control Mode Selector: User Choice vs Global Theme Lock */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div
          className="rounded-2xl p-3 border border-[var(--border-subtle)] space-y-2"
          style={{
            background: 'var(--surface-inset)',
            boxShadow: 'var(--shadow-inset)',
          }}
        >
          <p className="text-[11px] font-semibold text-[var(--text-secondary)] px-0.5">
            Theme Lock Mode
          </p>
          <div className="grid grid-cols-2 gap-1.5">
            <button
              type="button"
              onClick={() => setDraftLock(false)}
              aria-pressed={!draftLock}
              className={`min-h-[40px] px-2.5 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 transition-all cursor-pointer whitespace-nowrap ${
                !draftLock
                  ? 'btn-3d-primary'
                  : 'btn-3d-secondary text-[var(--text-secondary)]'
              }`}
            >
              <Unlock className="w-3.5 h-3.5 shrink-0" />
              <span>User Choice</span>
            </button>
            <button
              type="button"
              onClick={() => setDraftLock(true)}
              aria-pressed={draftLock}
              className={`min-h-[40px] px-2.5 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 transition-all cursor-pointer whitespace-nowrap ${
                draftLock
                  ? 'btn-3d-primary'
                  : 'btn-3d-secondary text-[var(--text-secondary)]'
              }`}
            >
              <Lock className="w-3.5 h-3.5 shrink-0" />
              <span>Global Lock</span>
            </button>
          </div>
        </div>

        {/* Dark Mode Full Control */}
        <div
          className="rounded-2xl p-3 border border-[var(--border-subtle)] space-y-2"
          style={{
            background: 'var(--surface-inset)',
            boxShadow: 'var(--shadow-inset)',
          }}
        >
          <p className="text-[11px] font-semibold text-[var(--text-secondary)] px-0.5">
            Store Dark Mode {draftLock ? '(Locked)' : '(Default)'}
          </p>
          <div className="grid grid-cols-2 gap-1.5">
            <button
              type="button"
              onClick={() => setDraftMode('light')}
              aria-pressed={draftMode === 'light'}
              className={`min-h-[40px] px-2.5 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 transition-all cursor-pointer whitespace-nowrap ${
                draftMode === 'light'
                  ? 'btn-3d-primary'
                  : 'btn-3d-secondary text-[var(--text-secondary)]'
              }`}
            >
              <Sun className="w-3.5 h-3.5 shrink-0" />
              <span>Off (White)</span>
            </button>
            <button
              type="button"
              onClick={() => setDraftMode('dark')}
              aria-pressed={draftMode === 'dark'}
              className={`min-h-[40px] px-2.5 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 transition-all cursor-pointer whitespace-nowrap ${
                draftMode === 'dark'
                  ? 'btn-3d-primary'
                  : 'btn-3d-secondary text-[var(--text-secondary)]'
              }`}
            >
              <Moon className="w-3.5 h-3.5 shrink-0" />
              <span>On (Dark)</span>
            </button>
          </div>
        </div>
      </div>

      {/* 12 Theme Swatches Grid */}
      <div className="space-y-2.5">
        <div className="flex items-center justify-between gap-2 px-0.5">
          <span className="text-xs font-semibold text-[var(--text-secondary)]">
            {draftLock ? 'Select Active Locked Theme' : 'Select Default Store Theme'}
          </span>
          <span className="text-xs font-bold text-[var(--text-primary)]">
            {selectedThemeInfo.name}
          </span>
        </div>

        <div className="grid grid-cols-4 sm:grid-cols-6 gap-2">
          {THEME_OPTIONS.map((opt) => {
            const selected = opt.id === draftTheme;
            const lockedOut = draftLock && !selected;
            return (
              <button
                key={opt.id}
                type="button"
                onClick={() => setDraftTheme(opt.id)}
                aria-pressed={selected}
                className={`relative rounded-xl p-2 flex flex-col items-center gap-1.5 border transition-all cursor-pointer ${
                  selected
                    ? 'border-[var(--accent)] bg-[var(--accent-soft)]'
                    : 'border-[var(--border-subtle)] bg-[var(--surface-inset)] hover:border-[var(--border-strong)]'
                } ${lockedOut ? 'opacity-55 hover:opacity-90' : ''}`}
              >
                <span
                  className="w-7 h-7 rounded-lg flex items-center justify-center shadow-sm"
                  style={{
                    background: `linear-gradient(135deg, ${opt.swatchEnd} 0%, ${opt.swatch} 100%)`,
                    boxShadow: selected
                      ? `0 0 0 2px var(--surface), 0 0 0 3.5px ${opt.swatch}`
                      : 'inset 0 1px 0 rgba(255,255,255,0.35)',
                  }}
                >
                  {selected ? (
                    <Check className="w-3.5 h-3.5 text-white drop-shadow" />
                  ) : lockedOut ? (
                    <Lock className="w-3 h-3 text-white/90 drop-shadow" />
                  ) : null}
                </span>
                <span className="text-[11px] font-semibold text-[var(--text-primary)] truncate w-full text-center">
                  {opt.name}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Explanation + Apply Live Row */}
      <div className="pt-1 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <p className="text-xs text-[var(--text-muted)] leading-relaxed">
          {draftLock
            ? `Only "${selectedThemeInfo.name}" (${draftMode === 'dark' ? 'Dark' : 'Light'}) will stay active on PB X Store. All other 11 themes and Dark Mode toggle will be locked for users.`
            : `New visitors start on "${selectedThemeInfo.name}" (${draftMode === 'dark' ? 'Dark' : 'Light'}), and users can freely switch themes anytime.`}
        </p>

        <button
          type="button"
          disabled={saving || !hasChanges}
          onClick={handleApply}
          className={`min-h-[42px] px-5 rounded-xl text-xs font-bold flex items-center justify-center gap-2 whitespace-nowrap shrink-0 cursor-pointer ${
            hasChanges ? 'btn-3d-primary' : 'btn-3d-secondary opacity-75'
          }`}
        >
          {saving ? (
            <>
              <span className="w-3.5 h-3.5 border-2 border-current border-t-transparent rounded-full animate-spin" />
              <span>Syncing...</span>
            </>
          ) : hasChanges ? (
            <>
              <Save className="w-3.5 h-3.5" />
              <span>Apply to User Store</span>
            </>
          ) : (
            <>
              <Check className="w-3.5 h-3.5 text-emerald-500" />
              <span>Synced Live</span>
            </>
          )}
        </button>
      </div>
    </section>
  );
}
