// Download budget for the scene, from the implementation plan (实装计划_v1 §4).
// Every served file must belong to exactly one group; an unknown file is an error, so a new
// kind of asset has to be given a place in the budget before it can ship.

export const MB = 1_000_000;

type Group = { name: string; limit: number; match: RegExp; firstWalk: boolean };

export const GROUPS: readonly Group[] = [
  {
    name: "near buildings",
    limit: 8 * MB,
    match: /^glb\/spcc_(city_near|infra)\.glb$/,
    firstWalk: true,
  },
  { name: "far buildings", limit: 4 * MB, match: /^glb\/spcc_city_far\.glb$/, firstWalk: true },
  { name: "terrain", limit: 3 * MB, match: /^(height\.d16|gc\.u8)\.gz$/, firstWalk: true },
  {
    name: "school, tram, walk grid",
    limit: 3 * MB,
    match: /^(glb\/spcc_(school|tram)\.glb|[a-z_]+\.json|walk\.bits\.gz)$/,
    firstWalk: true,
  },
  {
    name: "imagined interiors",
    limit: 8 * MB,
    match: /^interior\/[a-z0-9_]+\.glb$/,
    firstWalk: false,
  },
  {
    name: "on-demand community",
    limit: 10 * MB,
    match: /^community\/[a-z]+\.glb$/,
    firstWalk: false,
  },
  // Player rigs, gate figures, independent teachers and modular classmate heads
  { name: "people", limit: 4 * MB, match: /^people\/[a-z0-9_]+\.glb$/, firstWalk: false },
];

export const INTERIOR_EACH = 2 * MB;
export const FIRST_WALK = 15 * MB;
export const TOTAL = 45 * MB;

export type SizedFile = { path: string; bytes: number };
export type GroupTotal = { name: string; bytes: number; limit: number };
export type BudgetReport = {
  groups: GroupTotal[];
  firstWalk: number;
  total: number;
  problems: string[];
};

const mb = (n: number) => `${(n / MB).toFixed(2)} MB`;

function groupOf(path: string): Group | undefined {
  return GROUPS.find((g) => g.match.test(path));
}

export function checkBudget(files: readonly SizedFile[]): BudgetReport {
  const problems: string[] = [];
  const sums = new Map(GROUPS.map((g) => [g.name, 0]));
  let firstWalk = 0;
  let total = 0;
  for (const f of files) {
    const g = groupOf(f.path);
    if (!g) {
      problems.push(`${f.path} has no place in the budget`);
      continue;
    }
    sums.set(g.name, (sums.get(g.name) ?? 0) + f.bytes);
    if (g.firstWalk) firstWalk += f.bytes;
    if (g.name === "imagined interiors" && f.bytes > INTERIOR_EACH) {
      problems.push(`${f.path} is ${mb(f.bytes)}, over ${mb(INTERIOR_EACH)} for one building`);
    }
    total += f.bytes;
  }
  const groups = GROUPS.map((g) => ({
    name: g.name,
    bytes: sums.get(g.name) ?? 0,
    limit: g.limit,
  }));
  for (const g of groups)
    if (g.bytes > g.limit) problems.push(`${g.name}: ${mb(g.bytes)}, over ${mb(g.limit)}`);
  if (firstWalk > FIRST_WALK)
    problems.push(`first walk download: ${mb(firstWalk)}, over ${mb(FIRST_WALK)}`);
  if (total > TOTAL) problems.push(`all assets: ${mb(total)}, over ${mb(TOTAL)}`);
  return { groups, firstWalk, total, problems };
}

export function formatReport(r: BudgetReport): string {
  const rows = r.groups.map(
    (g) => `${g.name.padEnd(26)}${mb(g.bytes).padStart(10)} / ${mb(g.limit)}`,
  );
  rows.push(`${"first walk".padEnd(26)}${mb(r.firstWalk).padStart(10)} / ${mb(FIRST_WALK)}`);
  rows.push(`${"all assets".padEnd(26)}${mb(r.total).padStart(10)} / ${mb(TOTAL)}`);
  return rows.join("\n");
}
