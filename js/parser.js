const ZONING_RULES = {
  "제1종전용주거지역": { bcr: 50,  far: 100,  urban: true  },
  "제2종전용주거지역": { bcr: 50,  far: 150,  urban: true  },
  "제1종일반주거지역": { bcr: 60,  far: 200,  urban: true  },
  "제2종일반주거지역": { bcr: 60,  far: 250,  urban: true  },
  "제3종일반주거지역": { bcr: 50,  far: 300,  urban: true  },
  "준주거지역":        { bcr: 70,  far: 500,  urban: true  },
  "중심상업지역":      { bcr: 90,  far: 1500, urban: true  },
  "일반상업지역":      { bcr: 80,  far: 1300, urban: true  },
  "근린상업지역":      { bcr: 70,  far: 900,  urban: true  },
  "유통상업지역":      { bcr: 80,  far: 1100, urban: true  },
  "전용공업지역":      { bcr: 70,  far: 300,  urban: true  },
  "일반공업지역":      { bcr: 70,  far: 350,  urban: true  },
  "준공업지역":        { bcr: 70,  far: 400,  urban: true  },
  "보전녹지지역":      { bcr: 20,  far: 80,   urban: true  },
  "생산녹지지역":      { bcr: 20,  far: 100,  urban: true  },
  "자연녹지지역":      { bcr: 20,  far: 100,  urban: true  },
  "보전관리지역":      { bcr: 20,  far: 80,   urban: false },
  "생산관리지역":      { bcr: 20,  far: 80,   urban: false },
  "계획관리지역":      { bcr: 40,  far: 100,  urban: false },
  "농림지역":          { bcr: 20,  far: 80,   urban: false },
  "자연환경보전지역":  { bcr: 20,  far: 80,   urban: false },
};

function lookupZoning(zoningName) {
  if (!zoningName) return null;
  for (const [name, rule] of Object.entries(ZONING_RULES)) {
    if (zoningName.includes(name)) return rule;
  }
  return null;
}

export function parseLandInfo(apiResponse, juso) {
  const feature = apiResponse?.features?.[0];
  if (!feature) return null;

  const p = feature.properties;
  const category = juso.address.category;

  const area = Number(p.lndpcl_ar);
  const areaText = area
    ? `${area.toLocaleString()} ㎡ (${Number((area * 0.3025).toFixed(1)).toLocaleString()} 평)`
    : "-";

  const pblntf = Number(p.pblntf_pclnd);
  const pblntfText = pblntf ? `${pblntf.toLocaleString()} 원/㎡` : "-";

  const zoningName = p.prpos_area_1_nm || "";
  const zoning = lookupZoning(zoningName);

  const maxBuildingArea = zoning && area ? round2(area * zoning.bcr / 100) : null;
  const maxFloorArea = zoning && area ? round2(area * zoning.far / 100) : null;

  return {
    roadAddr: juso.address.road || "도로명주소 없음",
    parcelAddr: juso.address.parcel,
    displayAddr: category === "parcel" ? juso.address.parcel : (juso.address.road || juso.address.parcel),
    jimok: p.lndcgr_code_nm || "-",
    area,
    areaText,
    pblntf,
    pblntfText,
    zoningName: zoningName || "-",
    bcr: zoning ? `${zoning.bcr}%` : "-",
    far: zoning ? `${zoning.far}%` : "-",
    bcrNum: zoning?.bcr ?? null,
    farNum: zoning?.far ?? null,
    maxBuildingArea,
    maxFloorArea,
    maxBuildingAreaText: maxBuildingArea !== null ? formatAreaWithPyeong(maxBuildingArea) : "-",
    maxFloorAreaText: maxFloorArea !== null ? formatAreaWithPyeong(maxFloorArea) : "-",
    isUrban: zoning?.urban ?? null,
    ladUse: p.lad_use_sittn_nm || "-",
    roadSide: p.road_side_code_nm || "-",
    baseDate: p.frst_regist_dt || "-",
  };
}

function round2(n) {
  return Math.round(n * 100) / 100;
}

function formatAreaWithPyeong(m2) {
  const pyeong = Number((m2 * 0.3025).toFixed(1)).toLocaleString();
  return `${Number(m2).toLocaleString()} ㎡ (${pyeong} 평)`;
}

