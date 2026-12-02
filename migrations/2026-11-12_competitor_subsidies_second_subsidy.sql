-- 시세조사 2차 제시액(메인 업체가 비교업체 금액을 듣고 다시 제시한 금액)을 1차와 나눠 담는다.
-- subsidy 는 그대로 1차 — 마진 계산은 1차 기준을 유지한다.
-- 조사 일자와 그날 기준 렌트리 지원금(출처 포함)도 함께 저장한다 — 지원금 차이는 이 값과 비교한다.
-- 코드 배포 전에 먼저 실행해야 한다(업로드 insert 가 이 컬럼들을 쓴다).
ALTER TABLE competitor_subsidies ADD COLUMN IF NOT EXISTS second_subsidy NUMERIC;
ALTER TABLE competitor_subsidies ADD COLUMN IF NOT EXISTS survey_date DATE;
ALTER TABLE competitor_subsidies ADD COLUMN IF NOT EXISTS rentre_subsidy NUMERIC;
ALTER TABLE competitor_subsidies ADD COLUMN IF NOT EXISTS rentre_subsidy_basis TEXT;
