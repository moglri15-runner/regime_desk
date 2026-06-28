"""Unified indicator history routing for US (FRED) and KR (ECOS)."""

from __future__ import annotations

from typing import Any

from ecos_client import KR_HISTORY_CONFIG, fetch_kr_indicator_history
from fred_client import HISTORY_CONFIG as US_HISTORY_CONFIG
from fred_client import fetch_indicator_history as fetch_us_indicator_history

HISTORY_CONFIG: dict[str, dict[str, Any]] = {
    **US_HISTORY_CONFIG,
    **KR_HISTORY_CONFIG,
}


async def fetch_indicator_history(indicator_id: str) -> dict[str, Any]:
    if indicator_id in KR_HISTORY_CONFIG:
        return await fetch_kr_indicator_history(indicator_id)
    if indicator_id in US_HISTORY_CONFIG:
        data = await fetch_us_indicator_history(indicator_id)
        data["region"] = "us"
        return data
    raise ValueError(f"Unknown indicator: {indicator_id}")
