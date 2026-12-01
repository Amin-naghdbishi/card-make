import React, { createContext, useContext, useMemo } from 'react';
import {
  CardAudioSelection,
  NormalizedAudioSelection,
  TTSConfig,
  ttsConfigToAudioSelection,
} from '../types';

export interface AudioSettingsContextValue {
  ttsConfig?: TTSConfig;
  audioSelection: NormalizedAudioSelection;
  toggleAudioVariant: (variant: keyof CardAudioSelection, explicitValue?: boolean) => void;
  updateTtsConfig: (updater: Partial<TTSConfig> | ((prev: TTSConfig) => TTSConfig)) => void;
}

const defaultAudioSelection = ttsConfigToAudioSelection(undefined);

const AudioSettingsContext = createContext<AudioSettingsContextValue>({
  ttsConfig: undefined,
  audioSelection: defaultAudioSelection,
  toggleAudioVariant: () => {},
  updateTtsConfig: () => {},
});

export interface AudioSettingsProviderProps {
  ttsConfig: TTSConfig;
  onToggleVariant: (variant: keyof CardAudioSelection, explicitValue?: boolean) => void;
  onUpdateTtsConfig: (updater: Partial<TTSConfig> | ((prev: TTSConfig) => TTSConfig)) => void;
  children: React.ReactNode;
}

export const AudioSettingsProvider: React.FC<AudioSettingsProviderProps> = ({
  ttsConfig,
  onToggleVariant,
  onUpdateTtsConfig,
  children,
}) => {
  const audioSelection = useMemo(() => ttsConfigToAudioSelection(ttsConfig), [ttsConfig]);

  const value = useMemo<AudioSettingsContextValue>(
    () => ({
      ttsConfig,
      audioSelection,
      toggleAudioVariant: onToggleVariant,
      updateTtsConfig: onUpdateTtsConfig,
    }),
    [ttsConfig, audioSelection, onToggleVariant, onUpdateTtsConfig]
  );

  return <AudioSettingsContext.Provider value={value}>{children}</AudioSettingsContext.Provider>;
};

export function useAudioSettings(): AudioSettingsContextValue {
  return useContext(AudioSettingsContext);
}
