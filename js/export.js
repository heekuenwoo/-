/**
 * CSV 내보내기 (UTF-8 BOM 포함 → Excel 한글 정상 표시)
 * SheetJS 같은 별도 라이브러리 없이 동작.
 */

export function exportToCSV(reviewData, filename = "인허가검토결과") {
  const rows = buildRows(reviewData);
  const csv = rows
    .map((row) => row.map(escapeCsvCell).join(","))
    .join("\r\n");

  const blob = new Blob(["﻿" + csv], {
    type: "text/csv;charset=utf-8;",
  });
  const url = URL.createObjectURL(blob);

  const a = document.createElement("a");
  a.href = url;
  a.download = `${filename}_${formatDate()}.csv`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

function buildRows({ info, parcels, input, verdict, cost, planNeeded, waterQuality, landscape, parking, landGap, jimokChecks, isPermit, csInfo, ratios }) {
  const rows = [["구분", "항목", "값"]];

  // 복수 필지면 각 필지를 먼저 행으로 표시
  if (parcels && parcels.length > 1) {
    parcels.forEach((p, idx) => {
      const tag = `필지 ${idx + 1}`;
      rows.push([tag, "지번주소", p.parcelAddr || "-"]);
      rows.push([tag, "면적(㎡)", p.area || "-"]);
      rows.push([tag, "지목", p.jimok || "-"]);
      rows.push([tag, "용도지역", p.zoningName || "-"]);
      rows.push([tag, "법정 건폐율", p.bcr]);
      rows.push([tag, "법정 용적률", p.far]);
    });
  }

  // 합산/단일 기본정보
  const basicLabel = info.isAggregated ? "합산" : "기본";
  rows.push([basicLabel, "도로명주소", info.roadAddr || "-"]);
  rows.push([basicLabel, "지번주소", info.parcelAddr || "-"]);
  rows.push([basicLabel, "지목", info.jimok || "-"]);
  rows.push([basicLabel, "총 대지면적(㎡)", info.area || "-"]);
  rows.push([basicLabel, "총 대지면적(평)", info.area ? (info.area * 0.3025).toFixed(1) : "-"]);
  rows.push([basicLabel, "공시지가(원/㎡)", info.pblntf || "-"]);
  rows.push([basicLabel, "토지이용", info.ladUse || "-"]);
  rows.push([basicLabel, "접도", info.roadSide || "-"]);
  rows.push([basicLabel, "기준일자", info.baseDate || "-"]);

  rows.push(["용도지역", "용도지역", info.zoningName || "-"]);
  if (info.isAggregated) {
    rows.push(["용도지역", "주된 용도지역", `${info.dominantZoning} (${info.dominantPct}%)`]);
  }
  rows.push(["용도지역", "도시/비도시", info.isUrban === null ? "-" : info.isUrban ? "도시지역" : "비도시지역"]);
  rows.push(["용도지역", "법정 건폐율", info.bcr]);
  rows.push(["용도지역", "법정 용적률", info.far]);
  rows.push(["용도지역", "최대 건축면적", info.maxBuildingAreaText || "-"]);
  rows.push(["용도지역", "최대 연면적", info.maxFloorAreaText || "-"]);

  if (input) {
    rows.push(["입력", "행위", input.act]);
    rows.push(["입력", "용도", input.usage]);
    rows.push(["입력", "구조", input.structure]);
    rows.push(["입력", "총 건축면적(㎡)", input.totalBldArea]);
    rows.push(["입력", "총 연면적(㎡)", input.totalFloorArea]);
    if (input.act === "증축") {
      rows.push(["입력", "증축 건축면적(㎡)", input.extBldArea]);
      rows.push(["입력", "증축 연면적(㎡)", input.extFloorArea]);
    }
  }

  if (ratios) {
    rows.push([
      "적용 비율",
      "건폐율",
      `${ratios.appliedBCR.toFixed(1)}% / 상한 ${ratios.bcrLimit ?? "-"}%${ratios.bcrExceeded ? " ⚠️ 초과" : ""}`,
    ]);
    rows.push([
      "적용 비율",
      "용적률",
      `${ratios.appliedFAR.toFixed(1)}% / 상한 ${ratios.farLimit ?? "-"}%${ratios.farExceeded ? " ⚠️ 초과" : ""}`,
    ]);
  }

  if (verdict && !verdict.error) {
    rows.push(["판단", "인허가 구분", verdict.result]);
    rows.push(["판단", "사유", verdict.reason]);
  }

  if (cost && !cost.error) {
    rows.push(["공사금액", "단가(원/㎡)", cost.unitCost]);
    rows.push(["공사금액", "총액(원)", cost.totalCost]);
    rows.push(["의무사항", "현장관리인", cost.siteMgr ? "대상" : "해당없음"]);
    rows.push(["의무사항", "건설기술지도계약서", cost.techGuide ? "대상" : "해당없음"]);
  }

  if (typeof planNeeded === "boolean") {
    rows.push(["의무사항", "건축물 관리계획", planNeeded ? "수립 필요" : "해당없음"]);
  }

  if (csInfo) {
    rows.push(["의무사항", "감리 방식", `${csInfo.supervisionType} (${csInfo.supervisionReason})`]);
    rows.push(["의무사항", "시공 방식", `${csInfo.constructionType} (${csInfo.constructionReason})`]);
  }

  if (waterQuality) {
    rows.push([
      "부가검토",
      "수질오염총량",
      waterQuality.applies ? `대상 (${waterQuality.region})` : "해당없음",
    ]);
  }

  if (landscape) {
    let landscapeVal;
    if (landscape.required) {
      landscapeVal = `${landscape.minArea}㎡ 이상 (교목 ${landscape.requiredTrees}주, 관목 ${landscape.requiredShrubs}주 / 1㎡당 교목 ${landscape.treesPerSqm}·관목 ${landscape.shrubsPerSqm})`;
    } else {
      landscapeVal = `해당없음 (${landscape.reason})`;
    }
    rows.push(["부가검토", "조경", landscapeVal]);
  }

  if (landGap?.applies) {
    rows.push(["부가검토", "대지안의 공지", landGap.summary]);
  }

  if (jimokChecks && jimokChecks.length) {
    jimokChecks.forEach((c) => {
      rows.push(["부가검토", `${c.icon} 지목 추가 검토`, `${c.label} (${c.reason})`]);
    });
  }

  if (parking) {
    let parkingVal = "해당없음";
    if (parking.applies) {
      parkingVal = parking.special
        ? `${parking.category || "공동주택"} - 별도 산정 (${parking.reason || ""})`
        : `${parking.spaces}대 - ${parking.reason || ""}`;
    } else {
      parkingVal = parking.reason || "해당없음";
    }
    rows.push(["부가검토", "주차", parkingVal]);
  }

  return rows;
}

function escapeCsvCell(value) {
  if (value === null || value === undefined) return "";
  const s = String(value);
  if (s.includes(",") || s.includes('"') || s.includes("\n")) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

function formatDate() {
  const d = new Date();
  return `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, "0")}${String(d.getDate()).padStart(2, "0")}`;
}
