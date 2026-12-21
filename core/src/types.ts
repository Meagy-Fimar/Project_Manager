export type ThemeMode = "warm" | "dark";
export type ShortcutType = "app" | "url";
export type FolderGridMode = "phone-4" | "phone-9";
export type SoftwareViewMode = "category" | "explorer-icons" | "explorer-list";

export interface AppSettings {
  theme: ThemeMode;
  autoStart: boolean;
  lowPowerEnabled: boolean;
  softwareView: SoftwareViewMode;
  showBundlesBar: boolean;
  defaultBrowser: string;
}

export interface ShortcutItem {
  id: string;
  name: string;
  type: ShortcutType;
  code: string;
  color: string;
  iconImage?: string;
  desc: string;
  path: string;
  pinned?: boolean;
}

export interface ImportedShortcutInfo {
  name: string;
  path: string;
  desc: string;
  iconDataUrl?: string;
  cachedIconPath?: string;
}

export interface FolderModule {
  id: string;
  name: string;
  grid: FolderGridMode;
  category: ShortcutType;
  itemIds: string[];
}

export interface LaunchBundle {
  id: string;
  icon: string;
  name: string;
  desc: string;
  itemIds: string[];
}

export interface PluginManifest {
  id: string;
  name: string;
  version: string;
  description: string;
  entry: string;
  enabled: boolean;
  folder?: string;
}

export interface WorkspacePayload {
  settings: AppSettings;
  shortcuts: ShortcutItem[];
  folders: FolderModule[];
  bundles: LaunchBundle[];
  plugins: PluginManifest[];
  rootPath: string;
}