/**
 * 복수 필지 합산 — 가중평균 건폐율/용적률 산정
 *  - 1개일 때는 그대로 반환
 *  - 2개 이상: 면적 가중평균 + 면적 최대 용도지역을 "주된 용도지역"으로
 */
export function aggregateParcels(parcels) {
  if (!parcels || parcels.length === 0) return null;

  // 단일 필지 — 기존 정보에 메타 추가
  if (parcels.length === 1) {
    const info = parcels[0].info;
    return {
      ...info,
      parcelCount: 1,
      isAggregated: false,
      parcels: [info],
      dominantZoning: info.zoningName,
      dominantZoningArea: info.area,
    };
  }

  // 복수 필지 — 가중평균
  let totalArea = 0;
  let weightedBcrSum = 0;
  let weightedFarSum = 0;
  let urbanArea = 0;
  let nonUrbanArea = 0;
  const zoningAreaMap = {};
  let pblntfSum = 0;
  let pblntfCount = 0;
  const parcelAddrs = [];
  const jimoks = [];

  parcels.forEach((p) => {
    const info = p.info;
    const a = info.area || 0;
    if (a) totalArea += a;
    if (info.bcrNum !== null && info.bcrNum !== undefined && a) {
      weightedBcrSum += info.bcrNum * a;
    }
    if (info.farNum !== null && info.farNum !== undefined && a) {
      weightedFarSum += info.farNum * a;
    }
    if (info.isUrban === true) urbanArea += a;
    else if (info.isUrban === false) nonUrbanArea += a;

    if (info.zoningName && info.zoningName !== "-") {
      zoningAreaMap[info.zoningName] = (zoningAreaMap[info.zoningName] || 0) + a;
    }
    if (info.pblntf) {
      pblntfSum += info.pblntf * a;
      pblntfCount += a;
    }
    if (info.parcelAddr) parcelAddrs.push(info.parcelAddr);
    if (info.jimok && info.jimok !== "-") jimoks.push(info.jimok);
  });

  const aggBcr = totalArea > 0 ? round2(weightedBcrSum / totalArea) : 0;
  const aggFar = totalArea > 0 ? round2(weightedFarSum / totalArea) : 0;

  // 면적 가중 1위 용도지역
  const sortedZoning = Object.entries(zoningAreaMap).sort((a, b) => b[1] - a[1]);
  const dominantZoning = sortedZoning[0]?.[0] || "-";
  const dominantZoningArea = sortedZoning[0]?.[1] || 0;
  const dominantPct = totalArea > 0 ? round2((dominantZoningArea / totalArea) * 100) : 0;

  // 도시/비도시: 면적 다수결
  const isUrban = urbanArea > nonUrbanArea ? true : nonUrbanArea > urbanArea ? false : null;

  // 평균 공시지가 (면적 가중)
  const avgPblntf = pblntfCount > 0 ? Math.round(pblntfSum / pblntfCount) : 0;

  const maxBuildingArea = round2(totalArea * aggBcr / 100);
  const maxFloorArea = round2(totalArea * aggFar / 100);

  return {
    parcelCount: parcels.length,
    isAggregated: true,
    parcels: parcels.map((p) => p.info),
    totalArea,
    area: totalArea,
    areaText: formatAreaWithPyeong(totalArea),
    zoningName: `${dominantZoning} 외 (가중평균)`,
    dominantZoning,
    dominantZoningArea,
    dominantPct,
    bcr: `${aggBcr}% (가중평균)`,
    far: `${aggFar}% (가중평균)`,
    bcrNum: aggBcr,
    farNum: aggFar,
    maxBuildingArea,
    maxFloorArea,
    maxBuildingAreaText: formatAreaWithPyeong(maxBuildingArea),
    maxFloorAreaText: formatAreaWithPyeong(maxFloorArea),
    isUrban,
    pblntf: avgPblntf,
    pblntfText: avgPblntf ? `${avgPblntf.toLocaleString()} 원/㎡ (평균)` : "-",
    displayAddr: parcelAddrs.join(" + "),
    parcelAddr: parcelAddrs.join(" + "),
    roadAddr: parcels[0].info.roadAddr,
    jimok: [...new Set(jimoks)].join("/") || "-",
    ladUse: parcels[0].info.ladUse,
    roadSide: parcels[0].info.roadSide,
    baseDate: parcels[0].info.baseDate,
  };
}
