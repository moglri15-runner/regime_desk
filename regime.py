"""Economic regime scoring from core macro indicators."""

from __future__ import annotations

from typing import Any

REGIMES = {
    "expansion": {
        "label_ko": "확장",
        "label_en": "Expansion",
        "description": "경기가 성장 중입니다. 고용·생산이 개선되고 금리 환경이 비교적 완화적입니다.",
        "color": "#22c55e",
        "investment": {
            "sectors": [
                {"sector": "기술·반도체", "us": "XLK·SOXX", "kr": "삼성·SK하이닉스"},
                {"sector": "경기·금융", "us": "XLY·XLF", "kr": "현대차·KB금융"},
            ],
        },
    },
    "peak": {
        "label_ko": "정점",
        "label_en": "Peak",
        "description": "경기가 정점에 가깝습니다. 인플레이션·금리 부담이 커지고 후행 조짐이 나타날 수 있습니다.",
        "color": "#f59e0b",
        "investment": {
            "sectors": [
                {"sector": "에너지·소재", "us": "XLE·XLB", "kr": "S-Oil·LG화학"},
                {"sector": "방어·헬스", "us": "XLP·XLV", "kr": "오리온·삼성바이오"},
            ],
        },
    },
    "contraction": {
        "label_ko": "수축",
        "label_en": "Contraction",
        "description": "경기 둔화·침체 신호가 우세합니다. 고용·생산 지표가 약화되고 리스크 회피 심리가 강합니다.",
        "color": "#ef4444",
        "investment": {
            "sectors": [
                {"sector": "유틸·통신", "us": "XLU·XLC", "kr": "KT&G·SKT"},
                {"sector": "채권·필수", "us": "TLT·XLP", "kr": "국채ETF·농심"},
            ],
        },
    },
    "trough": {
        "label_ko": "바닥",
        "label_en": "Trough",
        "description": "경기 바닥권 가능성이 있습니다. 금리 인하·수익률 곡선 정상화 등 회복 초기 신호를 확인하세요.",
        "color": "#3b82f6",
        "investment": {
            "sectors": [
                {"sector": "금융·부동산", "us": "XLF·XLRE", "kr": "신한·삼성물산"},
                {"sector": "경기민감", "us": "IWM·XLI", "kr": "건설·코스닥"},
            ],
        },
    },
}

REGIME_SELECTABLE_INDICATORS: list[dict[str, str]] = [
    {"id": "fed_funds_rate", "label": "연준 기준금리", "region": "us"},
    {"id": "yield_10y", "label": "10년 국채 수익률", "region": "us"},
    {"id": "yield_2y", "label": "2년 국채 수익률", "region": "us"},
    {"id": "yield_spread", "label": "수익률 곡선 (10Y−2Y)", "region": "us"},
    {"id": "cpi_yoy", "label": "미국 CPI (YoY)", "region": "us"},
    {"id": "core_pce_yoy", "label": "미국 근원 PCE (YoY)", "region": "us"},
    {"id": "nfp_change", "label": "미국 NFP (전월)", "region": "us"},
    {"id": "unemployment", "label": "미국 실업률", "region": "us"},
    {"id": "industrial_prod_yoy", "label": "미국 산업생산 (YoY)", "region": "us"},
    {"id": "vix", "label": "VIX", "region": "us"},
    {"id": "dxy", "label": "달러 지수", "region": "us"},
    {"id": "us_policy_gap", "label": "시장 내재 금리 방향 (2Y−FF)", "region": "us"},
    {"id": "kr_bok_rate", "label": "한국은행 기준금리", "region": "kr"},
    {"id": "kr_cpi_yoy", "label": "한국 CPI (YoY)", "region": "kr"},
    {"id": "kr_m2", "label": "한국 M2", "region": "kr"},
    {"id": "kr_credit_spread", "label": "회사채 신용 스프레드", "region": "kr"},
    {"id": "kr_usd_krw", "label": "원/달러 환율", "region": "kr"},
]

DEFAULT_CUSTOM_SELECTIONS: list[dict[str, int]] = [
    {"id": "yield_spread", "weight": 8},
    {"id": "core_pce_yoy", "weight": 7},
    {"id": "nfp_change", "weight": 7},
    {"id": "unemployment", "weight": 6},
    {"id": "vix", "weight": 5},
]

