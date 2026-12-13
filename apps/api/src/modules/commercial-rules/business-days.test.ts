import { describe, expect, it } from "vitest";
import { addDays, businessDaysDue } from "./business-days.js";

// Test fixtures only: not Melp's calendar or terms.
const utc = { timeZone: "UTC", weekendDays: [0, 6], holidays: [] };

describe("businessDaysDue", () => {
  it("counts the business days after the submission day and ends at the end of the last one", () => {
    // Monday 2030-01-07 10:00 UTC + 2 business days: Tuesday, Wednesday; due when Thursday starts.
    expect(businessDaysDue(new Date("2030-01-07T10:00:00Z"), 2, utc).toISOString()).toBe("2030-01-10T00:00:00.000Z");
  });

  it("skips weekends and holidays", () => {
    // Friday 2030-01-11 + 2: skips Sat, Sun and the Monday holiday; Tuesday, Wednesday.
    const calendar = { ...utc, holidays: ["2030-01-14"] };
    expect(businessDaysDue(new Date("2030-01-11T16:00:00Z"), 2, calendar).toISOString()).toBe(
      "2030-01-17T00:00:00.000Z",
    );
  });

  it("reads the submission day and the due midnight in the calendar's time zone", () => {
    // 2030-01-07T20:00Z is already Tuesday the 8th in Kolkata (+05:30).
    const kolkata = { timeZone: "Asia/Kolkata", weekendDays: [0], holidays: [] };
    expect(businessDaysDue(new Date("2030-01-07T20:00:00Z"), 1, kolkata).toISOString()).toBe(
      "2030-01-09T18:30:00.000Z",
    );
  });

  it("stays at local midnight across a daylight-saving change", () => {
    // New York moves to UTC-4 on Sunday 2030-03-10. Friday the 8th + 1 business day: Monday the 11th.
    const newYork = { timeZone: "America/New_York", weekendDays: [0, 6], holidays: [] };
    expect(businessDaysDue(new Date("2030-03-08T15:00:00Z"), 1, newYork).toISOString()).toBe(
      "2030-03-12T04:00:00.000Z",
    );
  });

  it("refuses a calendar without working days and a non-positive count", () => {
    expect(() => businessDaysDue(new Date(), 1, { ...utc, weekendDays: [0, 1, 2, 3, 4, 5, 6] })).toThrow(RangeError);
    expect(() => businessDaysDue(new Date(), 0, utc)).toThrow(RangeError);
  });
});

describe("addDays", () => {
  it("adds whole days", () => {
    expect(addDays(new Date("2030-01-31T12:00:00Z"), 30).toISOString()).toBe("2030-03-02T12:00:00.000Z");
  });
});
