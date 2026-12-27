// 실행: node --test lib/business.test.ts
import test from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { BUSINESS, businessRows, ftcUrl } from "./business.ts";

const EMAIL = "test@example.com";
const empty = { ...BUSINESS, address: "", phone: " ", mailOrderNumber: "" };
const filled = { ...BUSINESS, address: "주소값", phone: "전화값", mailOrderNumber: "신고값" };

test("빈 값은 이름표까지 나오지 않고, 채우면 나온다", () => {
  for (const lang of ["ko", "en"] as const) {
    const before = businessRows(lang, EMAIL, empty);
    const after = businessRows(lang, EMAIL, filled);
    assert.ok(before.every((row) => row.label && row.value.trim()));
    assert.equal(after.length, before.length + 3);
    for (const value of ["주소값", "전화값", "신고값"]) assert.ok(after.some((row) => row.value === value));
  }
  const labels = businessRows("ko", EMAIL, empty).map((row) => row.label);
  for (const label of ["주소", "전화", "통신판매업 신고번호"]) assert.ok(!labels.includes(label));
});

test("주소와 전화번호는 환경변수에서 읽는다", () => {
  // 값은 파일을 읽는 순간 정해지므로 환경을 바꿔 새로 띄워 본다
  const read = (env: Record<string, string>) => {
    const rest = { ...process.env };
    delete rest.BUSINESS_ADDRESS;
    delete rest.BUSINESS_PHONE;
    const code = `import { businessRows } from ${JSON.stringify(new URL("./business.ts", import.meta.url).href)};
      console.log(JSON.stringify(businessRows("ko", "a@b.c").map((row) => [row.label, row.value])));`;
    const out = execFileSync(process.execPath, ["--input-type=module", "-e", code], { env: { ...rest, ...env }, encoding: "utf8" });
    return Object.fromEntries(JSON.parse(out)) as Record<string, string>;
  };
  const without = read({});
  assert.ok(!("주소" in without) && !("전화" in without));
  const withValues = read({ BUSINESS_ADDRESS: "주소값", BUSINESS_PHONE: "전화값" });
  assert.equal(withValues["주소"], "주소값");
  assert.equal(withValues["전화"], "전화값");
});

test("공정위 링크는 신고번호가 있을 때만 나온다", () => {
  assert.equal(ftcUrl(empty), null);
  assert.equal(ftcUrl(filled), "https://www.ftc.go.kr/bizCommPop.do?wrkr_no=7240104152");
});
