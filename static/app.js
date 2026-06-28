const REGIME_ICONS = {
  expansion: "📈",
  peak: "🔺",
  contraction: "📉",
  trough: "🔄",
};

const REGIME_ORDER = ["expansion", "peak", "contraction", "trough"];

const REGIME_LABELS = {
  expansion: "확장",
  peak: "정점",
  contraction: "수축",
  trough: "바닥",
};

const US_CATEGORY_ORDER = [
  "fed_funds_rate",
  "yield_10y",
  "yield_2y",
  "yield_spread",
  "cpi_yoy",
  "core_pce_yoy",
  "nfp_change",
  "unemployment",
  "industrial_prod_yoy",
  "vix",
  "dxy",
];

const POLICY_CATEGORY_ORDER = ["us_policy_gap"];

const KR_CATEGORY_ORDER = [
  "kr_bok_rate",
  "kr_cpi_yoy",
  "kr_m2",
  "kr_credit_spread",
  "kr_usd_krw",
];

const CATEGORY_ORDER = [...US_CATEGORY_ORDER, ...POLICY_CATEGORY_ORDER, ...KR_CATEGORY_ORDER];

const POLICY_DIRECTION = {
  easing: { label: "▼ 완화 (인하 기대)", cls: "easing" },
  tightening: { label: "▲ 긴축 (인상 기대)", cls: "tightening" },
  neutral: { label: "— 중립 (동결 구간)", cls: "neutral" },
};

const CHART_COLORS = [
  "#3b82f6", "#22c55e", "#f59e0b", "#ef4444", "#a855f7",
  "#06b6d4", "#ec4899", "#84cc16", "#f97316", "#6366f1", "#14b8a6",
];

const UNIT_AXIS = {
  "%": { id: "yPct", label: "%", position: "left" },
  "천 명": { id: "yJobs", label: "천 명", position: "right" },
  "십억원": { id: "yKrw", label: "십억원", position: "right" },
  "원": { id: "yFx", label: "원", position: "right" },
  "%p": { id: "ySpread", label: "%p", position: "left" },
  "": { id: "yIdx", label: "지수", position: "right" },
};

let chartInstance = null;
let chartModalOpen = false;
let chartSeriesList = [];
let indicatorLabels = {};
const historyCache = new Map();

const INDICATOR_TOOLTIPS = {
  fed_funds_rate: {
    title: "연준 기준금리",
    desc: "미국 연방준비제도(Fed)가 설정하는 단기 정책금리입니다. 차입 비용과 유동성의 기준이 됩니다.",
    impact: "인상 시 금융 조건이 긴축되어 성장·주식·채권에 하방 압력(정점·수축 신호). 인하는 유동성을 확대해 경기 부양·회복(바닥·확장)에 유리합니다.",
  },
  yield_10y: {
    title: "10년 국채 수익률",
    desc: "미국 10년 만기 국채의 시장 수익률로, 장기 성장·인플레이션 기대를 반영합니다.",
    impact: "상승 시 장기 금리 부담이 커져 주택·투자·주식 밸류에이션에 부담(긴축 환경). 하락은 성장 둔화 우려 또는 완화 기대를 시사할 수 있습니다.",
  },
  yield_2y: {
    title: "2년 국채 수익률",
    desc: "단기 금리 민감도가 높아, 향후 1~2년 내 연준 정책 경로를 시장이 어떻게 보는지 반영합니다.",
    impact: "빠르게 오르면 추가 긴축 기대(정점), Fed 대비 하락하면 인하 기대(바닥). 정책 전환의 선행 신호로 자주 참고됩니다.",
  },
  yield_spread: {
    title: "수익률 곡선 (10년 − 2년)",
    desc: "장기와 단기 금리의 차이입니다. 역전(단기 > 장기)은 역사적으로 침체 선행 신호로 알려져 있습니다.",
    impact: "역전·평탄화 → 수축·바닥 국면 가능성↑. 가파른 정상 곡선 → 확장 국면에서 성장 기대가 반영된 경우가 많습니다.",
  },
  cpi_yoy: {
    title: "소비자물가 CPI (전년 대비)",
    desc: "가계가 구매하는 재화·서비스 묶음의 전년 대비 물가 상승률입니다.",
    impact: "높을수록 Fed 긴축 지속·고금리 유지 압력(정점). 둔화하면 금리 인하 여지가 열리며 바닥·확장 전환에 도움이 될 수 있습니다.",
  },
  core_pce_yoy: {
    title: "근원 PCE (전년 대비)",
    desc: "Fed가 정책 판단의 핵심 지표로 보는 근원 개인소비지출 물가입니다. 에너지·식품 변동성을 줄인 지표입니다.",
    impact: "CPI와 함께 인플레이션 압력을 봅니다. 목표(약 2%) 상회 지속 → 긴축·정점, 목표 근접·하회 → 완화·회복(바닥) 기대가 강해집니다.",
  },
  nfp_change: {
    title: "비농업 고용 (NFP, 전월 대비)",
    desc: "농업을 제외한 미국 신규 고용 증감입니다. 노동시장 건강도의 대표 지표입니다.",
    impact: "견조한 증가 → 소비·성장 지속(확장). 급격한 둔화·감소 → 경기 둔화·수축 신호. Fed는 고용 둔화를 금리 인하 근거로 자주 봅니다.",
  },
  unemployment: {
    title: "실업률",
    desc: "경제활동인구 중 실업자 비율입니다. 고용 시장의 후행·종합 지표입니다.",
    impact: "하락 추세 → 확장. 급등·상승 지속 → 수축·침체 우려. Sahm Rule 등에서 실업률 급등은 침체 경보로 쓰입니다.",
  },
  industrial_prod_yoy: {
    title: "산업생산 (전년 대비)",
    desc: "제조·광업·유틸리티 등 실물 생산 활동의 전년 대비 변화입니다.",
    impact: "플러스·개선 → 실물 경기 회복·확장. 마이너스·악화 → 수요 둔화·수축. 경기 사이클의 동행 지표로 활용됩니다.",
  },
  vix: {
    title: "VIX (변동성 지수)",
    desc: "S&P 500 옵션 내재 변동성에서 산출하는 ‘공포 지수’입니다. 시장 불안 심리를 반영합니다.",
    impact: "급등(25+) → 리스크 회피·수축 환경. 낮은 수준(15↓) → 위험 선호·확장에 유리. 금융 스트레스의 보조 신호로 봅니다.",
  },
  dxy: {
    title: "달러 무역가중지수",
    desc: "미국 주요 교역국 통화 대비 달러 강도를 종합한 지수입니다.",
    impact: "강달러 → 수출·신흥국·원자재에 부담, 글로벌 금융 조건 긴축. 약달러 → 유동성 완화·위험자산에 우호적일 수 있습니다.",
  },
  us_policy_gap: {
    title: "시장 내재 금리 방향 (2Y − 기준금리)",
    desc: "2년물 국채 수익률과 현재 Fed 기준금리 중간값의 차이입니다. 시장이 앞으로 정책금리를 어디로 보는지의 프록시입니다.",
    impact: "음수 → 시장이 향후 인하를 반영(완화·바닥). 양수 → 추가 인상 또는 고금리 유지 기대(긴축·정점). FedWatch 대체 지표로 활용합니다.",
  },
  us_dot_plot: {
    title: "Dot Plot 중앙값",
    desc: "FOMC 위원들이 제출한 연말 기준금리 전망의 중앙값(SEP)입니다. 연준 공식 전망입니다.",
    impact: "현재 금리보다 낮으면 연준도 완화 경로를 시사(바닥·확장). 높으면 긴축 유지·정점 압력. 시장 기대와 비교해 정책 괴리를 볼 수 있습니다.",
  },
  kr_bok_rate: {
    title: "한국은행 기준금리",
    desc: "한국은행 금통위가 결정하는 정책금리입니다. 국내 대출·예금·자산 가격의 기준 금리입니다.",
    impact: "인상 → 내수·부동산·주식에 긴축(정점). 인하 → 유동성 확대·경기 부양(바닥·확장). 미국 금리와의 스프레드도 환율에 영향을 줍니다.",
  },
  kr_cpi_yoy: {
    title: "소비자물가 CPI (전년 대비)",
    desc: "국내 가계가 구매하는 품목의 전년 대비 물가 상승률입니다.",
    impact: "높은 인플레 → 한국은행 긴축·고금리 유지 압력. 둔화 → 금리 인하 여지, 실질 구매력 개선으로 내수·확장에 긍정적일 수 있습니다.",
  },
  kr_m2: {
    title: "M2 (평잔, 광의통화)",
    desc: "현금·예금·MMDA 등 유동성을 포함한 광의 통화 지표입니다. 금융 시스템의 유동성 규모를 보여줍니다.",
    impact: "증가·YoY 확대 → 유동성 풍부, 자산·신용 확장(확장). 급감·둔화 → 긴축·수축 환경. 글로벌 유동성과 함께 주식 밸류에 영향을 줍니다.",
  },
  kr_credit_spread: {
    title: "회사채 신용 스프레드",
    desc: "회사채(3Y, AA−) 수익률에서 국고채(3Y) 수익률을 뺀 값입니다. 스프레드가 클수록 시장이 기업 신용 리스크를 더 크게 본다는 뜻입니다.",
    impact: "스프레드 확대(상승) → 기업 조달 비용↑, 신용 경색·디폴트 우려↑, 수축 국면 신호. 스프레드 축소(하락) → 신용 환경 개선·위험 선호 회복, 확장·회복에 유리. 금융 스트레스의 핵심 지표입니다.",
  },
  kr_usd_krw: {
    title: "원/달러 환율",
    desc: "1달러당 원화 가격입니다. 수출 경쟁력·수입 물가·외국인 자금 흐름에 직접 영향을 줍니다.",
    impact: "급등(원화 약세) → 수입 물가·인플레 압력, 외국인 이탈 우려(수축). 안정·약세 → 수입 물가 완화·외국인 유입에 유리할 수 있습니다.",
  },
};

function hideIndicatorTooltip() {
  const tip = document.getElementById("indicator-tooltip");
  if (!tip) return;
  tip.classList.add("hidden");
  tip.setAttribute("aria-hidden", "true");
}

