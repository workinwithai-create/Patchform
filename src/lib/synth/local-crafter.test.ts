import assert from "node:assert/strict";
import { test } from "node:test";
import { localCraft, refinePatch } from "./local-crafter.ts";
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

test("cathedral guitar gets real reverb and a slowly swelling texture", () => {
 const p=localCraft("Acoustic guitar with massive cathedral reverb and ghostly harmonics");
 assert.equal(p.waveform,"triangle"); assert.ok(p.reverb! >= .8); assert.ok(p.texture! > .3); assert.ok(p.textureAttack! >= 1);
});
test("engine bass is distinct from glass choir and has modulation", () => {
 const bass=localCraft("Bass that growls like an engine but breathes");
 const glass=localCraft("Glass piano dissolving into a choir");
 assert.ok(bass.drive! > 0);assert.ok(bass.motion! > 0);assert.ok(glass.fm!>0);assert.notEqual(bass.waveform,glass.waveform);
});
test("refinement preserves the original and unrelated controls", () => {
 const p=localCraft("Glass piano with massive reverb");const q=refinePatch(p,"Make it darker and less reverb");
 assert.ok(q.cutoff<p.cutoff);assert.ok(q.reverb!<p.reverb!);assert.equal(q.waveform,p.waveform);assert.equal(q.fm,p.fm);assert.equal(q.name,p.name);assert.ok(p.reverb!>=.8);
 const r=refinePatch(q,"No reverb");assert.equal(r.reverb,0);
});
test("unrecognized refinement reports a useful error",()=>assert.throws(()=>refinePatch(localCraft("bass"),"potato"),/specific change/));

test("cello crossed with distorted church organ layers an organ over a bowed-string-like base", () => {
 const p=localCraft("Cello crossed with a distorted church organ");
 assert.equal(p.waveform,"sawtooth"); assert.equal(p.textureType,"square");assert.ok(p.texture!>0);assert.ok(p.drive!>0);
});
