import { describe, expect, it } from "vitest";
import { metricSeries, weeklyReviewSchema } from "@/lib/training/mobility-rebuild/weekly-review";

const empty = {
  week: 1, stepLeftCm:null,stepRightCm:null,balanceLeftS:null,balanceRightS:null,
  hipLeftReps:null,hipRightReps:null,chairReps:null,backPain:null,legPain:null,
  recovery:null,notes:"",
};

describe("Road to Level 1 weekly assessments", () => {
  it("accepts a single value without inventing missing results",()=>{
    const r=weeklyReviewSchema.safeParse({...empty,stepLeftCm:8});
    expect(r.success).toBe(true);
    if(r.success) expect(r.data.stepRightCm).toBeNull();
  });
  it("rejects empty records, invalid weeks, negative measures and pain outside 0–10",()=>{
    expect(weeklyReviewSchema.safeParse(empty).success).toBe(false);
    expect(weeklyReviewSchema.safeParse({...empty,week:25,notes:"note"}).success).toBe(false);
    expect(weeklyReviewSchema.safeParse({...empty,stepLeftCm:-1}).success).toBe(false);
    expect(weeklyReviewSchema.safeParse({...empty,backPain:11}).success).toBe(false);
    expect(weeklyReviewSchema.safeParse({...empty,notes:"x".repeat(1001)}).success).toBe(false);
  });
  it("allows an explicit zero and symptoms without a functional measurement",()=>{
    expect(weeklyReviewSchema.safeParse({...empty,chairReps:0}).success).toBe(true);
    expect(weeklyReviewSchema.safeParse({...empty,recovery:"WORSE"}).success).toBe(true);
  });
  it("charts raw points in week order and skips unmeasured values",()=>{
    expect(metricSeries([
      {week:3,step_left_cm:12},{week:1,step_left_cm:8},
      {week:2,step_left_cm:null}
    ],"step_left_cm")).toEqual([{week:1,value:8},{week:3,value:12}]);
  });
});