# 시스템 기본 국면 (기존 US 핵심 지표 — KR/추가 지표 제외)
SYSTEM_REGIME_INDICATOR_IDS = [
    "yield_spread",
    "unemployment",
    "industrial_prod_yoy",
    "core_pce_yoy",
    "fed_funds_rate",
    "nfp_change",
    "vix",
]


def _get(indicators: dict[str, Any], key: str) -> float | None:
    item = indicators.get(key, {})
    val = item.get("value")
    return float(val) if val is not None else None


def _change(indicators: dict[str, Any], key: str, field: str = "change_3m") -> float | None:
    val = indicators.get(key, {}).get(field)
    return float(val) if val is not None else None


def _score_entry(
    indicator_id: str, regime: str, reason: str, base_weight: int
) -> dict[str, Any]:
    return {
        "indicator_id": indicator_id,
        "regime": regime,
        "reason": reason,
        "base_weight": base_weight,
    }


def signals_for_indicator(indicator_id: str, indicators: dict[str, Any]) -> list[dict[str, Any]]:
    out: list[dict[str, Any]] = []

    if indicator_id == "yield_spread":
        spread = _get(indicators, "yield_spread")
        if spread is None:
            return out
        if spread < -0.25:
            out.append(_score_entry(indicator_id, "contraction", f"수익률 곡선 역전 ({spread:.2f}%p)", 3))
            out.append(_score_entry(indicator_id, "trough", f"수익률 곡선 역전 ({spread:.2f}%p)", 1))
        elif spread < 0:
            out.append(_score_entry(indicator_id, "peak", f"수익률 곡선 평탄/역전 초입 ({spread:.2f}%p)", 2))
            out.append(_score_entry(indicator_id, "contraction", f"수익률 곡선 평탄/역전 초입 ({spread:.2f}%p)", 1))
        elif spread > 0.75:
            out.append(_score_entry(indicator_id, "expansion", f"가파른 수익률 곡선 ({spread:.2f}%p)", 2))
        else:
            out.append(_score_entry(indicator_id, "expansion", f"정상 수익률 곡선 ({spread:.2f}%p)", 1))
        fed_chg = _change(indicators, "fed_funds_rate")
        if spread > 0 and fed_chg is not None and fed_chg <= -0.25:
            out.append(_score_entry(indicator_id, "trough", "금리 인하 + 곡선 정상화 — 회복 초기", 1))
            out.append(_score_entry(indicator_id, "expansion", "금리 인하 + 곡선 정상화 — 회복 초기", 1))

    elif indicator_id == "unemployment":
        unemp_chg = _change(indicators, "unemployment")
        if unemp_chg is None:
            return out
        if unemp_chg > 0.3:
            out.append(_score_entry(indicator_id, "contraction", f"실업률 3개월 +{unemp_chg:.1f}%p", 2))
        elif unemp_chg < -0.2:
            out.append(_score_entry(indicator_id, "expansion", f"실업률 3개월 {unemp_chg:.1f}%p", 2))

    elif indicator_id == "industrial_prod_yoy":
        indpro = _get(indicators, "industrial_prod_yoy")
        if indpro is None:
            return out
        if indpro < -1:
            out.append(_score_entry(indicator_id, "contraction", f"산업생산 YoY {indpro:.1f}%", 2))
        elif indpro > 2:
            out.append(_score_entry(indicator_id, "expansion", f"산업생산 YoY +{indpro:.1f}%", 2))

    elif indicator_id == "core_pce_yoy":
        inflation = _get(indicators, "core_pce_yoy")
        if inflation is None:
            inflation = _get(indicators, "cpi_yoy")
        unemp = _get(indicators, "unemployment")
        if inflation is None:
            return out
        if inflation >= 4:
            out.append(_score_entry(indicator_id, "peak", f"인플레이션 {inflation:.1f}%", 2))
        elif inflation <= 2.5 and unemp is not None and unemp >= 4.5:
            out.append(_score_entry(indicator_id, "trough", f"인플레 {inflation:.1f}% + 실업 {unemp:.1f}%", 2))

    elif indicator_id == "cpi_yoy":
        inflation = _get(indicators, "cpi_yoy")
        unemp = _get(indicators, "unemployment")
        if inflation is None:
            return out
        if inflation >= 4:
            out.append(_score_entry(indicator_id, "peak", f"CPI YoY {inflation:.1f}%", 2))
        elif inflation <= 2.5 and unemp is not None and unemp >= 4.5:
            out.append(_score_entry(indicator_id, "trough", f"CPI {inflation:.1f}% + 실업 {unemp:.1f}%", 2))

    elif indicator_id == "fed_funds_rate":
        fed_chg = _change(indicators, "fed_funds_rate")
        if fed_chg is None:
            return out
        if fed_chg >= 0.25:
            out.append(_score_entry(indicator_id, "peak", f"Fed 금리 3M +{fed_chg:.2f}%p", 1))
            out.append(_score_entry(indicator_id, "contraction", f"Fed 금리 3M +{fed_chg:.2f}%p", 1))
        elif fed_chg <= -0.25:
            out.append(_score_entry(indicator_id, "trough", f"Fed 금리 3M {fed_chg:.2f}%p", 2))
            out.append(_score_entry(indicator_id, "expansion", f"Fed 금리 3M {fed_chg:.2f}%p", 1))

    elif indicator_id == "nfp_change":
        nfp = indicators.get("nfp_change", {})
        nfp_ref = nfp.get("avg_3m")
        if nfp_ref is None:
            nfp_ref = nfp.get("value")
        if nfp_ref is None:
            return out
        if nfp_ref < 50:
            out.append(_score_entry(indicator_id, "contraction", f"고용 둔화 (+{nfp_ref:.0f}K)", 2))
        elif nfp_ref >= 150:
            out.append(_score_entry(indicator_id, "expansion", f"고용 견조 (+{nfp_ref:.0f}K)", 2))

    elif indicator_id == "vix":
        vix = _get(indicators, "vix")
        if vix is None:
            return out
        if vix >= 25:
            out.append(_score_entry(indicator_id, "contraction", f"VIX {vix:.1f}", 2))
        elif vix <= 15:
            out.append(_score_entry(indicator_id, "expansion", f"VIX {vix:.1f}", 1))

    elif indicator_id == "yield_10y":
        y10 = _get(indicators, "yield_10y")
        if y10 is None:
            return out
        if y10 >= 4.5:
            out.append(_score_entry(indicator_id, "peak", f"10Y {y10:.2f}% — 금리 부담", 1))
            out.append(_score_entry(indicator_id, "contraction", f"10Y {y10:.2f}% — 금리 부담", 1))
        elif y10 <= 3.0:
            out.append(_score_entry(indicator_id, "trough", f"10Y {y10:.2f}% — 완화/둔화", 1))

    elif indicator_id == "yield_2y":
        y2 = _get(indicators, "yield_2y")
        if y2 is None:
            return out
        if y2 >= 4.5:
            out.append(_score_entry(indicator_id, "peak", f"2Y {y2:.2f}%", 1))
        elif y2 <= 3.0:
            out.append(_score_entry(indicator_id, "trough", f"2Y {y2:.2f}%", 1))

    elif indicator_id == "dxy":
        dxy = _get(indicators, "dxy")
        if dxy is None:
            return out
        if dxy >= 105:
            out.append(_score_entry(indicator_id, "contraction", f"강달러 DXY {dxy:.1f}", 1))
        elif dxy <= 95:
            out.append(_score_entry(indicator_id, "expansion", f"약달러 DXY {dxy:.1f}", 1))

    elif indicator_id == "us_policy_gap":
        gap = _get(indicators, "us_policy_gap")
        if gap is None:
            return out
        if gap <= -0.25:
            out.append(_score_entry(indicator_id, "trough", f"2Y−FF {gap:.2f}%p (인하 기대)", 2))
            out.append(_score_entry(indicator_id, "expansion", f"2Y−FF {gap:.2f}%p", 1))
        elif gap >= 0.25:
            out.append(_score_entry(indicator_id, "peak", f"2Y−FF +{gap:.2f}%p", 1))

    elif indicator_id == "kr_bok_rate":
        ch = _change(indicators, "kr_bok_rate")
        if ch is None:
            return out
        if ch >= 0.25:
            out.append(_score_entry(indicator_id, "peak", f"한은 금리 3M +{ch:.2f}%p", 2))
        elif ch <= -0.25:
            out.append(_score_entry(indicator_id, "trough", f"한은 금리 3M {ch:.2f}%p", 2))
            out.append(_score_entry(indicator_id, "expansion", f"한은 금리 3M {ch:.2f}%p", 1))

    elif indicator_id == "kr_cpi_yoy":
        cpi = _get(indicators, "kr_cpi_yoy")
        if cpi is None:
            return out
        if cpi >= 3.5:
            out.append(_score_entry(indicator_id, "peak", f"한국 CPI {cpi:.1f}%", 2))
        elif cpi <= 2.0:
            out.append(_score_entry(indicator_id, "trough", f"한국 CPI {cpi:.1f}%", 1))

    elif indicator_id == "kr_m2":
        yoy = indicators.get("kr_m2", {}).get("yoy_pct")
        if yoy is None:
            return out
        if yoy >= 8:
            out.append(_score_entry(indicator_id, "expansion", f"M2 YoY +{yoy:.1f}%p", 2))
        elif yoy <= 3:
            out.append(_score_entry(indicator_id, "contraction", f"M2 YoY +{yoy:.1f}%p", 1))

    elif indicator_id == "kr_credit_spread":
        spread = _get(indicators, "kr_credit_spread")
        ch = _change(indicators, "kr_credit_spread")
        if spread is not None:
            if spread >= 0.8:
                out.append(_score_entry(indicator_id, "contraction", f"신용 스프레드 {spread:.2f}%p", 2))
            elif spread <= 0.45:
                out.append(_score_entry(indicator_id, "expansion", f"신용 스프레드 {spread:.2f}%p", 1))
        if ch is not None and ch >= 0.15:
            out.append(_score_entry(indicator_id, "contraction", f"신용 스프레드 3M +{ch:.2f}%p", 1))

    elif indicator_id == "kr_usd_krw":
        fx = _get(indicators, "kr_usd_krw")
        if fx is None:
            return out
        if fx >= 1400:
            out.append(_score_entry(indicator_id, "contraction", f"원화 약세 {fx:.0f}원", 1))
        elif fx <= 1250:
            out.append(_score_entry(indicator_id, "expansion", f"원화 강세 {fx:.0f}원", 1))

    return out


