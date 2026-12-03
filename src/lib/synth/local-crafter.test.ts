import assert from "node:assert/strict";
import { test } from "node:test";
import { localCraft } from "./local-crafter.ts";
test("guitar description creates a playable plucked synth patch", () => {
  const p = localCraft("Acoustic guitar with massive reverb");
  assert.equal(p.waveform, "triangle");
  assert.ok(p.attack <= .01);
  assert.ok(p.sustain < .2);
  assert.match(p.name, /Acoustic Guitar/);
  assert.ok(Number.isFinite(p.release));
});
test("different instruments yield distinct sound designs", () => {
  const pad = localCraft("warm analog pad");
  const bass = localCraft("acid bass");
  assert.ok(pad.attack > bass.attack);
  assert.ok(bass.resonance > pad.resonance);
  assert.notEqual(pad.waveform, bass.waveform);
});
