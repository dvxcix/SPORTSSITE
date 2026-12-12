"use client";

import { useEffect, useState } from "react";

/** One sentinel per Unicode emoji version, newest first. */
const SENTINELS: [number, string][] = [
  [16, "🫩"],
  [15.1, "🐦‍🔥"],
  [15, "🫨"],
  [14, "🫠"],
  [13.1, "😶‍🌫️"],
  [13, "🥲"],
  [12.1, "🧑‍🦰"],
  [12, "🥱"],
  [11, "🥰"],
];

let detected: number | null = null;

/**
 * A color glyph paints colored pixels; a missing glyph paints a
 * monochrome box, and an unsupported sequence paints two glyphs.
 */
function renders(char: string, context: CanvasRenderingContext2D) {
  context.clearRect(0, 0, 40, 40);
  context.fillText(char, 0, 30);
  if (context.measureText(char).width > 40) return false;
  const { data } = context.getImageData(0, 0, 40, 40);
  for (let i = 0; i < data.length; i += 4) {
    const [r, g, b, a] = [data[i], data[i + 1], data[i + 2], data[i + 3]];
    if (a > 0 && (Math.abs(r - g) > 10 || Math.abs(g - b) > 10)) return true;
  }
  return false;
}

function detect() {
  const canvas = document.createElement("canvas");
  canvas.width = 40;
  canvas.height = 40;
  const context = canvas.getContext("2d", { willReadFrequently: true });
  if (!context) return 15;
  context.font = "28px sans-serif";
  context.fillStyle = "#000";
  for (const [version, char] of SENTINELS)
    if (renders(char, context)) return version;
  return 11;
}

/**
 * The newest emoji version this device can draw, so the picker can hide
 * glyphs that would render as empty boxes. Measured once per page.
 */
export function useEmojiSupport() {
  const [version, setVersion] = useState<number | null>(detected);

  useEffect(() => {
    if (detected === null) detected = detect();
    setVersion(detected);
  }, []);

  return version;
}
