import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { sanitizePatch, type Patch } from "@/lib/synth/types";

type Entry = { id: string; patch: Patch };
const KEY = "patchform-instruments-v1";
export function InstrumentLibrary({ patch, onPatch }: { patch: Patch; onPatch: (p: Patch) => void }) {
  const [entries, setEntries] = useState<Entry[]>([]);
  const [name, setName] = useState("");
  const [notice, setNotice] = useState("");
  useEffect(() => {
    try {
      const list = JSON.parse(localStorage.getItem(KEY) || "[]");
      if (Array.isArray(list)) setEntries(list.filter(x => x && typeof x.id === "string" && x.patch && typeof x.patch === "object").slice(0, 100).map(x => ({id:x.id,patch:sanitizePatch(x.patch)})));
    } catch { setNotice("Saved instruments could not be read."); }
  }, []);
  function persist(next: Entry[]) {
    try { localStorage.setItem(KEY, JSON.stringify(next)); setEntries(next); return true; }
    catch { setNotice("Could not save to this browser."); return false; }
  }
  function save() {
    if (entries.length >= 100) { setNotice("Library is full. Export or remove an instrument first."); return; }
    const saved = sanitizePatch({...patch, name: name.trim() || patch.name});
    if (persist([{ id: crypto.randomUUID(), patch:saved }, ...entries])) { setName(""); setNotice("Saved " + saved.name + " on this device."); }
  }
  function exportPatch() {
    const blob = new Blob([JSON.stringify({format:"patchform",version:2,patch:sanitizePatch(patch)},null,2)],{type:"application/json"});
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a"); a.href=url; a.download=(patch.name.replace(/[^a-z0-9_-]+/gi,"-") || "instrument")+".patch.json"; a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
  return <section className="flex flex-col gap-3 rounded-xl bg-surface p-3 shadow-border md:p-4">
    <h2 className="font-display text-lg">My instruments</h2>
    <div className="flex flex-wrap gap-2">
      <input aria-label="Instrument name" placeholder={patch.name} maxLength={40} value={name} onChange={e=>setName(e.target.value)} className="h-10 min-w-0 flex-1 rounded-md bg-surface-2 px-3 text-fg"/>
      <Button type="button" onClick={save}>Save sound</Button>
      <Button type="button" variant="secondary" onClick={exportPatch}>Export</Button>
      <label className="chip cursor-pointer">Import<input type="file" accept=".json,application/json" className="sr-only" onChange={async e=>{
        const file=e.target.files?.[0]; e.target.value=""; if(!file)return;
        try { if(file.size>100000)throw new Error(); const raw=JSON.parse(await file.text()); if(raw.format!=="patchform" || raw.version!==2 || !raw.patch || typeof raw.patch.name!=="string")throw new Error();onPatch(sanitizePatch(raw.patch));setNotice("Instrument imported."); } catch {setNotice("Invalid Patchform instrument file.");}
      }}/></label>
    </div>
    {notice && <p role="status" className="text-xs text-muted">{notice}</p>}
    {entries.length ? <div className="grid gap-2">{entries.map(entry=><div key={entry.id} className="flex items-center justify-between gap-2"><button type="button" className="chip text-left" onClick={()=>{onPatch(entry.patch);setNotice("Loaded "+entry.patch.name);}}>{entry.patch.name}</button><button type="button" className="text-xs text-muted" aria-label={"Remove "+entry.patch.name} onClick={()=>persist(entries.filter(x=>x.id!==entry.id))}>Remove</button></div>)}</div> : <p className="text-xs text-muted">Save a sound you invent. Library storage is local to this browser; export to keep a copy.</p>}
  </section>;
}
