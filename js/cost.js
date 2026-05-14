/**
 * 공사금액 산정 + 의무사항 자동 판단
 *
 * 공사금액 = 표준단가(원/㎡) × 인허가면적(㎡)
 *
 * 의무사항:
 *  - 공사금액 5,000만원 이상 → 현장관리인 배치 대상
 *  - 공사금액 1억원 이상     → 건설기술지도계약서 필요
 *
 * 건축물 관리계획:
 *  - 허가건 중 축사/단독주택/공장을 제외한 나머지 용도 → 수립 필요
 */

const MGR_THRESHOLD = 50_000_000;
const TECH_THRESHOLD = 100_000_000;

const PLAN_EXEMPT_USAGES = new Set(["축사", "단독주택", "공장"]);

export function calculateCost({ usage, structure, area, costTable }) {
  if (!usage || !structure || !area || area <= 0) {
    return { error: "용도, 구조, 면적을 모두 입력하세요." };
  }

  const unitCost = costTable?.[usage]?.[structure];
  if (!unitCost) {
    return {
      error: `'${usage} / ${structure}' 조합의 표준단가가 없습니다.`,
    };
  }

  const totalCost = unitCost * area;

  return {
    unitCost,
    totalCost,
    siteMgr: totalCost >= MGR_THRESHOLD,
    techGuide: totalCost >= TECH_THRESHOLD,
  };
}

export function needsBuildingMgmtPlan({ permitType, usage }) {
  // 허가 대상이고, 면제 용도가 아니면 관리계획 필요
  if (permitType !== "permit") return false;
  if (!usage) return false;
  return !PLAN_EXEMPT_USAGES.has(usage);
}

export function getUsageList(costTable) {
  return Object.keys(costTable);
}

export function getStructureList(costTable, usage) {
  if (!usage || !costTable[usage]) return [];
  return Object.keys(costTable[usage]);
}

/**
 * 건축주 및 허가권자 지정감리 / 시공방식 판정
 *
 * [감리]
 *  - 허가권자 지정감리:
 *    · 건축허가 + 연면적 200㎡ 이하 + 단독주택(단독·통나무) 외
 *    · 건축허가 + 연면적 200㎡ 초과 + 다가구·다중주택
 *  - 건축주 지정감리:
 *    · 건축신고건 전부
 *    · 단독주택(단독·통나무) 공사 전부
 *    · 그 외 건축허가건
 *
 * [시공]
 *  - 건설업면허 공사: 연면적 200㎡ 초과 OR (200㎡ 이하 + 다세대/다가구주택)
 *  - 건축주 직영공사: 그 외 (200㎡ 이하 + 다세대/다가구 외)
 */
export function determineConstructionAndSupervision({ usage, isPermit, totalFloorArea }) {
  const isSingleHouse = usage === "단독주택" || usage === "통나무주택";
  const isMultiUnitHouse = usage === "다가구주택" || usage === "다중주택";
  const isMultiCondo = usage === "다세대주택";

  // 시공
  let constructionType, constructionReason;
  if (totalFloorArea > 200) {
    constructionType = "건설업면허 공사";
    constructionReason = "연면적 200㎡ 초과";
  } else if (isMultiCondo || isMultiUnitHouse) {
    constructionType = "건설업면허 공사";
    constructionReason = `${usage} (200㎡ 이하 공동·다가구 계열)`;
  } else {
    constructionType = "건축주 직영공사";
    constructionReason = "연면적 200㎡ 이하 일반 용도";
  }

  // 감리
  let supervisionType, supervisionReason;
  if (!isPermit) {
    supervisionType = "건축주 지정감리";
    supervisionReason = "건축신고건";
  } else if (isSingleHouse) {
    supervisionType = "건축주 지정감리";
    supervisionReason = "단독주택 공사";
  } else if (totalFloorArea <= 200) {
    supervisionType = "허가권자 지정감리";
    supervisionReason = "건축허가 + 연면적 200㎡ 이하 + 단독주택 외";
  } else if (isMultiUnitHouse) {
    supervisionType = "허가권자 지정감리";
    supervisionReason = `${usage} 연면적 200㎡ 초과`;
  } else {
    supervisionType = "건축주 지정감리";
    supervisionReason = "건축허가 + 연면적 200㎡ 초과 (다가구·다중주택 외)";
  }

  return { constructionType, constructionReason, supervisionType, supervisionReason };
}
