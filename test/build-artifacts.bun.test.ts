import { describe, expect, test } from "bun:test";
import {
  close,
  createTerm,
  fixed,
  grow,
  layoutText,
  measureCellWidth,
  measureWrappedHeight,
  open,
  prepareText,
  text,
  TextStreamVirtualizer,
  wrapText,
} from "../build/npm/esm/mod.js";

describe("built clayterm artifacts", () => {
  test("rebuilt npm bundle exports measurement helpers and text core", () => {
    expect(measureCellWidth("abc")).toBe(3);
    expect(measureCellWidth("e\u0301")).toBe(1);

    const wrapped = wrapText("hello world", 5);
    expect(wrapped.length).toBe(measureWrappedHeight("hello world", 5));
    expect(wrapped[0]?.text.length).toBeGreaterThan(0);

    const prepared = prepareText("abcdef");
    expect(layoutText(prepared, { columns: 3 }).rowCount).toBe(2);

    const v = new TextStreamVirtualizer({ measureWidth: measureCellWidth, columns: 3, rows: 2 });
    v.appendLine("abcdef");
    expect(v.resolveViewport().entries.length).toBeGreaterThan(0);
  });

  test("rebuilt npm bundle exposes term geometry queries backed by wasm", async () => {
    const term = await createTerm({ width: 20, height: 8 });

    term.render([
      open("root", { layout: { width: grow(), height: grow(), direction: "ttb" } }),
      open("viewport", { layout: { width: fixed(10), height: fixed(3) } }),
      text("Body"),
      close(),
      close(),
    ]);

    expect(term.getElementBounds("viewport")).toEqual({
      x: 0,
      y: 0,
      width: 10,
      height: 3,
    });
  });
});
