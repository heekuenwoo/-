/**
 * 부가 검토 항목
 *  - 보은군 수질오염총량 (회인면/회남면)
 *  - 조경 의무면적 (건축법 시행령 제27조)
 *  - 주차 대수 (주차장법 시행령 별표1)
 *  - 문화재 보호구역 안내 링크 (국가유산청 GIS)
 */

/** 수질오염총량 대상 확인 */
export function checkWaterQuality(addrStr, boeunData) {
  if (!addrStr || !boeunData) return { applies: false };
  if (!addrStr.includes("보은군")) return { applies: false };

  const targets = boeunData.수질오염총량?.대상면 || [];
  const hitFace = targets.find((face) => addrStr.includes(face));
  if (!hitFace) return { applies: false };

  return {
    applies: true,
    region: hitFace,
    notice: boeunData.수질오염총량.안내,
  };
}

/**
 * 조경 의무면적 + 식재 수량 (건축법 시행령 제27조 + 보은군 기준)
 *  - 도시지역 + 대지면적 200㎡ 이상 → 조경 필요
 *  - 5% 이상 (지자체 조례)
 *  - 조경면적 1㎡당 교목/관목 수 표준값 적용
 */
export function calculateLandscape({ landArea, isUrban, boeunData }) {
  if (!isUrban) {
    return { required: false, reason: "비도시지역 (조경 면제)" };
  }
  if (!landArea || landArea < 200) {
    return { required: false, reason: "대지면적 200㎡ 미만 (조경 면제)" };
  }
  const minArea = Math.round(landArea * 0.05 * 100) / 100;
  const treesPerSqm = boeunData?.조경_단위수목?.교목 ?? 0.2;
  const shrubsPerSqm = boeunData?.조경_단위수목?.관목 ?? 1;
  const requiredTrees = Math.ceil(minArea * treesPerSqm);
  const requiredShrubs = Math.ceil(minArea * shrubsPerSqm);
  return {
    required: true,
    minArea,
    ratio: 5,
    treesPerSqm,
    shrubsPerSqm,
    requiredTrees,
    requiredShrubs,
    reason: `대지 ${landArea}㎡ × 5% = ${minArea}㎡ 이상 | 1㎡당 교목 ${treesPerSqm}주·관목 ${shrubsPerSqm}주 → 교목 ${requiredTrees}주, 관목 ${requiredShrubs}주`,
  };
}

/**
 * 대지안의공지 — 보은군 조례 별표3 기준
 *  - 건축선으로부터 거리 (제1호)
 *  - 인접 대지경계선으로부터 거리 (제2호)
 *
 * 한 줄 요약을 반환: "공장 (준공업지역): 건축선 1.5m, 인접경계 1m"
 */
export function calculateLandGap({ usage, totalBldArea, zoningName }) {
  if (!usage) return { applies: false };

  const zone = zoningName || "";
  const isJunIndustrial = zone.includes("준공업");
  const isExclusiveIndustrial =
    zone.includes("전용공업") || zone.includes("일반공업");
  const isExclusiveResidential = zone.includes("전용주거");
  const isResidential = zone.includes("주거");

  let bldLine = null;      // 건축선으로부터
  let neighbor = null;     // 인접 대지경계선으로부터
  let basisLabel = "보은군 조례";

  // 공장 ≥ 500㎡ (전용/일반공업·산단 제외)
  if (usage === "공장" && totalBldArea >= 500 && !isExclusiveIndustrial) {
    bldLine = isJunIndustrial ? "1.5m" : "3m";
    neighbor = isJunIndustrial ? "1m" : "1.5m";
    basisLabel = "공장 500㎡ 이상";
  }
  // 창고 ≥ 500㎡ (전용/일반공업·산단 제외)
  else if (usage === "창고" && totalBldArea >= 500 && !isExclusiveIndustrial) {
    bldLine = isJunIndustrial ? "1.5m" : "3m";
    neighbor = "0.5m"; // 조례에 창고 인접경계 별도 없음 → 그밖
    basisLabel = "창고 500㎡ 이상";
  }
  // 다세대주택
  else if (usage === "다세대주택") {
    bldLine = "2m";
    neighbor = "1.5m";
    basisLabel = "공동주택(다세대)";
  }
  // 다가구주택 — 단독주택 분류이지만 보은군 조례는 공동주택 항목에 없음. 기본값.
  else if (usage === "다가구주택") {
    if (isExclusiveResidential) neighbor = "1m";
    else neighbor = "0.5m";
    basisLabel = "단독주택 계열";
  }
  // 위험물저장및처리시설
  else if (usage === "위험물저장및처리시설") {
    bldLine = isResidential ? "4m" : "2m";
    neighbor = isResidential ? "4m" : "2m";
    basisLabel = "위험물 저장·처리시설";
  }
  // 축사 / 퇴비사 (동물·식물 관련 시설)
  else if (usage === "축사" || usage === "퇴비사") {
    neighbor = "2m";
    basisLabel = "동물·식물 관련시설";
  }
  // 단독주택·통나무주택: 전용주거지역이면 인접경계 1m
  else if (
    (usage === "단독주택" || usage === "통나무주택") &&
    isExclusiveResidential
  ) {
    neighbor = "1m";
    basisLabel = "전용주거 단독주택";
  }
  // 1,000㎡ 이상 그 밖의 건축물
  else if (totalBldArea >= 1000) {
    bldLine = "1m";
    neighbor = "0.5m";
    basisLabel = "그 밖의 건축물 1,000㎡ 이상";
  }
  // 그 외 — 위에서 정하지 않은 건축물
  else {
    neighbor = "0.5m";
    basisLabel = "위에서 정하지 않은 건축물";
  }

  // 한 줄 요약
  const zoneText = zone ? ` (${zone})` : "";
  const parts = [];
  if (bldLine) parts.push(`건축선 ${bldLine} 이상`);
  if (neighbor) parts.push(`인접경계 ${neighbor} 이상`);
  const summary = `${usage}${zoneText} [${basisLabel}]: ${parts.join(" / ")}`;

  return {
    applies: !!(bldLine || neighbor),
    bldLine,
    neighbor,
    basisLabel,
    summary,
  };
}

