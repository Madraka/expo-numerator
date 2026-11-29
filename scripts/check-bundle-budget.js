#!/usr/bin/env node

const fs = require("node:fs");
const path = require("node:path");
const zlib = require("node:zlib");

const repoRoot = path.resolve(__dirname, "..");
const buildRoot = path.join(repoRoot, "build");

const budgets = [
  { label: "esm entry", file: "esm/index.mjs", maxBytes: 8_000 },
  { label: "cjs entry", file: "cjs/index.cjs", maxBytes: 28_000 },
  {
    label: "esm input component",
    file: "esm/input/NumberInput.mjs",
    maxBytes: 4_000,
  },
  {
    label: "cjs input component",
    file: "cjs/input/NumberInput.cjs",
    maxBytes: 5_000,
  },
  {
    label: "esm payment-card runtime",
    directory: "esm/payment-card",
    extension: ".mjs",
    maxBytes: 42_000,
  },
  {
    label: "cjs payment-card runtime",
    directory: "cjs/payment-card",
    extension: ".cjs",
    maxBytes: 50_000,
  },
  {
    label: "esm IBAN runtime",
    directory: "esm/iban",
    extension: ".mjs",
    maxBytes: 34_000,
  },
  {
    label: "cjs IBAN runtime",
    directory: "cjs/iban",
    extension: ".cjs",
    maxBytes: 42_000,
  },
  {
    label: "esm runtime total",
    directory: "esm",
    extension: ".mjs",
    maxBytes: 720_000,
  },
  {
    label: "cjs runtime total",
    directory: "cjs",
    extension: ".cjs",
    maxBytes: 810_000,
  },
];

// Gzip size of everything an ESM entry pulls in through static relative
// imports. Per-file budgets cannot see an entry starting to import a large
// domain (for example /money accidentally reaching the phone table).
const entryGraphBudgets = [
  { entry: "index.mjs", maxGzipBytes: 132_000 },
  { entry: "core/index.mjs", maxGzipBytes: 14_000 },
  { entry: "rounding/index.mjs", maxGzipBytes: 3_000 },
  { entry: "money/index.mjs", maxGzipBytes: 8_500 },
  { entry: "locale/index.mjs", maxGzipBytes: 5_500 },
  { entry: "format/index.mjs", maxGzipBytes: 25_500 },
  { entry: "parse/index.mjs", maxGzipBytes: 21_000 },
  { entry: "unit/index.mjs", maxGzipBytes: 12_500 },
  { entry: "phone/index.mjs", maxGzipBytes: 74_000 },
  { entry: "input/index.mjs", maxGzipBytes: 30_000 },
  { entry: "payment-card/index.mjs", maxGzipBytes: 9_800 },
  { entry: "iban/index.mjs", maxGzipBytes: 8_200 },
  { entry: "expo/index.mjs", maxGzipBytes: 111_000 },
];

function getEntryGraphFiles(entry) {
  const esmRoot = path.join(buildRoot, "esm");
  const seen = new Set();
  const pending = [path.join(esmRoot, entry)];

  while (pending.length > 0) {
    const filePath = pending.pop();

    if (seen.has(filePath) || !fs.existsSync(filePath)) {
      continue;
    }

    seen.add(filePath);

    const source = fs.readFileSync(filePath, "utf8");

    for (const match of source.matchAll(
      /(?:import|export)\s[^"']*?from\s*["'](\.[^"']+)["']|import\s*["'](\.[^"']+)["']/g
    )) {
      pending.push(path.resolve(path.dirname(filePath), match[1] ?? match[2]));
    }
  }

  return [...seen];
}

function checkEntryGraphBudgets() {
  return entryGraphBudgets.flatMap((budget) => {
    const files = getEntryGraphFiles(budget.entry);
    const gzipBytes = zlib.gzipSync(
      Buffer.concat(files.map((filePath) => fs.readFileSync(filePath)))
    ).length;

    return gzipBytes > budget.maxGzipBytes
      ? [
          `entry graph ${budget.entry}: ${gzipBytes} gzip bytes (${files.length} files) exceeds ${budget.maxGzipBytes}`,
        ]
      : [];
  });
}

function main() {
  if (!fs.existsSync(buildRoot)) {
    console.error("Build output is missing. Run `npm run build` first.");
    process.exit(1);
  }

  const failures = [];

  for (const budget of budgets) {
    const bytes = budget.file
      ? getFileSize(path.join(buildRoot, budget.file))
      : getRuntimeSize(
          path.join(buildRoot, budget.directory),
          budget.extension
        );

    if (bytes > budget.maxBytes) {
      failures.push(
        `${budget.label}: ${bytes} bytes exceeds ${budget.maxBytes} bytes`
      );
    }
  }

  failures.push(...checkEntryGraphBudgets());

  if (failures.length > 0) {
    console.error(`Bundle budget failed:\n${failures.join("\n")}`);
    process.exit(1);
  }

  console.log(`Bundle budget passed. ${getPhoneProfileSizeSummary()}`);
}

function getFileSize(filePath) {
  return fs.statSync(filePath).size;
}

function getRuntimeSize(directory, extension) {
  return walk(directory)
    .filter((filePath) => filePath.endsWith(extension))
    .reduce((total, filePath) => total + getFileSize(filePath), 0);
}

function walk(directory) {
  return fs.readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const entryPath = path.join(directory, entry.name);

    return entry.isDirectory() ? walk(entryPath) : [entryPath];
  });
}

function getPhoneProfileSizeSummary() {
  const generatedPath = path.join(
    repoRoot,
    "src",
    "phone",
    "generatedPhoneMetadata.ts"
  );

  if (!fs.existsSync(generatedPath)) {
    return "Phone profile sizes unavailable.";
  }

  const generated = fs.readFileSync(generatedPath, "utf8");
  const sizes = [
    ...generated.matchAll(
      /profile: "(lite|mobile|max)"[\s\S]*?sizeHintBytes: (\d+)/g
    ),
  ]
    .map((match) => `${match[1]}=${Math.round(Number(match[2]) / 1024)}KB`)
    .join(", ");

  return sizes
    ? `Phone profile sizes: ${sizes}.`
    : "Phone profile sizes unavailable.";
}

main();
