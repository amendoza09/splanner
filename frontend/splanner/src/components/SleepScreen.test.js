import { act } from 'react';
import { createRoot } from 'react-dom/client';
import SleepScreen from './SleepScreen';

let root, container, state, listener;

const change = (patch) => { state = { ...state, ...patch }; listener?.(state); };
const layer = () => container.querySelector('[data-testid="sleep-layer"]');
const fire = (target, type) => act(() => {
  target.dispatchEvent(new MouseEvent(type, { bubbles: true, cancelable: true }));
});
const pass = (ms) => act(() => { jest.advanceTimersByTime(ms); });
const render = (initial) => {
  state = { brightness: 100, sleepMinutes: 1, asleep: false, hardware: true, ...initial };
  act(() => root.render(<SleepScreen />));
};

beforeEach(() => {
  global.IS_REACT_ACT_ENVIRONMENT = true;
  jest.useFakeTimers();
  window.splannerDisplay = {
    getState: () => state,
    setAsleep: (asleep) => change({ asleep }),
    onChange: (cb) => { listener = cb; return () => { listener = null; }; },
  };
  container = document.body.appendChild(document.createElement('div'));
  root = createRoot(container);
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
  delete window.splannerDisplay;
  jest.useRealTimers();
});

test('sleeps after the timeout, counted from the last touch', () => {
  render();
  pass(50000);
  fire(window, 'pointerdown');
  pass(50000);
  expect(state.asleep).toBe(false);
  pass(10000);
  expect(state.asleep).toBe(true);
  expect(layer()).not.toBeNull();
});

test('never sleeps when the timer is off', () => {
  render({ sleepMinutes: 0 });
  pass(24 * 60 * 60 * 1000);
  expect(state.asleep).toBe(false);
});

test('the wake-up tap stays covered until its click has passed', () => {
  render({ asleep: true });
  fire(layer(), 'pointerdown');
  expect(state.asleep).toBe(false);
  pass(5000);
  expect(layer()).not.toBeNull();
  fire(layer(), 'pointerup');
  expect(layer()).not.toBeNull();
  pass(400);
  expect(layer()).toBeNull();
});

test('a key wakes the screen without typing', () => {
  render({ asleep: true });
  const key = new KeyboardEvent('keydown', { key: 'a', cancelable: true });
  act(() => { window.dispatchEvent(key); });
  expect(state.asleep).toBe(false);
  expect(key.defaultPrevented).toBe(true);
});

test('dims in the page only when there is no backlight', () => {
  render({ brightness: 40, hardware: false });
  expect(container.querySelector('[data-testid="dim-layer"]').style.opacity).toBe('0.6');
  act(() => change({ hardware: true }));
  expect(container.querySelector('[data-testid="dim-layer"]')).toBeNull();
});

test('renders nothing on the website', () => {
  delete window.splannerDisplay;
  act(() => root.render(<SleepScreen />));
  expect(container.innerHTML).toBe('');
});