def _finalize_regime(scores: dict[str, int], signals: list[dict[str, Any]]) -> dict[str, Any]:
    primary = max(scores, key=scores.get)
    total = sum(scores.values()) or 1
    confidence = round(scores[primary] / total * 100)
    regime_info = REGIMES[primary]
    return {
        "regime": primary,
        "label_ko": regime_info["label_ko"],
        "label_en": regime_info["label_en"],
        "description": regime_info["description"],
        "color": regime_info["color"],
        "confidence": confidence,
        "scores": scores,
        "signals": sorted(signals, key=lambda s: s["weight"], reverse=True),
    }


def calculate_regime(macro_data: dict[str, Any]) -> dict[str, Any]:
    indicators = macro_data["indicators"]
    scores = {k: 0 for k in REGIMES}
    signals: list[dict[str, Any]] = []

    for ind_id in SYSTEM_REGIME_INDICATOR_IDS:
        for entry in signals_for_indicator(ind_id, indicators):
            w = entry["base_weight"]
            scores[entry["regime"]] += w
            signals.append(
                {
                    "regime": entry["regime"],
                    "reason": entry["reason"],
                    "weight": w,
                    "indicator_id": ind_id,
                }
            )

    return _finalize_regime(scores, signals)


def calculate_custom_regime(
    indicators: dict[str, Any],
    selections: list[dict[str, Any]],
) -> dict[str, Any]:
    scores = {k: 0 for k in REGIMES}
    signals: list[dict[str, Any]] = []
    valid_ids = {m["id"] for m in REGIME_SELECTABLE_INDICATORS}

    for sel in selections:
        ind_id = sel.get("id")
        if ind_id not in valid_ids:
            continue
        user_weight = sel.get("weight", 5)
        try:
            user_weight = int(user_weight)
        except (TypeError, ValueError):
            user_weight = 5
        user_weight = max(1, min(10, user_weight))

        for entry in signals_for_indicator(ind_id, indicators):
            w = entry["base_weight"] * user_weight
            scores[entry["regime"]] += w
            label = next(
                (m["label"] for m in REGIME_SELECTABLE_INDICATORS if m["id"] == ind_id),
                ind_id,
            )
            signals.append(
                {
                    "regime": entry["regime"],
                    "reason": f"[{label}] {entry['reason']}",
                    "weight": w,
                    "indicator_id": ind_id,
                    "user_weight": user_weight,
                    "base_weight": entry["base_weight"],
                }
            )

    if not signals:
        return {
            "regime": "expansion",
            "label_ko": "—",
            "label_en": "—",
            "description": "지표를 1개 이상 선택하고 가중치를 설정하세요.",
            "color": "#8b9ab5",
            "confidence": 0,
            "scores": scores,
            "signals": [],
            "empty": True,
        }

    return _finalize_regime(scores, signals)
