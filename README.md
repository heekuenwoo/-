# 인허가검토 PWA

토지 정보 조회 및 건축 인허가 자동 판단 웹앱.
원래 Chrome 확장 프로그램이었으며, PWA 형태로 모바일·데스크톱 모두 사용 가능합니다.

## 주요 기능

- **주소 검색**: vWorld API 기반
- **토지 정보**: 지목·면적·공시지가·용도지역·건폐율·용적률
- **복수 필지 합산**: 가중평균 건폐율/용적률 자동 산정
- **건축 검토**:
  - 신축/증축 입력 (건축면적·연면적, 증축 시 기존+증축 분리)
  - 인허가 구분 (건축신고 / 건축허가)
  - 건폐율/용적률 적용값 + 상한 초과 경고
  - 공사금액 (표준단가 기반)
  - 의무사항 (현장관리인 / 건설기술지도 / 건축물 관리계획 / 감리 / 시공)
  - 부가검토 (수질오염총량 / 조경 / 주차 / 대지안의 공지 / 지목별 허가)
- **CSV 내보내기**
- **다크모드 / 검색 이력**
- **PWA**: 모바일 홈화면 추가, 오프라인 정적 자원 캐시

## 기술 스택

- 정적 HTML/CSS/Vanilla JS (ES Modules)
- **Vercel Serverless Functions** (`/api/vworld`) — vWorld API 키 프록시
- **PWA** (manifest + Service Worker)

## 로컬 개발

```bash
npm install -g vercel
vercel link    # 프로젝트 연결
vercel env pull .env.local    # 환경변수 가져오기
vercel dev     # 로컬 서버 (http://localhost:3000)
```

## Vercel 배포

### 1) GitHub Repo 연결

1. https://vercel.com 접속 → 로그인
2. "Add New..." → "Project"
3. GitHub repo 선택 → Import

### 2) 환경변수 설정

Project Settings → Environment Variables 에서:

| Name | Value | 환경 |
|---|---|---|
| `VWORLD_API_KEY` | 본인 vWorld API 키 | Production, Preview, Development |

### 3) 배포

GitHub `main` 브랜치에 push 하면 자동 배포됩니다.

## vWorld API 키 발급

1. https://www.vworld.kr/dev/v4api.do 접속
2. 회원가입 → 인증키 발급
3. **신청 도메인**에 배포할 Vercel URL 추가 (예: `your-app.vercel.app`)

## 디렉토리 구조

```
permit-review-app/
├── api/
│   └── vworld.js          # vWorld API 프록시 (Serverless Function)
├── css/
│   └── popup.css          # 스타일 (다크모드 + 반응형)
├── js/
│   ├── app.js             # 메인 앱 로직
│   ├── api.js             # vWorld 프록시 클라이언트
│   ├── parser.js          # 응답 파싱 + 가중평균
│   ├── judge.js           # 신고/허가 판단
│   ├── cost.js            # 공사금액 + 감리/시공 판정
│   ├── extras.js          # 부가검토 (수질·조경·주차·공지·지목·문화재)
│   ├── export.js          # CSV 내보내기
│   └── history.js         # 검색 이력 (localStorage)
├── data/
│   ├── standard-cost.json # 표준단가
│   ├── parking-rules.json # 주차 기준
│   └── boeun-local.json   # 보은군 특수조건
├── icons/
│   ├── icon-192.png
│   ├── icon-512.png
│   └── icon.svg
├── index.html
├── manifest.webmanifest   # PWA manifest
├── sw.js                  # Service Worker
├── vercel.json            # Vercel 설정
├── package.json
└── README.md
```

## 라이선스

개인/내부 사용 목적.
