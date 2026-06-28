"""Stock symbol resolution and OHLCV chart data."""

from __future__ import annotations

import re
from datetime import datetime, timedelta
from functools import lru_cache
from typing import Any

import FinanceDataReader as fdr
import pandas as pd
import yfinance as yf

from ta_indicators import enrich_chart_data

PERIOD_DAYS: dict[str, int] = {
    "1W": 7,
    "1M": 30,
    "3M": 90,
    "1Y": 365,
}

TIMEFRAME_MIN_DAYS: dict[str, int] = {
    "daily": 0,
    "weekly": 180,
    "monthly": 730,
}


class SymbolNotFoundError(ValueError):
    """Raised when no matching symbol is found."""


class AmbiguousSymbolError(ValueError):
    """Raised when multiple symbols match a name query."""

    def __init__(self, message: str, candidates: list[dict[str, str]]):
        super().__init__(message)
        self.candidates = candidates


@lru_cache(maxsize=1)
def _kr_listing() -> pd.DataFrame:
    return fdr.StockListing("KRX")


@lru_cache(maxsize=1)
def _us_listing() -> pd.DataFrame:
    parts: list[pd.DataFrame] = []
    for market in ("NASDAQ", "NYSE", "AMEX"):
        try:
            parts.append(fdr.StockListing(market))
        except Exception:
            continue
    if not parts:
        return pd.DataFrame(columns=["Symbol", "Name"])
    return pd.concat(parts, ignore_index=True).drop_duplicates(subset=["Symbol"], keep="first")


def _normalize_kr_code(code: str) -> str:
    digits = re.sub(r"\D", "", code)
    return digits.zfill(6) if digits else code.strip()


def _is_likely_code(query: str, market: str) -> bool:
    q = query.strip()
    if market == "kr":
        return bool(re.fullmatch(r"\d{1,6}", q))
    return bool(re.fullmatch(r"[A-Za-z.\-]{1,10}", q))


def _pick_name_match(listing: pd.DataFrame, name_col: str, query: str) -> dict[str, Any]:
    q = query.strip()
    exact = listing[listing[name_col] == q]
    if len(exact) == 1:
        return exact.iloc[0].to_dict()

    partial = listing[listing[name_col].str.contains(q, case=False, na=False, regex=False)]
    if partial.empty:
        raise SymbolNotFoundError(f"'{q}'(으)로 검색된 종목이 없습니다.")
    if len(partial) == 1:
        return partial.iloc[0].to_dict()

    candidates = [
        {"symbol": str(row["Code"] if "Code" in row else row["Symbol"]), "name": str(row[name_col])}
        for _, row in partial.head(10).iterrows()
    ]
    raise AmbiguousSymbolError(
        f"'{q}'(으)로 {len(partial)}개 종목이 검색되었습니다. 종목 코드를 입력하세요.",
        candidates,
    )


def _rank_search_rows(name: str, symbol: str, query: str, market_tag: str = "") -> tuple[int, str]:
    q = query.strip().lower()
    name_l = name.lower()
    sym_l = symbol.lower()
    if name_l == q or sym_l == q:
        return (0, name)
    if name_l.startswith(q) or sym_l.startswith(q):
        return (1, name)
    if q in name_l or q in sym_l:
        return (2, name)
    return (3, name)


def search_symbols(market: str, query: str, limit: int = 10) -> list[dict[str, str]]:
    query = query.strip()
    if len(query) < 1:
        return []

    limit = max(1, min(limit, 20))

    if market == "kr":
        listing = _kr_listing()
        if re.fullmatch(r"\d{1,6}", query):
            code_prefix = _normalize_kr_code(query).lstrip("0") or "0"
            mask = listing["Code"].str.replace(r"^0+", "", regex=True).str.startswith(code_prefix)
        else:
            mask = listing["Name"].str.contains(query, case=False, na=False, regex=False) | listing[
                "Code"
            ].str.contains(query, case=False, na=False, regex=False)

        matched = listing[mask].copy()
        if matched.empty:
            return []

        matched["_rank"] = matched.apply(
            lambda r: _rank_search_rows(str(r["Name"]), str(r["Code"]), query)[0],
            axis=1,
        )
        matched["_name_len"] = matched["Name"].str.len()
        if "Marcap" in matched.columns:
            matched = matched.sort_values(["_rank", "_name_len", "Marcap"], ascending=[True, True, False])
        else:
            matched = matched.sort_values(["_rank", "_name_len", "Name"])
        matched = matched.head(limit)
        return [
            {
                "symbol": str(r["Code"]),
                "name": str(r["Name"]),
                "exchange": str(r.get("Market", "KOSPI") or "KOSPI"),
            }
            for _, r in matched.iterrows()
        ]

    listing = _us_listing()
    q_upper = query.upper()
    mask = listing["Name"].str.contains(query, case=False, na=False, regex=False) | listing[
        "Symbol"
    ].str.contains(q_upper, case=False, na=False, regex=False)
    matched = listing[mask].copy()
    if matched.empty:
        return []

    matched["_rank"] = matched.apply(
        lambda r: _rank_search_rows(str(r["Name"]), str(r["Symbol"]), query)[0],
        axis=1,
    )
    matched["_name_len"] = matched["Name"].str.len()
    matched = matched.sort_values(["_rank", "_name_len", "Symbol"]).head(limit)
    return [
        {"symbol": str(r["Symbol"]), "name": str(r["Name"]), "exchange": "US"}
        for _, r in matched.iterrows()
    ]


