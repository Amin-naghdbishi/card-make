import React from 'react';
import { Sparkles, Sliders, RefreshCw, Tags, Search, Sun, Moon } from 'lucide-react';
import { AppTheme } from '../types';
import { useAppTheme } from '../context/ThemeContext';
import { useTranslation } from '../i18n';

export type NavTab = 'create' | 'complete-by-tag' | 'browser' | 'settings';
export type ServiceState = 'connected' | 'checking' | 'disconnected' | 'disabled';

export interface ServiceIndicatorInfo {
  state?: ServiceState;
  connected?: boolean;
  ready?: boolean;
  label?: string;
  version?: number;
  checking?: boolean;
  error?: string;
}

export interface NavigationStatus {
  ai: ServiceIndicatorInfo;
  tts: ServiceIndicatorInfo;
  anki: ServiceIndicatorInfo;
  isChecking?: boolean;
}

interface NavigationStripProps {
  currentTab: NavTab;
  onSelectTab: (tab: NavTab) => void;
  status: NavigationStatus;
  onRefreshStatus: () => void;
  appTheme?: AppTheme;
  isPinned?: boolean;
  onTogglePin?: () => void;
  isVisible?: boolean;
  onMouseEnter?: () => void;
  onMouseLeave?: () => void;
  onToggleTts?: () => void;
}

function getStatusDotClass(isChecking: boolean, isOnline: boolean, isDisabled: boolean = false): string {
  if (isDisabled) return 'bg-ink-muted';
  if (isChecking) return 'bg-[var(--status-warning)] animate-pulse';
  if (isOnline) return 'bg-[var(--status-success)]';
  return 'bg-[var(--status-danger)]';
}

const NAV_ITEMS: Array<{
  id: NavTab;
  labelKey: string;
  Icon: React.ComponentType<{ className?: string }>;
}> = [
  { id: 'create', labelKey: 'nav.create', Icon: Sparkles },
  { id: 'complete-by-tag', labelKey: 'nav.completeByTag', Icon: Tags },
  { id: 'browser', labelKey: 'nav.cardBrowser', Icon: Search },
  { id: 'settings', labelKey: 'nav.settings', Icon: Sliders },
];