function positionIndicatorTooltip(tip, anchorEl) {
  tip.classList.remove("hidden");
  tip.style.visibility = "hidden";
  tip.style.left = "0";
  tip.style.top = "0";

  const rect = anchorEl.getBoundingClientRect();
  const tipW = tip.offsetWidth;
  const tipH = tip.offsetHeight;
  const margin = 10;

  let left = rect.left + rect.width / 2 - tipW / 2;
  left = Math.max(margin, Math.min(left, window.innerWidth - tipW - margin));

  let top = rect.top - tipH - margin;
  if (top < margin) {
    top = rect.bottom + margin;
  }

  tip.style.left = `${left}px`;
  tip.style.top = `${top}px`;
  tip.style.visibility = "visible";
}

function showIndicatorTooltip(key, anchorEl) {
  const meta = INDICATOR_TOOLTIPS[key];
  if (!meta || !anchorEl) return;

  const tip = document.getElementById("indicator-tooltip");
  if (!tip) return;

  tip.innerHTML = `
    <p class="ind-tooltip-title">${meta.title}</p>
    <p class="ind-tooltip-desc">${meta.desc}</p>
    <p class="ind-tooltip-impact"><strong>거시국면 영향</strong>${meta.impact}</p>
  `;
  tip.setAttribute("aria-hidden", "false");
  positionIndicatorTooltip(tip, anchorEl);
}

function attachIndicatorTooltip(el, key) {
  if (!INDICATOR_TOOLTIPS[key]) return;
  el.addEventListener("mouseenter", () => showIndicatorTooltip(key, el));
  el.addEventListener("mouseleave", hideIndicatorTooltip);
  el.addEventListener("focus", () => showIndicatorTooltip(key, el));
  el.addEventListener("blur", hideIndicatorTooltip);
}

function formatValue(key, item) {
  if (item.value == null) return "—";
  const v = item.value;
  if (key === "yield_spread" || key === "kr_credit_spread" || key === "us_policy_gap") {
    return `${v >= 0 ? "+" : ""}${v.toFixed(2)}%p`;
  }
  if (item.unit === "%p") return `${v >= 0 ? "+" : ""}${v.toFixed(2)}%p`;
  if (key === "nfp_change") return `${v >= 0 ? "+" : ""}${v.toFixed(0)}천`;
  if (key === "kr_m2") return `${v.toLocaleString("ko-KR", { maximumFractionDigits: 1 })}`;
  if (item.unit === "%") return `${v.toFixed(2)}%`;
  if (item.unit === "원") return `${v.toFixed(2)}`;
  if (item.unit === "십억원") return `${v.toLocaleString("ko-KR", { maximumFractionDigits: 1 })}`;
  if (key === "vix" || key === "dxy") return v.toFixed(2);
  return String(v);
}

function formatChange(val, suffix = "") {
  if (val == null) return null;
  const cls = val > 0 ? "positive" : val < 0 ? "negative" : "neutral";
  const sign = val > 0 ? "+" : "";
  return { text: `${sign}${val}${suffix}`, cls };
}

function renderIndicatorGrid(gridId, order, indicators) {
  const grid = document.getElementById(gridId);
  grid.innerHTML = "";

  for (const key of order) {
    const item = indicators[key];
    if (!item) continue;

    const card = document.createElement("button");
    card.type = "button";
    card.className = "indicator-card";
    card.dataset.indicatorId = key;

    let extra = "";
    if (key === "nfp_change" && item.avg_3m != null) {
      extra = `<div class="ind-change neutral">3개월 평균: +${item.avg_3m.toFixed(0)}천</div>`;
    } else if (key === "kr_m2" && item.yoy_pct != null) {
      const ch = formatChange(item.yoy_pct, "%p");
      extra = `<div class="ind-change ${ch.cls}">전년 대비 ${ch.text} (12개월)</div>`;
    } else if (key === "kr_credit_spread" && item.change_3m != null) {
      const ch = formatChange(item.change_3m, "%p");
      extra = `<div class="ind-change ${ch.cls}">${ch.text} (3개월)</div>`;
    } else if (item.change_3m != null) {
      const ch = formatChange(item.change_3m, "%p");
      extra = `<div class="ind-change ${ch.cls}">${ch.text} (3개월)</div>`;
    }

    card.innerHTML = `
      <div class="ind-label">${item.label}</div>
      <div class="ind-value">${formatValue(key, item)}</div>
      <div class="ind-meta">${item.date || ""}${item.unit && key !== "kr_m2" ? ` · ${item.unit}` : key === "kr_m2" ? " · 십억원" : ""}</div>
      ${extra}
    `;
    card.addEventListener("click", () => openChartModal(key, item.label));
    attachIndicatorTooltip(card, key);
    grid.appendChild(card);
  }
}

function renderIndicators(usIndicators, krIndicators) {
  renderIndicatorGrid("indicator-grid-us", US_CATEGORY_ORDER, usIndicators);
  renderIndicatorGrid("indicator-grid-kr", KR_CATEGORY_ORDER, krIndicators);
}

function renderPolicyOutlook(outlook) {
  const grid = document.getElementById("policy-outlook-grid");
  const errorEl = document.getElementById("policy-error");
  const linkEl = document.getElementById("atlanta-fed-link");
  grid.innerHTML = "";

  if (outlook.error) {
    errorEl.textContent = outlook.error;
    errorEl.classList.remove("hidden");
    return;
  }
  errorEl.classList.add("hidden");

  if (outlook.atlanta_fed_mpt_url) {
    linkEl.href = outlook.atlanta_fed_mpt_url;
  }

  const gap = outlook.policy_gap;
  if (gap) {
    const dir = POLICY_DIRECTION[gap.direction] || POLICY_DIRECTION.neutral;
    let extra = "";
    if (gap.change_3m != null) {
      const ch = formatChange(gap.change_3m, "%p");
      extra = `<div class="ind-change ${ch.cls}">${ch.text} (3개월)</div>`;
    }
    const detail =
      gap.yield_2y != null && gap.ff_mid != null
        ? `<div class="policy-detail">2Y ${gap.yield_2y.toFixed(2)}% − 기준금리 중간 ${gap.ff_mid.toFixed(2)}%</div>`
        : "";

    const card = document.createElement("button");
    card.type = "button";
    card.className = "policy-card policy-card-clickable";
    card.innerHTML = `
      <div class="ind-label">${gap.label}</div>
      <div class="ind-value">${formatValue("us_policy_gap", gap)}</div>
      <div class="policy-direction ${dir.cls}">${dir.label}</div>
      <div class="ind-meta">${gap.date || ""} · ${gap.unit}</div>
      ${detail}
      ${extra}
    `;
    card.addEventListener("click", () => openChartModal(gap.indicator_id, gap.label));
    attachIndicatorTooltip(card, gap.indicator_id);
    grid.appendChild(card);
    indicatorLabels[gap.indicator_id] = gap.label;
  }

  const dot = outlook.dot_plot;
  if (dot) {
    let dotExtra = "";
    if (dot.gap_vs_current != null) {
      const ch = formatChange(dot.gap_vs_current, "%p");
      dotExtra = `<div class="ind-change ${ch.cls}">현재 대비 ${ch.text}</div>`;
    }
    const detail =
      dot.current_ff_mid != null
        ? `<div class="policy-detail">현재 기준금리 중간 ${dot.current_ff_mid.toFixed(2)}%</div>`
        : "";

    const card = document.createElement("div");
    card.className = "policy-card";
    card.innerHTML = `
      <div class="ind-label">${dot.label}</div>
      <div class="ind-value">${dot.value != null ? `${dot.value.toFixed(2)}%` : "—"}</div>
      <div class="ind-meta">${dot.date ? `갱신 ${dot.date}` : "—"} · 분기 (FOMC SEP)</div>
      ${detail}
      ${dotExtra}
    `;
    attachIndicatorTooltip(card, "us_dot_plot");
    grid.appendChild(card);
  }
}

function renderScores(scores, activeRegime, regimesMeta) {
  const grid = document.getElementById("score-grid");
  grid.innerHTML = "";

  for (const [key, meta] of Object.entries(regimesMeta)) {
    const card = document.createElement("div");
    card.className = `score-card${key === activeRegime ? " active" : ""}`;
    card.style.color = meta.color;
    card.innerHTML = `
      <div class="score-name">${meta.label_ko}</div>
      <div class="score-value">${scores[key] ?? 0}</div>
    `;
    grid.appendChild(card);
  }
}

function renderSignals(signals, regimesMeta) {
  const list = document.getElementById("signal-list");
  list.innerHTML = "";

  if (!signals.length) {
    list.innerHTML = "<li class='signal-item'>판단 근거 데이터 부족</li>";
    return;
  }

  for (const sig of signals) {
    const meta = regimesMeta[sig.regime] || {};
    const li = document.createElement("li");
    li.className = "signal-item";
    li.style.borderLeftColor = meta.color || "#243044";
    li.innerHTML = `
      <span class="signal-tag" style="color:${meta.color}">${REGIME_LABELS[sig.regime] || sig.regime}</span>
      <span>${sig.reason}</span>
    `;
    list.appendChild(li);
  }
}

function renderRegime(regime) {
  const hero = document.getElementById("regime-hero");
  const badge = document.getElementById("regime-badge");
  const title = document.getElementById("regime-title");
  const desc = document.getElementById("regime-desc");
  const confVal = document.getElementById("confidence-value");
  const confFill = document.getElementById("confidence-fill");

  hero.style.borderColor = regime.color;
  badge.textContent = REGIME_ICONS[regime.regime] || "—";
  badge.style.borderColor = regime.color;
  badge.style.color = regime.color;
  title.textContent = `${regime.label_ko} (${regime.label_en})`;
  title.style.color = regime.color;
  desc.textContent = regime.description;
  confVal.textContent = `${regime.confidence}%`;
  confFill.style.width = `${regime.confidence}%`;
  confFill.style.background = regime.color;
}

function buildInvestLine(sector) {
  const li = document.createElement("li");
  li.className = "regime-invest-line";
  li.innerHTML = `
    <span class="regime-invest-line-sector">${sector.sector}</span>
    <span class="regime-invest-line-tickers">${sector.us || "—"} / ${sector.kr || "—"}</span>
  `;
  return li;
}

