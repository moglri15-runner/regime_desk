"""Bank of Korea ECOS API client for Korean core macro indicators."""

from __future__ import annotations

import asyncio
import os
from datetime import datetime, timedelta, timezone
from typing import Any, Literal

import httpx

ECOS_BASE = "https://ecos.bok.or.kr/api/StatisticSearch"

Transform = Literal["raw", "yoy", "spread"]

KR_HISTORY_CONFIG: dict[str, dict[str, Any]] = {
    "kr_bok_rate": {
        "label": "한국은행 기준금리",
        "unit": "%",
        "frequency": "monthly",
        "months": 60,
        "stat_code": "722Y001",
        "cycle": "M",
        "item_code": "0101000",
        "transform": "raw",
        "item_match": None,
    },
    "kr_cpi_yoy": {
        "label": "소비자물가 CPI (전년 대비)",
        "unit": "%",
        "frequency": "monthly",
        "months": 60,
        "stat_code": "901Y009",
        "cycle": "M",
        "item_code": "0",
        "transform": "yoy",
        "item_match": "총지수",
    },
    "kr_m2": {
        "label": "M2 (평잔, 광의통화)",
        "unit": "십억원",
        "frequency": "monthly",
        "months": 60,
        "stat_code": "161Y006",
        "cycle": "M",
        "item_code": "",
        "transform": "raw",
        "item_match": "M2(평잔",
    },
    "kr_usd_krw": {
        "label": "원/달러 환율",
        "unit": "원",
        "frequency": "daily",
        "months": 24,
        "stat_code": "731Y001",
        "cycle": "D",
        "item_code": "0000001",
        "transform": "raw",
        "item_match": None,
    },
    "kr_credit_spread": {
        "label": "회사채 신용 스프레드 (3Y AA- − 국고채 3Y)",
        "unit": "%p",
        "frequency": "daily",
        "months": 24,
        "stat_code": "817Y002",
        "cycle": "D",
        "transform": "spread",
        "spread_items": ["010300000", "010200000"],
    },
}

_PLACEHOLDER_KEYS = {"your_api_key_here", "your_key", "changeme", ""}


def _api_key() -> str:
    key = os.getenv("ECOS_API_KEY", "").strip()
    if not key or key.lower() in _PLACEHOLDER_KEYS:
        raise ValueError(
            "ECOS_API_KEY가 설정되지 않았습니다. .env에 한국은행 ECOS API 키를 추가하세요."
        )
    return key


def _month_range(months: int, *, extra: int = 0) -> tuple[str, str]:
    end = datetime.now(timezone.utc)
    start = end - timedelta(days=(months + extra) * 31)
    return start.strftime("%Y%m"), end.strftime("%Y%m")


def _day_range(months: int) -> tuple[str, str]:
    end = datetime.now(timezone.utc)
    start = end - timedelta(days=months * 31)
    return start.strftime("%Y%m%d"), end.strftime("%Y%m%d")


def _ecos_date(time_value: str, cycle: str) -> str:
    if cycle == "D" and len(time_value) == 8:
        return f"{time_value[:4]}-{time_value[4:6]}-{time_value[6:8]}"
    if cycle == "M" and len(time_value) == 6:
        return f"{time_value[:4]}-{time_value[4:6]}-01"
    if cycle == "Q" and "Q" in time_value:
        year, quarter = time_value.split("Q")
        month = {"1": "01", "2": "04", "3": "07", "4": "10"}[quarter]
        return f"{year}-{month}-01"
    return time_value


async def _fetch_ecos_page(
    stat_code: str,
    cycle: str,
    start_date: str,
    end_date: str,
    item_code: str,
    *,
    start_idx: int,
    end_idx: int,
) -> list[dict[str, Any]]:
    key = _api_key()
    parts = [
        ECOS_BASE,
        key,
        "json",
        "kr",
        str(start_idx),
        str(end_idx),
        stat_code,
        cycle,
        start_date,
        end_date,
    ]
    if item_code:
        parts.append(item_code)
    url = "/".join(parts)

    async with httpx.AsyncClient(timeout=30.0) as client:
        resp = await client.get(url)
        resp.raise_for_status()
        data = resp.json()

    if "RESULT" in data and "StatisticSearch" not in data:
        message = data["RESULT"].get("MESSAGE", "ECOS API error")
        raise ValueError(message)

    rows = data.get("StatisticSearch", {}).get("row", [])
    return rows if isinstance(rows, list) else []


async def fetch_ecos_series(
    stat_code: str,
    cycle: str,
    start_date: str,
    end_date: str,
    item_code: str = "",
    *,
    item_match: str | None = None,
) -> list[dict[str, Any]]:
    observations: list[dict[str, Any]] = []
    start_idx = 1
    page_size = 100

    while True:
        rows = await _fetch_ecos_page(
            stat_code,
            cycle,
            start_date,
            end_date,
            item_code,
            start_idx=start_idx,
            end_idx=start_idx + page_size - 1,
        )
        if not rows:
            break

        for row in rows:
            name = row.get("ITEM_NAME1") or ""
            if item_match and item_match not in name:
                continue
            value = row.get("DATA_VALUE")
            time_value = row.get("TIME")
            if value in (None, "") or time_value in (None, ""):
                continue
            try:
                observations.append(
                    {
                        "date": _ecos_date(str(time_value), cycle),
                        "value": float(value),
                    }
                )
            except (TypeError, ValueError):
                continue

        if len(rows) < page_size:
            break
        start_idx += page_size
        if start_idx > 5000:
            break

    # dedupe by date, keep last
    by_date: dict[str, float] = {}
    for obs in sorted(observations, key=lambda x: x["date"]):
        by_date[obs["date"]] = obs["value"]
    return [{"date": d, "value": v} for d, v in sorted(by_date.items())]


