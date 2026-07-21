#!/usr/bin/env node

const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { spawnSync } = require("node:child_process");

const repoRoot = path.resolve(__dirname, "..");
const exampleRoot = path.join(repoRoot, "example");
const flowFile = path.join(exampleRoot, ".maestro/payment-card.yml");
const appId = "expo.modules.numerator.example";
const requestedPlatform = process.argv[2] || "all";

function main() {
  if (!["all", "android", "ios"].includes(requestedPlatform)) {
    fail(
      "Usage: node scripts/run-payment-card-native-e2e.js [all|android|ios]"
    );
  }

  if (!fs.existsSync(flowFile)) {
    fail(`Missing Maestro flow: ${path.relative(repoRoot, flowFile)}`);
  }

  const environment = createMaestroEnvironment();
  const maestro = findExecutable("maestro", environment);

  if (!maestro) {
    fail(
      "Maestro is not installed. Install it from https://docs.maestro.dev/getting-started/installing-maestro."
    );
  }

  const targets = [];

  if (requestedPlatform === "all" || requestedPlatform === "ios") {
    targets.push({ platform: "ios", device: resolveIosDevice(environment) });
  }

  if (requestedPlatform === "all" || requestedPlatform === "android") {
    targets.push({
      platform: "android",
      device: resolveAndroidDevice(environment),
    });
  }

  for (const target of targets) {
    console.log(
      `Running payment-card native E2E on ${target.platform} (${target.device})...`
    );

    const result = spawnSync(
      maestro,
      ["test", "--udid", target.device, "--no-ansi", flowFile],
      {
        cwd: exampleRoot,
        env: environment,
        stdio: "inherit",
      }
    );

    if (result.error) {
      fail(`Failed to start Maestro: ${result.error.message}`);
    }

    if (result.status !== 0) {
      process.exit(result.status || 1);
    }
  }

  console.log(
    `Payment-card native E2E passed on ${targets
      .map((target) => target.platform)
      .join(" and ")}.`
  );
}

function resolveIosDevice(environment) {
  if (process.platform !== "darwin") {
    fail("The iOS native E2E gate requires macOS and Xcode Simulator.");
  }

  const selectedDevice =
    process.env.IOS_UDID || firstBootedIosDevice(environment);

  if (!selectedDevice) {
    fail(
      "No booted iOS Simulator was found. Boot one and install the release example with `npm --prefix example run ios -- --configuration Release`."
    );
  }

  const installedApp = runCapture(
    "xcrun",
    ["simctl", "get_app_container", selectedDevice, appId, "app"],
    environment
  );

  if (installedApp.status !== 0) {
    fail(
      `The example app is not installed on iOS Simulator ${selectedDevice}. Run \`npm --prefix example run ios -- --configuration Release\`.`
    );
  }

  return selectedDevice;
}

function firstBootedIosDevice(environment) {
  const result = runCapture(
    "xcrun",
    ["simctl", "list", "devices", "booted", "--json"],
    environment
  );

  if (result.status !== 0) {
    fail(`Unable to query iOS Simulators: ${result.stderr.trim()}`);
  }

  let parsed;

  try {
    parsed = JSON.parse(result.stdout);
  } catch (error) {
    fail(`Unable to parse iOS Simulator list: ${error.message}`);
  }

  for (const devices of Object.values(parsed.devices || {})) {
    const device = devices.find(
      (candidate) =>
        candidate.state === "Booted" && candidate.isAvailable !== false
    );

    if (device) {
      return device.udid;
    }
  }

  return undefined;
}

