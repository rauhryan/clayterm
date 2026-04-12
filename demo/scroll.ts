import { each, ensure, main, until } from "effection";
import {
  close,
  createDisplayWidth,
  createTerm,
  fixed,
  grow,
  type InputEvent,
  type Op,
  open,
  rgba,
  text,
} from "../mod.ts";
import {
  alternateBuffer,
  cursor,
  mouseTracking,
  settings,
} from "../settings.ts";
import {
  skipAnsiSequence,
  TextStreamVirtualizer as Virtualizer,
  type TextViewportEntry,
} from "../virtualizer/mod.ts";
import { useInput } from "./use-input.ts";
import { useStdin } from "./use-stdin.ts";

const FG = rgba(204, 204, 204);
const DIM = rgba(100, 100, 110);
const GUTTER_FG = rgba(100, 120, 160);
const GUTTER_SEP = rgba(60, 60, 70);
const STATUS_BG = rgba(30, 30, 40);
const STATUS_FG = rgba(180, 180, 190);
const THUMB = rgba(120, 120, 140);
const TRACK = rgba(40, 40, 50);

function stripAnsi(s: string): string {
  let out = "";
  let i = 0;
  while (i < s.length) {
    const skip = skipAnsiSequence(s, i);
    if (skip > 0) {
      i += skip;
      continue;
    }
    out += s[i]!;
    i++;
  }
  return out;
}

function sliceSubRows(entry: TextViewportEntry): string[] {
  const { text: t, wrapPoints, firstSubRow, visibleSubRows } = entry;
  const breaks = [0, ...wrapPoints, t.length];
  const result: string[] = [];
  for (let i = firstSubRow; i < firstSubRow + visibleSubRows; i++) {
    result.push(t.slice(breaks[i]!, breaks[i + 1]!));
  }
  return result;
}

function gutterWidth(v: Virtualizer): number {
  const maxLine = v.baseIndex + v.lineCount;
  const digits = Math.max(1, Math.floor(Math.log10(maxLine)) + 1);
  return Math.max(4, digits + 2);
}

function gutterText(lineNum: number | null, width: number): string {
  if (lineNum === null) {
    return " ".repeat(width - 2) + " │";
  }
  const num = String(lineNum);
  const pad = width - 2 - num.length;
  return " ".repeat(Math.max(0, pad)) + num + " │";
}

function thumbGeometry(
  v: Virtualizer,
  viewportHeight: number,
): { thumbPos: number; thumbSize: number } {
  const vp = v.resolveViewport();
  const total = vp.totalEstimatedVisualRows;
  const current = vp.currentEstimatedVisualRow;
  const thumbSize = total > viewportHeight
    ? Math.max(1, Math.round(viewportHeight * viewportHeight / total))
    : viewportHeight;
  const thumbPos = total > 1
    ? Math.round(current / Math.max(total - 1, 1) * (viewportHeight - thumbSize))
    : 0;
  return { thumbPos, thumbSize };
}

function buildOps(v: Virtualizer, columns: number, rows: number): Op[] {
  const ops: Op[] = [];
  const vp = v.resolveViewport();
  const gw = gutterWidth(v);
  const viewportHeight = rows - 1;
  const { thumbPos, thumbSize } = thumbGeometry(v, viewportHeight);

  ops.push(open("root", {
    layout: { width: fixed(columns), height: fixed(rows), direction: "ttb" },
    bg: rgba(18, 18, 24),
  }));

  ops.push(open("status", {
    layout: { width: grow(), height: fixed(1), direction: "ltr" },
    bg: STATUS_BG,
  }));
  ops.push(open("status-left", {
    layout: { width: grow(), height: fixed(1) },
  }));
  ops.push(text(
    ` lines ${v.lineCount}  top ${vp.currentEstimatedVisualRow + 1}/${Math.max(vp.totalEstimatedVisualRows, 1)}  ` +
      (v.isAtBottom ? "follow" : "browse"),
    { color: STATUS_FG },
  ));
  ops.push(close());
  ops.push(open("status-right", {
    layout: { width: fixed(22), height: fixed(1) },
  }));
  ops.push(text("wheel • PgUp/PgDn • q", { color: DIM }));
  ops.push(close());
  ops.push(close());

  ops.push(open("body", {
    layout: { width: grow(), height: fixed(viewportHeight), direction: "ltr" },
  }));
  ops.push(open("gutter", {
    layout: { width: fixed(gw), height: grow(), direction: "ttb" },
    bg: rgba(16, 16, 22),
  }));

  const bodyRows: string[] = [];
  const lineNums: (number | null)[] = [];
  for (const entry of vp.entries) {
    const rowsForEntry = sliceSubRows(entry);
    for (let i = 0; i < rowsForEntry.length; i++) {
      bodyRows.push(stripAnsi(rowsForEntry[i]!));
      lineNums.push(i === 0 ? entry.lineIndex + 1 : null);
    }
  }
  while (bodyRows.length < viewportHeight) {
    bodyRows.push("");
    lineNums.push(null);
  }

  for (let i = 0; i < viewportHeight; i++) {
    ops.push(open(`g${i}`, { layout: { width: fixed(gw), height: fixed(1) } }));
    ops.push(text(gutterText(lineNums[i]!, gw), { color: GUTTER_FG }));
    ops.push(close());
  }
  ops.push(close());

  ops.push(open("main", {
    layout: { width: grow(), height: grow(), direction: "ttb" },
    bg: rgba(12, 12, 16),
  }));
  for (let i = 0; i < viewportHeight; i++) {
    ops.push(open(`row${i}`, { layout: { width: grow(), height: fixed(1) } }));
    ops.push(text(bodyRows[i]!.padEnd(Math.max(columns - gw - 1, 0), " "), { color: FG }));
    ops.push(close());
  }
  ops.push(close());

  ops.push(open("scroll", {
    layout: { width: fixed(1), height: grow(), direction: "ttb" },
    bg: TRACK,
  }));
  for (let i = 0; i < viewportHeight; i++) {
    ops.push(open(`s${i}`, { layout: { width: fixed(1), height: fixed(1) } }));
    ops.push(text(i >= thumbPos && i < thumbPos + thumbSize ? "█" : "│", {
      color: i >= thumbPos && i < thumbPos + thumbSize ? THUMB : GUTTER_SEP,
    }));
    ops.push(close());
  }
  ops.push(close());
  ops.push(close());
  ops.push(close());

  return ops;
}

