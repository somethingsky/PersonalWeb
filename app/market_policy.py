"""Close-only collection, with per-instrument retries and shared provider limits."""
import datetime as dt
import logging
import math
import time
from email.utils import parsedate_to_datetime
from urllib.error import HTTPError
from zoneinfo import ZoneInfo, ZoneInfoNotFoundError

ASIA = dt.timezone(dt.timedelta(hours=8))
# Weekday closures from SSE, SEHK and NYSE annual notices. An unpublished
# calendar falls back to weekdays, with the same bounded stale-data retries.
HOLIDAYS = {
    ('CN', 2026): '0101 0102 0216 0217 0218 0219 0220 0223 0406 0501 0504 0505 0619 0925 1001 1002 1005 1006 1007',
    ('HK', 2026): '0101 0217 0218 0219 0403 0406 0407 0501 0525 0619 0701 1001 1019 1225',
    ('HK', 2027): '0101 0208 0209 0326 0329 0405 0513 0609 0701 0916 1001 1008 1227',
    ('US', 2026): '0101 0119 0216 0403 0525 0619 0703 0907 1126 1225',
    ('US', 2027): '0101 0118 0215 0326 0531 0618 0705 0906 1125 1224',
    ('US', 2028): '0117 0221 0414 0529 0619 0704 0904 1123 1225',
}


def trading_day(day, zone):
    if day.weekday() >= 5:
        return False
    if zone == 'OVERSEAS':
        return trading_day(day, 'HK') or trading_day(day, 'US')
    return day.strftime('%m%d') not in HOLIDAYS.get((zone, day.year), '0101').split()


def target_day(entry, now):
    zone = entry.get('calendar', entry['zone'])
    if zone == 'US':
        try:
            local = dt.datetime.fromtimestamp(now, ZoneInfo('America/New_York'))
        except ZoneInfoNotFoundError:
            # Fixed winter offset is conservative when zoneinfo is unavailable.
            local = dt.datetime.fromtimestamp(now, dt.timezone(dt.timedelta(hours=-5)))
        day = (local - dt.timedelta(hours=18)).date()
    else:
        # H30533 includes US stocks. Allow until the following Beijing noon.
        offset = {'CN': 17, 'HK': 18, 'OVERSEAS': 36}[zone]
        day = (dt.datetime.fromtimestamp(now, ASIA) - dt.timedelta(hours=offset)).date()
    while not trading_day(day, zone):
        day -= dt.timedelta(days=1)
    return day.isoformat()


def pending(entries, section, now):
    previous = {i.get('title'): i for i in section.get('items', [])}
    retries = section.get('poll', {}).get('retries', {})
    result = {}
    for entry in entries:
        name = entry['name']
        target = target_day(entry, now)
        item = previous.get(name, {})
        if item.get('history') and (item.get('as_of') or '') >= target:
            continue
        retry = retries.get(name, {})
        if retry.get('target') == target and now < retry.get('after', 0):
            continue
        result[name] = target
    return result


def retry_after(headers, now):
    value = (headers or {}).get('Retry-After', '')
    try:
        return min(31536000, max(0, int(value)))
    except (TypeError, ValueError):
        try:
            return max(0, parsedate_to_datetime(value).timestamp() - now)
        except (ValueError, TypeError, OverflowError):
            return 0


def request(reader, argument, provider, validate, poll):
    health = poll.setdefault('providers', {}).setdefault(provider, {})
    now = time.time()
    if now < health.get('blocked_until', 0):
        return None
    gap = health.get('finished', 0) + 5 - now
    if gap > 0:
        time.sleep(min(gap, 5))
    try:
        result = validate(reader(argument))
    except Exception as exc:
        now = time.time()
        status = exc.code if isinstance(exc, HTTPError) else None
        failures = health.get('consecutive', 0) + 1
        health.update(consecutive=failures, failures=health.get('failures', 0)+1,
                      last_error=str(status or type(exc).__name__), last_failure=now)
        if status in (403, 429):
            delay = 86400 if status == 403 else 6*3600
            health['blocked_until'] = now + max(delay, retry_after(exc.headers, now))
        elif failures >= 3:
            health['blocked_until'] = now + 3600
        logging.warning('Market %s %s: %s, cooldown until %s', provider, argument,
                        status or type(exc).__name__, health.get('blocked_until', 0))
        return None
    finally:
        health['finished'] = time.time()
    health.update(consecutive=0, successes=health.get('successes', 0)+1,
                  last_success=time.time(), blocked_until=0)
    return result


class StaleQuote(ValueError):
    pass


class SuspectQuote(ValueError):
    pass


def validated(rows, old, target, stamp, zone, suspects):
    points = {}
    for row in rows:
        if not isinstance(row, dict):
            continue
        date, value = row.get('date'), row.get('value')
        ts = stamp(date)
        if (ts is not None and ts <= time.time() and len(date) == 10 and
                type(value) in (int, float) and math.isfinite(value) and 0 < value < 1e8
                and (not target or date <= target)):
            points[date] = {'time': ts, 'date': date, 'value': float(value)}
    if not points or (target and max(points) != target) or (old and max(points) < max(old)):
        raise StaleQuote()
    latest = max(points)
    if len(points) < 2:
        # A single snapshot is useful only if the previous close is already known.
        if not old or not target:
            raise StaleQuote()
        prior = dt.date.fromisoformat(latest) - dt.timedelta(days=1)
        while not trading_day(prior, zone):
            prior -= dt.timedelta(days=1)
        if max(old) != prior.isoformat():
            raise StaleQuote()
    # Do not let a shorter feed or a revision rewrite previously archived closes.
    # After bootstrap only append new dates. A backup feed may contain
    # downsampled history or an unrelated base-date observation.
    last = max(old, default='')
    merged = {**old, **{day: point for day, point in points.items() if day > last}}
    days = sorted(merged)
    if len(days) < 2:
        raise StaleQuote()
    previous = merged[days[-2]]['value']
    close = points[latest]['value']
    if days[-2] in points and abs(points[days[-2]]['value']/previous - 1) > .01:
        raise SuspectQuote()
    if abs(close/previous - 1) > .12:
        # A genuine exceptional day needs confirmation from a different feed.
        agreed = any(date == latest and abs(close/value-1) <= .001 for date, value in suspects)
        suspects.append((latest, close))
        if not agreed:
            raise SuspectQuote()
    merged[latest] = points[latest]
    return [merged[day] for day in days]
