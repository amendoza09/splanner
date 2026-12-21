import axios from 'axios';
import { clearWeatherLocation, getWeather, getWeatherPlace, setWeatherZip } from './api';

jest.mock('axios', () => ({ __esModule: true, default: { create: () => ({}), get: jest.fn() } }));

const NEW_YORK = { data: { places: [{ 'place name': 'New York City', 'state abbreviation': 'NY', latitude: '40.7484', longitude: '-73.9967' }] } };
const CHICAGO = { data: { places: [{ 'place name': 'Chicago', 'state abbreviation': 'IL', latitude: '41.8858', longitude: '-87.6181' }] } };
const grid = (gridId) => ({ data: { properties: { gridId, gridX: 1, gridY: 2 } } });
const FORECAST = { data: { properties: { periods: [] } } };
const urls = () => axios.get.mock.calls.map(([url]) => url);

beforeEach(() => localStorage.clear());

test('a ZIP code sets the forecast location without asking for geolocation', async () => {
  axios.get.mockResolvedValueOnce(NEW_YORK).mockResolvedValueOnce(grid('OKX')).mockResolvedValueOnce(FORECAST);
  await setWeatherZip('10001');
  expect(getWeatherPlace()).toBe('New York City, NY');
  await expect(getWeather()).resolves.toEqual(FORECAST.data);
  expect(urls()[1]).toBe('https://api.weather.gov/points/40.7484,-73.9967');
  expect(urls()[2]).toContain('/gridpoints/OKX/1,2/');
});

test('changing the ZIP code does not reuse the old forecast area', async () => {
  axios.get.mockResolvedValueOnce(NEW_YORK).mockResolvedValueOnce(grid('OKX')).mockResolvedValueOnce(FORECAST);
  await setWeatherZip('10001');
  await getWeather();
  axios.get.mockResolvedValueOnce(CHICAGO).mockResolvedValueOnce(grid('LOT')).mockResolvedValueOnce(FORECAST);
  await setWeatherZip('60601');
  await getWeather();
  expect(urls().pop()).toContain('/gridpoints/LOT/');
});

test('an unknown ZIP code rejects and keeps the current location', async () => {
  axios.get.mockResolvedValueOnce(NEW_YORK);
  await setWeatherZip('10001');
  axios.get.mockRejectedValueOnce({ response: { status: 404 } });
  await expect(setWeatherZip('00000')).rejects.toBeDefined();
  expect(getWeatherPlace()).toBe('New York City, NY');
});

test('clearing the location forgets the place', async () => {
  axios.get.mockResolvedValueOnce(NEW_YORK);
  await setWeatherZip('10001');
  clearWeatherLocation();
  expect(getWeatherPlace()).toBeNull();
});
