export type Language = "chinese" | "english" | "japanese" | "korean" | "french" | "german" | "spanish" | "russian";
/** Between which languages to translate, and with which terms and extra requirements. */
export interface TranslationPreferences {
  /** The language the user reads; anything else is translated into it. */
  primaryLanguage: Language;
  /** What text in the primary language is translated into. */
  secondaryLanguage: Language;
  glossary: Array<{ source: string; target: string }>;
  instructions: string;
}
export type OcrEngineKind = "windows" | "paddle" | "cloud";
export type OcrLanguage = "auto" | "chinese" | "english";
export interface AppearancePreferences {
  theme: "system" | "light" | "dark";
  popupOpacity: number;
}
export interface TranslationResult {
  sourceText: string;
  translation: string;
  detectedLanguage: Language;
  targetLanguage: Language;
  provider: string;
  model: string;
  cached: boolean;
  phonetic?: string;
  partOfSpeech?: string;
  definitions?: string[];
  example?: string;
}

export interface AppError {
  code: string;
  message: string;
  /** Name of the settings form control the backend rejected, when there is one. */
  field?: string;
}

export interface TranslationEvent {
  requestId: number;
  status: "loading" | "success" | "error";
  sourceText?: string;
  sourceKind?: "selection" | "ocr";
  result?: TranslationResult;
  error?: AppError;
}

export interface SettingsView {
  appearance: AppearancePreferences;
  translation?: TranslationPreferences;
  provider: string;
  baseUrl: string;
  model: string;
  globalShortcut: string;
  ocrShortcut: string;
  ocrEngine: OcrEngineKind;
  ocrLanguage: OcrLanguage;
  cloudOcrBaseUrl: string;
  cloudOcrModel: string;
  apiKeyConfigured: boolean;
  cloudOcrApiKeyConfigured: boolean;
  paddleOcrInstalled: boolean;
  autoStartEnabled: boolean;
}

export interface UpdateSettings {
  appearance: AppearancePreferences;
  translation: TranslationPreferences;
  provider: string;
  baseUrl: string;
  model: string;
  globalShortcut: string;
  ocrShortcut: string;
  ocrEngine: OcrEngineKind;
  ocrLanguage: OcrLanguage;
  cloudOcrBaseUrl: string;
  cloudOcrModel: string;
  apiKey?: string;
  clearApiKey: boolean;
  cloudOcrApiKey?: string;
  clearCloudOcrApiKey: boolean;
  autoStartEnabled: boolean;
}

export interface DiagnosticsView {
  appVersion: string;
  provider: string;
  baseUrl: string;
  model: string;
  ocrEngine: OcrEngineKind;
  ocrLanguage: OcrLanguage;
  apiKeyConfigured: boolean;
  cloudOcrModel: string;
  cloudOcrApiKeyConfigured: boolean;
  paddleOcrInstalled: boolean;
  cacheEntries: number;
  historyEntries?: number;
  settingsPath: string;
  cachePath: string;
  lastError?: AppError;
  lastCapture?: CaptureDiagnostics;
}

/** What the last selection capture did: timings and yes/no answers, never any content. */
export interface CaptureDiagnostics {
  secondsAgo: number;
  totalMs: number;
  releaseWaitMs: number;
  keysReleased: boolean;
  clipboardChanged: boolean;
  textFound: boolean;
  writtenByTarget: boolean;
  clipboardRestored?: boolean | null;
}

export interface HistoryEntry {
  id: number;
  sourceText: string;
  translation: string;
  sourceLanguage: string;
  targetLanguage: string;
  provider: string;
  model: string;
  createdAt: number;
  /** When the text was last translated or looked up again. */
  usedAt?: number;
  favorite: boolean;
}

export interface SettingsBackup {
  appearance: AppearancePreferences;
  translation?: TranslationPreferences;
  schemaVersion: number;
  provider: string;
  baseUrl: string;
  model: string;
  globalShortcut: string;
  ocrShortcut: string;
  ocrEngine: OcrEngineKind;
  ocrLanguage: OcrLanguage;
  cloudOcrBaseUrl: string;
  cloudOcrModel: string;
  autoStartEnabled: boolean;
}

export interface PaddleOcrPluginStatus {
  installed: boolean;
  version: string;
  installedBytes: number;
  downloadBytes: number;
}

export type OcrRegionResult =
  | { kind: "completed"; requestId: number }
  | {
      kind: "paddle";
      requestId: number;
      imageDataUrl: string;
      detectionModelPath: string;
      recognitionModelPath: string;
    };

export interface UpdateInfo {
  currentVersion: string;
  latestVersion: string;
  updateAvailable: boolean;
  releaseUrl: string;
}
export interface UpdateProgress {
  phase: "idle" | "checking" | "available" | "downloading" | "verifying" | "ready" | "installing" | "cancelled" | "error";
  version: string;
  downloaded: number;
  total?: number;
  message: string;
  releaseNotes: string;
}
