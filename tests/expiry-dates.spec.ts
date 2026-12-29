import { test, expect } from "@playwright/test";
import { documentExpiry, documentGroup } from "../src/lib/documents";
import { daysLeft, expiryDays, label, manilaDay, seed, status } from "../src/lib/mock";

const expiring = (until: string) => ({ ...seed()[0], days: expiryDays(until) });

test("the countdown follows the calendar while the expiry date stays put", () => {
  const license = expiring("2026-12-19");
  expect(documentExpiry(license)?.toISOString().slice(0, 10)).toBe("2026-12-19");
  expect(daysLeft(license, "2026-12-07")).toBe(12);
  expect(label(license, "2026-12-07")).toBe("12 days left");
  expect(label(license, "2026-12-29")).toBe("Expired 10 days ago");
  expect(status(license, "2026-12-29")).toBe("red");
  expect(documentGroup(license, "2026-12-29")).toBe("Expired");
});

test("a record is valid through its last day and expires the day after", () => {
  const record = expiring("2027-01-10");
  expect([status(record, "2027-01-10"), label(record, "2027-01-10")]).toEqual(["amber", "Expires today"]);
  expect([status(record, "2027-01-11"), label(record, "2027-01-11")]).toEqual(["red", "Expired 1 day ago"]);
  expect(label(record, "2027-01-09")).toBe("1 day left");
  expect([status(record, "2026-12-11"), status(record, "2026-12-10")]).toEqual(["amber", "green"]);
});

test("days change at midnight in Manila", () => {
  expect(manilaDay(new Date("2026-12-29T15:59:00Z"))).toBe("2026-12-29");
  expect(manilaDay(new Date("2026-12-29T16:01:00Z"))).toBe("2026-12-30");
});
