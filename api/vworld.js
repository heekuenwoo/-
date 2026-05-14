/**
 * Vercel Serverless Function - vWorld API 프록시
 *
 * 환경변수 VWORLD_API_KEY 필수 (Vercel Dashboard에서 설정)
 *
 * 사용:
 *  GET /api/vworld?action=search&keyword=주소
 *  GET /api/vworld?action=landinfo&pnu=XXXXX
 */

const VWORLD_BASE = "https://api.vworld.kr";

export default async function handler(req, res) {
  // CORS
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Methods", "GET, OPTIONS");
  if (req.method === "OPTIONS") return res.status(200).end();

  const apiKey = process.env.VWORLD_API_KEY;
  if (!apiKey) {
    return res.status(500).json({
      success: false,
      error: "서버 설정 오류: VWORLD_API_KEY 환경변수가 설정되지 않았습니다.",
    });
  }

  const { action } = req.query;

  try {
    if (action === "search") {
      const keyword = (req.query.keyword || "").trim();
      if (!keyword) return res.status(400).json({ success: false, error: "keyword 누락" });
      const items = await searchAddress(keyword, apiKey);
      if (items.length === 0) {
        return res.json({ success: false, error: "검색 결과가 없습니다." });
      }
      return res.json({ success: true, data: items });
    }

    if (action === "landinfo") {
      const pnu = (req.query.pnu || "").trim();
      if (!pnu) return res.status(400).json({ success: false, error: "pnu 누락" });
      const data = await fetchLandInfo(pnu, apiKey);
      return res.json({ success: true, data });
    }

    return res.status(400).json({ success: false, error: `Unknown action: ${action}` });
  } catch (e) {
    console.error("[vworld proxy]", e);
    return res.status(500).json({ success: false, error: e.message });
  }
}

async function searchAddress(keyword, apiKey) {
  const baseParams = {
    key: apiKey,
    request: "search",
    size: "20",
    query: keyword,
    type: "address",
    format: "json",
    errorformat: "xml",
    crs: "EPSG:4326",
  };

  const roadParams = new URLSearchParams({ ...baseParams, category: "road" });
  const parcelParams = new URLSearchParams({ ...baseParams, category: "parcel" });

  const [roadResp, parcelResp] = await Promise.all([
    fetch(`${VWORLD_BASE}/req/search?${roadParams}`),
    fetch(`${VWORLD_BASE}/req/search?${parcelParams}`),
  ]);

  const roadText = await roadResp.text();
  const parcelText = await parcelResp.text();

  if (roadText.includes("<?xml") || parcelText.includes("<?xml")) {
    throw new Error("vWorld 서버 오류 (API 키 또는 도메인 인증 확인)");
  }

  const roadData = JSON.parse(roadText);
  const parcelData = JSON.parse(parcelText);

  const items = [];
  if (roadData.response?.result?.items?.length) items.push(...roadData.response.result.items);
  if (parcelData.response?.result?.items?.length) items.push(...parcelData.response.result.items);
  return items;
}

async function fetchLandInfo(pnu, apiKey) {
  const params = new URLSearchParams({
    key: apiKey,
    typename: "dt_d194",
    pnu,
    srsName: "EPSG:4326",
    output: "application/json",
  });

  const resp = await fetch(`${VWORLD_BASE}/ned/wfs/getLandCharacteristicsWFS?${params}`);
  if (!resp.ok) throw new Error(`토지 정보 조회 실패: HTTP ${resp.status}`);
  return resp.json();
}