function renderRegimeInvestments(regimesMeta) {
  const container = document.getElementById("regime-invest-all");
  if (!container) return;
  container.innerHTML = "";

  for (const key of REGIME_ORDER) {
    const meta = regimesMeta?.[key] || {};
    const inv = meta.investment;
    if (!inv) continue;

    const panel = document.createElement("div");
    panel.className = "regime-invest-panel";
    panel.style.borderTopColor = meta.color || "var(--border)";

    const head = document.createElement("div");
    head.className = "regime-invest-panel-head";
    head.innerHTML = `
      <span class="regime-invest-panel-icon">${REGIME_ICONS[key] || "—"}</span>
      <span class="regime-invest-panel-title" style="color:${meta.color || "var(--text)"}">
        ${meta.label_ko || REGIME_LABELS[key]}
      </span>
    `;
    panel.appendChild(head);

    const list = document.createElement("ul");
    list.className = "regime-invest-lines";
    for (const sector of inv.sectors || []) {
      list.appendChild(buildInvestLine(sector));
    }
    panel.appendChild(list);

    container.appendChild(panel);
  }
}

const CUSTOM_REGIME_KEY = "macro_custom_regime_v1";
const CUSTOM_REGIME_INLINE_BP = 900;
let customRegimeIndicators = {};
let customRegimeMeta = {};
let customUpdateTimer = null;
let customRegimeModalOpen = false;

function isCustomRegimeInline() {
  return window.innerWidth > CUSTOM_REGIME_INLINE_BP;
}

function placeCustomRegimeConfig() {
  const config = document.getElementById("custom-regime-config");
  const host = document.getElementById("custom-regime-config-host");
  const modalBody = document.getElementById("custom-regime-modal-body");
  if (!config || !host || !modalBody) return;

  if (isCustomRegimeInline()) {
    host.appendChild(config);
    host.classList.remove("hidden");
  } else {
    modalBody.appendChild(config);
    host.classList.add("hidden");
  }
}

function openCustomRegimeModal() {
  placeCustomRegimeConfig();
  const modal = document.getElementById("custom-regime-modal");
  modal.classList.remove("hidden");
  modal.setAttribute("aria-hidden", "false");
  customRegimeModalOpen = true;
  document.body.style.overflow = "hidden";
}

function closeCustomRegimeModal() {
  const modal = document.getElementById("custom-regime-modal");
  modal.classList.add("hidden");
  modal.setAttribute("aria-hidden", "true");
  customRegimeModalOpen = false;
  if (!chartModalOpen) {
    document.body.style.overflow = "";
  }
}

function toggleCustomRegimeConfig() {
  const host = document.getElementById("custom-regime-config-host");
  const btn = document.getElementById("custom-regime-toggle");

  if (isCustomRegimeInline()) {
    host.classList.toggle("collapsed");
    const open = !host.classList.contains("collapsed");
    btn.setAttribute("aria-expanded", open ? "true" : "false");
    return;
  }

  openCustomRegimeModal();
}

function flattenIndicatorsForRegime(us, kr, policy) {
  const merged = { ...(us?.indicators || {}), ...(kr?.indicators || {}) };
  if (policy?.policy_gap) {
    merged.us_policy_gap = { ...policy.policy_gap };
  }
  return merged;
}

function loadCustomSelectionState(defaults) {
  try {
    const raw = localStorage.getItem(CUSTOM_REGIME_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed) && parsed.length) return parsed;
    }
  } catch (_) {
    /* ignore */
  }
  return (defaults || []).map((d) => ({ id: d.id, weight: d.weight, enabled: true }));
}

function saveCustomSelectionState(state) {
  try {
    localStorage.setItem(CUSTOM_REGIME_KEY, JSON.stringify(state));
  } catch (_) {
    /* ignore */
  }
}

function renderCustomRegime(regime) {
  const card = document.getElementById("custom-regime-card");
  const badge = document.getElementById("custom-regime-badge");
  const title = document.getElementById("custom-regime-title");
  const desc = document.getElementById("custom-regime-desc");
  const confVal = document.getElementById("custom-confidence-value");
  const confFill = document.getElementById("custom-confidence-fill");

  card.style.borderColor = regime.color || "var(--border)";
  badge.textContent = REGIME_ICONS[regime.regime] || "—";
  badge.style.borderColor = regime.color || "var(--border)";
  badge.style.color = regime.color || "var(--text-muted)";
  title.textContent =
    regime.empty ? regime.label_ko : `${regime.label_ko} (${regime.label_en})`;
  title.style.color = regime.color || "var(--text-muted)";
  desc.textContent = regime.description;
  confVal.textContent = regime.empty ? "—" : `${regime.confidence}%`;
  confFill.style.width = regime.empty ? "0%" : `${regime.confidence}%`;
  confFill.style.background = regime.color || "var(--accent)";
}

function renderCustomSignals(signals) {
  const list = document.getElementById("custom-signal-list");
  list.innerHTML = "";
  if (!signals?.length) {
    list.innerHTML = "<li>활성화된 지표에서 판단 근거가 없습니다.</li>";
    return;
  }
  for (const sig of signals.slice(0, 12)) {
    const meta = customRegimeMeta[sig.regime] || {};
    const li = document.createElement("li");
    li.style.borderLeftColor = meta.color || "#243044";
    li.innerHTML = `
      <span style="color:${meta.color || "#8b9ab5"}; font-weight:600; margin-right:0.35rem">
        ${REGIME_LABELS[sig.regime] || sig.regime}
      </span>
      ${sig.reason}
      <span style="opacity:0.7"> · 가중 ${sig.weight}</span>
    `;
    list.appendChild(li);
  }
}

function renderCustomRegimePicker(selectable, savedState) {
  const picker = document.getElementById("custom-regime-picker");
  const savedMap = new Map(savedState.map((s) => [s.id, s]));

  picker.innerHTML = "";
  for (const item of selectable) {
    const saved = savedMap.get(item.id);
    const enabled = saved ? saved.enabled !== false : false;
    const weight = saved?.weight ?? 5;

    const row = document.createElement("div");
    row.className = `custom-ind-row${enabled ? "" : " disabled"}`;
    row.dataset.id = item.id;
    row.innerHTML = `
      <input type="checkbox" ${enabled ? "checked" : ""} aria-label="${item.label} 사용" />
      <span class="custom-ind-tag ${item.region}">${item.region === "us" ? "US" : "KR"}</span>
      <span class="custom-ind-label">${item.label}</span>
      <span class="custom-ind-weight">
        <input type="range" min="1" max="10" step="1" value="${weight}" ${enabled ? "" : "disabled"} />
        <span class="custom-ind-weight-val">${weight}</span>
      </span>
    `;

    const cb = row.querySelector('input[type="checkbox"]');
    const range = row.querySelector('input[type="range"]');
    const valEl = row.querySelector(".custom-ind-weight-val");

    cb.addEventListener("change", () => {
      row.classList.toggle("disabled", !cb.checked);
      range.disabled = !cb.checked;
      scheduleCustomRegimeUpdate();
    });
    range.addEventListener("input", () => {
      valEl.textContent = range.value;
      scheduleCustomRegimeUpdate();
    });

    picker.appendChild(row);
  }
}

function getCustomSelectionsFromUI() {
  const state = [];
  const selections = [];
  document.querySelectorAll(".custom-ind-row").forEach((row) => {
    const id = row.dataset.id;
    const cb = row.querySelector('input[type="checkbox"]');
    const range = row.querySelector('input[type="range"]');
    const enabled = cb.checked;
    const weight = parseInt(range.value, 10);
    state.push({ id, weight, enabled });
    if (enabled) selections.push({ id, weight });
  });
  saveCustomSelectionState(state);
  return selections;
}

function scheduleCustomRegimeUpdate() {
  clearTimeout(customUpdateTimer);
  customUpdateTimer = setTimeout(updateCustomRegime, 150);
}

async function updateCustomRegime() {
  const selections = getCustomSelectionsFromUI();
  try {
    const res = await fetch("/api/regime/custom", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        selections,
        indicators: customRegimeIndicators,
      }),
    });
    const body = await res.json();
    if (!res.ok) throw new Error(body.detail || res.statusText);
    renderCustomRegime(body);
    renderCustomSignals(body.signals);
  } catch (err) {
    renderCustomRegime({
      regime: "expansion",
      label_ko: "오류",
      label_en: "Error",
      description: err.message,
      color: "#ef4444",
      confidence: 0,
      empty: true,
    });
    renderCustomSignals([]);
  }
}

function setupCustomRegime(meta, indicators, regimesMeta) {
  customRegimeIndicators = indicators;
  customRegimeMeta = regimesMeta || {};
  const saved = loadCustomSelectionState(meta?.defaults);
  renderCustomRegimePicker(meta?.selectable || [], saved);
  updateCustomRegime();
}

function showState(state) {
  document.getElementById("loading").classList.toggle("hidden", state !== "loading");
  document.getElementById("error").classList.toggle("hidden", state !== "error");
  document.getElementById("dashboard").classList.toggle("hidden", state !== "dashboard");
}

function periodLabel(months, frequency) {
  const years = Math.round(months / 12);
  return frequency === "daily" ? `최근 ${months}개월 (일별)` : `최근 ${years}년 (월별)`;
}

function formatChartValue(value, unit) {
  if (value == null || Number.isNaN(value)) return "—";
  if (unit === "%") return `${value.toFixed(2)}%`;
  if (unit === "천 명") return `${value >= 0 ? "+" : ""}${value.toFixed(0)}천`;
  if (unit === "십억원") return `${value.toLocaleString("ko-KR", { maximumFractionDigits: 1 })}십억원`;
  if (unit === "원") return `${value.toFixed(2)}원`;
  if (unit === "%p") return `${value >= 0 ? "+" : ""}${value.toFixed(2)}%p`;
  return value.toFixed(2);
}

function colorForIndex(index) {
  return CHART_COLORS[index % CHART_COLORS.length];
}

