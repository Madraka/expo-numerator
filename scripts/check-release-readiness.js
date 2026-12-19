#!/usr/bin/env node

const fs = require("node:fs");
const path = require("node:path");
const { execFileSync } = require("node:child_process");

const repoRoot = path.resolve(__dirname, "..");
const packageJson = readJson("package.json");
const packageLock = readJson("package-lock.json");
const requiredFiles = [
  "AGENTS.md",
  "CLAUDE.md",
  ".agent/instructions.md",
  ".agent/README.md",
  "skills/README.md",
  "scripts/install-agent-skills.js",
  "scripts/check-public-docs.js",
  "scripts/check-phone-metadata.js",
  "scripts/generate-phone-metadata.js",
  "scripts/check-iban-registry.js",
  "scripts/run-payment-card-native-e2e.js",
  "scripts/phone-metadata-source.json",
  "README.md",
  "CHANGELOG.md",
  "LICENSE",
  "docs/RELEASE_CHECKLIST.md",
  "docs/README.md",
  "docs/API.md",
  "docs/USAGE.md",
  "docs/INTEGRATION.md",
  "docs/ROADMAP.md",
  "docs/PAYMENT_CARD_SECURITY.md",
  "docs/IBAN.md",
  "docs/INPUT_ACCEPTANCE.md",
  "docs/ERROR_CONTRACT.md",
  "docs/CURRENCY_REGISTRY.md",
  "example/eas.json",
  "example/.eas/workflows/payment-card-e2e.yml",
  "example/.maestro/payment-card.yml",
  "skills/common/expo-numerator/SKILL.md",
  "skills/consumer/expo-numerator-consumer/SKILL.md",
  "skills/maintainer/expo-numerator-maintainer/SKILL.md",
  "skills/maintainer/expo-numerator-core/SKILL.md",
  "skills/maintainer/expo-numerator-money-input/SKILL.md",
  "skills/maintainer/expo-numerator-locale-format-parse/SKILL.md",
  "skills/maintainer/expo-numerator-unit/SKILL.md",
  "skills/maintainer/expo-numerator-phone/SKILL.md",
  "skills/maintainer/expo-numerator-payment-card/SKILL.md",
  "skills/maintainer/expo-numerator-iban/SKILL.md",
  "skills/maintainer/expo-numerator-expo-example/SKILL.md",
  "skills/maintainer/expo-numerator-package-release/SKILL.md",
];

function main() {
  const failures = [
    ...checkPackageMetadata(),
    ...checkLockfileVersion(),
    ...checkAndroidVersion(),
    ...checkRequiredFiles(),
    ...checkPublicDocs(),
    ...checkPublishWorkflow(),
    ...checkGitTagVersion(),
    ...checkTarballContents(),
  ];

  if (failures.length > 0) {
    console.error(`Release readiness failed:\n${failures.join("\n")}`);
    process.exit(1);
  }

  console.log(`Release readiness passed for v${packageJson.version}.`);
}

function checkAndroidVersion() {
  const source = fs.readFileSync(
    path.join(repoRoot, "android/build.gradle"),
    "utf8"
  );
  const failures = [];

  for (const expected of [
    `version = '${packageJson.version}'`,
    `versionName "${packageJson.version}"`,
  ]) {
    if (!source.includes(expected)) {
      failures.push(
        `android/build.gradle must match package version: ${expected}`
      );
    }
  }

  return failures;
}

function checkPublicDocs() {
  try {
    execFileSync("node", ["scripts/check-public-docs.js"], {
      cwd: repoRoot,
      encoding: "utf8",
      stdio: "pipe",
    });
    return [];
  } catch (error) {
    const detail = String(error.stderr || error.stdout || error.message).trim();
    return [`public docs check failed during release readiness: ${detail}`];
  }
}

function checkPackageMetadata() {
  const failures = [];

  if (packageJson.name !== "expo-numerator") {
    failures.push("package name must be expo-numerator");
  }

  if (!/^\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?$/.test(packageJson.version)) {
    failures.push(`package version is not semver-like: ${packageJson.version}`);
  }

  if (packageJson.private === true) {
    failures.push("package must not be private");
  }

  if (packageJson.license !== "MIT") {
    failures.push("license must remain MIT");
  }

  if (packageJson.sideEffects !== false) {
    failures.push("sideEffects must remain false");
  }

  if (packageJson.repository !== "https://github.com/Madraka/expo-numerator") {
    failures.push("repository metadata must point at Madraka/expo-numerator");
  }

  return failures;
}

