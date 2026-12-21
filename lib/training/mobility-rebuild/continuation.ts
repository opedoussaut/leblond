import type { Locale } from "@/lib/i18n";

/**
 * Second 12-week training-content horizon, following the original REBUILD_12W.
 * This is display-only until a clinician-approved enrolment/scheduling workflow is built.
 * The existing session safety gate and historical records are not bypassed.
 */
export type ContinuationLetter = "A" | "B";
type Text = {fr:string;en:string};
export type ContinuationBlock = {
  key:string; title:Text; instruction:Text; alternative:Text; minutes:number;
};
export type ContinuationSession = {
  week:number; letter:ContinuationLetter; minutes:number; blocks:readonly ContinuationBlock[];
  consolidation:boolean; requiresClinicalReview:boolean;
};

const L=(fr:string,en:string):Text=>({fr,en});
const block=(key:string,minutes:number,title:Text,instruction:Text,alternative:Text):ContinuationBlock=>
  ({key,minutes,title,instruction,alternative});

const WARM=block("warmup",12,L("Marche et mise en route","Walking and warm-up"),
  L("Marche confortable ou vélo droit, sans contrainte de posture. Respiration naturelle.","Comfortable walking or upright cycling, without forcing posture. Natural breathing."),
  L("Marche très douce avec pauses.","Very easy walking with breaks."));
const HIP=block("hip",12,L("Contrôle des hanches assis","Seated hip control"),
  L("Mini-marches, extensions de genou et petits déplacements de pied sans butée.","Mini-marches, knee extensions and small foot movements without meeting a hard stop."),
  L("Réduire encore l'amplitude; utiliser une chaise haute et stable.","Reduce range further; use a high, stable chair."));
const HIP_B=block("hip",15,L("Précision des pieds assis","Seated foot accuracy"),
  L("Déplacer chaque pied vers des repères bas sur le sol, puis revenir, avec appui des mains.","Move each foot toward low floor targets and back, using hand support."),
  L("Toucher un seul repère tout proche sans lever le pied.","Touch one nearby target without lifting the foot."));
const STRENGTH=block("strength",20,L("Force avec appui","Supported leg strength"),
  L("Levers de chaise haute 3 × 5–8, élévations de mollets 2 × 8–12, abductions courtes 2 × 6–10 de chaque côté; repos inclus.","High-chair rises 3 × 5–8, calf raises 2 × 8–12, short hip abductions 2 × 6–10 each side; rests included."),
  L("Réduire les répétitions ou conserver les transferts de poids avec appui.","Reduce repetitions or use supported weight transfers instead."));
const FOOT=block("feet",15,L("Pose de pied et transfert","Foot placement and transfer"),
  L("Toucher une marche basse et stable avec un pied, puis changer de côté; transfert latéral avec main en appui.","Tap a low stable step with one foot then alternate; sideways weight transfer while holding a support."),
  L("Toucher une marque au sol; éviter la marche si la hanche bloque.","Touch a mark on the floor; skip the step if the hip blocks."));
const FOOT_B=block("feet",20,L("Contrôle spécifique escalade","Climbing-specific control"),
  L("Pratiquer la pose précise d'un pied sur des repères bas, l'appui et le retour, sans torsion du dos ni chute.","Practise accurate low foot placements, supported weight transfer and return, without spinal twisting or fall exposure."),
  L("Rester aux transferts latéraux au sol avec appui stable.","Stay with supported sideways transfers on level ground."));
const UPPER=block("upper",12,L("Tronc et épaules sans torsion","Trunk and shoulders without twisting"),
  L("Tirages élastique 2 × 10–12, rétractions scapulaires, équilibre léger avec appui; repos inclus.","Band rows 2 × 10–12, scapular control and light supported balance; rests included."),
  L("Rétractions scapulaires assis avec élastique très léger.","Seated scapular control with a light band."));
const UPPER_B=block("upper",18,L("Stabilité et équilibre","Stability and balance"),
  L("Tirages élastique, maintien debout avec appui, transfert du poids; pauses fréquentes.","Band rows, supported standing balance and weight transfers; frequent rests."),
  L("Faire les mouvements assis et garder un point d'appui.","Perform seated movements and keep a stable support."));
const COOL=block("cool",9,L("Retour au calme et notes","Cooldown and notes"),
  L("Marche lente, respiration, noter les symptômes et les compensations. Aucun étirement forcé.","Slow walking, breathing, record symptoms and compensations. No forced stretching."),
  L("Rester assis confortablement et noter la récupération.","Sit comfortably and record recovery."));
const COOL_B=block("cool",10,L("Récupération et notes","Recovery and notes"),
  L("Marcher lentement, observer l'effort et noter les symptômes, puis le lendemain.","Walk slowly, note exertion and symptoms, then check again the next day."),
  L("Repos assis avec respiration naturelle.","Seated rest with natural breathing."));

const BASE_A=[WARM,HIP,STRENGTH,FOOT,UPPER,COOL] as const; // 80 minutes
const BASE_B=[WARM,HIP_B,STRENGTH,FOOT_B,UPPER_B,COOL_B] as const; // 95 minutes

/** Minutes are allocated to rest as well as movement; never an obligation to continue through pain. */
export function continuationSessions(week:number): readonly ContinuationSession[] {
  if(!Number.isInteger(week)||week<13||week>24) throw new RangeError("week");
  const consolidate=week%4===0;
  const minutes=week<=16?60:week<=20?75:90;
  const sizesA=week<=16?[9,9,15,12,9,6]:week<=20?[10,12,19,15,12,7]:[12,15,23,18,14,8];
  const sizesB=week<=16?[9,10,14,13,9,5]:week<=20?[10,12,18,16,12,7]:[12,15,20,20,15,8];
  const prescribe=(letter:ContinuationLetter,blocks:readonly ContinuationBlock[],sizes:number[]):ContinuationSession=>({
    week,letter,minutes,consolidation:consolidate,requiresClinicalReview:true,
    blocks:blocks.map((b,i)=>({...b,minutes:sizes[i]!})),
  });
  return [prescribe("A",BASE_A,sizesA),prescribe("B",BASE_B,sizesB)];
}

export function continuationTitle(session:ContinuationSession,locale:Locale):string {
  const name=session.letter==="A"
    ? {fr:"Mobilité & force soutenue",en:"Mobility and supported strength"}
    : {fr:"Contrôle & placement des pieds",en:"Control and foot placement"};
  return name[locale==="en"?"en":"fr"];
}
