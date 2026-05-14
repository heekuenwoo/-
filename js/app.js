import { parseLandInfo, aggregateParcels } from "./parser.js";
import { addHistory, getHistory, clearHistory, formatHistoryDate } from "./history.js";
import { judgeBuildingPermit } from "./judge.js";
import {
  calculateCost,
  needsBuildingMgmtPlan,
  getUsageList,
  getStructureList,
  determineConstructionAndSupervision,
} from "./cost.js";
import {
  checkWaterQuality,
  calculateLandscape,
  calculateParking,
  calculateLandGap,
  checkJimokPermits,
  getHeritageLink,
} from "./extras.js";
import { exportToCSV } from "./export.js";
import { searchAddress as apiSearchAddress, fetchLandInfo as apiFetchLandInfo } from "./api.js";

const NAVER_MAP_URL = "https://map.naver.com/search/";

// UI 요소
const addressInput = document.getElementById("addressInput");
const searchBtn = document.getElementById("searchBtn");
const statusMsg = document.getElementById("statusMsg");
const resultList = document.getElementById("resultList");
const resultPanel = document.getElementById("resultPanel");
const goEumBtn = document.getElementById("goEumBtn");
const goNaverBtn = document.getElementById("goNaverBtn");
const goHeritageBtn = document.getElementById("goHeritageBtn");
const exportBtn = document.getElementById("exportBtn");
const themeBtn = document.getElementById("themeBtn");
const historyBtn = document.getElementById("historyBtn");
const historyPanel = document.getElementById("historyPanel");
const historyList = document.getElementById("historyList");
const historyClear = document.getElementById("historyClear");
const actSelect = document.getElementById("actSelect");
const usageSelect = document.getElementById("usageSelect");
const structureSelect = document.getElementById("structureSelect");
const newBuildForm = document.getElementById("newBuildForm");
const extendBuildForm = document.getElementById("extendBuildForm");
const newBldArea = document.getElementById("newBldArea");
const newFloorArea = document.getElementById("newFloorArea");
const existBldArea = document.getElementById("existBldArea");
const existFloorArea = document.getElementById("existFloorArea");
const extBldArea = document.getElementById("extBldArea");
const extFloorArea = document.getElementById("extFloorArea");
const judgeBtn = document.getElementById("judgeBtn");
const judgeResult = document.getElementById("judgeResult");
const parcelList = document.getElementById("parcelList");
const parcelListTitle = document.getElementById("parcelListTitle");
const addParcelBtn = document.getElementById("addParcelBtn");

let selectedJuso = null;
let currentInfo = null;
let parcels = [];
let addMode = false;
let lastReview = null;
let costTable = {};
let parkingRules = {};
let boeunData = {};

addParcelBtn.addEventListener("click", () => {
  addMode = true;
  addressInput.focus();
  addressInput.value = "";
  showStatus("추가할 필지의 주소를 검색하세요.");
});

actSelect.addEventListener("change", () => {
  const isNew = actSelect.value === "신축";
  newBuildForm.classList.toggle("hidden", !isNew);
  extendBuildForm.classList.toggle("hidden", isNew);
});

// 정적 데이터 로드
Promise.all([
  fetch("/data/standard-cost.json").then((r) => r.json()),
  fetch("/data/parking-rules.json").then((r) => r.json()),
  fetch("/data/boeun-local.json").then((r) => r.json()),
])
  .then(([cost, parking, boeun]) => {
    costTable = cost;
    parkingRules = parking;
    boeunData = boeun;
    populateUsageOptions();
  })
  .catch((err) => console.error("데이터 로드 실패:", err));

function populateUsageOptions() {
  usageSelect.innerHTML = "";
  getUsageList(costTable).forEach((usage) => {
    const opt = document.createElement("option");
    opt.value = usage;
    opt.textContent = usage;
    usageSelect.appendChild(opt);
  });
  populateStructureOptions();
}

function populateStructureOptions() {
  structureSelect.innerHTML = "";
  const structures = getStructureList(costTable, usageSelect.value);
  structures.forEach((s) => {
    const opt = document.createElement("option");
    opt.value = s;
    opt.textContent = s;
    structureSelect.appendChild(opt);
  });
}

usageSelect.addEventListener("change", populateStructureOptions);

// 테마 초기화
const savedTheme = localStorage.getItem("theme") || "light";
applyTheme(savedTheme);

function applyTheme(theme) {
  document.documentElement.setAttribute("data-theme", theme);
  themeBtn.textContent = theme === "dark" ? "☀️" : "🌙";
  themeBtn.title = theme === "dark" ? "라이트 모드" : "다크 모드";
}