function checkPublishWorkflow() {
  const workflowPath = ".github/workflows/publish.yml";
  const workflow = fs.readFileSync(path.join(repoRoot, workflowPath), "utf8");
  const requiredFragments = [
    "id-token: write",
    "runs-on: ubuntu-latest",
    "npm install --global npm@^11.5.1",
    'npm publish "$TARBALL" --access public --provenance',
  ];
  const failures = requiredFragments
    .filter((fragment) => !workflow.includes(fragment))
    .map((fragment) => `${workflowPath} is missing Trusted Publishing contract: ${fragment}`);

  for (const forbiddenFragment of ["NPM_TOKEN", "NODE_AUTH_TOKEN"]) {
    if (workflow.includes(forbiddenFragment)) {
      failures.push(
        `${workflowPath} must not use token authentication: ${forbiddenFragment}`,
      );
    }
  }

  failures.push(...checkPublishJobIsolation(workflowPath, workflow));
  failures.push(...checkActionPins());

  return failures;
}

// Every third-party action is pinned to a full commit SHA (tags can move);
// the trailing comment names the release for Dependabot and reviewers.
function checkActionPins() {
  const workflowsDir = path.join(repoRoot, ".github", "workflows");
  const failures = [];

  for (const file of fs.readdirSync(workflowsDir)) {
    if (!/\.ya?ml$/.test(file)) {
      continue;
    }

    const lines = fs
      .readFileSync(path.join(workflowsDir, file), "utf8")
      .split(/\r?\n/);

    lines.forEach((line, index) => {
      const match = /^\s*(?:-\s*)?uses:\s*([^\s#]+)/.exec(line);

      if (match && !match[1].startsWith("./") && !/@[0-9a-f]{40}$/.test(match[1])) {
        failures.push(
          `.github/workflows/${file}:${index + 1} must pin ${match[1]} to a commit SHA`,
        );
      }
    });
  }

  return failures;
}

// The job that can mint the npm OIDC token must not install the dependency
// tree (whose lifecycle scripts would run with that permission), and write
// access to the repository must not be granted to the whole workflow.
function checkPublishJobIsolation(workflowPath, workflow) {
  const failures = [];
  const topLevel = workflow.split(/^jobs:/m)[0] ?? "";
  const jobs = workflow
    .split(/^jobs:/m)[1]
    ?.split(/^  (?=[a-z][\w-]*:\s*$)/m)
    .filter((job) => job.trim().length > 0) ?? [];

  if (/id-token:\s*write|contents:\s*write/.test(topLevel)) {
    failures.push(
      `${workflowPath} must grant id-token/contents write per job, not workflow-wide`,
    );
  }

  for (const job of jobs) {
    if (!/id-token:\s*write/.test(job)) {
      continue;
    }

    for (const forbidden of ["npm ci", "npm install --", "example:install", "contents: write"]) {
      if (forbidden === "npm install --" ? /npm install --(?!global npm@)/.test(job) : job.includes(forbidden)) {
        failures.push(
          `${workflowPath} OIDC publish job must not run or grant: ${forbidden}`,
        );
      }
    }
  }

  if (!jobs.some((job) => /id-token:\s*write/.test(job))) {
    failures.push(`${workflowPath} has no job with id-token: write`);
  }

  return failures;
}

function checkLockfileVersion() {
  const rootPackage = packageLock.packages?.[""];
  const failures = [];

  if (packageLock.name !== packageJson.name) {
    failures.push("package-lock name must match package name");
  }

  if (packageLock.version !== packageJson.version) {
    failures.push("package-lock version must match package version");
  }

  if (rootPackage?.version !== packageJson.version) {
    failures.push("package-lock root package version must match package version");
  }

  return failures;
}

function checkRequiredFiles() {
  return requiredFiles
    .filter((file) => !fs.existsSync(path.join(repoRoot, file)))
    .map((file) => `missing release file: ${file}`);
}

function checkGitTagVersion() {
  const tag = process.env.GITHUB_REF_TYPE === "tag"
    ? process.env.GITHUB_REF_NAME
    : process.env.RELEASE_TAG;

  if (!tag) {
    return [];
  }

  const expectedTag = `v${packageJson.version}`;
  return tag === expectedTag
    ? []
    : [`release tag ${tag} must match package version ${expectedTag}`];
}

function checkTarballContents() {
  const output = execFileSync(
    "npm",
    ["pack", "--dry-run", "--json", "--ignore-scripts"],
    {
      cwd: repoRoot,
      encoding: "utf8",
    },
  );
  const jsonStart = output.indexOf("[");

  if (jsonStart === -1) {
    return ["npm pack did not emit JSON output"];
  }

  const [pack] = JSON.parse(output.slice(jsonStart));

  if (!pack?.files) {
    return ["npm pack JSON output is missing file list"];
  }

  const packedFiles = new Set(pack.files.map((file) => file.path));
  const expectedPackedFiles = [
    "AGENTS.md",
    "CLAUDE.md",
    ".agent/instructions.md",
    ".agent/README.md",
    "skills/README.md",
    "scripts/install-agent-skills.js",
    "README.md",
    "CHANGELOG.md",
    "LICENSE",
    "package.json",
    "app.plugin.js",
    "plugin/withExpoNumerator.js",
    "expo-module.config.json",
    "android/build.gradle",
    "android/src/main/AndroidManifest.xml",
    "android/src/main/java/expo/modules/numerator/ExpoNumeratorModule.kt",
    "ios/ExpoNumeratorModule.podspec",
    "ios/ExpoNumeratorModule.swift",
    "build/index.d.ts",
    "build/esm/index.mjs",
    "build/cjs/index.cjs",
    "build/esm/money/index.mjs",
    "build/cjs/money/index.cjs",
    "build/phone/index.d.ts",
    "build/esm/phone/index.mjs",
    "build/cjs/phone/index.cjs",
    "build/input/index.d.ts",
    "build/payment-card/index.d.ts",
    "build/esm/payment-card/index.mjs",
    "build/cjs/payment-card/index.cjs",
    "build/iban/index.d.ts",
    "build/esm/iban/index.mjs",
    "build/cjs/iban/index.cjs",
    "docs/RELEASE_CHECKLIST.md",
    "docs/README.md",
    "docs/API.md",
    "docs/USAGE.md",
    "docs/INTEGRATION.md",
    "docs/ROADMAP.md",
    "docs/PAYMENT_CARD_SECURITY.md",
    "docs/IBAN.md",
    "skills/common/expo-numerator/SKILL.md",
    "skills/consumer/expo-numerator-consumer/SKILL.md",
    "skills/maintainer/expo-numerator-maintainer/SKILL.md",
    "skills/maintainer/expo-numerator-package-release/SKILL.md",
    "skills/maintainer/expo-numerator-phone/SKILL.md",
    "skills/maintainer/expo-numerator-payment-card/SKILL.md",
    "skills/maintainer/expo-numerator-iban/SKILL.md",
  ];
  const failures = [];

  for (const file of expectedPackedFiles) {
    if (!packedFiles.has(file)) {
      failures.push(`npm pack is missing ${file}`);
    }
  }

  if ([...packedFiles].some((file) => file.startsWith("src/__tests__/"))) {
    failures.push("npm pack must not include src/__tests__");
  }

  if ([...packedFiles].some((file) => file.startsWith("android/build/"))) {
    failures.push("npm pack must not include android/build intermediates");
  }

  if ([...packedFiles].some((file) => file.startsWith("docs/private/"))) {
    failures.push("npm pack must not include docs/private");
  }

  if (packedFiles.has("docs/PHASE_PLAN.md")) {
    failures.push("npm pack must not include docs/PHASE_PLAN.md");
  }

  failures.push(...checkPackedTextForLocalPaths(packedFiles));

  return failures;
}

// Shipped docs and agent guidance must not leak a maintainer's machine paths.
function checkPackedTextForLocalPaths(packedFiles) {
  const localPathPattern = /(?:\/Users\/|\/home\/)[A-Za-z0-9._-]+\/|[A-Z]:\\Users\\/;
  const failures = [];

  for (const file of packedFiles) {
    if (!/\.(md|json|js|ts|tsx|swift|kt|gradle|podspec)$/.test(file)) {
      continue;
    }

    const absolute = path.join(repoRoot, file);

    if (!fs.existsSync(absolute)) {
      continue;
    }

    if (localPathPattern.test(fs.readFileSync(absolute, "utf8"))) {
      failures.push(`npm pack includes a local absolute path in ${file}`);
    }
  }

  return failures;
}

function readJson(file) {
  return JSON.parse(fs.readFileSync(path.join(repoRoot, file), "utf8"));
}

main();
