import { createServerFn } from "@tanstack/react-start";
import { localCraft, refinePatch } from "@/lib/synth/local-crafter";
import { sanitizePatch, type Patch } from "@/lib/synth/types";

const SYSTEM = `You design analog-style synthesizer patches. Return ONLY a JSON object, no markdown, matching:
{"name":"2-4 words","description":"one sentence","waveform":"sine|square|sawtooth|triangle","detune":0-50,"osc2Mix":0-1,"subMix":0-1,"noiseMix":0-1,"cutoff":80-12000,"resonance":0.2-16,"filterType":"lowpass|highpass|bandpass","filterEnv":-1-1,"attack":0.005-2,"decay":0.02-2,"sustain":0-1,"release":0.03-4}

Map the description to real subtractive-synth technique:
- pads/strings: slow attack+release, low-mid cutoff, detune+osc2
- bass/sub: saw or square, low cutoff, subMix high, short attack
- pluck/harp/guitar: very short attack, low sustain, strong filterEnv, fast decay
- bells/keys: sine, long release, some detune
- organ: square, instant attack, high sustain, high cutoff
- brass/lead: saw, medium attack, filterEnv
- acid: square/saw, high resonance, low cutoff, high filterEnv
- snare/hat/wind: noiseMix high, short decay, bandpass or highpass
Additional fields (all supported by the audio engine): texture 0-1, textureType sine|square|sawtooth|triangle, textureRatio 0.5-4, textureAttack 0.005-2 seconds, fm 0-1, motion 0-1, motionRate 0.1-12 Hz, reverb 0-1, delay 0-1, delayTime 0.05-0.9 seconds, drive 0-1. Combine layers to invent new timbres. Use actual reverb and echo controls for space. If refining an existing patch, preserve unrelated fields and return the entire updated object. Keep numbers realistic. Do not claim sampled acoustic realism.`;

type CraftResult =
  | { ok: true; patch: Patch; engine: "AI designer" | "Local designer" }
  | { ok: false; error: string };

function extractJson(text: string): unknown {
  const trimmed = text.trim();
  const fenced = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const body = fenced?.[1] ?? trimmed;
  const start = body.indexOf("{");
  const end = body.lastIndexOf("}");
  if (start < 0 || end <= start) throw new Error("No JSON object in response");
  return JSON.parse(body.slice(start, end + 1));
}

export const craftPatch = createServerFn({ method: "POST" })
  .validator((input: unknown) => {
    if (typeof input !== "object" || input === null) {
      throw new Error("Invalid input");
    }
    const prompt = (input as { prompt?: unknown }).prompt;
    if (typeof prompt !== "string") throw new Error("Describe an instrument first");
    const trimmed = prompt.trim().slice(0, 400);
    if (trimmed.length < 2) throw new Error("Describe an instrument first");
    const rawKey = (input as { apiKey?: unknown }).apiKey;
    const apiKey =
      typeof rawKey === "string" && rawKey.trim().startsWith("xai-") && rawKey.trim().length >= 20
        ? rawKey.trim().slice(0, 200)
        : undefined;
    const token = (input as { accessToken?: unknown }).accessToken;
    const accessToken = typeof token === "string" && token.length <= 8192 ? token : undefined;
    const rawBase = (input as { base?: unknown }).base;
    const base = rawBase && typeof rawBase === "object" && !Array.isArray(rawBase) ? sanitizePatch(rawBase as Partial<Patch>) : undefined;
    return { prompt: trimmed, apiKey, accessToken, base };
  })
  .handler(async ({ data }): Promise<CraftResult> => {
    // Never spend a shared provider key on an unverified request.
    // Existing lifetime customers can use their own key, as before.
    let hasPass = false;
    if (!data.apiKey) {
      if (!data.accessToken) return { ok: false, error: "Sign in to Patchform again to verify your Forge Pass." };
      try {
        const res = await fetch("https://workinwithai.com/api/entitlements/me", {
          headers: { Authorization: "Bearer " + data.accessToken, Origin: "https://patchform.vercel.app" },
          cache: "no-store", signal: AbortSignal.timeout(8000),
        });
        const member = res.ok ? await res.json() as { signedIn?: boolean; hasBundle?: boolean } : null;
        hasPass = Boolean(member?.signedIn && member.hasBundle);
      } catch {
        return { ok: false, error: "Could not verify your Forge Pass. Try again." };
      }
      if (!hasPass) return { ok: false, error: "Your Forge Pass could not be verified. Sign in again or check your membership." };
    }
    const apiKey = data.apiKey || (hasPass ? process.env.XAI_API_KEY : undefined);
    if (!apiKey) {
      try { return { ok: true, patch: data.base ? refinePatch(data.base, data.prompt) : localCraft(data.prompt), engine: "Local designer" }; }
      catch (error) { return { ok: false, error: error instanceof Error ? error.message : "Could not refine patch." }; }
    }

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 18000);
    try {
      const res = await fetch("https://api.x.ai/v1/chat/completions", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${apiKey}`,
        },
        signal: controller.signal,
        body: JSON.stringify({
          model: "grok-4.5",
          temperature: 0.7,
          max_tokens: 650,
          response_format: { type: "json_object" },
          messages: [
            { role: "system", content: SYSTEM },
            { role: "user", content: data.base ? JSON.stringify({ currentPatch: data.base, refinement: data.prompt }) : data.prompt },
          ],
        }),
      });
      if (!res.ok) {
        return { ok: false, error: `Designer failed (${res.status}). Try again.` };
      }
      const body = (await res.json()) as {
        choices?: { message?: { content?: string } }[];
      };
      const text = body.choices?.[0]?.message?.content ?? "";
      const parsed = extractJson(text) as Partial<Patch>;
      const patch = sanitizePatch({ ...data.base, ...parsed });
      return { ok: true, patch, engine: "AI designer" };
    } catch (err) {
      if (err instanceof Error && err.name === "AbortError") {
        return { ok: false, error: "Designer timed out. Try a shorter description." };
      }
      return { ok: false, error: "Could not read the patch. Try again." };
    } finally {
      clearTimeout(timer);
    }
  });