/**
 * 주차 대수 산정 — 주차장법 시행령 [별표 1] (개정 2019.3.12)
 *  - 비도시지역 → 면제
 *  - 비고 6: 소수점 0.5 이상 올림, 총 1대 미만이면 0대
 */
export function calculateParking({ usage, area, isUrban, parkingRules }) {
  if (isUrban === false) {
    return { applies: false, spaces: 0, reason: "비도시지역 (주차 면제)" };
  }

  const rule = parkingRules?.[usage];
  if (!rule) return { applies: false, reason: "해당 용도의 주차 기준 없음" };

  // 동·식물 관련 시설 등 면제 (비고1다)
  if (rule.type === "exempt") {
    return { applies: false, spaces: 0, reason: rule.category };
  }

  // 공동주택 — 주택건설기준 별도 (표5)
  if (rule.type === "special") {
    return {
      applies: true,
      spaces: null,
      special: true,
      reason: rule.note,
      category: rule.category,
    };
  }

  // 일반 비율식 (표1~3, 7~10)
  if (rule.type === "ratio") {
    const raw = area / rule.per;
    const spaces = roundHalfUp(raw);
    if (spaces < 1) {
      return {
        applies: false,
        spaces: 0,
        reason: `${rule.category}: 산정 ${raw.toFixed(2)}대 < 1대 → 0대`,
      };
    }
    return {
      applies: true,
      spaces,
      reason: `${rule.category}: 시설면적 ${rule.per}㎡당 1대 (${area}㎡ → ${spaces}대)`,
    };
  }

  // 단독주택 — 표4 + 비고4 (50㎡ 이하 100㎡당 1대)
  if (rule.type === "house") {
    if (area <= rule.smallExemptMax) {
      const raw = area / rule.smallUnitArea;
      const spaces = roundHalfUp(raw);
      if (spaces < 1) {
        return {
          applies: false,
          spaces: 0,
          reason: `단독주택 ${rule.smallExemptMax}㎡ 이하 (산정 ${raw.toFixed(2)}대 → 0대)`,
        };
      }
      return {
        applies: true,
        spaces,
        reason: `단독주택 ${rule.smallExemptMax}㎡ 이하: 시설면적 ${rule.smallUnitArea}㎡당 1대 (비고4)`,
      };
    }
    if (area <= rule.tier1Max) {
      return {
        applies: true,
        spaces: rule.tier1Spaces,
        reason: `단독주택 ${rule.smallExemptMax}㎡ 초과 ~ ${rule.tier1Max}㎡ 이하: ${rule.tier1Spaces}대`,
      };
    }
    // 150㎡ 초과 — 1 + (면적-150)/100, 0.5 이상 올림
    const extra = (area - rule.tier2BaseArea) / rule.tier2Per;
    const raw = rule.tier2Base + extra;
    const spaces = roundHalfUp(raw);
    return {
      applies: true,
      spaces,
      reason: `단독주택 ${rule.tier2BaseArea}㎡ 초과: ${rule.tier2Base}대 + 초과 ${rule.tier2Per}㎡당 1대 (${area}㎡ → ${spaces}대)`,
    };
  }

  return { applies: false, reason: "알 수 없는 규칙" };
}

function roundHalfUp(n) {
  const intPart = Math.floor(n);
  return n - intPart >= 0.5 ? intPart + 1 : intPart;
}

/**
 * 지목 기반 추가 허가 검토 확인
 *  - 전·답: 농지전용허가 + 개발행위허가
 *  - 임야·산: 산지전용허가
 *  - 복수 필지일 경우 "전/답/임" 등 슬래시로 합쳐진 지목 문자열도 처리
 */
export function checkJimokPermits(jimokStr) {
  if (!jimokStr || jimokStr === "-") return [];

  const jimoks = String(jimokStr)
    .split(/[\/,·]/)
    .map((s) => s.trim())
    .filter(Boolean);

  const checks = [];

  const isFarmland = jimoks.some((j) => j === "전" || j === "답");
  const isForest = jimoks.some((j) => j === "임" || j === "임야" || j === "산");

  if (isFarmland) {
    const matched = jimoks.filter((j) => j === "전" || j === "답").join("·");
    checks.push({
      icon: "🌾",
      label: "농지전용허가 / 개발행위허가 검토 확인",
      reason: `지목 ${matched}`,
    });
  }
  if (isForest) {
    const matched = jimoks.filter((j) => j === "임" || j === "임야" || j === "산").join("·");
    checks.push({
      icon: "🌲",
      label: "산지전용허가 검토 확인",
      reason: `지목 ${matched}`,
    });
  }

  return checks;
}

/**
 * 문화재 보호구역 안내 링크
 *  - 국가유산청 GIS 포털로 좌표 기반 이동
 *  - 정확한 WMS/WFS 조회는 향후 phase
 */
export function getHeritageLink(juso) {
  // 국가유산청 GIS 신규 지도 페이지
  return {
    url: "https://gis-heritage.go.kr/newMap.do",
    hasCoord: false,
  };
}
