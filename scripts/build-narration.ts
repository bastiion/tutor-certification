#!/usr/bin/env bun
/**
 * Synthesize narration beats via local Vox (POST /v1/synthesize) and transcode to Opus.
 *
 * Usage:
 *   bun scripts/build-narration.ts
 *   VOX_URL=http://localhost:3200 bun scripts/build-narration.ts
 *
 * Requires: running Vox server, ffmpeg on PATH.
 */

import { mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { $ } from "bun";

import {
  NARRATION_BEATS,
  narrationOggPath,
} from "../e2e/support/tutorialDemo.ts";

const VOX_URL = (process.env.VOX_URL ?? "http://localhost:3200").replace(/\/+$/, "");
const VOICE = process.env.VOX_VOICE ?? "de_de_female_1";
const TMP_DIR = join(process.cwd(), "e2e/.tmp-audio");
const OUT_DIR = join(process.cwd(), "e2e/fixtures/audio");

async function synthesizeWav(text: string, wavPath: string): Promise<void> {
  const res = await fetch(`${VOX_URL}/v1/synthesize`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ text, voice: VOICE }),
  });
  if (!res.ok) {
    const body = await res.text().catch(() => "");
    throw new Error(`Vox synthesize failed (HTTP ${res.status}): ${body.slice(0, 240)}`);
  }
  const wav = Buffer.from(await res.arrayBuffer());
  await writeFile(wavPath, wav);
}

async function transcodeToOpus(wavPath: string, oggPath: string): Promise<void> {
  await $`ffmpeg -y -i ${wavPath} -ac 1 -c:a libopus -b:a 24k -application voip ${oggPath}`.quiet();
}

async function main(): Promise<void> {
  const health = await fetch(`${VOX_URL}/health`).catch(() => null);
  if (health === null || !health.ok) {
    throw new Error(`Vox server not reachable at ${VOX_URL} — start with: vox serve --port 3200`);
  }

  await mkdir(TMP_DIR, { recursive: true });
  await mkdir(OUT_DIR, { recursive: true });

  console.log(`Building ${NARRATION_BEATS.length} narration clips (voice: ${VOICE})…`);

  for (let i = 0; i < NARRATION_BEATS.length; i++) {
    const beat = NARRATION_BEATS[i]!;
    const nn = String(i + 1).padStart(2, "0");
    const wavPath = join(TMP_DIR, `${nn}-${beat.id}.wav`);
    const oggPath = join(process.cwd(), narrationOggPath(beat, i));

    process.stdout.write(`  [${nn}] ${beat.id} … `);
    await synthesizeWav(beat.text, wavPath);
    await transcodeToOpus(wavPath, oggPath);
    const stat = await Bun.file(oggPath).stat();
    console.log(`${Math.round(stat.size / 1024)} KiB → ${narrationOggPath(beat, i)}`);
  }

  console.log("Done.");
}

await main();