def _yoy_pct(observations: list[dict[str, Any]], periods: int = 12) -> float | None:
    if len(observations) <= periods:
        return None
    current = observations[-1]["value"]
    prior = observations[-1 - periods]["value"]
    if prior == 0:
        return None
    return round((current / prior - 1) * 100, 2)


def _change(observations: list[dict[str, Any]], periods: int = 1) -> float | None:
    if len(observations) <= periods:
        return None
    return round(observations[-1]["value"] - observations[-1 - periods]["value"], 2)


def _trim_months(observations: list[dict[str, Any]], months: int) -> list[dict[str, Any]]:
    if not observations:
        return observations
    cutoff = datetime.now(timezone.utc) - timedelta(days=months * 31)
    cutoff_str = cutoff.strftime("%Y-%m-%d")
    return [obs for obs in observations if obs["date"] >= cutoff_str]


def _series_yoy(observations: list[dict[str, Any]], periods: int = 12) -> list[dict[str, Any]]:
    result = []
    for i in range(periods, len(observations)):
        prior = observations[i - periods]["value"]
        if prior == 0:
            continue
        current = observations[i]["value"]
        result.append(
            {
                "date": observations[i]["date"],
                "value": round((current / prior - 1) * 100, 2),
            }
        )
    return result


def _series_spread(
    series_a: list[dict[str, Any]], series_b: list[dict[str, Any]]
) -> list[dict[str, Any]]:
    b_by_date = {item["date"]: item["value"] for item in series_b}
    result = []
    for item in series_a:
        if item["date"] not in b_by_date:
            continue
        result.append(
            {
                "date": item["date"],
                "value": round(item["value"] - b_by_date[item["date"]], 2),
            }
        )
    return result


async def _fetch_series_for_config(config: dict[str, Any]) -> list[dict[str, Any]]:
    months = config["months"]
    extra = 12 if config["transform"] == "yoy" else 0
    cycle = config["cycle"]

    if cycle == "D":
        start_date, end_date = _day_range(months + extra)
    else:
        start_date, end_date = _month_range(months, extra=extra)

    if config["transform"] == "spread":
        corp_code, gov_code = config["spread_items"]
        corp, gov = await asyncio.gather(
            fetch_ecos_series(config["stat_code"], cycle, start_date, end_date, corp_code),
            fetch_ecos_series(config["stat_code"], cycle, start_date, end_date, gov_code),
        )
        return _trim_months(_series_spread(corp, gov), months)

    raw = await fetch_ecos_series(
        config["stat_code"],
        cycle,
        start_date,
        end_date,
        config.get("item_code") or "",
        item_match=config.get("item_match"),
    )

    if config["transform"] == "yoy":
        return _trim_months(_series_yoy(raw), months)
    return _trim_months(raw, months)


async def fetch_kr_indicator_history(indicator_id: str) -> dict[str, Any]:
    config = KR_HISTORY_CONFIG.get(indicator_id)
    if not config:
        raise ValueError(f"Unknown KR indicator: {indicator_id}")

    points = await _fetch_series_for_config(config)
    return {
        "indicator_id": indicator_id,
        "label": config["label"],
        "unit": config["unit"],
        "frequency": config["frequency"],
        "months": config["months"],
        "series": points,
        "region": "kr",
    }


async def fetch_kr_macro() -> dict[str, Any]:
    ids = list(KR_HISTORY_CONFIG.keys())
    series_map = dict(
        zip(
            ids,
            await asyncio.gather(*[_fetch_series_for_config(KR_HISTORY_CONFIG[i]) for i in ids]),
        )
    )

    bok_series = series_map["kr_bok_rate"]
    cpi_series = series_map["kr_cpi_yoy"]
    m2_series = series_map["kr_m2"]
    fx_series = series_map["kr_usd_krw"]
    spread_series = series_map["kr_credit_spread"]

    bok = _latest(bok_series)
    m2 = _latest(m2_series)
    fx = _latest(fx_series)
    cpi = _latest(cpi_series)
    spread = _latest(spread_series)

    return {
        "fetched_at": datetime.now(timezone.utc).isoformat().replace("+00:00", "Z"),
        "region": "kr",
        "indicators": {
            "kr_bok_rate": {
                "label": "한국은행 기준금리",
                "value": bok["value"] if bok else None,
                "unit": "%",
                "date": bok["date"] if bok else None,
                "change_3m": _change(bok_series, 3),
            },
            "kr_cpi_yoy": {
                "label": "소비자물가 CPI (전년 대비)",
                "value": cpi["value"] if cpi else None,
                "unit": "%",
                "date": cpi["date"] if cpi else None,
            },
            "kr_m2": {
                "label": "M2 (평잔, 광의통화)",
                "value": m2["value"] if m2 else None,
                "unit": "십억원",
                "date": m2["date"] if m2 else None,
                "yoy_pct": _yoy_pct(m2_series, 12),
            },
            "kr_credit_spread": {
                "label": "회사채 신용 스프레드 (3Y AA- − 국고채 3Y)",
                "value": spread["value"] if spread else None,
                "unit": "%p",
                "date": spread["date"] if spread else None,
                "change_3m": _change(spread_series, 63),
            },
            "kr_usd_krw": {
                "label": "원/달러 환율",
                "value": fx["value"] if fx else None,
                "unit": "원",
                "date": fx["date"] if fx else None,
            },
        },
    }


def _latest(observations: list[dict[str, Any]]) -> dict[str, Any] | None:
    return observations[-1] if observations else None