def resolve_symbol(market: str, query: str) -> dict[str, Any]:
    query = query.strip()
    if not query:
        raise SymbolNotFoundError("종목 코드 또는 종목명을 입력하세요.")
    if market == "kr":
        return _resolve_kr(query)
    return _resolve_us(query)


def _resolve_kr(query: str) -> dict[str, Any]:
    listing = _kr_listing()
    if _is_likely_code(query, "kr"):
        code = _normalize_kr_code(query)
        row = listing[listing["Code"] == code]
        if row.empty:
            raise SymbolNotFoundError(f"종목 코드 '{code}'를 찾을 수 없습니다.")
        r = row.iloc[0]
        return {
            "symbol": str(r["Code"]),
            "name": str(r["Name"]),
            "market": "kr",
            "exchange": str(r.get("Market", "KOSPI") or "KOSPI"),
        }
    r = _pick_name_match(listing, "Name", query)
    return {
        "symbol": str(r["Code"]),
        "name": str(r["Name"]),
        "market": "kr",
        "exchange": str(r.get("Market", "KOSPI") or "KOSPI"),
    }


def _resolve_us(query: str) -> dict[str, Any]:
    listing = _us_listing()
    if _is_likely_code(query, "us"):
        sym = query.strip().upper()
        row = listing[listing["Symbol"] == sym]
        if not row.empty:
            r = row.iloc[0]
            return {"symbol": sym, "name": str(r["Name"]), "market": "us", "exchange": "US"}
        return {"symbol": sym, "name": sym, "market": "us", "exchange": "US"}
    r = _pick_name_match(listing, "Name", query)
    return {"symbol": str(r["Symbol"]), "name": str(r["Name"]), "market": "us", "exchange": "US"}


def _yf_ticker(market: str, symbol: str, exchange: str) -> str:
    if market != "kr":
        return symbol
    suffix = ".KQ" if exchange.upper() == "KOSDAQ" else ".KS"
    return f"{symbol}{suffix}"


def _format_ohlcv(df: pd.DataFrame, interval: str) -> list[dict[str, Any]]:
    if df is None or df.empty:
        return []

    rows: list[dict[str, Any]] = []
    for ts, row in df.iterrows():
        if interval == "intraday":
            date_str = ts.strftime("%Y-%m-%dT%H:%M:%S")
        else:
            date_str = ts.strftime("%Y-%m-%d") if hasattr(ts, "strftime") else str(ts)[:10]

        close_v = row.get("Close")
        if pd.isna(close_v):
            continue

        open_v = row.get("Open")
        high_v = row.get("High")
        low_v = row.get("Low")
        volume_v = row.get("Volume")

        open_val = float(close_v) if pd.isna(open_v) else float(open_v)
        close_val = float(close_v)
        high_val = max(open_val, close_val) if pd.isna(high_v) else float(high_v)
        low_val = min(open_val, close_val) if pd.isna(low_v) else float(low_v)

        rows.append(
            {
                "date": date_str,
                "open": round(open_val, 4),
                "high": round(high_val, 4),
                "low": round(low_val, 4),
                "close": round(close_val, 4),
                "volume": None if pd.isna(volume_v) else int(volume_v),
            }
        )
    return rows


def _fetch_intraday(market: str, symbol: str, exchange: str) -> list[dict[str, Any]]:
    ticker = _yf_ticker(market, symbol, exchange)
    df = yf.Ticker(ticker).history(period="1d", interval="5m")
    if df.empty and market == "kr":
        df = yf.Ticker(symbol).history(period="1d", interval="5m")
    return _format_ohlcv(df, "intraday")


def _fetch_daily(market: str, symbol: str, days: int) -> list[dict[str, Any]]:
    end = datetime.now().date()
    start = end - timedelta(days=days)
    df = fdr.DataReader(symbol, start.isoformat(), end.isoformat())
    return _format_ohlcv(df, "daily")


def warmup_market(market: str) -> None:
    if market == "kr":
        _kr_listing()
    elif market == "us":
        _us_listing()


def fetch_stock_chart(
    market: str,
    query: str,
    period: str = "3M",
    timeframe: str = "daily",
) -> dict[str, Any]:
    resolved = resolve_symbol(market, query)
    symbol = resolved["symbol"]
    exchange = resolved.get("exchange", "")

    if timeframe not in ("daily", "weekly", "monthly"):
        timeframe = "daily"

    if period == "1D":
        ohlcv = _fetch_intraday(market, symbol, exchange)
        ta_payload = enrich_chart_data(ohlcv, "daily", market)
        interval = "intraday"
        effective_timeframe = "daily"
    else:
        days = max(PERIOD_DAYS.get(period, 90), TIMEFRAME_MIN_DAYS.get(timeframe, 0))
        ohlcv = _fetch_daily(market, symbol, days)
        ta_payload = enrich_chart_data(ohlcv, timeframe, market)
        interval = "daily"
        effective_timeframe = timeframe

    ohlcv = ta_payload["ohlcv"]
    if not ohlcv:
        raise SymbolNotFoundError("표시할 차트 데이터가 없습니다.")

    return {
        **resolved,
        "period": period,
        "currency": "KRW" if market == "kr" else "USD",
        "interval": interval,
        "timeframe": effective_timeframe,
        "ohlcv": ohlcv,
        "indicators": ta_payload.get("indicators", {}),
        "levels": ta_payload.get("levels", {}),
        "summary": ta_payload.get("summary", {}),
    }