themeBtn.addEventListener("click", () => {
  const cur = document.documentElement.getAttribute("data-theme") || "light";
  const next = cur === "dark" ? "light" : "dark";
  applyTheme(next);
  try { localStorage.setItem("theme", next); } catch {}
});

// 이력 패널 토글
historyBtn.addEventListener("click", async () => {
  if (historyPanel.classList.contains("hidden")) {
    await renderHistory();
    historyPanel.classList.remove("hidden");
  } else {
    historyPanel.classList.add("hidden");
  }
});

historyClear.addEventListener("click", async (e) => {
  e.stopPropagation();
  if (!confirm("검색 이력을 모두 삭제할까요?")) return;
  await clearHistory();
  renderHistory();
});

async function renderHistory() {
  const list = await getHistory();
  historyList.innerHTML = "";
  if (list.length === 0) {
    const empty = document.createElement("li");
    empty.className = "history-empty";
    empty.textContent = "검색 이력이 없습니다.";
    historyList.appendChild(empty);
    return;
  }
  list.forEach((entry) => {
    const li = document.createElement("li");
    const addrSpan = document.createElement("span");
    addrSpan.textContent = entry.addr;
    const dateSpan = document.createElement("span");
    dateSpan.className = "history-date";
    dateSpan.textContent = formatHistoryDate(entry.timestamp);
    li.appendChild(addrSpan);
    li.appendChild(dateSpan);
    li.addEventListener("click", () => {
      historyPanel.classList.add("hidden");
      selectAddress(entry.juso);
    });
    historyList.appendChild(li);
  });
}

// 주소 검색
searchBtn.addEventListener("click", doSearch);
addressInput.addEventListener("keydown", (e) => {
  if (e.key === "Enter") doSearch();
});

async function doSearch() {
  const keyword = addressInput.value.trim();
  if (!keyword) return showStatus("주소를 입력하세요.", true);

  clearResults();
  showStatus("검색 중...");

  try {
    const items = await apiSearchAddress(keyword);
    hideStatus();
    renderAddressList(items);
  } catch (e) {
    showStatus(e.message || "검색 실패", true);
  }
}

function renderAddressList(items) {
  if (!items || items.length === 0) {
    showStatus("검색 결과가 없습니다.");
    return;
  }
  resultList.innerHTML = "";
  items.forEach((juso) => {
    const li = document.createElement("li");
    const cat = juso.address.category;
    li.textContent = cat === "parcel" ? juso.address.parcel : juso.address.road;
    li.addEventListener("click", () => selectAddress(juso));
    resultList.appendChild(li);
  });
  resultList.classList.remove("hidden");
}

async function selectAddress(juso) {
  selectedJuso = juso;
  resultList.classList.add("hidden");
  showStatus("토지 정보 조회 중...");

  try {
    const data = await apiFetchLandInfo(juso.id);
    hideStatus();
    const info = parseLandInfo(data, juso);
    if (!info) {
      showStatus("토지 정보를 파싱할 수 없습니다.", true);
      return;
    }

    if (addMode) {
      if (parcels.some((p) => p.juso?.id === juso.id)) {
        showStatus("이미 추가된 필지입니다.", true);
        addMode = false;
        return;
      }
      parcels.push({ juso, info });
    } else {
      parcels = [{ juso, info }];
      addHistory({ pnu: juso.id, addr: info.displayAddr, juso });
    }
    addMode = false;
    renderAll();
  } catch (e) {
    showStatus(e.message || "토지 정보 조회 실패", true);
  }
}

function removeParcel(pnu) {
  parcels = parcels.filter((p) => p.juso?.id !== pnu);
  if (parcels.length === 0) {
    resultPanel.classList.add("hidden");
    currentInfo = null;
    return;
  }
  renderAll();
}

function renderAll() {
  const agg = aggregateParcels(parcels);
  if (!agg) return;
  currentInfo = agg;
  renderParcelList();
  renderResult(agg, parcels[0].juso);
}

