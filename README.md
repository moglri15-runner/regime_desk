# Macro Analysis MVP

미국 Core Macro 지표를 [FRED](https://fred.stlouisfed.org/) 무료 API로 가져와 **경기 국면**(확장 / 정점 / 수축 / 바닥)을 표시하는 대시보드입니다.

## 기능

- **Core Macro 11개 지표**: Fed Funds, 10Y/2Y 국채, 수익률 곡선, CPI, Core PCE, NFP, 실업률, 산업생산, VIX, 달러인덱스
- **경기 국면 판단**: 지표별 가중 점수로 4단계 국면 추정
- **판단 근거**: 어떤 지표가 어떤 국면에 기여했는지 표시

## 사전 준비

1. [FRED API Key](https://fred.stlouisfed.org/docs/api/api_key.html) 무료 발급 (이메일 등록)
2. Python 3.10+

## 설치 및 실행

```powershell
cd Macro_analysis

# 가상환경 (권장)
python -m venv .venv
.\.venv\Scripts\Activate.ps1

pip install -r requirements.txt

# API 키 설정
copy .env.example .env
# .env 파일에서 FRED_API_KEY=발급받은키 로 수정

# 서버 실행
python -m uvicorn main:app --reload --host 127.0.0.1 --port 8000
```

브라우저에서 **http://127.0.0.1:8000** 접속

## API

| Endpoint | 설명 |
|----------|------|
| `GET /` | 대시보드 UI |
| `GET /api/macro` | Core Macro + 경기 국면 JSON |
| `GET /api/health` | 헬스체크 |

## 경기 국면 로직 (요약)

| 신호 | 확장 | 정점 | 수축 | 바닥 |
|------|------|------|------|------|
| 수익률 곡선 (10Y−2Y) | 정상·가파름 | 평탄 | 역전 | 인하+정상화 |
| 실업률 추세 | 하락 | — | 상승 | 고실업+인플레↓ |
| 산업생산 YoY | +2%↑ | — | −1%↓ | — |
| 인플레 (Core PCE) | — | 4%↑ | — | 2.5%↓ + 고실업 |
| Fed 금리 | — | 인상 | — | 인하 |
| NFP | +150K↑ | — | +50K↓ | — |
| VIX | ≤15 | — | ≥25 | — |

## 면책

본 프로젝트는 교육·분석 참고용이며 투자 조언이 아닙니다.
