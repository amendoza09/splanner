import fs from 'fs';
import os from 'os';
import path from 'path';
import { createDisplay } from '../display';

let dir, root, stateFile, light;
const raw = () => Number(fs.readFileSync(light, 'utf8'));
const open = () => createDisplay({ stateFile, backlightRoot: root });

beforeEach(() => {
  dir = fs.mkdtempSync(path.join(os.tmpdir(), 'splanner-'));
  root = path.join(dir, 'backlight');
  stateFile = path.join(dir, 'display.json');
  light = path.join(root, '10-0045', 'brightness');
  fs.mkdirSync(path.dirname(light), { recursive: true });
  fs.writeFileSync(light, '255\n');
  fs.writeFileSync(path.join(root, '10-0045', 'max_brightness'), '255\n');
});

afterEach(() => fs.rmSync(dir, { recursive: true, force: true }));

test('never sleeps by default and keeps the current brightness', () => {
  fs.writeFileSync(light, '128\n');
  expect(open().getState()).toEqual({ brightness: 50, sleepMinutes: 0, asleep: false, hardware: true });
});

test('sleep turns the light off and wake restores it', () => {
  const display = open();
  display.setBrightness(40);
  display.setAsleep(true);
  expect(raw()).toBe(0);
  display.setAsleep(false);
  expect(raw()).toBe(102);
  display.shutdown();
});

test('brightness cannot go below the minimum', () => {
  const display = open();
  display.setBrightness(0);
  expect(display.getState().brightness).toBe(10);
  expect(raw()).toBe(26);
  display.shutdown();
});

test('ignores invalid values', () => {
  const display = open();
  display.setBrightness('bright');
  display.setSleepMinutes(7);
  expect(display.getState()).toMatchObject({ brightness: 100, sleepMinutes: 0 });
});

test('quitting while asleep relights the screen and saves settings', () => {
  const display = open();
  display.setBrightness(60);
  display.setSleepMinutes(5);
  display.setAsleep(true);
  display.shutdown();
  expect(raw()).toBe(153);
  expect(open().getState()).toMatchObject({ brightness: 60, sleepMinutes: 5, asleep: false });
});

test('starting after being killed while asleep relights the screen', () => {
  fs.writeFileSync(light, '0\n');
  open();
  expect(raw()).toBe(255);
});

test('works without a backlight or a readable settings file', () => {
  fs.rmSync(root, { recursive: true });
  fs.writeFileSync(stateFile, '{oops');
  const display = open();
  display.setAsleep(true);
  expect(display.getState()).toEqual({ brightness: 100, sleepMinutes: 0, asleep: true, hardware: false });
});

test('an overnight update goes back to sleep once, and lights the screen in between', () => {
  const display = open();
  display.setSleepMinutes(5);
  display.setAsleep(true);
  display.resumeSleepAfterRestart(true);
  display.shutdown();
  expect(raw()).toBe(255);
  const updated = open();
  expect(updated.getState()).toMatchObject({ asleep: true, sleepMinutes: 5 });
  expect(raw()).toBe(0);
  expect(open().getState().asleep).toBe(false);
});