function generateContent(): string[] {
  const lines: string[] = [];
  lines.push("Welcome to the Clayterm TextStreamVirtualizer scroll demo");
  lines.push("═".repeat(48));
  lines.push("");

  for (let i = 1; i <= 50; i++) {
    lines.push(`Line ${i}: The quick brown fox jumps over the lazy dog`);
  }

  lines.push("");
  lines.push("--- Long lines that will wrap ---");
  for (let i = 0; i < 10; i++) {
    lines.push(
      `[wrap-${i}] ` +
        "Lorem ipsum dolor sit amet, consectetur adipiscing elit. Sed do eiusmod tempor incididunt ut labore et dolore magna aliqua. Ut enim ad minim veniam, quis nostrud exercitation ullamco laboris.",
    );
  }

  lines.push("");
  lines.push("--- ANSI-bearing rows ---");
  for (let i = 0; i < 20; i++) {
    lines.push(`\x1b[3${i % 7 + 1}mlevel ${i}\x1b[0m  status payload ${"·".repeat((i % 8) + 4)}`);
  }

  lines.push("");
  lines.push("--- Mixed content ---");
  for (let i = 0; i < 50; i++) {
    if (i % 5 === 0) lines.push("");
    else if (i % 7 === 0) lines.push("─".repeat(60));
    else if (i % 3 === 0) {
      lines.push(`  Item ${i}: ${"abcdefghij".repeat(Math.floor(i / 3 + 1))}`);
    } else lines.push(`  Entry #${i}`);
  }

  lines.push("");
  lines.push("═".repeat(48));
  lines.push("End of generated content");

  return lines;
}

function handleEvent(
  event: InputEvent,
  v: Virtualizer,
  viewportRows: number,
): boolean {
  if (event.type === "keydown" && event.ctrl && event.key === "c") return true;
  if (event.type === "keydown" && (event.key === "q" || event.key === "Q")) return true;

  if (event.type === "keydown") {
    switch (event.code) {
      case "ArrowDown":
      case "Enter":
      case "j":
        v.scrollBy(1);
        break;
      case "ArrowUp":
      case "k":
        v.scrollBy(-1);
        break;
      case "PageDown":
      case "d":
        v.scrollBy(Math.max(viewportRows - 1, 1));
        break;
      case "PageUp":
      case "u":
        v.scrollBy(-Math.max(viewportRows - 1, 1));
        break;
      case "Home":
        v.scrollToFraction(0);
        break;
      case "End":
        v.scrollToFraction(1);
        break;
    }
  }

  if (event.type === "wheel") {
    v.scrollBy(event.direction === "up" ? -3 : 3);
  }

  return false;
}

await main(function* () {
  let { columns, rows } = Deno.stdout.isTerminal()
    ? Deno.consoleSize()
    : { columns: 80, rows: 24 };
  const stdinIsTerminal = Deno.stdin.isTerminal();
  if (stdinIsTerminal) {
    Deno.stdin.setRaw(true);
  }

  const stdin = yield* useStdin();
  const input = useInput(stdin);
  const measureWidth = yield* until(createDisplayWidth());

  let lines: string[];
  if (Deno.args.length > 0) {
    lines = [];
    for (const path of Deno.args) {
      const content = Deno.readTextFileSync(path);
      for (const line of content.split("\n")) lines.push(line);
    }
  } else {
    lines = generateContent();
  }

  let maxDigits = Math.max(1, Math.floor(Math.log10(lines.length)) + 1);
  let gw = Math.max(4, maxDigits + 2);
  let viewportRows = rows - 1;
  let textColumns = columns - gw - 1;

  let v = new Virtualizer({
    measureWidth,
    columns: textColumns,
    rows: viewportRows,
  });

  for (const line of lines) {
    v.appendLine(line);
  }

  let term = yield* until(createTerm({ width: columns, height: rows }));
  const tty = settings(alternateBuffer(), cursor(false), mouseTracking());
  Deno.stdout.writeSync(tty.apply);

  yield* ensure(() => {
    Deno.stdout.writeSync(tty.revert);
    if (stdinIsTerminal) {
      Deno.stdin.setRaw(false);
    }
  });

  Deno.stdout.writeSync(term.render(buildOps(v, columns, rows)).output);

  for (const event of yield* each(input)) {
    const quit = handleEvent(event, v, viewportRows);
    if (quit) break;

    if (event.type === "resize") {
      columns = event.width;
      rows = event.height;
      viewportRows = rows - 1;
      gw = gutterWidth(v);
      textColumns = columns - gw - 1;
      v.resize(textColumns, viewportRows);
      term = yield* until(createTerm({ width: columns, height: rows }));
    }

    Deno.stdout.writeSync(term.render(buildOps(v, columns, rows)).output);
    yield* each.next();
  }
});
