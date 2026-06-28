"""Economic indicator release calendar — US (FRED) and KR (BOK)."""

from __future__ import annotations

import asyncio
import calendar
import re
from datetime import date, datetime, timezone
from typing import Any

import httpx

from fred_client import _api_key as fred_api_key

FRED_BASE = "https://api.stlouisfed.org/fred"
BOK_SCHEDULE_URL = "https://www.bok.or.kr/portal/stats/statsPublictSchdul/listKnd.do"
BOK_MPB_URL = "https://www.bok.or.kr/portal/singl/crncyPolicyDrcMtg/listYear.do"

US_RELEASES: dict[int, dict[str, str]] = {
    10: {"id": "us_cpi", "label": "미국 CPI", "time": "08:30", "timezone": "ET"},
    50: {"id": "us_nfp", "label": "미국 고용지표 (NFP)", "time": "08:30", "timezone": "ET"},
    54: {"id": "us_pce", "label": "미국 PCE (개인소득·지출)", "time": "08:30", "timezone": "ET"},
    13: {"id": "us_ip", "label": "미국 산업생산", "time": "09:15", "timezone": "ET"},
    53: {"id": "us_gdp", "label": "미국 GDP", "time": "08:30", "timezone": "ET"},
}

# FOMC rate decision days (last day of scheduled meetings)
FOMC_DECISION_DATES: dict[int, list[tuple[int, int, int]]] = {
    2025: [
        (2025, 1, 29),
        (2025, 3, 19),
        (2025, 5, 7),
        (2025, 6, 18),
        (2025, 7, 30),
        (2025, 9, 17),
        (2025, 10, 29),
        (2025, 12, 10),
    ],
    2026: [
        (2026, 1, 28),
        (2026, 3, 18),
        (2026, 4, 29),
        (2026, 6, 17),
        (2026, 7, 29),
        (2026, 9, 16),
        (2026, 10, 28),
        (2026, 12, 9),
    ],
    2027: [
        (2027, 1, 27),
        (2027, 3, 17),
        (2027, 4, 28),
        (2027, 6, 9),
        (2027, 7, 28),
        (2027, 9, 15),
        (2027, 10, 27),
        (2027, 12, 8),
    ],
}

# BOK stats table row index -> event metadata (left name column order)
BOK_STAT_ROWS: dict[int, dict[str, str]] = {
    0: {"id": "kr_m2", "label": "M2 (통화 및 유동성)"},
    1: {"id": "kr_rates", "label": "금융기관 가중평균금리"},
    15: {"id": "kr_trade_prices", "label": "수출입물가지수"},
    16: {"id": "kr_ppi", "label": "생산자물가지수"},
    14: {"id": "kr_consumer_sentiment", "label": "소비자동향조사"},
}

KOSTAT_CPI_TIME = "08:00"
KOSTAT_CPI_TZ = "KST"
BOK_MPB_TIME = "12:00"
BOK_MPB_TZ = "KST"
FOMC_TIME = "14:00"
FOMC_TZ = "ET"


def _month_bounds(year: int, month: int) -> tuple[str, str]:
    last_day = calendar.monthrange(year, month)[1]
    return f"{year:04d}-{month:02d}-01", f"{year:04d}-{month:02d}-{last_day:02d}"


def _in_month(iso_date: str, year: int, month: int) -> bool:
    d = date.fromisoformat(iso_date)
    return d.year == year and d.month == month


def _event(
    *,
    iso_date: str,
    region: str,
    label: str,
    event_id: str,
    time: str | None = None,
    timezone_label: str | None = None,
    estimated: bool = False,
) -> dict[str, Any]:
    return {
        "date": iso_date,
        "time": time,
        "timezone": timezone_label,
        "region": region,
        "label": label,
        "id": event_id,
        "estimated": estimated,
    }


async def _fetch_fred_release_dates(
    release_id: int, start: str, end: str
) -> list[str]:
    params = {
        "release_id": release_id,
        "api_key": fred_api_key(),
        "file_type": "json",
        "realtime_start": start,
        "realtime_end": end,
        "include_release_dates_with_no_data": "true",
        "sort_order": "asc",
    }
    async with httpx.AsyncClient(timeout=45.0) as client:
        resp = await client.get(f"{FRED_BASE}/release/dates", params=params)
        resp.raise_for_status()
        data = resp.json()
    return [row["date"] for row in data.get("release_dates", []) if row.get("date")]


async def _fetch_us_events(year: int, month: int) -> list[dict[str, Any]]:
    start, end = _month_bounds(year, month)
    tasks = [
        _fetch_fred_release_dates(rid, start, end) for rid in US_RELEASES
    ]
    results = await asyncio.gather(*tasks, return_exceptions=True)

    events: list[dict[str, Any]] = []
    for rid, dates_result in zip(US_RELEASES, results, strict=True):
        meta = US_RELEASES[rid]
        if isinstance(dates_result, Exception):
            continue
        for iso_date in dates_result:
            if _in_month(iso_date, year, month):
                events.append(
                    _event(
                        iso_date=iso_date,
                        region="us",
                        label=meta["label"],
                        event_id=meta["id"],
                        time=meta["time"],
                        timezone_label=meta["timezone"],
                    )
                )

    for y, m, d in FOMC_DECISION_DATES.get(year, []):
        if m == month:
            events.append(
                _event(
                    iso_date=f"{y:04d}-{m:02d}-{d:02d}",
                    region="us",
                    label="FOMC 금리 결정",
                    event_id="us_fomc",
                    time=FOMC_TIME,
                    timezone_label=FOMC_TZ,
                )
            )

    return events