function hexToRgba(hex, alpha) {
  const r = parseInt(hex.slice(1, 3), 16);
  const g = parseInt(hex.slice(3, 5), 16);
  const b = parseInt(hex.slice(5, 7), 16);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

function destroyChart() {
  if (chartInstance) {
    chartInstance.destroy();
    chartInstance = null;
  }
}

function toChartPoints(series) {
  return series.map((p) => ({ x: p.date, y: p.value }));
}

function hasMixedFrequency(seriesList) {
  const freqs = new Set(seriesList.map((s) => s.frequency));
  return freqs.has("daily") && freqs.has("monthly");
}

function getEffectiveMonths(seriesList) {
  if (!hasMixedFrequency(seriesList)) return null;
  return Math.min(...seriesList.map((s) => s.months));
}

function trimSeriesToMonths(series, months) {
  const cutoff = new Date();
  cutoff.setDate(cutoff.getDate() - months * 31);
  const cutoffStr = cutoff.toISOString().slice(0, 10);
  return series.filter((p) => p.date >= cutoffStr);
}

function seriesForChart(item, seriesList) {
  const effectiveMonths = getEffectiveMonths(seriesList);
  if (effectiveMonths == null) return item.series;
  return trimSeriesToMonths(item.series, effectiveMonths);
}

function updateModalTitle() {
  const titleEl = document.getElementById("modal-title");
  const subtitleEl = document.getElementById("modal-subtitle");
  if (chartSeriesList.length === 1) {
    titleEl.textContent = chartSeriesList[0].label;
  } else {
    titleEl.textContent = `지표 추이 비교 (${chartSeriesList.length}개)`;
  }

  const periods = chartSeriesList.map((s) => periodLabel(s.months, s.frequency));
  const parts = [...new Set(periods)];
  const effectiveMonths = getEffectiveMonths(chartSeriesList);
  if (effectiveMonths != null) {
    parts.length = 0;
    parts.push(`혼합 비교 · 최근 ${effectiveMonths}개월 통일`);
  }
  subtitleEl.textContent = parts.join(" · ");
}

function updateAddSelect() {
  const select = document.getElementById("chart-add-select");
  const addBtn = document.getElementById("chart-add-btn");
  const activeIds = new Set(chartSeriesList.map((s) => s.indicator_id));
  const available = CATEGORY_ORDER.filter((id) => !activeIds.has(id));

  select.innerHTML = "";
  if (!available.length) {
    const opt = document.createElement("option");
    opt.value = "";
    opt.textContent = "추가할 지표 없음";
    select.appendChild(opt);
    addBtn.disabled = true;
    return;
  }

  for (const id of available) {
    const opt = document.createElement("option");
    opt.value = id;
    opt.textContent = indicatorLabels[id] || id;
    select.appendChild(opt);
  }
  addBtn.disabled = false;
}

function renderSeriesTags() {
  const container = document.getElementById("chart-series-tags");
  container.innerHTML = "";

  chartSeriesList.forEach((item, index) => {
    const color = colorForIndex(index);
    const tag = document.createElement("span");
    tag.className = "chart-tag";
    tag.innerHTML = `
      <span class="chart-tag-dot" style="background:${color}"></span>
      <span>${item.label}</span>
      <button type="button" class="chart-tag-remove${chartSeriesList.length === 1 ? " hidden" : ""}" aria-label="${item.label} 제거">×</button>
    `;
    tag.querySelector(".chart-tag-remove").addEventListener("click", () => {
      removeChartSeries(item.indicator_id);
    });
    container.appendChild(tag);
  });
}

function buildScales(seriesList) {
  const usedUnits = [...new Set(seriesList.map((s) => s.unit ?? ""))];
  const mixed = hasMixedFrequency(seriesList);
  const scales = {
    x: {
      type: "time",
      time: {
        tooltipFormat: "yyyy-MM-dd",
        displayFormats: {
          day: "yy-MM-dd",
          month: "yyyy-MM",
          year: "yyyy",
        },
      },
      ticks: {
        color: "#8b9ab5",
        maxTicksLimit: mixed ? 8 : 10,
        maxRotation: 0,
      },
      grid: { color: "rgba(36, 48, 68, 0.6)" },
    },
  };

  let rightCount = 0;
  for (const unit of usedUnits) {
    const axis = UNIT_AXIS[unit] ?? UNIT_AXIS[""];
    const isRight = axis.position === "right";
    scales[axis.id] = {
      type: "linear",
      position: axis.position,
      display: true,
      title: {
        display: usedUnits.length > 1,
        text: axis.label,
        color: "#8b9ab5",
        font: { size: 11 },
      },
      ticks: {
        color: "#8b9ab5",
        callback(value) {
          return formatChartValue(value, unit);
        },
      },
      grid: {
        color: "rgba(36, 48, 68, 0.6)",
        drawOnChartArea: !isRight || rightCount === 0,
      },
      offset: isRight && rightCount > 0,
    };
    if (isRight) rightCount += 1;
  }
  return scales;
}

function renderMultiChart() {
  destroyChart();
  if (!chartSeriesList.length) return;

  const canvas = document.getElementById("indicator-chart");
  const unitByDataset = new Map();
  const mixed = hasMixedFrequency(chartSeriesList);

  const datasets = chartSeriesList.map((item, index) => {
    const color = colorForIndex(index);
    const unit = item.unit ?? "";
    const axis = UNIT_AXIS[unit] ?? UNIT_AXIS[""];
    const isMonthly = item.frequency === "monthly";
    const chartSeries = seriesForChart(item, chartSeriesList);
    unitByDataset.set(index, unit);
    return {
      label: item.label,
      data: toChartPoints(chartSeries),
      borderColor: color,
      backgroundColor: hexToRgba(color, 0.08),
      borderWidth: 2,
      pointRadius: mixed && isMonthly ? 3 : 0,
      pointHoverRadius: 5,
      fill: chartSeriesList.length === 1,
      tension: 0.2,
      yAxisID: axis.id,
    };
  });

  chartInstance = new Chart(canvas, {
    type: "line",
    data: { datasets },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      interaction: { mode: "nearest", axis: "x", intersect: false },
      plugins: {
        legend: {
          display: chartSeriesList.length > 1,
          labels: { color: "#e8edf5", boxWidth: 12, padding: 14 },
        },
        tooltip: {
          backgroundColor: "#1a2332",
          borderColor: "#243044",
          borderWidth: 1,
          titleColor: "#e8edf5",
          bodyColor: "#8b9ab5",
          callbacks: {
            label(ctx) {
              const unit = unitByDataset.get(ctx.datasetIndex) ?? "";
              const val = ctx.parsed.y;
              return `${ctx.dataset.label}: ${formatChartValue(val, unit)}`;
            },
          },
        },
      },
      scales: buildScales(chartSeriesList),
    },
  });

  updateModalTitle();
  renderSeriesTags();
  updateAddSelect();
}

async function fetchIndicatorHistory(indicatorId) {
  if (historyCache.has(indicatorId)) {
    return historyCache.get(indicatorId);
  }
  const res = await fetch(`/api/indicators/${indicatorId}/history`);
  const body = await res.json();
  if (!res.ok) throw new Error(body.detail || res.statusText);
  if (!body.series?.length) throw new Error("표시할 데이터가 없습니다.");
  historyCache.set(indicatorId, body);
  return body;
}

async function addChartSeries(indicatorId) {
  if (chartSeriesList.some((s) => s.indicator_id === indicatorId)) return;

  const loading = document.getElementById("chart-loading");
  const errorEl = document.getElementById("chart-error");
  const addBtn = document.getElementById("chart-add-btn");

  loading.classList.remove("hidden");
  errorEl.classList.add("hidden");
  addBtn.disabled = true;

  try {
    const body = await fetchIndicatorHistory(indicatorId);
    chartSeriesList.push(body);
    document.querySelector(".chart-wrap").classList.remove("hidden");
    renderMultiChart();
  } catch (err) {
    errorEl.textContent = err.message;
    errorEl.classList.remove("hidden");
    updateAddSelect();
  } finally {
    loading.classList.add("hidden");
  }
}

function removeChartSeries(indicatorId) {
  if (chartSeriesList.length <= 1) return;
  chartSeriesList = chartSeriesList.filter((s) => s.indicator_id !== indicatorId);
  renderMultiChart();
}

async function openChartModal(indicatorId, label) {
  hideIndicatorTooltip();
  chartModalOpen = true;
  chartSeriesList = [];
  const modal = document.getElementById("chart-modal");
  const loading = document.getElementById("chart-loading");
  const errorEl = document.getElementById("chart-error");
  const chartWrap = document.querySelector(".chart-wrap");

  if (!indicatorLabels[indicatorId]) {
    indicatorLabels[indicatorId] = label;
  }

  modal.classList.remove("hidden");
  modal.setAttribute("aria-hidden", "false");
  loading.classList.remove("hidden");
  errorEl.classList.add("hidden");
  chartWrap.classList.add("hidden");
  destroyChart();
  renderSeriesTags();
  updateAddSelect();

  try {
    const body = await fetchIndicatorHistory(indicatorId);
    chartSeriesList = [body];
    chartWrap.classList.remove("hidden");
    renderMultiChart();
  } catch (err) {
    errorEl.textContent = err.message;
    errorEl.classList.remove("hidden");
  } finally {
    loading.classList.add("hidden");
  }
}

function closeChartModal() {
  const modal = document.getElementById("chart-modal");
  modal.classList.add("hidden");
  modal.setAttribute("aria-hidden", "true");
  destroyChart();
  chartModalOpen = false;
  chartSeriesList = [];
  if (!customRegimeModalOpen) {
    document.body.style.overflow = "";
  }
}

function onAddIndicatorClick() {
  const select = document.getElementById("chart-add-select");
  const indicatorId = select.value;
  if (indicatorId) addChartSeries(indicatorId);
}

async function loadData() {
  const btn = document.getElementById("refresh-btn");
  btn.disabled = true;
  showState("loading");

  try {
    const res = await fetch("/api/macro");
    const body = await res.json();

    if (!res.ok) {
      throw new Error(body.detail || res.statusText);
    }

    const { macro, policy_outlook, regime, regimes_meta, regime_custom_meta } = body;
    const us = macro.us;
    const kr = macro.kr;

    for (const key of CATEGORY_ORDER) {
      const item = us.indicators[key] || kr.indicators[key];
      if (item) indicatorLabels[key] = item.label;
    }

    renderRegime(regime);
    renderRegimeInvestments(regimes_meta);
    setupCustomRegime(
      regime_custom_meta,
      flattenIndicatorsForRegime(us, kr, policy_outlook),
      regimes_meta
    );
    renderScores(regime.scores, regime.regime, regimes_meta);
    renderPolicyOutlook(policy_outlook || {});
    renderIndicators(us.indicators, kr.indicators || {});
    renderSignals(regime.signals, regimes_meta);

    const krError = document.getElementById("kr-error");
    if (kr.error) {
      krError.textContent = kr.error;
      krError.classList.remove("hidden");
    } else {
      krError.classList.add("hidden");
    }

    const updated = document.getElementById("updated-at");
    const usTime = us.fetched_at ? new Date(us.fetched_at).toLocaleString("ko-KR") : "—";
    const krTime = kr.fetched_at ? new Date(kr.fetched_at).toLocaleString("ko-KR") : "—";
    updated.textContent = `마지막 갱신 · 미국: ${usTime} UTC · 한국: ${krTime} UTC`;

    showState("dashboard");
    loadCalendar();
  } catch (err) {
    document.getElementById("error-message").textContent = err.message;
    showState("error");
  } finally {
    btn.disabled = false;
  }
}

