import { BrandConfig, AssetDownloadResult } from './types';
import { Storage } from './Storage';

const DEFAULT_TIMEOUT_MS = 15_000;
const MAX_ASSET_BYTES = 10 * 1024 * 1024; // 10 MB

function assertValidHttpsUrl(rawUrl: string): URL {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl);
  } catch {
    throw new Error(`Invalid URL: ${rawUrl}`);
  }
  if (parsed.protocol !== 'https:') {
    throw new Error(`Only HTTPS URLs are allowed for remote branding assets: ${rawUrl}`);
  }
  return parsed;
}

function isValidBrandConfig(value: unknown): value is BrandConfig {
  if (!value || typeof value !== 'object') {
    return false;
  }
  const obj = value as Record<string, unknown>;
  if (typeof obj.id !== 'string' || typeof obj.appName !== 'string') {
    return false;
  }
  if (!obj.theme || typeof obj.theme !== 'object') {
    return false;
  }
  const theme = obj.theme as Record<string, unknown>;
  return (
    typeof theme.primaryColor === 'string' &&
    typeof theme.secondaryColor === 'string' &&
    typeof theme.backgroundColor === 'string' &&
    typeof theme.textColor === 'string'
  );
}

export class AppIconManager {
  private static currentBrand: BrandConfig | null = null;
  private static readonly STORAGE_KEY = '@krishnavm/dynamic_app_icon/active_brand_config';

  static async setBrand(_brandId: string, config: BrandConfig): Promise<void> {
    this.currentBrand = config;
    await Storage.setItem(this.STORAGE_KEY, JSON.stringify(config));
  }

  static async fetchRemoteBrand(
    url: string,
    headers?: Record<string, string>
  ): Promise<BrandConfig> {
    assertValidHttpsUrl(url);
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), DEFAULT_TIMEOUT_MS);

    try {
      const response = await fetch(url, { headers, signal: controller.signal });
      if (!response.ok) {
        throw new Error(`HTTP ${response.status}: ${response.statusText}`);
      }
      const config: unknown = await response.json();
      if (!isValidBrandConfig(config)) {
        throw new Error('Remote brand response failed BrandConfig schema validation.');
      }
      return config;
    } catch (error) {
      if (typeof __DEV__ !== 'undefined' && __DEV__) {
        console.error('[AppIconManager] Failed to fetch remote config:', error);
      }
      throw error;
    } finally {
      clearTimeout(timer);
    }
  }

  static async restoreBrand(): Promise<void> {
    const saved = await Storage.getItem(this.STORAGE_KEY);
    if (saved) {
      try {
        const parsed: unknown = JSON.parse(saved);
        if (isValidBrandConfig(parsed)) {
          this.currentBrand = parsed;
        } else {
          await Storage.removeItem(this.STORAGE_KEY);
        }
      } catch {
        if (typeof __DEV__ !== 'undefined' && __DEV__) {
          console.warn('[AppIconManager] Stored brand config was corrupt — clearing.');
        }
        await Storage.removeItem(this.STORAGE_KEY);
      }
    }
  }

  static getBrand(): BrandConfig | null {
    return this.currentBrand;
  }

  static async resetBrand(): Promise<void> {
    this.currentBrand = null;
    await Storage.removeItem(this.STORAGE_KEY);
  }

  /**
   * Downloads remote HTTPS asset URLs to the app's cache directory.
   */
  static async downloadAssets(urls: string[]): Promise<AssetDownloadResult[]> {
    return Promise.all(
      urls.map(async (url): Promise<AssetDownloadResult> => {
        try {
          assertValidHttpsUrl(url);
          const api = tryGetExpoFileSystem();
          if (api) {
            const { File, Paths, Directory } = api;
            const cacheDir = new Directory(Paths.cache, 'dynamic-app-icon');
            const downloaded = await File.downloadFileAsync(url, cacheDir, {
              idempotent: true,
            });
            return { success: true, filePath: downloaded.uri };
          }

          const controller = new AbortController();
          const timer = setTimeout(() => controller.abort(), DEFAULT_TIMEOUT_MS);
          try {
            const res = await fetch(url, { signal: controller.signal });
            if (!res.ok) {
              return { success: false, error: `HTTP ${res.status} fetching ${url}` };
            }
            const contentLength = res.headers?.get?.('content-length');
            if (contentLength && Number(contentLength) > MAX_ASSET_BYTES) {
              return {
                success: false,
                error: `Asset exceeds maximum allowed size (${MAX_ASSET_BYTES} bytes): ${url}`,
              };
            }
            return { success: true, filePath: url };
          } finally {
            clearTimeout(timer);
          }
        } catch (err) {
          const message = err instanceof Error ? err.message : String(err);
          return { success: false, error: message };
        }
      })
    );
  }

  static async prefetchAssets(urls: string[]): Promise<void> {
    const results = await this.downloadAssets(urls);
    const failed = results.filter((r) => !r.success);
    if (failed.length > 0 && typeof __DEV__ !== 'undefined' && __DEV__) {
      console.warn(
        `[AppIconManager] ${failed.length}/${urls.length} assets failed to prefetch.`,
        failed.map((r) => r.error)
      );
    }
  }
}

export const BrandManager = AppIconManager;

function tryGetExpoFileSystem(): {
  File: {
    downloadFileAsync: (
      url: string,
      destination: { [key: string]: unknown },
      options?: { idempotent?: boolean }
    ) => Promise<{ uri: string }>;
  };
  Paths: { cache: string };
  Directory: new (base: string, name: string) => { [key: string]: unknown };
} | null {
  try {
    const { File, Paths, Directory } = require('expo-file-system') as {
      File: {
        downloadFileAsync: (
          url: string,
          destination: { [key: string]: unknown },
          options?: { idempotent?: boolean }
        ) => Promise<{ uri: string }>;
      };
      Paths: { cache: string };
      Directory: new (base: string, name: string) => { [key: string]: unknown };
    };
    if (!Paths || !Paths.cache) {
      return null;
    }
    return { File, Paths, Directory };
  } catch {
    return null;
  }
}
