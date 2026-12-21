import axios from 'axios';
import { getServerUrl, isSplannerServer, normalizeServerUrl, saveServerUrl, clearServerUrl } from './server';
import * as platform from './platform';

jest.mock('axios', () => ({ __esModule: true, default: { get: jest.fn() } }));
jest.mock('./platform', () => ({ __esModule: true, canChangeServer: true }));

beforeEach(() => {
  localStorage.clear();
  platform.canChangeServer = true;
});

test.each([
  ['192.168.1.20:8000', 'http://192.168.1.20:8000'],
  ['localhost:8000', 'http://localhost:8000'],
  ['raspberrypi.local:8000', 'http://raspberrypi.local:8000'],
  ['raspberrypi:8000', 'http://raspberrypi:8000'],
  ['calendar.example.com', 'https://calendar.example.com'],
  ['http://calendar.example.com', 'http://calendar.example.com'],
  ['  https://calendar.example.com/  ', 'https://calendar.example.com'],
  ['', null],
  ['not an address', null],
  ['ftp://example.com', null],
  ['file:///etc/hosts', null],
])('normalizes %j to %j', (input, expected) => {
  expect(normalizeServerUrl(input)).toBe(expected);
});

test('uses the saved server until it is cleared', () => {
  const original = getServerUrl();
  saveServerUrl('http://192.168.1.20:8000');
  expect(getServerUrl()).toBe('http://192.168.1.20:8000');
  clearServerUrl();
  expect(getServerUrl()).toBe(original);
});

test('the website ignores a saved server', () => {
  saveServerUrl('http://192.168.1.20:8000');
  platform.canChangeServer = false;
  expect(getServerUrl()).not.toBe('http://192.168.1.20:8000');
});

test('recognizes a Splanner server and rejects anything else', async () => {
  axios.get.mockResolvedValueOnce({ data: { detail: 'Group not found' } });
  await expect(isSplannerServer('http://a')).resolves.toBe(true);
  axios.get.mockResolvedValueOnce({ data: '<h1>Not Found</h1>' });
  await expect(isSplannerServer('http://a')).resolves.toBe(false);
  axios.get.mockRejectedValueOnce(new Error('Network Error'));
  await expect(isSplannerServer('http://a')).resolves.toBe(false);
});
