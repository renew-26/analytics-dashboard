import { parseContractPeriod } from "./competitorSync";
import { computeInternetSubsidy, computeApplianceSubsidy } from "./surveySubsidyImputation";

// 조사 업로드 시트(인터넷·유심·가전) 행을 업로드 레코드로 바꾸는 순수 함수 — survey-upload 라우트가 쓴다.

export interface TpsSurveyEntry extends Record<string, unknown> {
  telecom: string;
  model_name: string;
  partner_name: string;
  subsidy: number;
  second_subsidy: number | null;
  survey_date: string | null;
  rentre_subsidy: number | null;
  rentre_subsidy_basis: string | null;
  subsidy_missing: boolean;
  subsidy_estimated: boolean;
  survey_year: number;
  survey_month: number;
}

// 적재 시트의 '2차 지원금' — 2차 상담을 안 한 행은 비어 있으므로 null로 둔다.
export function parseSecondSubsidy(value: unknown): number | null {
  if (value === null || value === undefined || String(value).trim() === "") return null;
  const num = typeof value === "number" ? value : Number(String(value).replace(/,/g, "").trim());
  return Number.isFinite(num) ? num : null;
}

// '조사 일자'는 yyyy-mm-dd 문자열, 엑셀 날짜 시리얼, Date 중 하나로 온다. 비어 있으면 조사월만 있는 행이다.
export function parseSurveyDate(value: unknown): string | null {
  if (value === null || value === undefined || String(value).trim() === "") return null;
  if (value instanceof Date) return value.toISOString().slice(0, 10);
  if (typeof value === "number") {
    const ms = Math.round((value - 25569) * 86400 * 1000);
    return new Date(ms).toISOString().slice(0, 10);
  }
  const m = String(value).trim().match(/^(\d{4})[-./](\d{1,2})[-./](\d{1,2})/);
  return m ? `${m[1]}-${m[2].padStart(2, "0")}-${m[3].padStart(2, "0")}` : null;
}

// 조사일 기준 렌트리 지원금과 그 출처. 업로드 파일을 만들 때 DW 스냅숏(없으면 조사 시트 값)으로 채워 둔다.
function parseRentreAtSurvey(row: Record<string, unknown>) {
  return {
    survey_date: parseSurveyDate(row["조사 일자"]),
    rentre_subsidy: parseSecondSubsidy(row["렌트리 지원금"]),
    rentre_subsidy_basis: row["렌트리 지원금 기준"] ? String(row["렌트리 지원금 기준"]).trim() : null,
  };
}

export function surveyFields(entry: { second_subsidy: number | null; survey_date: string | null; rentre_subsidy: number | null; rentre_subsidy_basis: string | null }) {
  return {
    second_subsidy: entry.second_subsidy,
    survey_date: entry.survey_date,
    rentre_subsidy: entry.rentre_subsidy,
    rentre_subsidy_basis: entry.rentre_subsidy_basis,
  };
}

// 인터넷/유심 시트는 헤더명만 다를 뿐 구조가 같다(둘 다 통신사+상품명으로 tps 상품과 매칭한다).
// computeInternetSubsidy가 기대하는 옛 헤더명으로 리네임한 뷰를 만들어 그대로 재사용한다.
function toInternetSubsidyRow(row: Record<string, unknown>): Record<string, unknown> {
  return {
    "총 지원금": row["경쟁사 총지원금"] ?? row["총 지원금\n (최종)"],
    "현금 혜택": row["현금 혜택"],
    "상품권 혜택": row["상품권 혜택"],
    "추가현금": row["추가 현금"],
    "리뷰보너스": row["리뷰+추천\n 보너스"],
  };
}

export function extractTpsSurveyRecords(rows: Record<string, unknown>[]): TpsSurveyEntry[] {
  const records: TpsSurveyEntry[] = [];
  for (const row of rows) {
    const telecom = String(row["통신사"] ?? "").trim();
    const modelName = String(row["상품명"] ?? "").trim();
    const partner = String(row["경쟁사"] ?? "").trim();
    const surveyYear = Number(row["survey_year"]);
    const surveyMonth = Number(row["survey_month"]);
    if (!telecom || !modelName || !partner || !surveyYear || !surveyMonth) continue;

    const { subsidy, estimated, missing } = computeInternetSubsidy(toInternetSubsidyRow(row));
    records.push({ telecom, model_name: modelName, partner_name: partner, subsidy, second_subsidy: parseSecondSubsidy(row["2차 지원금"]), ...parseRentreAtSurvey(row), subsidy_missing: missing, subsidy_estimated: estimated, survey_year: surveyYear, survey_month: surveyMonth });
  }
  return records;
}

export interface ApplianceSurveyEntry {
  brand: string;
  model_number: string;
  partner_name: string;
  subsidy: number;
  second_subsidy: number | null;
  survey_date: string | null;
  rentre_subsidy: number | null;
  rentre_subsidy_basis: string | null;
  contract_period: number | null;
  subsidy_missing: boolean;
  subsidy_estimated: boolean;
  survey_year: number;
  survey_month: number;
}

export function extractApplianceSurveyRecords(rows: Record<string, unknown>[]): ApplianceSurveyEntry[] {
  const records: ApplianceSurveyEntry[] = [];
  for (const row of rows) {
    const brand = String(row["브랜드"] ?? "").trim();
    const modelNo = String(row["모델명"] ?? "").trim();
    const partner = String(row["경쟁사"] ?? "").trim();
    const surveyYear = Number(row["survey_year"]);
    const surveyMonth = Number(row["survey_month"]);
    if ((!brand && !modelNo) || !partner || !surveyYear || !surveyMonth) continue;

    const contractPeriod = parseContractPeriod(row["계약기간"]);
    // 가전 최종 시트엔 구성요소 컬럼이나 '추가 혜택' 텍스트 필드가 없어서 결측 시
    // 자동 보정이 불가능하고 바로 '미입력'으로 플래그된다 — 정상 동작.
    const { subsidy, estimated, missing } = computeApplianceSubsidy({ "지원금": row["경쟁사 총지원금"] });
    records.push({ brand, model_number: modelNo, partner_name: partner, subsidy, second_subsidy: parseSecondSubsidy(row["2차 지원금"]), ...parseRentreAtSurvey(row), contract_period: contractPeriod, subsidy_missing: missing, subsidy_estimated: estimated, survey_year: surveyYear, survey_month: surveyMonth });
  }
  return records;
}