function renderParcelList() {
  parcelList.innerHTML = "";
  const totalArea = parcels.reduce((s, p) => s + (p.info.area || 0), 0);
  parcelListTitle.textContent = `필지 목록 (${parcels.length}필지 / 총 ${totalArea.toLocaleString()}㎡)`;

  parcels.forEach((p, idx) => {
    const li = document.createElement("li");
    const info = p.info;
    li.innerHTML = `
      <span class="pi-idx">${idx + 1}</span>
      <div class="pi-content">
        <span class="pi-addr">${info.parcelAddr || info.displayAddr || "-"}</span>
        <span class="pi-meta">${info.area?.toLocaleString() || 0}㎡ · ${info.zoningName} (건폐율 ${info.bcr} / 용적률 ${info.far})</span>
      </div>
    `;
    if (parcels.length > 1) {
      const removeBtn = document.createElement("button");
      removeBtn.className = "pi-remove";
      removeBtn.textContent = "×";
      removeBtn.title = "이 필지 제거";
      removeBtn.addEventListener("click", () => removeParcel(p.juso.id));
      li.appendChild(removeBtn);
    }
    parcelList.appendChild(li);
  });
}

function renderResult(info, juso) {
  document.getElementById("r-road").textContent = info.roadAddr;
  document.getElementById("r-parcel").textContent = info.parcelAddr;
  document.getElementById("r-jimok").textContent = info.jimok;
  document.getElementById("r-area").textContent = info.areaText;
  document.getElementById("r-pblntf").textContent = info.pblntfText;
  document.getElementById("r-laduse").textContent = info.ladUse;
  document.getElementById("r-roadside").textContent = info.roadSide;
  document.getElementById("r-basedate").textContent = info.baseDate;

  document.getElementById("r-zoning").textContent = info.zoningName;
  document.getElementById("r-bcr").textContent = info.bcr;
  document.getElementById("r-far").textContent = info.far;
  document.getElementById("r-max-bld-inline").textContent =
    info.maxBuildingAreaText !== "-" ? `최대 ${info.maxBuildingAreaText}` : "";
  document.getElementById("r-max-flr-inline").textContent =
    info.maxFloorAreaText !== "-" ? `최대 ${info.maxFloorAreaText}` : "";

  const urbanEl = document.getElementById("r-urban");
  if (info.isUrban === null) {
    urbanEl.textContent = "-";
  } else {
    urbanEl.innerHTML = info.isUrban
      ? `<span class="tag-urban urban">도시지역</span>`
      : `<span class="tag-urban non-urban">비도시지역</span>`;
  }

  const openUrl = (url) => window.open(url, "_blank", "noopener");
  goEumBtn.onclick = async () => {
    try {
      await navigator.clipboard.writeText(info.parcelAddr || info.displayAddr || "");
      showStatus(`주소 복사됨 → 토지이음 검색창에 붙여넣기`, false);
    } catch {}
    openUrl("https://www.eum.go.kr/");
  };
  goNaverBtn.onclick = () =>
    openUrl(`${NAVER_MAP_URL}${encodeURIComponent(info.displayAddr)}`);
  goHeritageBtn.onclick = () => {
    const heritage = getHeritageLink(juso);
    openUrl(heritage.url);
  };

  currentInfo = info;
  lastReview = null;
  judgeResult.classList.add("hidden");
  judgeResult.innerHTML = "";
  resultPanel.classList.remove("hidden");
}

