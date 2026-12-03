import assert from "node:assert/strict";
import { test } from "node:test";
import { parseK230Log } from "../lib/k230-log.ts";

test("retains the console score, timestamp and raw output", () => {
  const raw = "[2026-12-03 14:30:00+08:00] TX,TRASH,162,118,cup,score=0.51";
  const frames = parseK230Log(["NO_TARGET (no UART frame sent)", raw, "TRASH,168,121,bottle,0.90"].join("\r\n"));
  assert.equal(frames.length, 2);
  assert.deepEqual(frames[0], { x: "162", y: "118", category: "cup", confidence: "0.51", timestamp: "2026-12-03 14:30:00+08:00", raw });
  assert.equal(frames[1].confidence, "0.90");
  assert.equal(frames[1].timestamp, null);
});

test("keeps UART-only fields missing and skips invalid or commented frames", () => {
  const raw = "TRASH,120,210";
  assert.deepEqual(parseK230Log(`# ${raw}\n\nSTART\nTX,TRASH,1,2,cup,score=3\n${raw}`), [
    { x: "120", y: "210", category: null, confidence: null, timestamp: null, raw },
  ]);
});
