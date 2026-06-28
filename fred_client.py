"""FRED (Federal Reserve Economic Data) API client."""

from __future__ import annotations

import asyncio
import os
from datetime import datetime, timedelta, timezone
from typing import Any, Literal

import httpx

FRED_BASE = "https://api.stlouisfed.org/fred"

SERIES = {
    "fed_funds": "FEDFUNDS",
    "ff_target_upper": "DFEDTARU",
    "ff_target_lower": "DFEDTARL",
    "ff_dot_median": "FEDTARMD",
    "yield_10y": "DGS10",
    "yield_2y": "DGS2",
    "cpi": "CPIAUCSL",
    "core_pce": "PCEPILFE",
    "nfp": "PAYEMS",
    "unemployment": "UNRATE",
    "industrial_prod": "INDPRO",
    "vix": "VIXCLS",
    "dxy": "DTWEXBGS",
}

Transform = Literal["raw", "yoy", "mom_nfp", "spread", "policy_gap"]

ATLANTA_FED_MPT_URL = (
    "https://www.atlantafed.org/research-and-data/data/market-probability-tracker"
)

HISTORY_CONFIG: dict[str, dict[str, Any]] = {
    "fed_funds_rate": {
        "label": "연준 기준금리",
        "unit": "%",
        "frequency": "monthly",
        "months": 60,
        "series_keys": ["fed_funds"],
        "transform": "raw",
    },
    "yield_10y": {
        "label": "10년 국채 수익률",
        "unit": "%",
        "frequency": "daily",
        "months": 24,
        "series_keys": ["yield_10y"],
        "transform": "raw",
    },
    "yield_2y": {
        "label": "2년 국채 수익률",
        "unit": "%",
        "frequency": "daily",
        "months": 24,
        "series_keys": ["yield_2y"],
        "transform": "raw",
    },
    "yield_spread": {
        "label": "수익률 곡선 (10년 - 2년)",
        "unit": "%",
        "frequency": "daily",
        "months": 24,
        "series_keys": ["yield_10y", "yield_2y"],
        "transform": "spread",
    },
    "cpi_yoy": {
        "label": "소비자물가 CPI (전년 대비)",
        "unit": "%",
        "frequency": "monthly",
        "months": 60,
        "series_keys": ["cpi"],
        "transform": "yoy",
    },
    "core_pce_yoy": {
        "label": "근원 PCE (전년 대비)",
        "unit": "%",
        "frequency": "monthly",
        "months": 60,
        "series_keys": ["core_pce"],
        "transform": "yoy",
    },
    "nfp_change": {
        "label": "비농업 고용 (전월 대비)",
        "unit": "천 명",
        "frequency": "monthly",
        "months": 60,
        "series_keys": ["nfp"],
        "transform": "mom_nfp",
    },
    "unemployment": {
        "label": "실업률",
        "unit": "%",
        "frequency": "monthly",
        "months": 60,
        "series_keys": ["unemployment"],
        "transform": "raw",
    },
    "industrial_prod_yoy": {
        "label": "산업생산 (전년 대비)",
        "unit": "%",
        "frequency": "monthly",
        "months": 60,
        "series_keys": ["industrial_prod"],
        "transform": "yoy",
    },
    "vix": {
        "label": "VIX (변동성 지수)",
        "unit": "",
        "frequency": "daily",
        "months": 24,
        "series_keys": ["vix"],
        "transform": "raw",
    },
    "dxy": {
        "label": "달러 무역가중지수",
        "unit": "",
        "frequency": "daily",
        "months": 24,
        "series_keys": ["dxy"],
        "transform": "raw",
    },
    "us_policy_gap": {
        "label": "시장 내재 금리 방향 (2Y − 기준금리)",
        "unit": "%p",
        "frequency": "daily",
        "months": 24,
        "series_keys": ["yield_2y", "ff_target_upper", "ff_target_lower"],
        "transform": "policy_gap",
    },
}


