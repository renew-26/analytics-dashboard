import { test } from "node:test";
import assert from "node:assert/strict";
import * as XLSX from "xlsx";
import { parseSurveyExcel } from "./surveyExcelParser";
import { extractTpsSurveyRecords, extractApplianceSurveyRecords, parseSurveyDate } from "./surveyRecords";

// 11월 조사리스트(이지태스크) 양식: 조사자가 채우는 원본 탭(인터넷·가전)이 앞에 있고,
// 업로드용 '적재_' 탭이 뒤에 있다. 원본 탭은 1행이 안내문이라 '조사월' 헤더가 없다.
function buildWorkbook(): ArrayBuffer {
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet([
    [null, "안내문"],
    ["조사업체", "조사 일자\n(필수, 예: 2026-11-20)", "통신사"],
    ["이지태스크", 46343, "LG U+"],
  ]), "인터넷");
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet([
    ["조사월", "조사업체", "조사 유형", "통신사", "상품명", "구분", "경쟁사", "1차 지원금", "2차 지원금", "렌트리 지원금", "경쟁사 총지원금", "조사 일자"],
    [26.11, "이지태스크", "메인 (1·2차)", "LG U+", "광랜안심 100", "인터넷+TV", "#REF!", 410000, "", 490000, 410000, 46343],
    [26.11, "이지태스크", "메인 (1·2차)", "KT", "에센스 1000", "인터넷", "아정당", 190000, 300000, 260000, 190000, 46349],
    [26.11, "이지태스크", "비교 (1차)", "KT", "에센스 1000", "인터넷", "모요", 280000, "", 260000, 280000, 46349],
  ]), "적재_인터넷");
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet([
    ["조사월", "조사업체", "조사 유형", "카테고리", "브랜드", "상품명", "모델명", "경쟁사", "관리방식", "규정", "계약기간", "관리주기", "월 요금", "1차 지원금", "2차 지원금", "렌트리 지원금", "경쟁사 총지원금", "조사 일자"],
    [26.11, "이지태스크", "메인 (1·2차)", "제습기", "코웨이", "인버터 제습기 25L", "AD-2526N", "아정당", "관리 없음 (FREE)", "신규", 84, "정기 관리 서비스 없음", 18900, 150000, 200000, 240000, 150000, 46350],
    [26.11, "이지태스크", "비교 (1차)", "제습기", "코웨이", "인버터 제습기 25L", "AD-2526N", "렌탈세계", "관리 없음 (FREE)", "신규", 84, "정기 관리 서비스 없음", 18900, 280000, "", 240000, 280000, 46350],
    [26.11, "이지태스크", "메인 (1·2차)", "정수기", "코웨이", "아이콘", "CUP-30KS", "아정당", "방문관리", "신규", 60, 4, 30000, "없음", "", 200000, "없음", 46350],
  ]), "적재_가전");
  return XLSX.write(wb, { type: "array", bookType: "xlsx" });
}

test("적재 탭을 읽고 원본 탭(헤더 2행)은 건너뛴다", () => {
  const sheets = parseSurveyExcel(buildWorkbook());
  assert.equal(sheets["인터넷"].length, 3);
  assert.equal(sheets["가전"].length, 3);
});

test("인터넷: 1차·2차를 나눠 담고 2차가 빈 행은 null, 경쟁사 '#REF!' 행은 버린다", () => {
  const records = extractTpsSurveyRecords(parseSurveyExcel(buildWorkbook())["인터넷"]);
  assert.deepEqual(records.map(r => [r.partner_name, r.subsidy, r.second_subsidy]), [
    ["아정당", 190000, 300000],
    ["모요", 280000, null],
  ]);
  assert.equal(records[0].survey_date, "2026-11-23");
  assert.equal(records[0].rentre_subsidy, 260000);
  assert.equal(records[0].rentre_subsidy_basis, null);
});

test("가전: 2차가 빈 행은 null, 1차 '없음'은 지원금 미입력으로 플래그된다", () => {
  const records = extractApplianceSurveyRecords(parseSurveyExcel(buildWorkbook())["가전"]);
  assert.deepEqual(records.map(r => [r.partner_name, r.subsidy, r.second_subsidy, r.subsidy_missing]), [
    ["아정당", 150000, 200000, false],
    ["렌탈세계", 280000, null, false],
    ["아정당", 0, null, true],
  ]);
  assert.equal(records[0].survey_date, "2026-11-24");
  assert.equal(records[0].contract_period, 84);
});

test("조사 일자: 엑셀 시리얼·문자열·빈 값", () => {
  assert.equal(parseSurveyDate(46343), "2026-11-17");
  assert.equal(parseSurveyDate("2026.11.5"), "2026-11-05");
  assert.equal(parseSurveyDate(""), null);
});
