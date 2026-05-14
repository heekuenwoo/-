/**
 * vWorld API 클라이언트 - Vercel Function 프록시 경유
 * API 키는 서버 환경변수에 있으므로 클라이언트는 키 미보유
 */

export async function searchAddress(keyword) {
  const url = `/api/vworld?action=search&keyword=${encodeURIComponent(keyword)}`;
  const resp = await fetch(url);
  if (!resp.ok && resp.status !== 400) {
    throw new Error(`HTTP ${resp.status}`);
  }
  const data = await resp.json();
  if (!data.success) throw new Error(data.error || "검색 실패");
  return data.data;
}

export async function fetchLandInfo(pnu) {
  const url = `/api/vworld?action=landinfo&pnu=${encodeURIComponent(pnu)}`;
  const resp = await fetch(url);
  if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
  const data = await resp.json();
  if (!data.success) throw new Error(data.error || "토지 정보 조회 실패");
  return data.data;
}
