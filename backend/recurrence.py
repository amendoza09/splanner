"""Date rules for repeating events.

frontend/splanner/src/utils/recurrence.js applies the same rules to decide what
to draw, so a change here needs the same change there.
"""
from datetime import date, timedelta


def weekday(day: date) -> int:
    """Day of the week with 0 = Sunday, matching JavaScript's getDay()."""
    return day.isoweekday() % 7


def matches_rule(event, day: date) -> bool:
    """Whether the repeat rule lands on `day`, ignoring skipped dates."""
    start = event.start_time.date()
    if day < start or (event.repeat_until and day > event.repeat_until):
        return False
    interval = event.repeat_interval or 1
    if event.repeat_freq == "daily":
        return (day - start).days % interval == 0
    if event.repeat_freq == "weekly":
        if weekday(day) not in (event.repeat_days or [weekday(start)]):
            return False
        # Counted between Sundays, so every chosen day of a week is in or out together.
        days_apart = (day - start).days + weekday(start) - weekday(day)
        return days_apart // 7 % interval == 0
    if event.repeat_freq == "monthly":
        months = (day.year - start.year) * 12 + day.month - start.month
        return day.day == start.day and months % interval == 0
    if event.repeat_freq == "yearly":
        same_day = (day.month, day.day) == (start.month, start.day)
        return same_day and (day.year - start.year) % interval == 0
    return False


def occurs_on(event, day: date) -> bool:
    return matches_rule(event, day) and day.isoformat() not in (event.repeat_skips or [])


def has_occurrence(event, before: date | None = None) -> bool:
    """Whether any date is left in the series, optionally only counting those before a date."""
    last = event.repeat_until
    if before:
        last = min(last or before, before - timedelta(days=1))
    if last is None:
        return True
    day = event.start_time.date()
    while day <= last:
        if occurs_on(event, day):
            return True
        day += timedelta(days=1)
    return False