function resolveAndroidDevice(environment) {
  const adb = findAdb(environment);

  if (!adb) {
    fail(
      "ADB was not found. Install Android SDK platform-tools and set ANDROID_HOME or ANDROID_SDK_ROOT."
    );
  }

  const devicesResult = runCapture(adb, ["devices"], environment);

  if (devicesResult.status !== 0) {
    fail(`Unable to query Android devices: ${devicesResult.stderr.trim()}`);
  }

  const connectedDevices = devicesResult.stdout
    .split(/\r?\n/)
    .map((line) => line.match(/^(\S+)\s+device$/)?.[1])
    .filter(Boolean);
  const selectedDevice =
    process.env.ANDROID_SERIAL ||
    connectedDevices.find((device) => device.startsWith("emulator-")) ||
    connectedDevices[0];

  if (!selectedDevice) {
    fail(
      "No ready Android Emulator was found. Boot one and install the release example with `npm --prefix example run android -- --variant release`."
    );
  }

  if (!connectedDevices.includes(selectedDevice)) {
    fail(`Android device ${selectedDevice} is not connected and ready.`);
  }

  const installedApp = runCapture(
    adb,
    ["-s", selectedDevice, "shell", "pm", "path", appId],
    environment
  );

  if (installedApp.status !== 0 || !installedApp.stdout.includes(`package:`)) {
    fail(
      `The example app is not installed on Android device ${selectedDevice}. Run \`npm --prefix example run android -- --variant release\`.`
    );
  }

  return selectedDevice;
}

function createMaestroEnvironment() {
  const environment = { ...process.env };
  const javaHome = resolveJavaHome(environment);

  if (!javaHome) {
    fail(
      "Maestro requires Java 17 or newer. Set JAVA_HOME to a compatible JDK or use Android Studio's bundled JBR."
    );
  }

  environment.JAVA_HOME = javaHome;
  environment.PATH = `${path.join(javaHome, "bin")}${path.delimiter}${
    environment.PATH || ""
  }`;

  return environment;
}

function resolveJavaHome(environment) {
  const candidates = [
    environment.JAVA_HOME,
    "/Applications/Android Studio.app/Contents/jbr/Contents/Home",
    "/opt/homebrew/opt/openjdk@21/libexec/openjdk.jdk/Contents/Home",
    "/opt/homebrew/opt/openjdk@17/libexec/openjdk.jdk/Contents/Home",
    "/usr/local/opt/openjdk@21/libexec/openjdk.jdk/Contents/Home",
    "/usr/local/opt/openjdk@17/libexec/openjdk.jdk/Contents/Home",
  ].filter(Boolean);

  for (const candidate of candidates) {
    const java = path.join(candidate, "bin/java");

    if (!fs.existsSync(java)) {
      continue;
    }

    const result = spawnSync(java, ["-version"], {
      encoding: "utf8",
      env: environment,
    });
    const versionText = `${result.stdout || ""}\n${result.stderr || ""}`;
    const major = parseJavaMajor(versionText);

    if (result.status === 0 && major >= 17) {
      return candidate;
    }
  }

  return undefined;
}

function parseJavaMajor(versionText) {
  const match = versionText.match(/version\s+"([0-9]+)(?:\.([0-9]+))?/);

  if (!match) {
    return 0;
  }

  return Number(match[1] === "1" ? match[2] : match[1]);
}

function findAdb(environment) {
  const sdkRoots = [
    environment.ANDROID_HOME,
    environment.ANDROID_SDK_ROOT,
    path.join(os.homedir(), "Library/Android/sdk"),
  ].filter(Boolean);
  const candidates = sdkRoots.map((root) =>
    path.join(root, "platform-tools/adb")
  );

  return findExecutable("adb", environment, candidates);
}

function findExecutable(name, environment, candidates = []) {
  const pathCandidates = (environment.PATH || "")
    .split(path.delimiter)
    .filter(Boolean)
    .map((directory) => path.join(directory, name));

  for (const candidate of [...candidates, ...pathCandidates]) {
    try {
      fs.accessSync(candidate, fs.constants.X_OK);
      return candidate;
    } catch {}
  }

  return undefined;
}

function runCapture(command, args, environment) {
  return spawnSync(command, args, {
    cwd: repoRoot,
    encoding: "utf8",
    env: environment,
  });
}

function fail(message) {
  console.error(`Payment-card native E2E failed: ${message}`);
  process.exit(1);
}

main();
