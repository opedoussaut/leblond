"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { saveRoadWeeklyReview } from "@/lib/actions/mobility-road";
import type { WeeklyReview } from "@/lib/data/mobility-road";
import type { Locale } from "@/lib/i18n";
import { fieldClass } from "@/components/ui/field";
import { buttonClass } from "@/components/ui/button";

type Metric = "stepLeftCm" | "stepRightCm" | "balanceLeftS" | "balanceRightS" |
  "hipLeftReps" | "hipRightReps" | "chairReps" | "backPain" | "legPain";
const FIELDS: readonly {id:Metric; fr:string; en:string; max:number}[] = [
  {id:"stepLeftCm",fr:"Pose de pied gauche (cm)",en:"Left foot placement (cm)",max:150},
  {id:"stepRightCm",fr:"Pose de pied droit (cm)",en:"Right foot placement (cm)",max:150},
  {id:"balanceLeftS",fr:"Équilibre gauche avec appui (s)",en:"Left supported balance (s)",max:300},
  {id:"balanceRightS",fr:"Équilibre droit avec appui (s)",en:"Right supported balance (s)",max:300},
  {id:"hipLeftReps",fr:"Contrôle hanche gauche (rép.)",en:"Left hip control (reps)",max:100},
  {id:"hipRightReps",fr:"Contrôle hanche droite (rép.)",en:"Right hip control (reps)",max:100},
  {id:"chairReps",fr:"Levers de chaise contrôlés (rép.)",en:"Controlled chair rises (reps)",max:100},
  {id:"backPain",fr:"Douleur du dos (0–10)",en:"Back pain (0–10)",max:10},
  {id:"legPain",fr:"Douleur de jambe (0–10)",en:"Leg pain (0–10)",max:10},
];
const DB_KEYS: Record<Metric, keyof WeeklyReview> = {
  stepLeftCm:"step_left_cm",stepRightCm:"step_right_cm",balanceLeftS:"balance_left_s",
  balanceRightS:"balance_right_s",hipLeftReps:"hip_left_reps",hipRightReps:"hip_right_reps",
  chairReps:"chair_reps",backPain:"back_pain",legPain:"leg_pain",
};
const blank = () => Object.fromEntries(FIELDS.map((f) => [f.id,""])) as Record<Metric,string>;
export function MobilityRoadReview({locale,week,previous}:{locale:Locale;week:number;previous:WeeklyReview|null}) {
  const fr = locale !== "en";
  const router = useRouter();
  const [values,setValues] = useState<Record<Metric,string>>(() => {
    const next=blank();
    if(previous) for(const f of FIELDS) {const v=previous[DB_KEYS[f.id]];next[f.id]=typeof v==="number"?String(v):"";}
    return next;
  });
  const [recovery,setRecovery]=useState<""|"BETTER"|"SAME"|"WORSE">(previous?.recovery??"");
  const [notes,setNotes]=useState(previous?.notes??"");
  const [error,setError]=useState("");
  const [saved,setSaved]=useState(false);
  const [pending,start]=useTransition();
  function save() {
    setError(""); setSaved(false);
    const numbers = Object.fromEntries(FIELDS.map(({id})=>[id,values[id].trim()===""?null:Number(values[id])]));
    start(async()=>{
      const result = await saveRoadWeeklyReview({week,...numbers,recovery:recovery||null,notes});
      if(!result.ok) {setError(fr?"Enregistrement impossible. Vérifie les valeurs et réessaie.":"Unable to save. Check the values and retry.");return;}
      setSaved(true);router.refresh();
    });
  }
  return <section className="space-y-4 rounded-2xl border border-line bg-surface p-5">
    <h3 className="text-lg font-bold">{fr?"Bilan semaine":"Week review"} {week}</h3>
    <p className="text-xs text-ink-2">{fr
      ?"Laisse vide ce qui n'a pas été mesuré. Utilise le même support et les mêmes conditions; ne force aucune butée."
      :"Leave unmeasured values blank. Use the same setup each week; never force a mechanical block."}</p>
    <div className="grid gap-3 sm:grid-cols-2">{FIELDS.map(f=><label key={f.id} className="block text-sm font-semibold">
      {fr?f.fr:f.en}<input type="number" inputMode="decimal" min={0} max={f.max}
        step={["hipLeftReps","hipRightReps","chairReps","backPain","legPain"].includes(f.id)?1:0.1}
        className={fieldClass} value={values[f.id]}
        onChange={e=>setValues(prev=>({...prev,[f.id]:e.target.value}))}/>
    </label>)}</div>
    <label className="block text-sm font-semibold">{fr?"Récupération le lendemain":"Next-day recovery"}
      <select className={fieldClass} value={recovery} onChange={e=>setRecovery(e.target.value as typeof recovery)}>
        <option value="">{fr?"Non évalué":"Not assessed"}</option>
        <option value="BETTER">{fr?"Mieux":"Better"}</option>
        <option value="SAME">{fr?"Identique":"Same"}</option>
        <option value="WORSE">{fr?"Moins bien":"Worse"}</option>
      </select>
    </label>
    <label className="block text-sm font-semibold">{fr?"Notes, compensations, support utilisé":"Notes, compensations, support used"}
      <textarea className={fieldClass} rows={3} maxLength={1000} value={notes} onChange={e=>setNotes(e.target.value)}/>
    </label>
    {error?<p role="alert" className="text-sm text-danger">{error}</p>:null}
    {saved?<p role="status" className="text-sm font-semibold text-emerald-700">{fr?"Bilan enregistré.":"Review saved."}</p>:null}
    <button type="button" className={buttonClass("primary","md")} onClick={save} disabled={pending}>
      {pending?(fr?"Enregistrement…":"Saving…"):(fr?"Enregistrer ce bilan":"Save weekly review")}
    </button>
  </section>;
}