document.getElementById("refresh-btn").addEventListener("click", loadData);
document.getElementById("custom-regime-toggle").addEventListener("click", toggleCustomRegimeConfig);
document.getElementById("custom-regime-modal-close").addEventListener("click", closeCustomRegimeModal);
document.getElementById("custom-regime-modal-backdrop").addEventListener("click", closeCustomRegimeModal);
document.getElementById("modal-close").addEventListener("click", closeChartModal);
document.getElementById("modal-backdrop").addEventListener("click", closeChartModal);
document.getElementById("chart-add-btn").addEventListener("click", onAddIndicatorClick);
document.addEventListener("keydown", (e) => {
  if (e.key === "Escape") {
    if (customRegimeModalOpen) closeCustomRegimeModal();
    else if (chartModalOpen) closeChartModal();
  }
});
window.addEventListener("resize", () => {
  hideIndicatorTooltip();
  const wasModal = customRegimeModalOpen;
  placeCustomRegimeConfig();
  if (isCustomRegimeInline() && wasModal) {
    closeCustomRegimeModal();
  }
});
window.addEventListener("scroll", hideIndicatorTooltip, true);

const MONTH_NAMES = [
  "1월", "2월", "3월", "4월", "5월", "6월",
  "7월", "8월", "9월", "10월", "11월", "12월",
];

let calendarYear = new Date().getFullYear();
let calendarMonth = new Date().getMonth() + 1;
let calendarFilter = "all";
let calendarEvents = [];

function formatCalDay(isoDate) {
  const d = new Date(isoDate + "T00:00:00");
  return d.getDate();
}

function eventsForDate(isoDate, filter = calendarFilter) {
  return calendarEvents.filter((ev) => {
    if (ev.date !== isoDate) return false;
    if (filter === "all") return true;
    return ev.region === filter;
  });
}

function renderCalendarGrid(year, month) {
  const grid = document.getElementById("calendar-grid");
  grid.innerHTML = "";

  const first = new Date(year, month - 1, 1);
  const startOffset = first.getDay();
  const daysInMonth = new Date(year, month, 0).getDate();
  const prevMonthDays = new Date(year, month - 1, 0).getDate();
  const todayStr = new Date().toISOString().slice(0, 10);

  const totalCells = Math.ceil((startOffset + daysInMonth) / 7) * 7;

  for (let i = 0; i < totalCells; i += 1) {
    let y = year;
    let m = month;
    let dayNum;
    let outside = false;

    if (i < startOffset) {
      dayNum = prevMonthDays - startOffset + i + 1;
      m = month === 1 ? 12 : month - 1;
      y = month === 1 ? year - 1 : year;
      outside = true;
    } else if (i >= startOffset + daysInMonth) {
      dayNum = i - startOffset - daysInMonth + 1;
      m = month === 12 ? 1 : month + 1;
      y = month === 12 ? year + 1 : year;
      outside = true;
    } else {
      dayNum = i - startOffset + 1;
    }

    const isoDate = `${y}-${String(m).padStart(2, "0")}-${String(dayNum).padStart(2, "0")}`;
    const dayEvents = eventsForDate(isoDate);

    const cell = document.createElement("div");
    cell.className = "cal-day" + (outside ? " outside" : "") + (isoDate === todayStr ? " today" : "");

    const dots = document.createElement("div");
    dots.className = "cal-dots";
    const hasUs = dayEvents.some((e) => e.region === "us");
    const hasKr = dayEvents.some((e) => e.region === "kr");
    if (hasUs) {
      const dot = document.createElement("span");
      dot.className = "cal-dot us";
      dot.title = "미국";
      dots.appendChild(dot);
    }
    if (hasKr) {
      const dot = document.createElement("span");
      dot.className = "cal-dot kr";
      dot.title = "한국";
      dots.appendChild(dot);
    }

    const miniWrap = document.createElement("div");
    miniWrap.className = "cal-day-events";
    dayEvents.slice(0, 2).forEach((ev) => {
      const mini = document.createElement("span");
      mini.className = "cal-mini";
      mini.textContent = ev.label;
      miniWrap.appendChild(mini);
    });

    cell.innerHTML = `<div class="cal-day-num">${dayNum}</div>`;
    cell.appendChild(dots);
    cell.appendChild(miniWrap);
    grid.appendChild(cell);
  }
}

function renderCalendarList() {
  const list = document.getElementById("calendar-list");
  list.innerHTML = "";

  const filtered = calendarEvents.filter((ev) => {
    if (calendarFilter === "all") return true;
    return ev.region === calendarFilter;
  });

  if (!filtered.length) {
    list.innerHTML = "<li class='signal-item'>이 달에 표시할 일정이 없습니다.</li>";
    return;
  }

  for (const ev of filtered) {
    const li = document.createElement("li");
    const day = formatCalDay(ev.date);
    const regionLabel = ev.region === "us" ? "US" : "KR";
    const timeMeta = ev.time ? `${ev.time} ${ev.timezone || ""}`.trim() : "시간 미정";
    const est = ev.estimated ? '<span class="cal-estimated">(예상)</span>' : "";

    li.innerHTML = `
      <span class="cal-list-date">${day}일</span>
      <span class="cal-list-tag ${ev.region}">${regionLabel}</span>
      <div class="cal-list-body">
        <div class="cal-list-label">${ev.label}${est}</div>
        <div class="cal-list-meta">${timeMeta}</div>
      </div>
    `;
    list.appendChild(li);
  }
}

function updateCalendarLabel() {
  document.getElementById("cal-month-label").textContent =
    `${calendarYear}년 ${MONTH_NAMES[calendarMonth - 1]}`;
}

function renderCalendar() {
  updateCalendarLabel();
  renderCalendarGrid(calendarYear, calendarMonth);
  renderCalendarList();
}

async function loadCalendar() {
  const loading = document.getElementById("calendar-loading");
  const errorEl = document.getElementById("calendar-error");
  loading.classList.remove("hidden");
  errorEl.classList.add("hidden");

  try {
    const res = await fetch(`/api/calendar?year=${calendarYear}&month=${calendarMonth}`);
    const body = await res.json();
    if (!res.ok) throw new Error(body.detail || res.statusText);

    calendarEvents = body.events || [];
    if (body.errors?.length) {
      errorEl.textContent = body.errors.join(" · ");
      errorEl.classList.remove("hidden");
    }
    renderCalendar();
  } catch (err) {
    errorEl.textContent = err.message;
    errorEl.classList.remove("hidden");
    calendarEvents = [];
    renderCalendar();
  } finally {
    loading.classList.add("hidden");
  }
}

function shiftCalendarMonth(delta) {
  calendarMonth += delta;
  if (calendarMonth > 12) {
    calendarMonth = 1;
    calendarYear += 1;
  } else if (calendarMonth < 1) {
    calendarMonth = 12;
    calendarYear -= 1;
  }
  loadCalendar();
}

document.getElementById("cal-prev").addEventListener("click", () => shiftCalendarMonth(-1));
document.getElementById("cal-next").addEventListener("click", () => shiftCalendarMonth(1));

document.querySelectorAll(".cal-filter").forEach((btn) => {
  btn.addEventListener("click", () => {
    document.querySelectorAll(".cal-filter").forEach((b) => b.classList.remove("active"));
    btn.classList.add("active");
    calendarFilter = btn.dataset.filter;
    renderCalendar();
  });
});

const ACTIVE_TAB_KEY = "macro_active_tab_v1";

function switchTab(tabId) {
  const macroPanel = document.getElementById("tab-panel-macro");
  const chartPanel = document.getElementById("tab-panel-chart-ta");
  const macroBtn = document.getElementById("tab-btn-macro");
  const chartBtn = document.getElementById("tab-btn-chart-ta");
  const refreshBtn = document.getElementById("refresh-btn");
  const isMacro = tabId === "macro";

  macroPanel.classList.toggle("hidden", !isMacro);
  macroPanel.classList.toggle("active", isMacro);
  chartPanel.classList.toggle("hidden", isMacro);
  chartPanel.classList.toggle("active", !isMacro);
  chartPanel.hidden = isMacro;

  macroBtn.classList.toggle("active", isMacro);
  chartBtn.classList.toggle("active", !isMacro);
  macroBtn.setAttribute("aria-selected", isMacro ? "true" : "false");
  chartBtn.setAttribute("aria-selected", isMacro ? "false" : "true");

  const topbarTitle = document.getElementById("topbar-title");
  const topbarSubtitle = document.getElementById("topbar-subtitle");
  if (topbarTitle) {
    topbarTitle.textContent = isMacro ? "Macro Insights" : "차트 기술분석";
  }
  if (topbarSubtitle) {
    topbarSubtitle.textContent = isMacro
      ? "US · KR Core Macro · 경기 국면"
      : "종목 차트 · 기술적 지표";
  }

  const statusText = document.getElementById("status-text");
  if (statusText) {
    statusText.textContent = isMacro ? "REGIME.DESK · MACRO" : "REGIME.DESK · CHART TA";
  }

  refreshBtn.classList.toggle("header-actions-hidden", !isMacro);

  const appContent = document.querySelector(".app-content");
  const statusPill = document.getElementById("status-pill");
  if (appContent) appContent.classList.toggle("app-content--ta", !isMacro);
  if (statusPill) statusPill.classList.toggle("hidden", !isMacro);

  if (!isMacro) {
    warmupTaMarket(document.getElementById("ta-market").value);
    requestAnimationFrame(() => resizeTaChart());
  }

  try {
    localStorage.setItem(ACTIVE_TAB_KEY, tabId);
  } catch (_) {
    /* ignore */
  }
}

function initTabs() {
  document.querySelectorAll(".sidebar-link[data-tab]").forEach((btn) => {
    btn.addEventListener("click", () => switchTab(btn.dataset.tab));
  });

  let saved = "macro";
  try {
    const raw = localStorage.getItem(ACTIVE_TAB_KEY);
    if (raw === "macro" || raw === "chart-ta") saved = raw;
  } catch (_) {
    /* ignore */
  }
  switchTab(saved);
}

