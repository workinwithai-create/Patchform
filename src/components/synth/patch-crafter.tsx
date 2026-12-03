import { useState, type FormEvent } from "react";
import { Wand2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { consumeHubSession } from "@/lib/license";
import { craftPatch } from "@/lib/craft-patch";
import { PRESETS } from "@/lib/synth/presets";
import type { Patch } from "@/lib/synth/types";
import { cn } from "@/lib/utils";

const EXAMPLES = [
  "Acoustic guitar with massive cathedral reverb and ghostly harmonics",
  "Glass piano dissolving into a choir",
  "Bass that growls like an engine but breathes",
  "Cello crossed with a distorted church organ",
];

type PatchCrafterProps = {
  patch: Patch;
  onPatch: (patch: Patch) => void;
  onPreview: () => void;
  onAudition: () => Promise<void>;
  live: boolean;
  locked?: boolean;
  needsKey?: boolean;
  apiKey?: string;
  useOwnKey?: boolean;
};

export function PatchCrafter({
  patch,
  onPatch,
  onPreview,
  onAudition,
  live,
  locked = false,
  needsKey = false,
  apiKey = "",
  useOwnKey = false,
}: PatchCrafterProps) {
  const [prompt, setPrompt] = useState("");
  const [refining, setRefining] = useState(false);
  const [previous, setPrevious] = useState<Patch | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [engine, setEngine] = useState<string | null>(null);

  const submit = async (text: string) => {
    const description = text.trim();
    if (description.length < 2 || loading || locked || needsKey) return;
    setLoading(true);
    setError(null);
    setEngine(null);
    try {
      const result = await craftPatch({
        data: { prompt: description, base: refining ? patch : undefined, apiKey: useOwnKey ? apiKey : undefined, accessToken: useOwnKey ? undefined : consumeHubSession()?.token },
      });
      if (!result.ok) {
        setError(result.error);
        return;
      }
      setEngine(result.engine);
      setPrevious(patch);
      onPatch(result.patch);
      if (live) onPreview();
      setPrompt("");
      setRefining(true);
    } catch {
      setError("Could not reach the designer. Try again.");
    } finally {
      setLoading(false);
    }
  };

  const onSubmit = (event: FormEvent) => {
    event.preventDefault();
    void submit(prompt);
  };

  return (
    <section className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div><h2 className="font-display text-xl font-semibold">Invent a sound</h2><p className="text-sm text-muted">Describe it, hear it, refine it.</p></div>
        <Button type="button" size="sm" variant="secondary" onClick={() => void onAudition()}>Hear current sound</Button>
      </div>
      <div className="flex flex-wrap gap-2">
        <button type="button" className={cn("chip", !refining && "is-on")} aria-pressed={!refining} onClick={() => {setRefining(false); setPrompt("");}}>New instrument</button>
        <button type="button" className={cn("chip", refining && "is-on")} aria-pressed={refining} onClick={() => {setRefining(true); setPrompt("");}}>Refine current</button>
        {previous && <button type="button" className="chip" onClick={() => {onPatch(previous);setPrevious(patch);if(live)onPreview();}}>Compare A/B</button>}
      </div>
      <form onSubmit={onSubmit} className="flex flex-col gap-2 sm:flex-row">
        <label className="sr-only" htmlFor="instrument-prompt">
          Describe an instrument
        </label>
        <input
          id="instrument-prompt"
          value={prompt}
          onChange={(event) => setPrompt(event.target.value)}
          maxLength={400}
          placeholder={refining ? "Make it darker, more reverb, less distortion…" : "Invent an instrument — glass piano, ghost guitar…"}
          className="h-11 min-w-0 flex-1 rounded-md bg-surface-2 px-3.5 text-base text-fg shadow-border placeholder:text-faint focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/70"
        />
        <Button
          type="submit"
          disabled={locked || needsKey || loading || prompt.trim().length < 2}
          className="shrink-0"
        >
          <Wand2 className="size-4" aria-hidden="true" />
          {loading ? "Designing…" : refining ? "Refine sound" : "Craft sound"}
        </Button>
      </form>
      {locked ? (
        <p className="text-sm text-muted">Designer unlocks with Patchform lifetime or the Forge Pass.</p>
      ) : needsKey ? (
        <p className="text-sm text-muted">Paste your xAI key above to craft.</p>
      ) : null}
      <div className="flex max-w-full gap-2 overflow-x-auto pb-0.5">
        {(refining ? ["Make it darker", "More reverb", "Less distortion", "Longer tail", "More shimmer"] : EXAMPLES).map((example) => (
          <button
            key={example}
            type="button"
            className="chip"
            disabled={locked || needsKey || loading}
            onClick={() => {
              setPrompt(example);
              void submit(example);
            }}
          >
            {example}
          </button>
        ))}
      </div>
      {error ? <p role="alert" className="text-sm text-danger">{error}</p> : null}
      {engine && <p role="status" className="text-sm text-muted">{engine}{engine === "Local designer" ? " · synthesized layers and real effects; not a sampled acoustic instrument." : ""}</p>}
      <div className="flex flex-col gap-2">
        <p className="text-micro font-medium uppercase tracking-widest text-faint">Factory</p>
        <div className="flex max-w-full gap-2 overflow-x-auto">
          {PRESETS.map((preset) => (
            <button
              key={preset.name}
              type="button"
              className={cn("chip", patch.name === preset.name && "is-on")}
              onClick={() => {
                onPatch(preset);
                if (live) onPreview();
              }}
            >
              {preset.name}
            </button>
          ))}
        </div>
      </div>
    </section>
  );
}
