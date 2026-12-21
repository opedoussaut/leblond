import { describe, expect, it } from "vitest";
import { continuationSessions, continuationTitle } from "@/lib/training/mobility-rebuild/continuation";

describe("Mobility weeks 13–24 continuation content",()=>{
  it("defines 24 A/B sessions, with rests included in the exact planned minutes",()=>{
    const sessions=Array.from({length:12},(_,i)=>continuationSessions(i+13)).flat();
    expect(sessions).toHaveLength(24);
    for(const s of sessions){
      expect(s.blocks.reduce((sum,b)=>sum+b.minutes,0)).toBe(s.minutes);
      expect([60,75,90]).toContain(s.minutes);
      expect(s.requiresClinicalReview).toBe(true);
      expect(s.blocks.every(b=>b.alternative.fr.length>0&&b.alternative.en.length>0)).toBe(true);
    }
  });
  it("has exactly two sessions per week and lower-load consolidation reminders",()=>{
    for(let w=13;w<=24;w++){
      const s=continuationSessions(w);
      expect(s.map(x=>x.letter)).toEqual(["A","B"]);
      expect(s.every(x=>x.consolidation===(w%4===0))).toBe(true);
    }
  });
  it("changes planned durations only at 4-week boundaries",()=>{
    expect(continuationSessions(13)[0]?.minutes).toBe(60);
    expect(continuationSessions(17)[0]?.minutes).toBe(75);
    expect(continuationSessions(21)[0]?.minutes).toBe(90);
    expect(()=>continuationSessions(12)).toThrow();
    expect(()=>continuationSessions(25)).toThrow();
  });
  it("has distinct bilingual names for A and B",()=>{
    expect(continuationTitle(continuationSessions(13)[0]!,"fr")).not.toBe(continuationTitle(continuationSessions(13)[1]!,"fr"));
    expect(continuationTitle(continuationSessions(13)[0]!,"en")).toContain("Mobility");
  });
});
