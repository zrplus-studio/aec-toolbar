import { expect, test } from "vitest";
import { amount, fixNames, sayName } from "./tokens";

test("says roughly how many tokens a reference adds", () => {
  expect(amount(4601, false)).toBe("Up to 5,000 tokens");
  expect(amount(320, false)).toBe("Up to 400 tokens");
  expect(amount(0, false)).toBe("Only what it reads");
  expect(amount(0, true)).toBe("Only when opened");
});
test("says which Revit versions lack a name", () => {
  const p = { name: "DB.Wall.Make", line: 4, sure: true, missing: ["2025", "2026"], like: "DB.Wall.Create" };
  expect(sayName(p, ["2025", "2026"])).toBe("Line 4: DB.Wall.Make isn't in Revit 2025 or 2026. Did it mean DB.Wall.Create?");
  expect(sayName({ ...p, sure: false, missing: ["2026"], like: null }, ["2025", "2026"])).toContain("may belong to another library");
  expect(fixNames([p], ["2025", "2026"])).toContain("Line 4: DB.Wall.Make");
});
