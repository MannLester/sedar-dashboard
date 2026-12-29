import { test, expect } from "@playwright/test";
import { nextToAnswer } from "../src/lib/checklist";

test("signing waits for every answer and for every problem to be described", () => {
  const done = { condition: "done" }, blank = { condition: "issue", findings: "  " }, open = { condition: "pending" };
  expect(nextToAnswer([done, blank, open])).toBe(blank);
  expect(nextToAnswer([done, open, blank])).toBe(open);
  expect(nextToAnswer([done, { condition: "issue", findings: "Leaking" }])).toBeUndefined();
});
