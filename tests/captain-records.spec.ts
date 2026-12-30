import { test, expect } from "@playwright/test";
import { recordReason } from "../src/lib/captain-today";
import { documentGroup } from "../src/lib/documents";
import { expiryDays, type RecordItem } from "../src/lib/mock";

test("documents and Today use the same words and the same cut-offs", () => {
  const day = "2026-12-30", at = (until: string) => ({ id: "x", boat: 1, section: "documents", name: "x", detail: "", history: [], days: expiryDays(until) }) as RecordItem;
  expect([documentGroup(at("2026-12-29"), day), recordReason(at("2026-12-29"), day)[0]]).toEqual(["Expired", "Expired 1 day ago"]);
  expect([documentGroup(at("2026-12-30"), day), recordReason(at("2026-12-30"), day)[0]]).toEqual(["Expiring soon", "Expires today"]);
  expect(recordReason(at("2027-01-03"), day)[1]).toBe("Mapapaso sa loob ng 4 araw");
});
