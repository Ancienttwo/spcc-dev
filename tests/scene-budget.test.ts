import { describe, expect, it } from "vitest";
import { checkBudget, MB } from "../tools/pack/budget";

const served = [
  { path: "glb/spcc_city_near.glb", bytes: 1.4 * MB },
  { path: "glb/spcc_infra.glb", bytes: 0.3 * MB },
  { path: "glb/spcc_city_far.glb", bytes: 2.6 * MB },
  { path: "height.d16.gz", bytes: 1.6 * MB },
  { path: "gc.u8.gz", bytes: 0.2 * MB },
  { path: "glb/spcc_school.glb", bytes: 0.04 * MB },
  { path: "params_trees.json", bytes: 1 * MB },
];

describe("Given the packed scene files", () => {
  it("When every group is inside its limit, Then the budget reports no problems", () => {
    const r = checkBudget(served);
    expect(r.problems).toEqual([]);
    expect(r.firstWalk).toBeCloseTo(7.14 * MB, -3);
  });

  it("When the far ring grows past 4 MB, Then the budget names that group", () => {
    const r = checkBudget([...served, { path: "glb/spcc_city_far.glb", bytes: 2 * MB }]);
    expect(r.problems).toEqual(["far buildings: 4.60 MB, over 4.00 MB"]);
  });

  it("When the walk grid is served, Then it counts toward the school, tram and walk grid group", () => {
    const r = checkBudget([
      ...served,
      { path: "walk.json", bytes: 1200 },
      { path: "walk.bits.gz", bytes: 7300 },
    ]);
    expect(r.problems).toEqual([]);
    expect(r.groups.find((g) => g.name === "school, tram, walk grid")?.bytes).toBe(
      0.04 * MB + 1 * MB + 8500,
    );
  });

  it("When a file has no group, Then it is reported rather than shipped unchecked", () => {
    const r = checkBudget([...served, { path: "height.f32", bytes: 10 * MB }]);
    expect(r.problems).toContain("height.f32 has no place in the budget");
  });

  it("When one imagined interior is over 2 MB, Then that building is named", () => {
    const r = checkBudget([...served, { path: "interior/main_block.glb", bytes: 2.5 * MB }]);
    expect(r.problems).toEqual([
      "interior/main_block.glb is 2.50 MB, over 2.00 MB for one building",
    ]);
  });

  it("When the files loaded before walking pass 15 MB, Then the first-walk limit is reported", () => {
    const big = [
      { path: "glb/spcc_city_near.glb", bytes: 7.9 * MB },
      { path: "glb/spcc_city_far.glb", bytes: 3.9 * MB },
      { path: "height.d16.gz", bytes: 2.9 * MB },
      { path: "glb/spcc_school.glb", bytes: 1 * MB },
    ];
    expect(checkBudget(big).problems).toEqual(["first walk download: 15.70 MB, over 15.00 MB"]);
  });
  it("When the five rigged people are served, Then they count toward the people group, not the first walk", () => {
    const people = ["boy", "girl", "principal", "father", "mother"].map((n) => ({
      path: `people/spcc_${n}.glb`,
      bytes: 0.55 * MB,
    }));
    const r = checkBudget([...served, ...people]);
    expect(r.problems).toEqual([]);
    expect(r.groups.find((g) => g.name === "people")?.bytes).toBeCloseTo(2.75 * MB, -3);
    expect(r.firstWalk).toBeCloseTo(7.14 * MB, -3);
  });

  it("When the people pass 4 MB, Then the people group is reported", () => {
    const r = checkBudget([...served, { path: "people/spcc_principal.glb", bytes: 4.2 * MB }]);
    expect(r.problems).toEqual(["people: 4.20 MB, over 4.00 MB"]);
  });
});

it("charges nearby community rigs to their own download group and the total", () => {
  const report = checkBudget([...served, { path: "community/librarian.glb", bytes: 215000 }]);
  expect(report.firstWalk).toEqual(checkBudget(served).firstWalk);
  expect(report.total).toBe(checkBudget(served).total + 215000);
  expect(report.problems).toEqual([]);
  expect(checkBudget([{ path: "community/librarian.glb", bytes: 11 * MB }]).problems).toContain(
    "on-demand community: 11.00 MB, over 10.00 MB",
  );
});
