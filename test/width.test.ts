import { beforeEach, describe, expect, it } from "./suite.ts";
import { createDisplayWidth } from "../width.ts";
import { measureCellWidth } from "../measure.ts";

describe("createDisplayWidth", () => {
  let displayWidth: (text: string) => number;

  beforeEach(async () => {
    displayWidth = await createDisplayWidth();
  });

  it("matches measureCellWidth for representative content", () => {
    const samples = [
      "hello",
      "文字",
      "e\u0301",
      "👨‍👩‍👧‍👦",
      "abc文字",
      "",
      "\u200B\u200D",
    ];

    for (const sample of samples) {
      expect(displayWidth(sample)).toBe(measureCellWidth(sample));
    }
  });

  it("is additive across concatenation", () => {
    const pairs: [string, string][] = [
      ["hello", "world"],
      ["文", "字"],
      ["abc", "文字"],
      ["e\u0301", "hello"],
    ];

    for (const [a, b] of pairs) {
      expect(displayWidth(a + b)).toBe(displayWidth(a) + displayWidth(b));
    }
  });
});
