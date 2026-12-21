import { eachDayOfInterval, format } from 'date-fns';
import {
  NO_REPEAT, describeRepeat, editScopes, expandEvents, formToRepeat, nthDate, occursOn, repeatError, repeatToForm,
} from './recurrence';

const rule = (freq, extra) => ({ freq, interval: 1, days: null, until: null, ...extra });
const form = (preset, extra) => ({ ...NO_REPEAT, preset, ...extra });
const range = (start, end) => eachDayOfInterval({ start: new Date(`${start}T00:00:00`), end: new Date(`${end}T00:00:00`) });
const datesOf = (repeat, start, from, to) =>
  range(from, to).map(d => format(d, 'yyyy-MM-dd')).filter(key => occursOn(repeat, start, key)).map(key => key.slice(5));

// The same cases as test_repeat_rules in backend/tests/test_api.py.
describe('occursOn', () => {
  test.each([
    [rule('daily', { interval: 3 }), '2026-03-06', '2026-03-01', '2026-03-14', ['03-06', '03-09', '03-12']],
    [rule('daily', { until: '2026-03-08' }), '2026-03-06', '2026-03-01', '2026-03-14', ['03-06', '03-07', '03-08']],
    [rule('weekly', { interval: 2, days: [1, 5] }), '2026-03-06', '2026-03-01', '2026-03-28', ['03-06', '03-16', '03-20']],
    [rule('monthly'), '2026-01-31', '2026-01-01', '2026-05-05', ['01-31', '03-31']],
    [rule('monthly', { interval: 2 }), '2026-01-15', '2026-01-01', '2026-05-05', ['01-15', '03-15']],
    [rule('yearly'), '2024-02-29', '2025-01-01', '2028-12-30', ['02-29']],
    [rule('yearly', { interval: 2 }), '2025-12-25', '2025-01-01', '2027-12-26', ['12-25', '12-25']],
  ])('%j from %s', (repeat, start, from, to, expected) => {
    expect(datesOf(repeat, start, from, to)).toEqual(expected);
  });
});

describe('expandEvents', () => {
  const event = {
    event_id: 7, start_time: '2026-03-01T09:00:00', end_time: '2026-03-01T10:30:00', repeat: rule('weekly', { days: [0] }), skips: [],
  };

  test('keeps the time of day across a daylight-saving change', () => {
    const [shown] = expandEvents([event], range('2026-03-08', '2026-03-14'));
    expect(shown).toMatchObject({
      event_id: 7, occurrence: '2026-03-08', start_time: '2026-03-08T09:00:00', end_time: '2026-03-08T10:30:00',
    });
  });

  test('leaves out skipped dates', () => {
    expect(expandEvents([{ ...event, skips: ['2026-03-08'] }], range('2026-03-08', '2026-03-14'))).toEqual([]);
  });

  test('passes ordinary events through, including from a server without repeats', () => {
    const plain = { event_id: 1, start_time: '2026-03-01T09:00:00', end_time: '2026-03-01T10:00:00' };
    expect(expandEvents([plain], range('2026-03-08', '2026-03-14'))).toEqual([plain]);
  });
});

describe('the repeat form', () => {
  test('presets become rules for the chosen date', () => {
    expect(formToRepeat(form('none'), '2026-03-17')).toBeNull();
    expect(formToRepeat(form('weekly'), '2026-03-17')).toEqual(rule('weekly', { days: [2] }));
    expect(formToRepeat(form('weekdays'), '2026-03-17')).toEqual(rule('weekly', { days: [1, 2, 3, 4, 5] }));
    expect(formToRepeat(form('monthly'), '2026-03-17')).toEqual(rule('monthly'));
  });

  test.each([
    rule('daily'), rule('weekly', { days: [2] }), rule('weekly', { days: [1, 2, 3, 4, 5] }),
    rule('weekly', { interval: 2, days: [2, 4] }), rule('yearly', { until: '2030-01-01' }),
  ])('a saved rule reopens unchanged: %j', (repeat) => {
    expect(formToRepeat(repeatToForm(repeat, '2026-03-17'), '2026-03-17')).toEqual(repeat);
  });

  test('moving the event moves its own weekday but not the others', () => {
    const opened = repeatToForm(rule('weekly', { days: [2, 4] }), '2026-03-17');
    expect(formToRepeat(opened, '2026-03-18').days).toEqual([3, 4]);
  });

  test.each([
    [rule('daily', { interval: 2 }), '2026-03-17', 3, '2026-03-21'],
    [rule('weekly', { days: [2, 4] }), '2026-03-17', 3, '2026-03-24'],
    [rule('monthly'), '2026-01-31', 3, '2026-05-31'],
    [rule('monthly'), '2026-11-15', 3, '2027-01-15'],
    [rule('yearly'), '2024-02-29', 2, '2028-02-29'],
  ])('the last date of %j', (repeat, start, count, expected) => {
    expect(nthDate(repeat, start, count)).toBe(expected);
  });

  test('explains what is wrong', () => {
    const check = (f, end = '2026-03-17') => repeatError(f, '2026-03-17', end);
    expect(check(form('none'), '2026-03-19')).toBeNull();
    expect(check(form('daily'))).toBeNull();
    expect(check(form('daily'), '2026-03-18')).toMatch(/same day/);
    expect(check(form('custom', { interval: '0' }))).toMatch(/1 to 99/);
    expect(check(form('daily', { end: 'on' }))).toMatch(/Choose/);
    expect(check(form('daily', { end: 'on', until: '2026-03-16' }))).toMatch(/before/);
    expect(check(form('daily', { end: 'after', count: '' }))).toMatch(/times/);
  });
});

test('describeRepeat', () => {
  expect(describeRepeat(rule('weekly', { days: [2, 4] }), '2026-03-17')).toBe('Every week on Tue, Thu');
  expect(describeRepeat(rule('monthly', { interval: 3, until: '2027-01-05' }), '2026-03-17'))
    .toBe('Every 3 months on the 17th, until Jan 5, 2027');
});

describe('editScopes', () => {
  const saved = rule('weekly', { days: [2, 4] });
  const opened = repeatToForm(saved, '2026-03-17');
  const scopes = (changes, newKey = '2026-03-17') => editScopes(saved, { ...opened, ...changes }, '2026-03-17', newKey);

  test('offers every choice when the date and rule are the same', () => {
    expect(scopes({})).toEqual(['one', 'following', 'all']);
  });
  test('a new date cannot apply to all', () => {
    expect(scopes({}, '2026-03-18')).toEqual(['one', 'following']);
  });
  test('a new rule applies from this date on', () => {
    expect(scopes({ preset: 'daily' })).toEqual(['following']);
    expect(scopes({ preset: 'none' })).toEqual(['following']);
  });
  test('a new end date can apply to all', () => {
    expect(scopes({ end: 'on', until: '2026-06-01' })).toEqual(['following', 'all']);
  });
});