// 종합 판단
judgeBtn.addEventListener("click", () => {
  if (!currentInfo) return;

  const act = actSelect.value;
  const usage = usageSelect.value;
  const structure = structureSelect.value;

  let totalBldArea, totalFloorArea, judgeArea, costArea, parkingArea, extBldVal, extFloorVal;
  if (act === "신축") {
    totalBldArea = parseFloat(newBldArea.value) || 0;
    totalFloorArea = parseFloat(newFloorArea.value) || 0;
    judgeArea = totalFloorArea;
    costArea = totalFloorArea;
    parkingArea = totalFloorArea;
    extBldVal = totalBldArea;
    extFloorVal = totalFloorArea;
  } else {
    const eb = parseFloat(existBldArea.value) || 0;
    const ef = parseFloat(existFloorArea.value) || 0;
    const xb = parseFloat(extBldArea.value) || 0;
    const xf = parseFloat(extFloorArea.value) || 0;
    totalBldArea = eb + xb;
    totalFloorArea = ef + xf;
    judgeArea = xf;
    costArea = xf;
    parkingArea = totalFloorArea;
    extBldVal = xb;
    extFloorVal = xf;
  }

  if (!totalFloorArea || !totalBldArea) {
    judgeResult.classList.remove("hidden");
    judgeResult.classList.add("error");
    judgeResult.textContent = "건축면적과 연면적을 입력하세요.";
    lastReview = null;
    return;
  }

  const landArea = currentInfo.area || 0;
  const appliedBCR = landArea ? (totalBldArea / landArea) * 100 : 0;
  const appliedFAR = landArea ? (totalFloorArea / landArea) * 100 : 0;
  const bcrLimit = currentInfo.bcrNum;
  const farLimit = currentInfo.farNum;
  const bcrExceeded = bcrLimit !== null && appliedBCR > bcrLimit;
  const farExceeded = farLimit !== null && appliedFAR > farLimit;

  const verdict = judgeBuildingPermit({ act, area: judgeArea, isUrban: currentInfo.isUrban });
  const cost = calculateCost({ usage, structure, area: costArea, costTable });

  judgeResult.classList.remove("hidden", "error");

  if (verdict.error) {
    judgeResult.classList.add("error");
    judgeResult.textContent = verdict.error;
    lastReview = null;
    return;
  }

  const badgeClass = verdict.type === "report" ? "report" : "permit";
  const icon = verdict.type === "report" ? "🔵" : "🔴";
  const needsPlan = needsBuildingMgmtPlan({ permitType: verdict.type, usage });

  let warningBlock = "";
  if (bcrExceeded) {
    const over = (appliedBCR - bcrLimit).toFixed(1);
    warningBlock += `<div class="area-warning">
      ⚠️ 적용 건폐율 <strong>${appliedBCR.toFixed(1)}%</strong>가 상한 ${bcrLimit}%를 <strong>${over}%p 초과</strong>합니다.
    </div>`;
  }
  if (farExceeded) {
    const over = (appliedFAR - farLimit).toFixed(1);
    warningBlock += `<div class="area-warning">
      ⚠️ 적용 용적률 <strong>${appliedFAR.toFixed(1)}%</strong>가 상한 ${farLimit}%를 <strong>${over}%p 초과</strong>합니다.
    </div>`;
  }

  const addrStr = parcels
    .map((p) => `${p.info.parcelAddr || ""} ${p.info.roadAddr || ""}`)
    .join(" ");
  const waterQuality = checkWaterQuality(addrStr, boeunData);
  const landscape = calculateLandscape({
    landArea: currentInfo.area,
    isUrban: currentInfo.isUrban,
    boeunData,
  });
  const landGap = calculateLandGap({
    usage,
    totalBldArea,
    zoningName: currentInfo.dominantZoning || currentInfo.zoningName,
  });
  const jimokChecks = checkJimokPermits(currentInfo.jimok);
  const parking = calculateParking({
    usage,
    area: parkingArea,
    isUrban: currentInfo.isUrban,
    parkingRules,
  });

  const ratioBlock = `<div class="verdict-block">
    <span class="block-title">적용 건폐율 / 용적률</span>
    <div class="ratio-row">
      <span class="ratio-label">건폐율</span>
      <span class="ratio-value ${bcrExceeded ? "exceed" : ""}">${appliedBCR.toFixed(1)}%</span>
      <span class="ratio-limit">/ 상한 ${bcrLimit ?? "-"}%</span>
    </div>
    <div class="ratio-row">
      <span class="ratio-label">용적률</span>
      <span class="ratio-value ${farExceeded ? "exceed" : ""}">${appliedFAR.toFixed(1)}%</span>
      <span class="ratio-limit">/ 상한 ${farLimit ?? "-"}%</span>
    </div>
    <span class="reason">건축면적 ${totalBldArea}㎡ / 연면적 ${totalFloorArea}㎡ / 대지면적 ${landArea}㎡</span>
  </div>`;

  const costAreaLabel = act === "증축" ? "증축 연면적" : "연면적";
  let costBlock = cost.error
    ? `<div class="verdict-block">
        <span class="block-title">공사금액</span>
        <span class="reason">${cost.error}</span>
      </div>`
    : `<div class="verdict-block">
        <span class="block-title">공사금액 (표준단가 기준)</span>
        <span class="cost-amount">${cost.totalCost.toLocaleString()} 원</span>
        <span class="reason">${usage} / ${structure} · ${cost.unitCost.toLocaleString()} 원/㎡ × ${costAreaLabel} ${costArea}㎡</span>
      </div>`;

  const isPermit = verdict.type === "permit";
  const csInfo = determineConstructionAndSupervision({
    usage,
    isPermit,
    totalFloorArea,
  });

  let obligationsBlock = "";
  if (!cost.error) {
    obligationsBlock = `<div class="verdict-block">
      <span class="block-title">의무사항</span>
      ${obligationLine("현장관리인 배치", cost.siteMgr, "공사금액 5천만원 이상")}
      ${obligationLine("건설기술지도계약서", cost.techGuide, "공사금액 1억원 이상")}
      ${obligationLine("건축물 관리계획 수립", needsPlan, "허가건 (축사·단독주택·공장 제외)")}
      ${typedLine("감리", csInfo.supervisionType, csInfo.supervisionReason, csInfo.supervisionType === "허가권자 지정감리")}
      ${typedLine("시공", csInfo.constructionType, csInfo.constructionReason, csInfo.constructionType === "건설업면허 공사")}
    </div>`;
  }

  const extrasBlock = `<div class="verdict-block">
    <span class="block-title">부가검토</span>
    ${waterQuality.applies
      ? `<div class="obligation"><span class="check-yes">⚠️ 수질오염총량 검토 대상</span><span class="reason">— ${waterQuality.region}</span></div>`
      : `<div class="obligation"><span class="check-no">✅ 수질오염총량 해당없음</span></div>`
    }
    ${landscape.required
      ? `<div class="obligation"><span class="check-yes">🌳 조경 ${landscape.minArea}㎡ 이상</span><span class="reason">— ${landscape.reason}</span></div>`
      : `<div class="obligation"><span class="check-no">✅ 조경 해당없음</span><span class="reason">— ${landscape.reason}</span></div>`
    }
    ${landGap.applies
      ? `<div class="obligation"><span class="check-yes">📐 대지안의 공지</span><span class="reason">— ${landGap.summary}</span></div>`
      : ""
    }
    ${jimokChecks.map((c) =>
      `<div class="obligation"><span class="check-yes">${c.icon} ${c.label}</span><span class="reason">— ${c.reason}</span></div>`
    ).join("")}
    ${parking.applies
      ? (parking.special
          ? `<div class="obligation"><span class="check-yes">🅿️ ${parking.category} — 별도 산정</span><span class="reason">— ${parking.reason}</span></div>`
          : `<div class="obligation"><span class="check-yes">🅿️ 주차 ${parking.spaces}대 필요</span><span class="reason">— ${parking.reason}</span></div>`)
      : `<div class="obligation"><span class="check-no">✅ 주차 해당없음</span><span class="reason">— ${parking.reason || ""}</span></div>`
    }
    <div class="obligation"><span class="check-no">ℹ️ 문화재 영향검토는 국가유산GIS 버튼으로 확인</span></div>
  </div>`;

  judgeResult.innerHTML = `
    ${warningBlock}
    <div class="verdict-block">
      <span class="block-title">인허가 구분</span>
      <div class="verdict-row">
        <span class="badge ${badgeClass}">${icon} ${verdict.result} 대상</span>
        <span class="reason">— ${verdict.reason}</span>
      </div>
    </div>
    ${ratioBlock}
    ${costBlock}
    ${obligationsBlock}
    ${extrasBlock}
  `;

  lastReview = {
    info: currentInfo,
    parcels: parcels.map((p) => p.info),
    input: {
      act, usage, structure,
      totalBldArea, totalFloorArea,
      extBldArea: extBldVal, extFloorArea: extFloorVal,
    },
    verdict,
    cost: cost.error ? null : cost,
    planNeeded: needsPlan,
    waterQuality,
    landscape,
    parking,
    landGap,
    jimokChecks,
    isPermit,
    csInfo,
    ratios: {
      appliedBCR, appliedFAR,
      bcrLimit, farLimit,
      bcrExceeded, farExceeded,
    },
  };
});

exportBtn.addEventListener("click", () => {
  if (!lastReview) {
    showStatus("검토하기를 먼저 실행하세요.", true);
    return;
  }
  exportToCSV(lastReview);
});

function obligationLine(label, applies, reason) {
  if (applies) {
    return `<div class="obligation">
      <span class="check-yes">⚠️ ${label} 대상</span>
      <span class="reason">— ${reason}</span>
    </div>`;
  }
  return `<div class="obligation">
    <span class="check-no">✅ ${label} 해당없음</span>
  </div>`;
}

function typedLine(label, value, reason, isCritical) {
  const cls = isCritical ? "check-yes" : "check-no";
  const icon = isCritical ? "⚠️" : "ℹ️";
  return `<div class="obligation">
    <span class="${cls}">${icon} ${label}: ${value}</span>
    <span class="reason">— ${reason}</span>
  </div>`;
}

function clearResults() {
  resultList.innerHTML = "";
  resultList.classList.add("hidden");
  resultPanel.classList.add("hidden");
}

function showStatus(msg, isError = false) {
  statusMsg.textContent = msg;
  statusMsg.classList.remove("hidden", "error");
  if (isError) statusMsg.classList.add("error");
}

function hideStatus() {
  statusMsg.classList.add("hidden");
}
