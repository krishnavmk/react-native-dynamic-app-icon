import { DynamicAppIcon, Branding } from '../DynamicAppIcon';
import { AppIconManager, BrandManager } from '../AppIconManager';
import { IconManager } from '../IconManager';
import { ThemeManager } from '../ThemeManager';
import { Storage } from '../Storage';

describe('@krishnavm/react-native-dynamic-app-icon', () => {
  afterEach(() => {
    jest.clearAllMocks();
    jest.restoreAllMocks();
  });

  it('should set and get the brand correctly using DynamicAppIcon', async () => {
    const mockBrand = {
      id: 'test-brand',
      appName: 'Test App',
      theme: {
        primaryColor: '#000',
        secondaryColor: '#111',
        backgroundColor: '#fff',
        textColor: '#222',
      },
    };

    await DynamicAppIcon.setBrand('test-brand', mockBrand);
    const retrievedBrand = DynamicAppIcon.getBrand();

    expect(retrievedBrand).toEqual(mockBrand);
  });

  it('should maintain backward compatibility with Branding alias', () => {
    expect(Branding).toBe(DynamicAppIcon);
    expect(BrandManager).toBe(AppIconManager);
  });

  it('should reset the brand', async () => {
    await DynamicAppIcon.resetBrand();
    expect(DynamicAppIcon.getBrand()).toBeNull();
  });

  it('should call IconManager when changing icon', async () => {
    const iconSpy = jest.spyOn(IconManager, 'changeIcon').mockResolvedValue(true);
    const result = await DynamicAppIcon.changeIcon('new-icon');

    expect(iconSpy).toHaveBeenCalledWith('new-icon');
    expect(result).toBe(true);
  });

  it('should call IconManager when restoring default icon', async () => {
    const restoreSpy = jest.spyOn(IconManager, 'restoreDefaultIcon').mockResolvedValue(true);
    const result = await DynamicAppIcon.restoreDefaultIcon();

    expect(restoreSpy).toHaveBeenCalled();
    expect(result).toBe(true);
  });

  it('should call IconManager when getting current icon', async () => {
    const getSpy = jest.spyOn(IconManager, 'getCurrentIcon').mockResolvedValue('orange');
    const result = await DynamicAppIcon.getCurrentIcon();

    expect(getSpy).toHaveBeenCalled();
    expect(result).toBe('orange');
  });

  it('should persist and restore theme mode', async () => {
    await DynamicAppIcon.setTheme('dark');
    expect(DynamicAppIcon.getTheme()).toBe('dark');

    await ThemeManager.restoreTheme();
    expect(DynamicAppIcon.getTheme()).toBe('dark');
  });

  it('should clear corrupt stored brand JSON on restoreBrand', async () => {
    await Storage.setItem('@krishnavm/dynamic_app_icon/active_brand_config', '{invalid-json');
    await AppIconManager.resetBrand();
    await Storage.setItem('@krishnavm/dynamic_app_icon/active_brand_config', '{invalid-json');
    await AppIconManager.restoreBrand();
    expect(AppIconManager.getBrand()).toBeNull();
  });

  it('should reject non-HTTPS URLs in downloadAssets and fetchRemoteBrand', async () => {
    const results = await AppIconManager.downloadAssets(['http://insecure.example.com/logo.png']);
    expect(results[0].success).toBe(false);
    expect(results[0].error).toContain('HTTPS');

    await expect(
      AppIconManager.fetchRemoteBrand('http://insecure.example.com/brand.json')
    ).rejects.toThrow('HTTPS');
  });

  it('should fall back to validating remote HTTPS assets when expo-file-system is unavailable', async () => {
    const fetchSpy = jest
      .spyOn(globalThis as any, 'fetch')
      .mockImplementation(async () => ({ ok: true, headers: new Map() } as any));

    const results = await AppIconManager.downloadAssets(['https://example.com/logo.png']);

    expect(fetchSpy).toHaveBeenCalledWith(
      'https://example.com/logo.png',
      expect.objectContaining({ signal: expect.anything() })
    );
    expect(results).toEqual([
      {
        success: true,
        filePath: 'https://example.com/logo.png',
      },
    ]);
  });
});
