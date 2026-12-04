import fs from "node:fs";
import path from "node:path";

type Game = {
  id: string;
  visits: number;
  favorites: number;
  avg_session_min: number;
  days_since_release: number;
  daily_visits: number[];
};

function sourceDir(): string {
  if (process.env.MAKEFUN_INPUT_DIR) return process.env.MAKEFUN_INPUT_DIR;
  if (fs.existsSync("/input")) return "/input";
  return path.join(process.cwd(), "examples", "input");
}

function outputDir(): string {
  if (process.env.MAKEFUN_OUTPUT_DIR) return process.env.MAKEFUN_OUTPUT_DIR;
  if (fs.existsSync("/output")) return "/output";
  return path.join(process.cwd(), "out");
}

function median(values: number[]): number {
  const a = values.filter(Number.isFinite).sort((x, y) => x - y);
  if (!a.length) return 0;
  const m = Math.floor(a.length / 2);
  return a.length % 2 ? a[m] : (a[m - 1] + a[m]) / 2;
}

function rank(games: Game[]): string[] {
  const eligible = games.filter((g) => g.visits < 25000 && g.daily_visits.length >= 2);
  const platform = median(eligible.map((g) => {
    const d = g.daily_visits;
    const old = median(d.slice(0, 5));
    const recent = median(d.slice(-5));
    return Math.log((recent + 20) / (old + 20));
  }));
  const scored = eligible.map((g) => {
    const d = g.daily_visits;
    const n = d.length;
    const first = median(d.slice(0, Math.max(2, Math.floor(n / 3))));
    const last = median(d.slice(-Math.max(2, Math.floor(n / 3))));
    const mid = median(d.slice(Math.floor(n / 3), Math.floor(2 * n / 3)));
    const logSlope = Math.log((last + 20) / (first + 20)) / Math.max(1, n - 1);
    const lateSlope = Math.log((last + 20) / (mid + 20)) / Math.max(1, n / 3);
    const recent = median(d.slice(-3));
    const smooth = median(d.slice(-7));
    const persistence = g.favorites / Math.max(1, g.visits);
    const engagement = Math.min(1, g.avg_session_min / 12);
    const ageFactor = g.days_since_release < 14 ? 1.08 : 1;
    const drift = platform > 0.025 ? 1.12 : platform < -0.025 ? 0.88 : 1;
    const growth = Math.max(0, 0.55 * logSlope + 0.45 * lateSlope);
    const projected = recent * Math.exp(Math.min(0.18, growth * 30)) * 30;
    const momentum = Math.log1p(Math.max(0, projected)) + 22 * growth;
    const score = ageFactor * drift * (momentum + 5 * persistence + 0.9 * engagement)
      + 0.15 * Math.log1p(smooth) - 0.18 * Math.max(0, logSlope < -0.03 ? -logSlope * 100 : 0);
    return { id: g.id, score, visits: g.visits };
  });
  scored.sort((a, b) => b.score - a.score || b.visits - a.visits || a.id.localeCompare(b.id));
  return scored.slice(0, 10).map((g) => g.id);
}

function run(): void {
  const input = sourceDir();
  const output = outputDir();
  fs.mkdirSync(output, { recursive: true });
  for (const file of fs.readdirSync(input).filter((f) => f.endsWith(".in"))) {
    const parsed = JSON.parse(fs.readFileSync(path.join(input, file), "utf8"));
    const answer = { ranked: rank(parsed.games as Game[]) };
    fs.writeFileSync(path.join(output, file.replace(/\.in$/, ".out")), JSON.stringify(answer));
  }
}

run();