_PLACEHOLDER_KEYS = {"your_api_key_here", "your_key", "changeme", ""}


def _api_key() -> str:
    key = os.getenv("FRED_API_KEY", "").strip()
    if not key or key.lower() in _PLACEHOLDER_KEYS:
        raise ValueError(
            "FRED_API_KEY가 설정되지 않았습니다. .env 파일의 "
            "'your_api_key_here'를 FRED에서 발급받은 실제 키로 바꾸고 서버를 재시작하세요."
        )
    return key


async def fetch_observations(
    series_id: str,
    *,
    limit: int | None = None,
    observation_start: str | None = None,
) -> list[dict[str, Any]]:
    params: dict[str, Any] = {
        "series_id": series_id,
        "api_key": _api_key(),
        "file_type": "json",
        "sort_order": "asc",
    }
    if limit is not None:
        params["limit"] = limit
        params["sort_order"] = "desc"
    if observation_start:
        params["observation_start"] = observation_start

    async with httpx.AsyncClient(timeout=30.0) as client:
        resp = await client.get(f"{FRED_BASE}/series/observations", params=params)
        resp.raise_for_status()
        data = resp.json()

    observations = []
    for obs in data.get("observations", []):
        value = obs.get("value")
        if value in (None, ".", ""):
            continue
        try:
            observations.append({"date": obs["date"], "value": float(value)})
        except (TypeError, ValueError):
            continue

    if params.get("sort_order") == "desc":
        observations.sort(key=lambda x: x["date"])
    return observations


def _observation_start(months: int, *, extra_months: int = 0) -> str:
    total = months + extra_months
    start = datetime.now(timezone.utc) - timedelta(days=total * 31)
    return start.strftime("%Y-%m-%d")


def _series_yoy(
    observations: list[dict[str, Any]], periods: int = 12
) -> list[dict[str, Any]]:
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


def _series_mom_nfp(observations: list[dict[str, Any]]) -> list[dict[str, Any]]:
    result = []
    for i in range(1, len(observations)):
        result.append(
            {
                "date": observations[i]["date"],
                "value": round(observations[i]["value"] - observations[i - 1]["value"], 1),
            }
        )
    return result


