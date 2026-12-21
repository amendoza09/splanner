const loadWithUserAgent = (userAgent) => {
  jest.resetModules();
  jest.spyOn(window.navigator, 'userAgent', 'get').mockReturnValue(userAgent);
  return require('./platform');
};

afterEach(() => jest.restoreAllMocks());

test('a browser shows the website', () => {
  const platform = loadWithUserAgent('Mozilla/5.0 (X11; Linux aarch64) Chrome/142.0.0.0 Safari/537.36');
  expect(platform.isDesktopApp).toBe(false);
  expect(platform.showWebsite).toBe(true);
});

test('the Electron app skips the website', () => {
  const platform = loadWithUserAgent('Mozilla/5.0 (X11; Linux aarch64) Splanner/1.2.3 Chrome/142.0.0.0 Electron/39.2.7 Safari/537.36');
  expect(platform.isDesktopApp).toBe(true);
  expect(platform.showWebsite).toBe(false);
});