export const NavigationStrip: React.FC<NavigationStripProps> = ({
  currentTab,
  onSelectTab,
  status,
  onRefreshStatus,
  isVisible = true,
  onMouseEnter,
  onMouseLeave,
  onToggleTts,
}) => {
  const themeContext = useAppTheme();
  const { t, isRTL } = useTranslation();
  const isDark = themeContext.isDark;

  // AI state
  const isAiDisabled = status.ai.state === 'disabled';
  const isAiChecking = !isAiDisabled && (status.ai.state === 'checking' || !!status.ai.checking);
  const isAiOnline = !isAiDisabled && (status.ai.state === 'connected' || (!isAiChecking && !!status.ai.connected));
  const aiDotClass = getStatusDotClass(isAiChecking, isAiOnline, isAiDisabled);
  const aiTooltip = isAiDisabled
    ? t('nav.aiDisabled', 'AI is currently disabled (Manual mode)')
    : isAiChecking
    ? t('nav.aiChecking', { label: status.ai.label || 'AI' })
    : isAiOnline
    ? t('nav.aiConnected', { label: status.ai.label || 'AI' })
    : t('nav.aiDisconnected', { label: status.ai.label || 'AI' });

  // TTS state
  const isTtsDisabled = status.tts.state === 'disabled';
  const isTtsChecking = !isTtsDisabled && (status.tts.state === 'checking' || !!status.tts.checking);
  const isTtsOnline = !isTtsDisabled && (status.tts.state === 'connected' || (!isTtsChecking && (!!status.tts.ready || !!status.tts.connected)));
  const ttsDotClass = getStatusDotClass(isTtsChecking, isTtsOnline, isTtsDisabled);
  const ttsTooltip = isTtsDisabled
    ? t('nav.ttsDisabled', 'TTS is currently disabled (Click to activate Local TTS)')
    : isTtsChecking
    ? t('nav.ttsChecking', { label: status.tts.label || 'TTS' })
    : isTtsOnline
    ? t('nav.ttsReady', { label: status.tts.label || 'TTS' })
    : t('nav.ttsDisconnected', { label: status.tts.label || 'TTS' });

  // Anki state
  const isAnkiChecking = status.anki.state === 'checking' || !!status.anki.checking;
  const isAnkiOnline = status.anki.state === 'connected' || (!isAnkiChecking && !!status.anki.connected);
  const ankiDotClass = getStatusDotClass(isAnkiChecking, isAnkiOnline);
  const ankiTooltip = isAnkiChecking
    ? t('nav.ankiChecking')
    : isAnkiOnline
    ? t('nav.ankiConnected', { version: status.anki.version ? `(v${status.anki.version})` : '' })
    : t('nav.ankiDisconnected');

  const isGlobalChecking = !!status.isChecking || isAiChecking || isTtsChecking || isAnkiChecking;

  const handleNavKeyDown = (e: React.KeyboardEvent<HTMLElement>) => {
    const buttons = Array.from(e.currentTarget.querySelectorAll('button[data-nav-tab]')) as HTMLButtonElement[];
    const activeIndex = buttons.indexOf(document.activeElement as HTMLButtonElement);
    if (activeIndex === -1) return;

    const nextKey = isRTL ? 'ArrowLeft' : 'ArrowRight';
    const prevKey = isRTL ? 'ArrowRight' : 'ArrowLeft';

    if (e.key === nextKey) {
      e.preventDefault();
      buttons[(activeIndex + 1) % buttons.length]?.focus();
    } else if (e.key === prevKey) {
      e.preventDefault();
      buttons[(activeIndex - 1 + buttons.length) % buttons.length]?.focus();
    } else if (e.key === 'Home') {
      e.preventDefault();
      buttons[0]?.focus();
    } else if (e.key === 'End') {
      e.preventDefault();
      buttons[buttons.length - 1]?.focus();
    }
  };

  if (!isVisible) return null;

  return (
    <header
      onMouseEnter={onMouseEnter}
      onMouseLeave={onMouseLeave}
      className="sticky top-0 z-40 w-full h-12 select-none bg-surface border-b border-line transition-[background-color,border-color] duration-150"
    >
      <div className="h-full w-full flex items-center justify-between gap-2 px-3 sm:px-5">
        {/* Brand Identity + Primary Navigation */}
        <div className="flex items-center gap-2.5 sm:gap-3 min-w-0 flex-1">
          <div className="flex items-center gap-2 shrink-0" aria-hidden="true">
            <svg
              width="18"
              height="18"
              viewBox="0 0 20 20"
              fill="none"
              className="text-accent shrink-0"
            >
              <rect
                x="4.5"
                y="2.5"
                width="13"
                height="10.5"
                rx="2"
                className="stroke-line-strong fill-subtle"
                strokeWidth="1.4"
              />
              <rect
                x="2.5"
                y="6"
                width="13"
                height="11"
                rx="2"
                className="fill-surface"
                stroke="currentColor"
                strokeWidth="1.6"
              />
              <path
                d="M5.5 10.25H12.5"
                stroke="currentColor"
                strokeWidth="1.5"
                strokeLinecap="round"
              />
              <path
                d="M5.5 13.25H9.5"
                className="stroke-ink-muted"
                strokeWidth="1.4"
                strokeLinecap="round"
              />
            </svg>
            <span className="hidden md:inline text-[length:var(--type-body)] font-semibold tracking-[-0.02em] text-ink">
              CardMark
            </span>
          </div>

          <div className="hidden md:block h-4 w-px bg-line shrink-0" aria-hidden="true" />

          <nav
            aria-label="Primary"
            onKeyDown={handleNavKeyDown}
            className="h-12 flex items-center gap-1 min-w-0 flex-1 overflow-x-auto no-scrollbar"
          >
            {NAV_ITEMS.map(({ id, labelKey, Icon }) => {
              const isActive = currentTab === id;
              return (
                <button
                  key={id}
                  type="button"
                  data-nav-tab={id}
                  onClick={() => onSelectTab(id)}
                  aria-current={isActive ? 'page' : undefined}
                  className={`relative h-8 px-2.5 sm:px-3 rounded-[var(--radius-sm)] text-[length:var(--type-sm)] whitespace-nowrap shrink-0 flex items-center gap-1.5 cursor-pointer transition-[background-color,color] duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40 ${
                    isActive
                      ? 'bg-subtle text-ink font-semibold after:content-[\'\'] after:absolute after:inset-x-2.5 after:-bottom-[7px] after:h-[2px] after:bg-accent after:rounded-full'
                      : 'text-ink-secondary hover:text-ink hover:bg-subtle/60 font-medium'
                  }`}
                >
                  <Icon className={`w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0 ${isActive ? 'text-accent' : ''}`} />
                  <span>{t(labelKey)}</span>
                </button>
              );
            })}
          </nav>
        </div>

        {/* Service Status & Shell Utilities */}
        <div className="flex items-center gap-1 sm:gap-1.5 shrink-0">
          {/* Quiet Inline Service Indicators (Anki | AI | TTS) */}
          <div className="flex items-center gap-1.5 sm:gap-2 px-1.5 sm:px-2 h-8">
            {/* 1. Anki Status */}
            <div
              className="flex items-center gap-1.5 px-1 h-7 text-[length:var(--type-sm)] text-ink-secondary"
              title={ankiTooltip}
              aria-label={ankiTooltip}
            >
              <span className={`w-1.5 h-1.5 rounded-full shrink-0 transition-colors duration-150 ${ankiDotClass}`} />
              <span className="hidden lg:inline font-medium">Anki</span>
            </div>

            {/* 2. AI Status */}
            <div
              className="flex items-center gap-1.5 px-1 h-7 text-[length:var(--type-sm)] text-ink-secondary"
              title={aiTooltip}
              aria-label={aiTooltip}
            >
              <span className={`w-1.5 h-1.5 rounded-full shrink-0 transition-colors duration-150 ${aiDotClass}`} />
              <span className="hidden lg:inline font-medium">
                {isAiDisabled ? 'AI: Off' : 'AI'}
              </span>
            </div>

            {/* 3. TTS Toggle & Status */}
            <button
              type="button"
              onClick={onToggleTts}
              className="group flex items-center gap-1.5 px-1.5 h-7 rounded-[var(--radius-sm)] text-[length:var(--type-sm)] text-ink-secondary hover:text-ink hover:bg-subtle transition-[background-color,color] duration-150 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40"
              title={ttsTooltip}
              aria-label={ttsTooltip}
              aria-pressed={!isTtsDisabled}
            >
              <span className={`w-1.5 h-1.5 rounded-full shrink-0 transition-colors duration-150 ${ttsDotClass}`} />
              <span className="hidden lg:inline font-medium">
                {isTtsDisabled ? 'TTS: Off' : 'TTS'}
              </span>
            </button>
          </div>

          <div className="h-4 w-px bg-line mx-0.5" aria-hidden="true" />

          {/* Manual Status Refresh */}
          <button
            type="button"
            onClick={onRefreshStatus}
            title={isGlobalChecking ? t('nav.checkingStatus') : t('nav.refreshStatus')}
            aria-label={isGlobalChecking ? t('nav.checkingStatus') : t('nav.refreshStatus')}
            disabled={isGlobalChecking}
            className="w-8 h-8 rounded-[var(--radius-sm)] flex items-center justify-center text-ink-secondary hover:text-ink hover:bg-subtle transition-[background-color,color] duration-150 cursor-pointer disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40"
          >
            <RefreshCw className={`w-4 h-4 ${isGlobalChecking ? 'animate-spin text-accent' : ''}`} />
          </button>

          {/* App Theme Toggle */}
          <button
            type="button"
            onClick={() => themeContext.toggleTheme()}
            title={isDark ? t('nav.switchToLight') : t('nav.switchToDark')}
            aria-label={isDark ? t('nav.switchToLight') : t('nav.switchToDark')}
            className="w-8 h-8 rounded-[var(--radius-sm)] flex items-center justify-center text-ink-secondary hover:text-ink hover:bg-subtle transition-[background-color,color] duration-150 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40"
          >
            {isDark ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
          </button>
        </div>
      </div>
    </header>
  );
};