def _series_midpoint(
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
                "value": round((item["value"] + b_by_date[item["date"]]) / 2, 2),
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


def _trim_to_months(
    observations: list[dict[str, Any]], months: int
) -> list[dict[str, Any]]:
    if not observations:
        return observations
    cutoff = datetime.now(timezone.utc) - timedelta(days=months * 31)
    cutoff_str = cutoff.strftime("%Y-%m-%d")
    return [obs for obs in observations if obs["date"] >= cutoff_str]


async def fetch_indicator_history(indicator_id: str) -> dict[str, Any]:
    config = HISTORY_CONFIG.get(indicator_id)
    if not config:
        raise ValueError(f"Unknown indicator: {indicator_id}")

    months = config["months"]
    transform: Transform = config["transform"]
    extra = 12 if transform in ("yoy",) else 0

    raw_series: dict[str, list[dict[str, Any]]] = {}
    start = _observation_start(months, extra_months=extra)
    for key in config["series_keys"]:
        raw_series[key] = await fetch_observations(
            SERIES[key], observation_start=start
        )

    if transform == "raw":
        points = _trim_to_months(raw_series[config["series_keys"][0]], months)
    elif transform == "yoy":
        points = _trim_to_months(_series_yoy(raw_series[config["series_keys"][0]]), months)
    elif transform == "mom_nfp":
        points = _trim_to_months(_series_mom_nfp(raw_series[config["series_keys"][0]]), months)
    elif transform == "spread":
        keys = config["series_keys"]
        points = _trim_to_months(_series_spread(raw_series[keys[0]], raw_series[keys[1]]), months)
    elif transform == "policy_gap":
        y2 = raw_series["yield_2y"]
        midpoint = _series_midpoint(
            raw_series["ff_target_upper"], raw_series["ff_target_lower"]
        )
        points = _trim_to_months(_series_spread(y2, midpoint), months)
    else:
        points = []

    return {
        "indicator_id": indicator_id,
        "label": config["label"],
        "unit": config["unit"],
        "frequency": config["frequency"],
        "months": months,
        "series": points,
    }


def _latest(observations: list[dict[str, Any]]) -> dict[str, Any] | None:
    return observations[-1] if observations else None


def _yoy_pct(observations: list[dict[str, Any]], periods: int = 12) -> float | None:
    if len(observations) <= periods:
        return None
    current = observations[-1]["value"]
    prior = observations[-1 - periods]["value"]
    if prior == 0:
        return None
    return round((current / prior - 1) * 100, 2)


def _change(
    observations: list[dict[str, Any]], periods: int = 1
) -> float | None:
    if len(observations) <= periods:
        return None
    return round(observations[-1]["value"] - observations[-1 - periods]["value"], 2)


def _nfp_monthly_change_k(observations: list[dict[str, Any]]) -> float | None:
    """Nonfarm payrolls month-over-month change in thousands."""
    change = _change(observations, 1)
    if change is None:
        return None
    return round(change, 1)


def _policy_direction(gap: float | None) -> str | None:
    if gap is None:
        return None
    if gap < -0.15:
        return "easing"
    if gap > 0.15:
        return "tightening"
    return "neutral"


def _dot_plot_for_year(
    observations: list[dict[str, Any]], year: int
) -> dict[str, Any] | None:
    for obs in reversed(observations):
        if int(obs["date"][:4]) == year:
            return obs
    return None


async def fetch_policy_outlook() -> dict[str, Any]:
    """Market-implied policy direction (2Y-FF gap) and FOMC dot plot median."""
    start = _observation_start(24)
    y2, upper, lower, dot_obs = await asyncio.gather(
        fetch_observations(SERIES["yield_2y"], observation_start=start),
        fetch_observations(SERIES["ff_target_upper"], observation_start=start),
        fetch_observations(SERIES["ff_target_lower"], observation_start=start),
        fetch_observations(SERIES["ff_dot_median"], observation_start="2020-01-01"),
    )

    midpoint = _series_midpoint(upper, lower)
    gap_series = _trim_to_months(_series_spread(y2, midpoint), 24)
    latest_gap = _latest(gap_series)
    latest_mid = _latest(midpoint)
    latest_y2 = _latest(y2)

    current_year = datetime.now(timezone.utc).year
    dot_observation = _dot_plot_for_year(dot_obs, current_year)
    dot_value = dot_observation["value"] if dot_observation else None
    dot_date = dot_observation["date"] if dot_observation else None
    dot_gap = None
    if dot_value is not None and latest_mid:
        dot_gap = round(dot_value - latest_mid["value"], 2)

    gap_value = latest_gap["value"] if latest_gap else None

    return {
        "atlanta_fed_mpt_url": ATLANTA_FED_MPT_URL,
        "policy_gap": {
            "indicator_id": "us_policy_gap",
            "label": "시장 내재 금리 방향 (2Y − 기준금리)",
            "value": gap_value,
            "unit": "%p",
            "date": latest_gap["date"] if latest_gap else None,
            "change_3m": _change(gap_series, 63),
            "direction": _policy_direction(gap_value),
            "yield_2y": latest_y2["value"] if latest_y2 else None,
            "ff_mid": latest_mid["value"] if latest_mid else None,
        },
        "dot_plot": {
            "label": f"Dot Plot 중앙값 ({current_year}년말)",
            "value": dot_value,
            "unit": "%",
            "date": dot_date,
            "gap_vs_current": dot_gap,
            "current_ff_mid": latest_mid["value"] if latest_mid else None,
            "year": current_year,
        },
    }


async def fetch_core_macro() -> dict[str, Any]:
    """Fetch and normalize all core macro indicators."""
    names = list(SERIES.keys())
    results = await asyncio.gather(
        *[fetch_observations(SERIES[name], limit=24) for name in names]
    )
    raw = dict(zip(names, results))

    fed = _latest(raw["fed_funds"])
    y10 = _latest(raw["yield_10y"])
    y2 = _latest(raw["yield_2y"])
    unemp = _latest(raw["unemployment"])
    vix = _latest(raw["vix"])
    dxy = _latest(raw["dxy"])

    yield_spread = None
    if y10 and y2:
        yield_spread = round(y10["value"] - y2["value"], 2)

    cpi_yoy = _yoy_pct(raw["cpi"], 12)
    core_pce_yoy = _yoy_pct(raw["core_pce"], 12)
    indpro_yoy = _yoy_pct(raw["industrial_prod"], 12)
    nfp_change = _nfp_monthly_change_k(raw["nfp"])
    unemp_change_3m = _change(raw["unemployment"], 3)

    fed_change_3m = _change(raw["fed_funds"], 3)

    nfp_values = [o["value"] for o in raw["nfp"][-4:]]
    nfp_avg_3m = None
    if len(nfp_values) >= 4:
        changes = [nfp_values[i] - nfp_values[i - 1] for i in range(1, 4)]
        nfp_avg_3m = round(sum(changes) / len(changes), 1)

    return {
        "fetched_at": datetime.now(timezone.utc).isoformat().replace("+00:00", "Z"),
        "indicators": {
            "fed_funds_rate": {
                "label": "연준 기준금리",
                "value": fed["value"] if fed else None,
                "unit": "%",
                "date": fed["date"] if fed else None,
                "change_3m": fed_change_3m,
            },
            "yield_10y": {
                "label": "10년 국채 수익률",
                "value": y10["value"] if y10 else None,
                "unit": "%",
                "date": y10["date"] if y10 else None,
            },
            "yield_2y": {
                "label": "2년 국채 수익률",
                "value": y2["value"] if y2 else None,
                "unit": "%",
                "date": y2["date"] if y2 else None,
            },
            "yield_spread": {
                "label": "수익률 곡선 (10년 - 2년)",
                "value": yield_spread,
                "unit": "%",
                "date": y10["date"] if y10 else None,
            },
            "cpi_yoy": {
                "label": "소비자물가 CPI (전년 대비)",
                "value": cpi_yoy,
                "unit": "%",
                "date": raw["cpi"][-1]["date"] if raw["cpi"] else None,
            },
            "core_pce_yoy": {
                "label": "근원 PCE (전년 대비)",
                "value": core_pce_yoy,
                "unit": "%",
                "date": raw["core_pce"][-1]["date"] if raw["core_pce"] else None,
            },
            "nfp_change": {
                "label": "비농업 고용 (전월 대비)",
                "value": nfp_change,
                "unit": "천 명",
                "date": raw["nfp"][-1]["date"] if raw["nfp"] else None,
                "avg_3m": nfp_avg_3m,
            },
            "unemployment": {
                "label": "실업률",
                "value": unemp["value"] if unemp else None,
                "unit": "%",
                "date": unemp["date"] if unemp else None,
                "change_3m": unemp_change_3m,
            },
            "industrial_prod_yoy": {
                "label": "산업생산 (전년 대비)",
                "value": indpro_yoy,
                "unit": "%",
                "date": raw["industrial_prod"][-1]["date"]
                if raw["industrial_prod"]
                else None,
            },
            "vix": {
                "label": "VIX (변동성 지수)",
                "value": vix["value"] if vix else None,
                "unit": "",
                "date": vix["date"] if vix else None,
            },
            "dxy": {
                "label": "달러 무역가중지수",
                "value": dxy["value"] if dxy else None,
                "unit": "",
                "date": dxy["date"] if dxy else None,
            },
        },
    }
