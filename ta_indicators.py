"""Technical analysis indicators — beginner-friendly subset."""

from __future__ import annotations

from typing import Any

import numpy as np
import pandas as pd


def _series_to_points(dates: pd.Series, values: pd.Series) -> list[dict[str, Any]]:
    points: list[dict[str, Any]] = []
    for date, value in zip(dates, values, strict=False):
        if pd.isna(value):
            continue
        date_str = date.strftime("%Y-%m-%dT%H:%M:%S") if "T" in str(date) else date.strftime("%Y-%m-%d")
        points.append({"date": date_str, "value": round(float(value), 4)})
    return points


def resample_ohlcv(ohlcv: list[dict[str, Any]], timeframe: str) -> list[dict[str, Any]]:
    if timeframe == "daily" or not ohlcv:
        return ohlcv

    df = pd.DataFrame(ohlcv)
    df["date"] = pd.to_datetime(df["date"])
    df = df.set_index("date").sort_index()
    rule = "W-FRI" if timeframe == "weekly" else "ME"

    resampled = (
        df.resample(rule)
        .agg({"open": "first", "high": "max", "low": "min", "close": "last", "volume": "sum"})
        .dropna(subset=["close"])
    )

    rows: list[dict[str, Any]] = []
    for ts, row in resampled.iterrows():
        rows.append(
            {
                "date": ts.strftime("%Y-%m-%d"),
                "open": round(float(row["open"]), 4),
                "high": round(float(row["high"]), 4),
                "low": round(float(row["low"]), 4),
                "close": round(float(row["close"]), 4),
                "volume": int(row["volume"]) if not pd.isna(row["volume"]) else 0,
            }
        )
    return rows


def _ohlcv_to_frame(ohlcv: list[dict[str, Any]]) -> pd.DataFrame:
    df = pd.DataFrame(ohlcv)
    df["date"] = pd.to_datetime(df["date"])
    return df.set_index("date").sort_index()


def compute_indicators(ohlcv: list[dict[str, Any]]) -> dict[str, list[dict[str, Any]]]:
    if len(ohlcv) < 2:
        return {}

    df = _ohlcv_to_frame(ohlcv)
    close = df["close"]
    dates = df.index.to_series()

    return {
        "sma20": _series_to_points(dates, close.rolling(20).mean()),
        "sma60": _series_to_points(dates, close.rolling(60).mean()),
    }


def _local_extrema(values: np.ndarray, window: int, find_max: bool) -> list[int]:
    idxs: list[int] = []
    for i in range(window, len(values) - window):
        segment = values[i - window : i + window + 1]
        if find_max and values[i] == segment.max():
            idxs.append(i)
        elif not find_max and values[i] == segment.min():
            idxs.append(i)
    return idxs


def compute_levels(ohlcv: list[dict[str, Any]]) -> dict[str, Any]:
    if len(ohlcv) < 5:
        return {"support": [], "resistance": []}

    df = _ohlcv_to_frame(ohlcv)
    lookback = min(60, len(df))
    recent_highs = df["high"].values[-lookback:]
    recent_lows = df["low"].values[-lookback:]

    res_idxs = _local_extrema(recent_highs, window=2, find_max=True)
    sup_idxs = _local_extrema(recent_lows, window=2, find_max=False)

    return {
        "resistance": sorted({round(float(recent_highs[i]), 4) for i in res_idxs}, reverse=True)[:3],
        "support": sorted({round(float(recent_lows[i]), 4) for i in sup_idxs})[:3],
    }


def _latest_indicator(indicators: dict[str, list], key: str) -> float | None:
    series = indicators.get(key) or []
    return series[-1]["value"] if series else None


def _fmt_price(value: float, market: str = "kr") -> str:
    if market == "kr":
        return f"{round(value):,}원"
    return f"${value:,.2f}"


def compute_summary(
    ohlcv: list[dict[str, Any]],
    indicators: dict[str, list],
    levels: dict[str, Any],
    market: str = "kr",
) -> dict[str, Any]:
    if not ohlcv:
        return {"text": "아직 분석할 데이터가 없습니다.", "hints": []}

    last = ohlcv[-1]
    close = last["close"]
    open_p = last.get("open") or close
    sma20 = _latest_indicator(indicators, "sma20")
    sma60 = _latest_indicator(indicators, "sma60")
    support = levels.get("support") or []
    resistance = levels.get("resistance") or []

    hints: list[str] = []

    if close >= open_p:
        hints.append(
            "마지막 캔들이 빨간색이면 그 기간 동안 가격이 올랐다는 뜻입니다. "
            f"(시가 {_fmt_price(open_p, market)} → 종가 {_fmt_price(close, market)})"
        )
    else:
        hints.append(
            "마지막 캔들이 파란색이면 그 기간 동안 가격이 내렸다는 뜻입니다. "
            f"(시가 {_fmt_price(open_p, market)} → 종가 {_fmt_price(close, market)})"
        )

    if sma20 is not None:
        if close > sma20:
            hints.append(
                f"현재가가 20일 이동평균선({_fmt_price(sma20, market)}) 위에 있습니다. "
                "최근 흐름은 비교적 강한 편입니다."
            )
        else:
            hints.append(
                f"현재가가 20일 이동평균선({_fmt_price(sma20, market)}) 아래에 있습니다. "
                "최근 흐름은 비교적 약한 편입니다."
            )

    if sma60 is not None:
        if close > sma60:
            hints.append(f"60일 이동평균선({_fmt_price(sma60, market)}) 위 — 중장기 흐름도 우호적입니다.")
        else:
            hints.append(f"60일 이동평균선({_fmt_price(sma60, market)}) 아래 — 중장기 흐름은 아직 부담이 있습니다.")

    if support:
        hints.append(
            f"지지선(아래 받침): {', '.join(_fmt_price(v, market) for v in support[:2])} — "
            "가격이 떨어질 때 이 구간에서 반등할 수 있습니다."
        )

    if resistance:
        hints.append(
            f"저항선(위쪽 벽): {', '.join(_fmt_price(v, market) for v in resistance[:2])} — "
            "가격이 오를 때 이 구간에서 막힐 수 있습니다."
        )

    if sma20 is not None and sma60 is not None:
        if close > sma20 > sma60:
            text = "단기·중기 이동평균선 위에서 거래 중입니다. 추세는 비교적 우호적입니다."
        elif close < sma20 < sma60:
            text = "단기·중기 이동평균선 아래에서 거래 중입니다. 추세는 비교적 약합니다."
        else:
            text = "이동평균선이 엇갈려 있습니다. 방향이 뚜렷하지 않은 구간입니다."
    elif sma20 is not None:
        text = "20일 이동평균선을 기준으로 단기 방향을 참고할 수 있습니다."
    else:
        text = "이동평균선을 계산할 만큼 데이터가 아직 적습니다."

    return {
        "text": text,
        "hints": hints,
        "support": support,
        "resistance": resistance,
    }


def enrich_chart_data(
    ohlcv: list[dict[str, Any]],
    timeframe: str = "daily",
    market: str = "kr",
) -> dict[str, Any]:
    resampled = resample_ohlcv(ohlcv, timeframe)
    indicators = compute_indicators(resampled)
    levels = compute_levels(resampled)
    summary = compute_summary(resampled, indicators, levels, market)
    return {
        "ohlcv": resampled,
        "timeframe": timeframe,
        "indicators": indicators,
        "levels": levels,
        "summary": summary,
    }