placeCustomRegimeConfig();
initTabs();
loadData();

let taLwChart = null;
let taLwResizeObserver = null;
let taLwSeries = {};
let taCurrentPeriod = "3M";
let taCurrentTimeframe = "daily";
let taChartType = "candle";
let taLastQuery = "";
let taLastData = null;

const TA_WATCHLIST_KEY = "ta_watchlist_v1";
let taWatchFilter = "all";

function loadTaWatchlist() {
  try {
    const raw = localStorage.getItem(TA_WATCHLIST_KEY);
    if (raw) return JSON.parse(raw);
  } catch (_) {
    /* ignore */
  }
  return [];
}

function saveTaWatchlist(items) {
  try {
    localStorage.setItem(TA_WATCHLIST_KEY, JSON.stringify(items));
  } catch (_) {
    /* ignore */
  }
}

function upsertTaWatchlistItem(item) {
  const items = loadTaWatchlist().filter((x) => x.symbol !== item.symbol || x.market !== item.market);
  items.unshift(item);
  saveTaWatchlist(items.slice(0, 24));
}

function latestIndicatorValue(indicators, key) {
  const series = indicators?.[key];
  if (!series?.length) return null;
  return series[series.length - 1].value;
}

function renderTaMetrics(data, currency) {
  const grid = document.getElementById("ta-metric-grid");
  if (!grid) return;

  const ohlcv = data?.ohlcv || [];
  const last = ohlcv[ohlcv.length - 1];
  const prev = ohlcv.length >= 2 ? ohlcv[ohlcv.length - 2].close : last?.close;
  const change = last && prev != null ? last.close - prev : 0;
  const changePct = prev ? (change / prev) * 100 : 0;
  const dir = taPriceDirectionClass(change);
  const indicators = data?.indicators || {};
  const sma20 = latestIndicatorValue(indicators, "sma20");
  const sma60 = latestIndicatorValue(indicators, "sma60");
  const close = last?.close;

  let trendNote = "—";
  let trendDir = "flat";
  if (close != null && sma20 != null) {
    trendNote = close > sma20 ? "Above MA20" : "Below MA20";
    trendDir = close > sma20 ? "up" : "down";
  }

  let maCross = "—";
  if (sma20 != null && sma60 != null) {
    maCross = sma20 > sma60 ? "Golden cross zone" : "Dead cross zone";
  }

  const metricCard = (label, value, note, noteClass, tip) => `
    <div class="ta-metric-card" tabindex="0" aria-label="${label}">
      <div class="ta-metric-label">${label}</div>
      <div class="ta-metric-value">${value}</div>
      <div class="ta-metric-note ${noteClass || ""}">${note}</div>
      <p class="ta-metric-tip">${tip}</p>
    </div>
  `;

  grid.innerHTML = [
    metricCard(
      "Change",
      `${changePct >= 0 ? "+" : ""}${changePct.toFixed(2)}%`,
      formatTaChange(change, changePct, currency),
      dir,
      "전일(또는 이전 봉) 대비 가격 변동률과 금액입니다. 단기 모멘텀을 빠르게 확인할 때 사용합니다."
    ),
    metricCard(
      "SMA 20",
      sma20 != null ? formatTaPrice(sma20, currency) : "—",
      trendNote,
      trendDir,
      "최근 20봉 종가의 단순이동평균(SMA)입니다. 단기 추세와 지지·저항 참고선으로 활용합니다."
    ),
    metricCard(
      "SMA 60",
      sma60 != null ? formatTaPrice(sma60, currency) : "—",
      close != null && sma60 != null ? (close > sma60 ? "Above price" : "Below price") : "—",
      "",
      "최근 60봉 종가의 단순이동평균(SMA)입니다. 중기 추세 방향을 판단하는 데 사용합니다."
    ),
    metricCard(
      "Trend",
      `<span style="font-size:0.85rem">${maCross}</span>`,
      data?.summary?.text ? "See interpretation" : "—",
      "",
      "SMA20과 SMA60의 위치 관계를 바탕으로 단·중기 추세 상태를 요약합니다. 골든/데드 크로스 구간을 표시합니다."
    ),
  ].join("");
}

function renderTaWatchlist(active) {
  const list = document.getElementById("ta-watchlist-list");
  if (!list) return;

  const activeSymbol = typeof active === "string" ? active : active?.symbol;
  const activeMarket =
    typeof active === "object" && active?.market != null ? active.market : taLastData?.market;

  const items = loadTaWatchlist().filter((item) => {
    if (taWatchFilter === "all") return true;
    return item.market === taWatchFilter;
  });

  list.innerHTML = "";
  if (!items.length) {
    list.innerHTML = `<p class="ta-watchlist-empty">조회한 종목이 워치리스트에 저장됩니다.</p>`;
    return;
  }

  for (const item of items) {
    const row = document.createElement("button");
    row.type = "button";
    row.className = `ta-watchlist-row${item.symbol === activeSymbol && item.market === activeMarket ? " active" : ""}`;
    const dir = taPriceDirectionClass(item.change || 0);
    const pct = item.changePct != null ? `${item.changePct >= 0 ? "+" : ""}${item.changePct.toFixed(2)}%` : "—";
    row.innerHTML = `
      <div>
        <div class="ta-watchlist-symbol">${item.symbol}</div>
        <div class="ta-watchlist-name">${item.name || "—"}</div>
      </div>
      <div>
        <div class="ta-watchlist-price">${item.priceLabel || "—"}</div>
        <div class="ta-watchlist-change ${dir}">${pct}</div>
      </div>
    `;
    row.addEventListener("click", () => {
      document.getElementById("ta-market").value = item.market;
      document.getElementById("ta-symbol").value = item.symbol;
      loadTaChart(item.symbol);
    });
    list.appendChild(row);
  }
}

function syncTaWatchlistFromData(data, currency) {
  const ohlcv = data?.ohlcv || [];
  const last = ohlcv[ohlcv.length - 1];
  const prev = ohlcv.length >= 2 ? ohlcv[ohlcv.length - 2].close : last?.close;
  const change = last && prev != null ? last.close - prev : 0;
  const changePct = prev ? (change / prev) * 100 : 0;

  upsertTaWatchlistItem({
    symbol: data.symbol,
    name: data.name,
    market: data.market,
    priceLabel: formatTaPrice(last?.close, currency),
    change,
    changePct,
  });
  renderTaWatchlist({ symbol: data.symbol, market: data.market });
}

const TA_CANDLE_UP = "#ef4444";
const TA_CANDLE_DOWN = "#3b82f6";
const TA_MA20_COLOR = "#f59e0b";
const TA_MA60_COLOR = "#a855f7";
const TA_RESIST_COLOR = "#f97316";
const TA_SUPPORT_COLOR = "#22c55e";

function getTaDisplayOptions() {
  return {
    volume: document.getElementById("ta-show-volume")?.checked ?? true,
    ma: document.getElementById("ta-show-ma")?.checked ?? true,
    levels: document.getElementById("ta-show-levels")?.checked ?? true,
  };
}

function setTaChartView(state) {
  document.getElementById("ta-chart-placeholder").classList.toggle("hidden", state !== "placeholder");
  document.getElementById("ta-chart-loading").classList.toggle("hidden", state !== "loading");
  document.getElementById("ta-chart-error").classList.toggle("hidden", state !== "error");
  document.getElementById("ta-chart-panel").classList.toggle("hidden", state !== "chart");
  document.getElementById("ta-chart-candidates").classList.toggle("hidden", state !== "candidates");
  document.getElementById("ta-summary-panel").classList.toggle("hidden", state !== "chart");
}

