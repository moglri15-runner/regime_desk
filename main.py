"""Macro Analysis MVP — Core macro dashboard with economic regime detection."""

from __future__ import annotations

import asyncio
from datetime import datetime
from pathlib import Path

from dotenv import load_dotenv
from fastapi import Body, FastAPI, HTTPException, Request
from fastapi.responses import HTMLResponse
from fastapi.staticfiles import StaticFiles
from fastapi.templating import Jinja2Templates

from calendar_client import fetch_release_calendar
from ecos_client import fetch_kr_macro
from fred_client import fetch_core_macro, fetch_policy_outlook
from indicators import HISTORY_CONFIG, fetch_indicator_history
from regime import (
    DEFAULT_CUSTOM_SELECTIONS,
    REGIMES,
    REGIME_SELECTABLE_INDICATORS,
    calculate_custom_regime,
    calculate_regime,
)
from stock_client import (
    AmbiguousSymbolError,
    SymbolNotFoundError,
    fetch_stock_chart,
    search_symbols,
    warmup_market,
)

load_dotenv(override=True)

BASE_DIR = Path(__file__).resolve().parent

app = FastAPI(title="Macro Analysis", version="0.1.0")
app.mount("/static", StaticFiles(directory=BASE_DIR / "static"), name="static")
templates = Jinja2Templates(directory=BASE_DIR / "templates")


@app.get("/", response_class=HTMLResponse)
async def index(request: Request):
    return templates.TemplateResponse(request, "index.html", {})


@app.get("/api/macro")
async def macro_api():
    load_dotenv(override=True)
    us_result, kr_result, policy_result = await asyncio.gather(
        fetch_core_macro(),
        fetch_kr_macro(),
        fetch_policy_outlook(),
        return_exceptions=True,
    )

    if isinstance(us_result, Exception):
        if isinstance(us_result, ValueError):
            raise HTTPException(status_code=503, detail=str(us_result)) from us_result
        raise HTTPException(status_code=502, detail=f"Failed to fetch US macro: {us_result}") from us_result

    us_macro = us_result
    us_macro["region"] = "us"
    regime = calculate_regime(us_macro)

    kr_macro: dict
    if isinstance(kr_result, Exception):
        kr_macro = {
            "region": "kr",
            "fetched_at": None,
            "error": str(kr_result),
            "indicators": {},
        }
    else:
        kr_macro = kr_result

    policy_outlook: dict
    if isinstance(policy_result, Exception):
        policy_outlook = {"error": str(policy_result)}
    else:
        policy_outlook = policy_result

    return {
        "macro": {"us": us_macro, "kr": kr_macro},
        "policy_outlook": policy_outlook,
        "regime": regime,
        "regimes_meta": REGIMES,
        "regime_custom_meta": {
            "selectable": REGIME_SELECTABLE_INDICATORS,
            "defaults": DEFAULT_CUSTOM_SELECTIONS,
        },
    }


@app.post("/api/regime/custom")
async def custom_regime_api(
    payload: dict = Body(...),
):
    selections = payload.get("selections", [])
    indicators = payload.get("indicators", {})
    if not isinstance(selections, list) or not isinstance(indicators, dict):
        raise HTTPException(status_code=400, detail="Invalid payload")
    return calculate_custom_regime(indicators, selections)


@app.get("/api/indicators/{indicator_id}/history")
async def indicator_history_api(indicator_id: str):
    load_dotenv(override=True)
    if indicator_id not in HISTORY_CONFIG:
        raise HTTPException(status_code=404, detail=f"Unknown indicator: {indicator_id}")
    try:
        return await fetch_indicator_history(indicator_id)
    except ValueError as exc:
        raise HTTPException(status_code=503, detail=str(exc)) from exc
    except Exception as exc:
        raise HTTPException(
            status_code=502,
            detail=f"Failed to fetch history: {exc}",
        ) from exc


@app.get("/api/calendar")
async def calendar_api(year: int | None = None, month: int | None = None):
    load_dotenv(override=True)
    today = datetime.now().date()
    y = year or today.year
    m = month or today.month
    try:
        return await fetch_release_calendar(y, m)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    except Exception as exc:
        if isinstance(exc, ValueError) and "FRED_API_KEY" in str(exc):
            raise HTTPException(status_code=503, detail=str(exc)) from exc
        raise HTTPException(
            status_code=502,
            detail=f"Failed to fetch calendar: {exc}",
        ) from exc


@app.get("/api/stocks/search")
async def stock_search_api(market: str, q: str, limit: int = 10):
    market = market.lower().strip()
    if market not in ("kr", "us"):
        raise HTTPException(status_code=400, detail="market는 kr 또는 us여야 합니다.")
    try:
        results = await asyncio.to_thread(search_symbols, market, q, limit)
        return {"results": results}
    except Exception as exc:
        raise HTTPException(
            status_code=502,
            detail=f"종목 검색에 실패했습니다: {exc}",
        ) from exc


@app.get("/api/stocks/warmup")
async def stock_warmup_api(market: str):
    market = market.lower().strip()
    if market not in ("kr", "us"):
        raise HTTPException(status_code=400, detail="market는 kr 또는 us여야 합니다.")
    try:
        await asyncio.to_thread(warmup_market, market)
        return {"status": "ok", "market": market}
    except Exception as exc:
        raise HTTPException(
            status_code=502,
            detail=f"종목 목록을 불러오지 못했습니다: {exc}",
        ) from exc


@app.get("/api/stocks/chart")
async def stock_chart_api(
    market: str,
    query: str,
    period: str = "3M",
    timeframe: str = "daily",
):
    market = market.lower().strip()
    if market not in ("kr", "us"):
        raise HTTPException(status_code=400, detail="market는 kr 또는 us여야 합니다.")
    if period not in ("1D", "1W", "1M", "3M", "1Y"):
        raise HTTPException(status_code=400, detail="지원하지 않는 기간입니다.")
    if timeframe not in ("daily", "weekly", "monthly"):
        raise HTTPException(status_code=400, detail="timeframe은 daily, weekly, monthly 중 하나여야 합니다.")

    try:
        return await asyncio.to_thread(fetch_stock_chart, market, query, period, timeframe)
    except AmbiguousSymbolError as exc:
        raise HTTPException(
            status_code=409,
            detail={"message": str(exc), "candidates": exc.candidates},
        ) from exc
    except SymbolNotFoundError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc
    except Exception as exc:
        raise HTTPException(
            status_code=502,
            detail=f"차트 데이터를 불러오지 못했습니다: {exc}",
        ) from exc


@app.get("/api/health")
async def health():
    return {"status": "ok"}
