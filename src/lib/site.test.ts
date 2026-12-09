import { describe, expect, it } from "vitest";
import { OPEN_LIBRARY_APP_ID, SITE } from "@/lib/site";

describe("site constants", () => {
  it("includes the required footer credit", () => {
    expect(SITE.footerCredit).toBe("Made for MIS325");
  });

  it("identifies the app to Open Library without an email address", () => {
    expect(OPEN_LIBRARY_APP_ID).toBe("NextChapter MIS325 Student Project");
    expect(OPEN_LIBRARY_APP_ID).not.toMatch(/@/);
  });
});