function formatTaPrice(value, currency) {
  if (value == null || Number.isNaN(value)) return "—";
  if (currency === "KRW") {
    return `${Math.round(value).toLocaleString("ko-KR")}원`;
  }
  return `$${value.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

function formatTaVolume(value) {
  if (value == null) return "—";
  if (value >= 1_000_000_000) return `${(value / 1_000_000_000).toFixed(2)}B`;
  if (value >= 1_000_000) return `${(value / 1_000_000).toFixed(1)}M`;
  if (value >= 1_000) return `${(value / 1_000).toFixed(1)}K`;
  return String(Math.round(value));
}

function taTimeframeLabel(timeframe) {
  return { daily: "일봉", weekly: "주봉", monthly: "월봉" }[timeframe] || "일봉";
}

function taPeriodLabel(period, interval) {
  const labels = {
    "1D": interval === "intraday" ? "당일 (5분봉)" : "1일",
    "1W": "1주",
    "1M": "1개월",
    "3M": "3개월",
    "1Y": "1년",
  };
  return labels[period] || period;
}

function toLwTime(dateStr, isIntraday) {
  if (isIntraday) {
    return Math.floor(new Date(dateStr).getTime() / 1000);
  }
  return dateStr.slice(0, 10);
}

function toLwCandles(ohlcv, isIntraday) {
  return ohlcv.map((p) => {
    const open = p.open ?? p.close;
    const close = p.close;
    return {
      time: toLwTime(p.date, isIntraday),
      open,
      high: p.high ?? Math.max(open, close),
      low: p.low ?? Math.min(open, close),
      close,
    };
  });
}

function toLwLine(ohlcv, isIntraday) {
  return ohlcv.map((p) => ({
    time: toLwTime(p.date, isIntraday),
    value: p.close,
  }));
}

function toLwVolume(ohlcv, isIntraday) {
  return ohlcv.map((p, i) => {
    const prevClose = i > 0 ? ohlcv[i - 1].close : p.close;
    const up = p.close >= prevClose;
    return {
      time: toLwTime(p.date, isIntraday),
      value: p.volume ?? 0,
      color: up ? "rgba(239, 68, 68, 0.55)" : "rgba(59, 130, 246, 0.55)",
    };
  });
}

function toLwIndicator(series, isIntraday) {
  return (series || [])
    .filter((p) => p.value != null && !Number.isNaN(p.value))
    .map((p) => ({ time: toLwTime(p.date, isIntraday), value: p.value }));
}

function formatLwCrosshairTime(time, isIntraday) {
  if (time == null) return "—";
  if (typeof time === "string") return time;
  const d = new Date(time * 1000);
  if (isIntraday) {
    return d.toLocaleString("ko-KR", {
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
    });
  }
  return d.toLocaleDateString("ko-KR");
}

function resetTaCrosshairBar(isIntraday) {
  document.getElementById("ta-crosshair-date").textContent = "—";
  document.getElementById("ta-crosshair-ohlc").textContent = isIntraday
    ? "차트 위에 마우스를 올리면 5분봉 OHLC를 확인할 수 있습니다"
    : "차트 위에 마우스를 올리면 시·고·저·종가를 확인할 수 있습니다";
}

function updateTaCrosshairBar(time, point, currency, isIntraday, isCandle) {
  const dateEl = document.getElementById("ta-crosshair-date");
  const ohlcEl = document.getElementById("ta-crosshair-ohlc");

  if (time == null || point == null) {
    resetTaCrosshairBar(isIntraday);
    return;
  }

  dateEl.textContent = formatLwCrosshairTime(time, isIntraday);

  if (isCandle && point.open != null) {
    ohlcEl.textContent =
      `시 ${formatTaPrice(point.open, currency)} · 고 ${formatTaPrice(point.high, currency)} · 저 ${formatTaPrice(point.low, currency)} · 종 ${formatTaPrice(point.close, currency)}`;
    return;
  }

  const value = point.value ?? point.close;
  ohlcEl.textContent = `종가 ${formatTaPrice(value, currency)}`;
}

function taPriceDirectionClass(change) {
  if (change > 0) return "up";
  if (change < 0) return "down";
  return "flat";
}

function formatTaChange(change, changePct, currency) {
  const sign = change > 0 ? "+" : change < 0 ? "" : "";
  const pctSign = changePct > 0 ? "+" : "";
  const amount =
    currency === "KRW"
      ? `${sign}${Math.round(change).toLocaleString("ko-KR")}원`
      : `${sign}$${Math.abs(change).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
  return `${amount} (${pctSign}${changePct.toFixed(2)}%)`;
}

function getTaLwTheme(currency) {
  return {
    layout: {
      background: { type: LightweightCharts.ColorType.Solid, color: "#031427" },
      textColor: "#8c909f",
      fontSize: 11,
      fontFamily: "'Inter', sans-serif",
    },
    grid: {
      vertLines: { color: "rgba(16, 32, 52, 0.85)" },
      horzLines: { color: "rgba(16, 32, 52, 0.85)" },
    },
    crosshair: {
      mode: LightweightCharts.CrosshairMode.Normal,
      vertLine: {
        color: "rgba(173, 198, 255, 0.45)",
        width: 1,
        style: LightweightCharts.LineStyle.Dashed,
        labelBackgroundColor: "#1b2b3f",
      },
      horzLine: {
        color: "rgba(173, 198, 255, 0.45)",
        width: 1,
        style: LightweightCharts.LineStyle.Dashed,
        labelBackgroundColor: "#1b2b3f",
      },
    },
    rightPriceScale: {
      borderColor: "rgba(66, 71, 84, 0.6)",
      scaleMargins: { top: 0.08, bottom: 0.22 },
    },
    timeScale: {
      borderColor: "rgba(66, 71, 84, 0.6)",
      timeVisible: true,
      secondsVisible: false,
      rightOffset: 6,
      barSpacing: 8,
    },
    localization: {
      locale: "ko-KR",
      priceFormatter: (price) => {
        if (currency === "KRW") return Math.round(price).toLocaleString("ko-KR");
        return price.toFixed(2);
      },
    },
  };
}

function destroyTaCharts() {
  if (taLwResizeObserver) {
    taLwResizeObserver.disconnect();
    taLwResizeObserver = null;
  }
  if (taLwChart) {
    taLwChart.remove();
    taLwChart = null;
  }
  taLwSeries = {};
}

function resizeTaChart() {
  const container = document.getElementById("ta-lw-chart");
  if (!taLwChart || !container) return;
  const width = container.clientWidth;
  const height = container.clientHeight;
  if (width > 0 && height > 0) {
    taLwChart.applyOptions({ width, height });
  }
}

function renderTaSummary(data, currency) {
  const summary = data.summary || {};
  const levels = data.levels || {};

  document.getElementById("ta-summary-text").textContent = summary.text || "—";

  const hintsEl = document.getElementById("ta-summary-hints");
  hintsEl.innerHTML = "";
  (summary.hints || []).forEach((hint) => {
    const li = document.createElement("li");
    li.textContent = hint;
    hintsEl.appendChild(li);
  });

  const grid = document.getElementById("ta-levels-grid");
  grid.innerHTML = "";

  const addLevel = (title, values, cls) => {
    if (!values?.length) return;
    const div = document.createElement("div");
    div.className = `ta-level-item ${cls || ""}`;
    div.innerHTML = `<strong>${title}</strong><span>${values.map((v) => formatTaPrice(v, currency)).join(" · ")}</span>`;
    grid.appendChild(div);
  };

  addLevel("지지선 (받침)", levels.support || summary.support, "support");
  addLevel("저항선 (벽)", levels.resistance || summary.resistance, "resistance");
}

function renderTaHeader(data, currency) {
  const ohlcv = data.ohlcv || [];
  const last = ohlcv[ohlcv.length - 1];
  const prev = ohlcv.length >= 2 ? ohlcv[ohlcv.length - 2].close : last?.open ?? last?.close;
  const change = last && prev != null ? last.close - prev : 0;
  const changePct = prev ? (change / prev) * 100 : 0;
  const dir = taPriceDirectionClass(change);
  const isCandle = taChartType === "candle";

  document.getElementById("ta-chart-title").textContent = `${data.name} (${data.symbol})`;
  document.getElementById("ta-chart-subtitle").textContent =
    `${data.market === "kr" ? "한국" : "미국"} · ${taPeriodLabel(data.period, data.interval)} · ${data.interval === "intraday" ? "5분봉" : taTimeframeLabel(data.timeframe)} · ${isCandle ? "캔들" : "라인"}`;

  const priceEl = document.getElementById("ta-chart-price");
  priceEl.textContent = formatTaPrice(last?.close, currency);
  priceEl.className = `ta-toolbar-price ${dir}`;

  const changeEl = document.getElementById("ta-chart-change");
  changeEl.textContent = last ? formatTaChange(change, changePct, currency) : "—";
  changeEl.className = `ta-toolbar-change ${dir}`;

  document.getElementById("ta-chart-volume").textContent =
    `거래량 ${formatTaVolume(last?.volume)}`;

  document.getElementById("ta-candle-legend").classList.toggle("hidden", !isCandle);
}

function renderTaCharts(data) {
  destroyTaCharts();
  setTaChartView("chart");

  const container = document.getElementById("ta-lw-chart");
  if (!container || typeof LightweightCharts === "undefined") {
    throw new Error("차트 라이브러리를 불러오지 못했습니다. 페이지를 새로고침해 주세요.");
  }

  const ohlcv = data.ohlcv || [];
  const currency = data.currency || (data.market === "kr" ? "KRW" : "USD");
  const isIntraday = data.interval === "intraday";
  const opts = getTaDisplayOptions();
  const isCandle = taChartType === "candle";
  const indicators = data.indicators || {};
  const levels = data.levels || {};

  renderTaHeader(data, currency);
  renderTaMetrics(data, currency);
  syncTaWatchlistFromData(data, currency);
  resetTaCrosshairBar(isIntraday);

  const height = Math.max(container.clientHeight || 0, 360);
  taLwChart = LightweightCharts.createChart(container, {
    ...getTaLwTheme(currency),
    width: container.clientWidth,
    height,
  });

  if (isCandle) {
    taLwSeries.main = taLwChart.addCandlestickSeries({
      upColor: TA_CANDLE_UP,
      downColor: TA_CANDLE_DOWN,
      borderUpColor: TA_CANDLE_UP,
      borderDownColor: TA_CANDLE_DOWN,
      wickUpColor: TA_CANDLE_UP,
      wickDownColor: TA_CANDLE_DOWN,
      priceLineVisible: true,
      lastValueVisible: true,
    });
    taLwSeries.main.setData(toLwCandles(ohlcv, isIntraday));
  } else {
    taLwSeries.main = taLwChart.addAreaSeries({
      lineColor: "#60a5fa",
      topColor: "rgba(96, 165, 250, 0.35)",
      bottomColor: "rgba(96, 165, 250, 0.02)",
      lineWidth: 2,
      priceLineVisible: true,
      lastValueVisible: true,
    });
    taLwSeries.main.setData(toLwLine(ohlcv, isIntraday));
  }

  if (opts.ma) {
    taLwSeries.ma20 = taLwChart.addLineSeries({
      color: TA_MA20_COLOR,
      lineWidth: 1.5,
      priceLineVisible: false,
      lastValueVisible: false,
      title: "MA20",
    });
    taLwSeries.ma20.setData(toLwIndicator(indicators.sma20, isIntraday));

    taLwSeries.ma60 = taLwChart.addLineSeries({
      color: TA_MA60_COLOR,
      lineWidth: 1.5,
      priceLineVisible: false,
      lastValueVisible: false,
      title: "MA60",
    });
    taLwSeries.ma60.setData(toLwIndicator(indicators.sma60, isIntraday));
  }

  if (opts.levels) {
    (levels.resistance || []).forEach((val, i) => {
      taLwSeries.main.createPriceLine({
        price: val,
        color: TA_RESIST_COLOR,
        lineWidth: 1,
        lineStyle: LightweightCharts.LineStyle.Dashed,
        axisLabelVisible: true,
        title: `저항 ${i + 1}`,
      });
    });
    (levels.support || []).forEach((val, i) => {
      taLwSeries.main.createPriceLine({
        price: val,
        color: TA_SUPPORT_COLOR,
        lineWidth: 1,
        lineStyle: LightweightCharts.LineStyle.Dashed,
        axisLabelVisible: true,
        title: `지지 ${i + 1}`,
      });
    });
  }

  if (opts.volume) {
    taLwSeries.volume = taLwChart.addHistogramSeries({
      priceFormat: { type: "volume" },
      priceScaleId: "",
      lastValueVisible: false,
      priceLineVisible: false,
    });
    taLwSeries.volume.priceScale().applyOptions({
      scaleMargins: { top: 0.82, bottom: 0 },
    });
    taLwSeries.volume.setData(toLwVolume(ohlcv, isIntraday));
    taLwSeries.main.priceScale().applyOptions({
      scaleMargins: { top: 0.08, bottom: opts.volume ? 0.28 : 0.08 },
    });
  }

  taLwChart.timeScale().fitContent();

  taLwChart.subscribeCrosshairMove((param) => {
    if (!param.time || !param.point) {
      resetTaCrosshairBar(isIntraday);
      return;
    }
    const point = param.seriesData.get(taLwSeries.main);
    updateTaCrosshairBar(param.time, point, currency, isIntraday, isCandle);
  });

  taLwResizeObserver = new ResizeObserver((entries) => {
    if (!taLwChart || entries.length === 0) return;
    const { width, height: nextHeight } = entries[0].contentRect;
    if (width > 0 && nextHeight > 0) {
      taLwChart.applyOptions({ width, height: nextHeight });
    }
  });
  taLwResizeObserver.observe(container);

  renderTaSummary(data, currency);
  requestAnimationFrame(() => resizeTaChart());
}

function renderTaCandidates(message, candidates) {
  const container = document.getElementById("ta-chart-candidates");
  container.innerHTML = `<p class="chart-ta-error">${message}</p>`;

  for (const item of candidates) {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "chart-ta-candidate-btn";
    btn.textContent = `${item.name} (${item.symbol})`;
    btn.addEventListener("click", () => {
      document.getElementById("ta-symbol").value = item.symbol;
      loadTaChart(item.symbol);
    });
    container.appendChild(btn);
  }

  setTaChartView("candidates");
}

function updateTimeframeControls(isIntraday) {
  document.querySelectorAll("[data-timeframe]").forEach((btn) => {
    const disabled = isIntraday && btn.dataset.timeframe !== "daily";
    btn.disabled = disabled;
    btn.classList.toggle("active", !disabled && btn.dataset.timeframe === taCurrentTimeframe);
    if (disabled && btn.classList.contains("active")) {
      btn.classList.remove("active");
    }
  });
  if (isIntraday) {
    taCurrentTimeframe = "daily";
    document.querySelector('[data-timeframe="daily"]')?.classList.add("active");
  }
}

async function loadTaChart(queryOverride, refetch = true) {
  const market = document.getElementById("ta-market").value;
  const query = (queryOverride ?? document.getElementById("ta-symbol").value).trim();
  const searchBtn = document.getElementById("ta-search-btn");
  const errorEl = document.getElementById("ta-chart-error");

  if (!query) {
    errorEl.textContent = "종목 코드 또는 종목명을 입력하세요.";
    setTaChartView("error");
    return;
  }

  taLastQuery = query;

  if (!refetch && taLastData) {
    renderTaCharts(taLastData);
    return;
  }

  searchBtn.disabled = true;
  destroyTaCharts();
  setTaChartView("loading");

  try {
    const params = new URLSearchParams({
      market,
      query,
      period: taCurrentPeriod,
      timeframe: taCurrentTimeframe,
    });
    const res = await fetch(`/api/stocks/chart?${params.toString()}`);
    const body = await res.json();

    if (res.status === 409) {
      const detail = body.detail || {};
      renderTaCandidates(detail.message || "여러 종목이 검색되었습니다.", detail.candidates || []);
      return;
    }

    if (!res.ok) {
      const msg = typeof body.detail === "string" ? body.detail : body.detail?.message || res.statusText;
      throw new Error(msg);
    }

    if (!queryOverride) {
      document.getElementById("ta-symbol").value = body.symbol;
    }

    taLastData = body;
    updateTimeframeControls(body.interval === "intraday");
    renderTaCharts(body);
  } catch (err) {
    errorEl.textContent = err.message;
    setTaChartView("error");
  } finally {
    searchBtn.disabled = false;
  }
}

function warmupTaMarket(market) {
  fetch(`/api/stocks/warmup?market=${encodeURIComponent(market)}`).catch(() => {});
}

let taSuggestTimer = null;
let taSuggestItems = [];
let taSuggestActive = -1;

function hideTaSuggestions() {
  const list = document.getElementById("ta-symbol-suggestions");
  const input = document.getElementById("ta-symbol");
  if (!list || !input) return;
  list.classList.add("hidden");
  list.innerHTML = "";
  input.setAttribute("aria-expanded", "false");
  taSuggestItems = [];
  taSuggestActive = -1;
}

function selectTaSuggestion(item) {
  const input = document.getElementById("ta-symbol");
  input.value = item.name;
  hideTaSuggestions();
  loadTaChart(item.symbol);
}

function renderTaSuggestions(items) {
  const list = document.getElementById("ta-symbol-suggestions");
  const input = document.getElementById("ta-symbol");
  if (!list || !input) return;

  taSuggestItems = items;
  taSuggestActive = -1;
  list.innerHTML = "";

  if (!items.length) {
    hideTaSuggestions();
    return;
  }

  items.forEach((item, index) => {
    const li = document.createElement("li");
    li.className = "ta-symbol-suggestion";
    li.setAttribute("role", "option");
    li.dataset.index = String(index);
    li.innerHTML = `
      <span class="ta-symbol-suggestion-name">${item.name}</span>
      <span class="ta-symbol-suggestion-meta">${item.symbol}${item.exchange ? ` · ${item.exchange}` : ""}</span>
    `;
    li.addEventListener("mousedown", (e) => {
      e.preventDefault();
      selectTaSuggestion(item);
    });
    list.appendChild(li);
  });

  list.classList.remove("hidden");
  input.setAttribute("aria-expanded", "true");
}

function highlightTaSuggestion(index) {
  const list = document.getElementById("ta-symbol-suggestions");
  if (!list) return;

  list.querySelectorAll(".ta-symbol-suggestion").forEach((el, i) => {
    el.classList.toggle("active", i === index);
  });
  taSuggestActive = index;
}

async function fetchTaSuggestions(query) {
  const market = document.getElementById("ta-market").value;
  const q = query.trim();
  if (q.length < 1) {
    hideTaSuggestions();
    return;
  }

  try {
    const params = new URLSearchParams({ market, q, limit: "10" });
    const res = await fetch(`/api/stocks/search?${params.toString()}`);
    const body = await res.json();
    if (!res.ok) throw new Error(body.detail || res.statusText);
    renderTaSuggestions(body.results || []);
  } catch (_) {
    hideTaSuggestions();
  }
}

function scheduleTaSuggestions(query) {
  clearTimeout(taSuggestTimer);
  taSuggestTimer = setTimeout(() => fetchTaSuggestions(query), 200);
}

function initTaAutocomplete() {
  const input = document.getElementById("ta-symbol");
  const marketSelect = document.getElementById("ta-market");
  if (!input) return;

  input.addEventListener("input", () => {
    scheduleTaSuggestions(input.value);
  });

  input.addEventListener("focus", () => {
    if (input.value.trim().length >= 1) {
      scheduleTaSuggestions(input.value);
    }
  });

  input.addEventListener("keydown", (e) => {
    const list = document.getElementById("ta-symbol-suggestions");
    const open = list && !list.classList.contains("hidden") && taSuggestItems.length > 0;

    if (e.key === "ArrowDown" && open) {
      e.preventDefault();
      const next = taSuggestActive < taSuggestItems.length - 1 ? taSuggestActive + 1 : 0;
      highlightTaSuggestion(next);
      return;
    }

    if (e.key === "ArrowUp" && open) {
      e.preventDefault();
      const prev = taSuggestActive > 0 ? taSuggestActive - 1 : taSuggestItems.length - 1;
      highlightTaSuggestion(prev);
      return;
    }

    if (e.key === "Escape") {
      hideTaSuggestions();
      return;
    }

    if (e.key === "Enter") {
      if (open && taSuggestActive >= 0) {
        e.preventDefault();
        selectTaSuggestion(taSuggestItems[taSuggestActive]);
        return;
      }
      hideTaSuggestions();
      loadTaChart();
    }
  });

  input.addEventListener("blur", () => {
    setTimeout(hideTaSuggestions, 150);
  });

  marketSelect.addEventListener("change", () => {
    hideTaSuggestions();
    warmupTaMarket(marketSelect.value);
  });

  document.addEventListener("click", (e) => {
    if (!e.target.closest(".ta-symbol-wrap")) {
      hideTaSuggestions();
    }
  });
}

function initChartTa() {
  const searchBtn = document.getElementById("ta-search-btn");
  const symbolInput = document.getElementById("ta-symbol");
  const marketSelect = document.getElementById("ta-market");

  searchBtn.addEventListener("click", () => {
    hideTaSuggestions();
    loadTaChart();
  });
  initTaAutocomplete();

  document.querySelectorAll("[data-watch-filter]").forEach((btn) => {
    btn.addEventListener("click", () => {
      document.querySelectorAll("[data-watch-filter]").forEach((b) => b.classList.remove("active"));
      btn.classList.add("active");
      taWatchFilter = btn.dataset.watchFilter;
      renderTaWatchlist(taLastData ? { symbol: taLastData.symbol, market: taLastData.market } : null);
    });
  });

  document.getElementById("ta-watchlist-add")?.addEventListener("click", () => {
    if (!taLastData) return;
    const currency = taLastData.currency || (taLastData.market === "kr" ? "KRW" : "USD");
    syncTaWatchlistFromData(taLastData, currency);
  });

  renderTaWatchlist();
  warmupTaMarket(marketSelect.value);

  document.querySelectorAll(".chart-ta-period").forEach((btn) => {
    btn.addEventListener("click", () => {
      document.querySelectorAll(".chart-ta-period").forEach((b) => b.classList.remove("active"));
      btn.classList.add("active");
      taCurrentPeriod = btn.dataset.period;
      if (taLastQuery || symbolInput.value.trim()) {
        loadTaChart(taLastQuery || undefined);
      }
    });
  });

  document.querySelectorAll("[data-chart-type]").forEach((btn) => {
    btn.addEventListener("click", () => {
      document.querySelectorAll("[data-chart-type]").forEach((b) => b.classList.remove("active"));
      btn.classList.add("active");
      taChartType = btn.dataset.chartType;
      if (taLastData) renderTaCharts(taLastData);
    });
  });

  document.querySelectorAll("[data-timeframe]").forEach((btn) => {
    btn.addEventListener("click", () => {
      if (btn.disabled) return;
      document.querySelectorAll("[data-timeframe]").forEach((b) => b.classList.remove("active"));
      btn.classList.add("active");
      taCurrentTimeframe = btn.dataset.timeframe;
      if (taLastQuery || symbolInput.value.trim()) {
        loadTaChart(taLastQuery || undefined);
      }
    });
  });

  document.querySelectorAll("#ta-indicators-panel input[type=checkbox]").forEach((input) => {
    input.addEventListener("change", () => {
      if (taLastData) renderTaCharts(taLastData);
    });
  });
}

initChartTa();
