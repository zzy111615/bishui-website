export type K230Frame = {
  x: string;
  y: string;
  category: "bottle" | "cup" | null;
  confidence: string | null;
  timestamp: string | null;
  raw: string;
};

// Accept both the control UART frame and K230's human-readable console output.
const framePattern = /(?:^|[\s:\]])(?:TX,\s*)?TRASH,\s*(\d+)\s*,\s*(\d+)(?:\s*,\s*(bottle|cup))?(?:\s*,\s*(?:score\s*=\s*)?(0(?:\.\d+)?|1(?:\.0+)?))?$/i;
const timestampPattern = /^\[?(\d{4}-\d{2}-\d{2}[T ]\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:?\d{2})?)\]?(?=\s)/;

export function parseK230Log(log: string): K230Frame[] {
  const frames: K230Frame[] = [];
  for (const raw of log.split(/\r?\n/)) {
    const line = raw.trim();
    if (line.startsWith("#")) continue;

    const match = framePattern.exec(line);
    if (!match) continue;

    const category = match[3]?.toLowerCase();
    frames.push({
      x: match[1],
      y: match[2],
      category: category === "bottle" || category === "cup" ? category : null,
      confidence: match[4] ?? null,
      timestamp: timestampPattern.exec(line)?.[1] ?? null,
      raw,
    });
  }
  return frames;
}