def _parse_bok_cell(cell: str, year: int) -> tuple[str, str] | None:
    plain = re.sub(r"\s+", " ", cell).strip()
    if not plain or plain == "-":
        return None
    match = re.search(r"(\d{1,2})\.(\d{1,2})\s+(\d{2}:\d{2})", plain)
    if not match:
        return None
    mon, day, time = int(match.group(1)), int(match.group(2)), match.group(3)
    return f"{year:04d}-{mon:02d}-{day:02d}", time


async def _fetch_bok_stat_events(year: int, month: int) -> list[dict[str, Any]]:
    async with httpx.AsyncClient(timeout=45.0) as client:
        resp = await client.get(
            BOK_SCHEDULE_URL,
            params={"menuNo": "200776", "searchYear": str(year)},
            headers={"User-Agent": "Mozilla/5.0"},
        )
        resp.raise_for_status()
        text = resp.content.decode("utf-8", errors="replace")

    if 'id="dataDiv"' not in text:
        return []

    data_div = text.split('id="dataDiv"', 1)[1].split("</table>", 1)[0]
    data_rows = re.findall(r"<tr>(.*?)</tr>", data_div, re.DOTALL)

    events: list[dict[str, Any]] = []
    for row_idx, meta in BOK_STAT_ROWS.items():
        if row_idx >= len(data_rows):
            continue
        cells = re.findall(r"<td[^>]*>(.*?)</td>", data_rows[row_idx], re.DOTALL)
        for cell_html in cells:
            plain = re.sub(r"<[^>]+>", "", cell_html).strip()
            parsed = _parse_bok_cell(plain, year)
            if not parsed:
                continue
            iso_date, time = parsed
            if _in_month(iso_date, year, month):
                events.append(
                    _event(
                        iso_date=iso_date,
                        region="kr",
                        label=meta["label"],
                        event_id=meta["id"],
                        time=time,
                        timezone_label="KST",
                    )
                )
    return events


async def _fetch_bok_mpb_events(year: int, month: int) -> list[dict[str, Any]]:
    async with httpx.AsyncClient(timeout=45.0) as client:
        resp = await client.get(
            BOK_MPB_URL,
            params={"menuNo": "200755", "mtgSe": "A", "searchYear": str(year)},
            headers={"User-Agent": "Mozilla/5.0"},
        )
        resp.raise_for_status()
        text = resp.content.decode("utf-8", errors="replace")

    events: list[dict[str, Any]] = []
    for mon_str, day_str in re.findall(r"(\d{2})월\s*(\d{2})일", text):
        m, d = int(mon_str), int(day_str)
        if m == month:
            events.append(
                _event(
                    iso_date=f"{year:04d}-{m:02d}-{d:02d}",
                    region="kr",
                    label="한국은행 기준금리 (금통위)",
                    event_id="kr_bok_rate",
                    time=BOK_MPB_TIME,
                    timezone_label=BOK_MPB_TZ,
                )
            )
    return events


def _kostat_cpi_events(year: int, month: int) -> list[dict[str, Any]]:
    """Statistics Korea CPI — typically around the 2nd of each month (approximate)."""
    last_day = calendar.monthrange(year, month)[1]
    day = min(2, last_day)
    return [
        _event(
            iso_date=f"{year:04d}-{month:02d}-{day:02d}",
            region="kr",
            label="소비자물가 CPI (통계청, 예상)",
            event_id="kr_cpi",
            time=KOSTAT_CPI_TIME,
            timezone_label=KOSTAT_CPI_TZ,
            estimated=True,
        )
    ]


async def fetch_release_calendar(year: int, month: int) -> dict[str, Any]:
    if month < 1 or month > 12:
        raise ValueError("month must be 1-12")

    us_task = _fetch_us_events(year, month)
    bok_stats_task = _fetch_bok_stat_events(year, month)
    mpb_task = _fetch_bok_mpb_events(year, month)

    us_events, bok_stats, mpb_events = await asyncio.gather(
        us_task, bok_stats_task, mpb_task, return_exceptions=True
    )

    events: list[dict[str, Any]] = []
    errors: list[str] = []

    if isinstance(us_events, Exception):
        errors.append(f"미국 일정: {us_events}")
    else:
        events.extend(us_events)

    if isinstance(bok_stats, Exception):
        errors.append(f"한국 통계 일정: {bok_stats}")
    else:
        events.extend(bok_stats)

    if isinstance(mpb_events, Exception):
        errors.append(f"한국 금통위 일정: {mpb_events}")
    else:
        events.extend(mpb_events)

    events.extend(_kostat_cpi_events(year, month))

    events.sort(key=lambda e: (e["date"], e.get("time") or "", e["region"], e["label"]))

    return {
        "year": year,
        "month": month,
        "fetched_at": datetime.now(timezone.utc).isoformat().replace("+00:00", "Z"),
        "events": events,
        "errors": errors,
    }
