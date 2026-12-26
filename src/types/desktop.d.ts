export interface DesktopUpdaterStatus {
  state: 'idle' | 'checking' | 'downloading' | 'latest' | 'ready' | 'error';
  version?: string;
  percent?: number;
  message: string;
}

export interface DesktopUpdaterAPI {
  isDesktop: boolean;
  getVersion: () => Promise<string>;
  checkForUpdates: () => Promise<{ ok: boolean; message?: string }>;
  installUpdate: () => Promise<void>;
  onStatus: (callback: (payload: DesktopUpdaterStatus) => void) => () => void;
}

declare global {
  interface Window {
    desktopUpdater?: DesktopUpdaterAPI;
  }
}
