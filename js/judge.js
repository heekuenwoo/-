/**
 * 건축신고 / 건축허가 자동 판단
 *
 * 기준 (건축법 제14조):
 *  - 신축 + 도시지역 + 100㎡ 미만        → 건축신고
 *  - 신축 + 도시지역 + 100㎡ 이상        → 건축허가
 *  - 신축 + 비도시지역 + 200㎡ 미만      → 건축신고
 *  - 신축 + 비도시지역 + 200㎡ 이상      → 건축허가
 *  - 증축 + 85㎡ 이하                    → 건축신고
 *  - 증축 + 85㎡ 초과                    → 건축허가
 */
export function judgeBuildingPermit({ act, area, isUrban }) {
  if (!act || !area || area <= 0) {
    return { error: "행위와 연면적을 입력하세요." };
  }
  if (isUrban === null || isUrban === undefined) {
    return { error: "용도지역을 확인할 수 없어 판단 불가합니다." };
  }

  if (act === "신축") {
    const threshold = isUrban ? 100 : 200;
    if (area < threshold) {
      return {
        result: "건축신고",
        type: "report",
        reason: `${isUrban ? "도시지역" : "비도시지역"} ${threshold}㎡ 미만 신축`,
      };
    }
    return {
      result: "건축허가",
      type: "permit",
      reason: `${isUrban ? "도시지역" : "비도시지역"} ${threshold}㎡ 이상 신축`,
    };
  }

  if (act === "증축") {
    if (area <= 85) {
      return {
        result: "건축신고",
        type: "report",
        reason: "증축 85㎡ 이하",
      };
    }
    return {
      result: "건축허가",
      type: "permit",
      reason: "증축 85㎡ 초과",
    };
  }

  return { error: "지원하지 않는 행위 유형입니다." };
}
