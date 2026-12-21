-- Adds repeating events. Existing events are unchanged, and running this twice
-- is safe. Run it before deploying the 1.3.1 backend.
BEGIN;

ALTER TABLE events
  -- How often it repeats. Empty means the event doesn't repeat.
  ADD COLUMN IF NOT EXISTS repeat_freq VARCHAR(10)
    CHECK (repeat_freq IN ('daily', 'weekly', 'monthly', 'yearly')),

  -- Every N days, weeks, months or years.
  ADD COLUMN IF NOT EXISTS repeat_interval INTEGER
    CHECK (repeat_interval >= 1),

  -- Weekly repeats only: days of the week, 0 = Sunday. Tue and Thu = [2, 4]
  ADD COLUMN IF NOT EXISTS repeat_days JSON,

  -- Last date it can appear. Empty means it never ends.
  ADD COLUMN IF NOT EXISTS repeat_until DATE,

  -- Dates removed from the series, such as ["2026-12-25"]
  ADD COLUMN IF NOT EXISTS repeat_skips JSON;

COMMIT;
