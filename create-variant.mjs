#!/usr/bin/env node

import fs from "fs";
import net from "net";
import path from "path";
import { fileURLToPath } from "url";

const __filename = fileURLToPath(import.meta.url);
const templateRoot = path.dirname(__filename);
const githubRoot = path.dirname(templateRoot);
const packageIdToken = "__PACKAGE_ID__";

function printUsage() {
  console.log(`Usage: ./create-variant.mjs --name "HiLoRed" --code hilored [options]

Options:
  --name <display-name>       Required. Visible game/variant name.
  --code <game-code>          Required. Lowercase code used in services/files.
  --dir <target-dir>          Optional. Output directory. Default: ../<name>
  --bet <values>              Optional. Editable range shorthand from comma-separated values.
  --bet-min <value>           Optional. Minimum editable bet. Default: 1
  --bet-max <value>           Optional. Maximum editable bet. Default: 10000
  --bet-step <value>          Optional. Editable bet step. Default: 1
  --bet-default <value>       Optional. Default bet value. Default: 1
  --gcs-port <port>           Optional. GCS port. Auto-picked if omitted.
  --math-port <port>          Optional. Math port. Auto-picked if omitted.
  --platform-root <path>      Optional. Defaults to ../fsp-platform-local
  --dry-run                   Optional. Print planned values only.
  --help                      Show this help.
`);
}

function parseArgs(argv) {
  const args = {
    dryRun: false,
  };

  for (let index = 0; index < argv.length; index += 1) {
    const argument = argv[index];

    if (argument === "--dry-run") {
      args.dryRun = true;
      continue;
    }

    if (argument === "--help") {
      args.help = true;
      continue;
    }

    if (!argument.startsWith("--")) {
      throw new Error(`Unexpected argument: ${argument}`);
    }

    const key = argument.slice(2);
    const value = argv[index + 1];

    if (!value || value.startsWith("--")) {
      throw new Error(`Missing value for --${key}`);
    }

    args[key] = value;
    index += 1;
  }

  return args;
}

function normalizeCode(rawCode) {
  const normalizedCode = rawCode
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9-]+/g, "-")
    .replace(/^-+|-+$/g, "");

  if (!normalizedCode) {
    throw new Error("Code must contain at least one alphanumeric character.");
  }

  return normalizedCode;
}

function parseBetList(rawValue) {
  return rawValue
    .split(",")
    .map((value) => Number(value.trim()))
    .filter((value) => Number.isFinite(value) && value > 0);
}

function greatestCommonDivisor(left, right) {
  let a = Math.abs(left);
  let b = Math.abs(right);

  while (b !== 0) {
    const remainder = a % b;
    a = b;
    b = remainder;
  }

  return a;
}

function parsePositiveNumber(rawValue, label) {
  const parsedValue = Number(rawValue);

  if (!Number.isFinite(parsedValue) || parsedValue <= 0) {
    throw new Error(`${label} must be a positive number.`);
  }

  return parsedValue;
}

function deriveBetRangeFromList(betValues) {
  const sortedBetValues = [...new Set(betValues)].sort((left, right) => left - right);
  const min = sortedBetValues[0];
  const max = sortedBetValues[sortedBetValues.length - 1];
  const step = sortedBetValues.length === 1
    ? 1
    : sortedBetValues
      .slice(1)
      .reduce(
        (currentStep, value, index) => greatestCommonDivisor(value - sortedBetValues[index], currentStep),
        sortedBetValues[1] - sortedBetValues[0],
      );

  return {
    min,
    max,
    step,
    defaultValue: min,
  };
}

function resolveBetRange(parsedArgs) {
  if (parsedArgs.bet) {
    const betValues = parseBetList(parsedArgs.bet);

    if (!betValues.length) {
      throw new Error("Bet list must contain at least one positive number.");
    }

    return deriveBetRangeFromList(betValues);
  }

  const min = parsedArgs["bet-min"]
    ? parsePositiveNumber(parsedArgs["bet-min"], "bet-min")
    : 1;
  const max = parsedArgs["bet-max"]
    ? parsePositiveNumber(parsedArgs["bet-max"], "bet-max")
    : 10000;
  const step = parsedArgs["bet-step"]
    ? parsePositiveNumber(parsedArgs["bet-step"], "bet-step")
    : 1;
  const defaultValue = parsedArgs["bet-default"]
    ? parsePositiveNumber(parsedArgs["bet-default"], "bet-default")
    : min;

  if (max < min) {
    throw new Error("bet-max must be greater than or equal to bet-min.");
  }

  if (defaultValue < min || defaultValue > max) {
    throw new Error("bet-default must be within the configured bet range.");
  }

  if ((defaultValue - min) % step !== 0) {
    throw new Error("bet-default must align with bet-step from bet-min.");
  }

  return {
    min,
    max,
    step,
    defaultValue,
  };
}

function readFile(filePath) {
  return fs.readFileSync(filePath, "utf8");
}

function writeFile(filePath, content) {
  fs.writeFileSync(filePath, content, "utf8");
}

function detectTemplateFiles() {
  const rootFiles = fs.readdirSync(templateRoot);
  const seedFiles = fs.readdirSync(path.join(templateRoot, "seed"));

  const composeFileName = rootFiles.find((fileName) => /^docker-compose\..+\.yml$/.test(fileName));
  const startScriptName = rootFiles.find((fileName) => /^start-.+\.sh$/.test(fileName));
  const publishScriptName = rootFiles.find((fileName) => /^publish-.+\.sh$/.test(fileName));
  const runScriptName = rootFiles.find((fileName) => /^run-.+\.sh$/.test(fileName));
  const seedScriptName = seedFiles.find((fileName) => /^seed-.+\.js$/.test(fileName));

  if (!composeFileName || !startScriptName || !publishScriptName || !runScriptName || !seedScriptName) {
    throw new Error("Unable to detect the template helper files.");
  }

  const composeMatch = composeFileName.match(/^docker-compose\.(.+)\.yml$/);
  if (!composeMatch) {
    throw new Error("Unable to detect the template game code.");
  }

  return {
    composeFileName,
    seedScriptName,
    startScriptName,
    publishScriptName,
    runScriptName,
    templateCode: composeMatch[1],
  };
}

function detectTemplateName(seedScriptPath) {
  const seedScript = readFile(seedScriptPath);
  const match = seedScript.match(/variantName:\s*"([^"]+)"/);

  if (!match) {
    throw new Error("Unable to detect the template display name.");
  }

  return match[1];
}

function detectTemplatePorts(composeFilePath) {
  const composeFile = readFile(composeFilePath);
  const portMatches = [...composeFile.matchAll(/"(\d+):(\d+)"/g)].map((match) => Number(match[1]));

  if (portMatches.length < 2) {
    throw new Error("Unable to detect template ports from docker compose.");
  }

  return {
    mathPort: portMatches[0],
    gcsPort: portMatches[1],
  };
}

function isTextFile(filePath) {
  return /\.(css|env|html|js|json|md|mjs|scss|sh|ts|tsx|txt|yml|yaml)$/.test(filePath) || /Dockerfile$/.test(filePath);
}

function copyTemplate(sourceRoot, targetRootPath) {
  fs.cpSync(sourceRoot, targetRootPath, {
    recursive: true,
    filter: (sourcePath) => {
      const relativePath = path.relative(sourceRoot, sourcePath);

      if (!relativePath) {
        return true;
      }

      const normalizedRelativePath = relativePath.split(path.sep).join("/");
      const pathSegments = normalizedRelativePath.split("/");

      if (pathSegments.includes("node_modules") || pathSegments.includes("dist")) {
        return false;
      }

      const ignoredPaths = new Set([
        ".git",
        ".DS_Store",
      ]);

      if (ignoredPaths.has(normalizedRelativePath)) {
        return false;
      }

      if (
        normalizedRelativePath.startsWith("seed/") &&
        /-output\.json$/.test(normalizedRelativePath)
      ) {
        return false;
      }

      return true;
    },
  });
}

function renameIfPresent(sourcePath, targetPath) {
  if (fs.existsSync(sourcePath)) {
    fs.renameSync(sourcePath, targetPath);
  }
}

function walkFiles(currentPath) {
  const entries = fs.readdirSync(currentPath, { withFileTypes: true });
  const files = [];

  for (const entry of entries) {
    const entryPath = path.join(currentPath, entry.name);

    if (entry.isDirectory()) {
      files.push(...walkFiles(entryPath));
      continue;
    }

    files.push(entryPath);
  }

  return files;
}

function applyTextReplacements(rootPath, replacements) {
  for (const filePath of walkFiles(rootPath)) {
    if (!isTextFile(filePath)) {
      continue;
    }

    let content = readFile(filePath);
    let hasChanged = false;

    for (const [fromValue, toValue] of replacements) {
      if (!fromValue) {
        continue;
      }

      if (content.includes(fromValue)) {
        content = content.split(fromValue).join(toValue);
        hasChanged = true;
      }
    }

    if (hasChanged) {
      writeFile(filePath, content);
    }
  }
}

function updateComposeFile(filePath, gameCode, gcsPort, mathPort) {
  const lines = readFile(filePath).split("\n");
  let currentService = "";
  let nextPortBelongsTo = "";

  const nextLines = lines.map((line) => {
    if (line.startsWith(`  ${gameCode}-math-engine:`)) {
      currentService = "math";
      nextPortBelongsTo = "";
      return line;
    }

    if (line.startsWith(`  ${gameCode}-fsp-gcs:`)) {
      currentService = "gcs";
      nextPortBelongsTo = "";
      return line;
    }

    if (/^  [a-z0-9-]+:/.test(line)) {
      currentService = "";
      nextPortBelongsTo = "";
      return line;
    }

    if (line.trim() === "ports:") {
      nextPortBelongsTo = currentService;
      return line;
    }

    if (nextPortBelongsTo && line.trim().startsWith('- "')) {
      const portValue = nextPortBelongsTo === "math" ? mathPort : gcsPort;
      nextPortBelongsTo = "";
      return `      - "${portValue}:${portValue}"`;
    }

    if (currentService === "math" && line.includes("GAME_MATH_ENDPOINT: 0.0.0.0:")) {
      return `      GAME_MATH_ENDPOINT: 0.0.0.0:${mathPort}`;
    }

    if (currentService === "gcs" && line.includes("PORT:")) {
      return `      PORT: ${gcsPort}`;
    }

    if (currentService === "gcs" && line.includes("GCS_ENDPOINT: 0.0.0.0:")) {
      return `      GCS_ENDPOINT: 0.0.0.0:${gcsPort}`;
    }

    if (currentService === "gcs" && line.includes(`${gameCode}-math-engine:`)) {
      return `      GAME_MATH_ENDPOINT: ${gameCode}-math-engine:${mathPort}`;
    }

    return line;
  });

  writeFile(filePath, `${nextLines.join("\n")}\n`);
}

function updateViteConfig(filePath, bundleToken) {
  let content = readFile(filePath);

  content = content.replace(/base:\s*"[^"]+"/, `base: "http://host.docker.internal:8084/assets/${packageIdToken}/web/"`);
  content = content.replace(/entryFileNames:\s*"assets\/[^"]+"/, `entryFileNames: "assets/bundle${bundleToken}.js"`);
  content = content.replace(/assetFileNames:\s*"assets\/[^"]+"/, `assetFileNames: "assets/bundle${bundleToken}.css"`);

  writeFile(filePath, content);
}

function updateSeedPackageJson(filePath, gameCode, seedScriptName) {
  const packageJson = JSON.parse(readFile(filePath));
  packageJson.name = `${gameCode}-seed`;
  packageJson.scripts.seed = `node ./${seedScriptName}`;
  writeFile(filePath, `${JSON.stringify(packageJson, null, 2)}\n`);
}

function updateClientPackageJson(filePath, gameCode) {
  const packageJson = JSON.parse(readFile(filePath));
  packageJson.name = `@flutter-global/fsp-${gameCode}`;
  writeFile(filePath, `${JSON.stringify(packageJson, null, 2)}\n`);
}

function updateClientSourceIdentifiers(rootPath, variantName) {
  const identifierPrefix = toIdentifierSuffix(variantName);
  const identifierPattern = new RegExp(`${escapeRegExp(variantName)}(?=[A-Z])`, "g");

  for (const filePath of walkFiles(path.join(rootPath, "client", "src"))) {
    if (!/\.(ts|tsx)$/.test(filePath)) {
      continue;
    }

    const content = readFile(filePath);
    const nextContent = content.replace(identifierPattern, identifierPrefix);

    if (nextContent !== content) {
      writeFile(filePath, nextContent);
    }
  }
}

function updateRoutingEnv(filePath, platformRoot) {
  const configEnvPath = path.join(platformRoot, "config.env");

  if (!fs.existsSync(configEnvPath)) {
    return;
  }

  const configContent = readFile(configEnvPath);
  const match = configContent.match(/FSP_CS_LOCAL_GCS_URLS='([^']+)'/);

  if (!match) {
    return;
  }

  writeFile(filePath, `FSP_CS_LOCAL_GCS_URLS=${match[1]}\n`);
}

function setExecutable(filePath) {
  if (fs.existsSync(filePath)) {
    fs.chmodSync(filePath, 0o755);
  }
}

function buildPlan() {
  const detectedFiles = detectTemplateFiles();
  const composeFilePath = path.join(templateRoot, detectedFiles.composeFileName);
  const seedScriptPath = path.join(templateRoot, "seed", detectedFiles.seedScriptName);

  return {
    ...detectedFiles,
    templateName: detectTemplateName(seedScriptPath),
    templatePorts: detectTemplatePorts(composeFilePath),
  };
}

function escapeRegExp(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function toIdentifierSuffix(gameCode) {
  return gameCode
    .split(/[^a-zA-Z0-9]+/)
    .filter(Boolean)
    .map((segment) => segment.charAt(0).toUpperCase() + segment.slice(1))
    .join("");
}

function updateSeedScriptMetadata(filePath, templateName, variantName, gameCode, betRange, gcsPort, outputFileName) {
  let content = readFile(filePath);
  const seedFunctionName = `seed${toIdentifierSuffix(gameCode)}`;

  content = content.replace(new RegExp(`${escapeRegExp(templateName)} Project`, "g"), `${variantName} Project`);
  content = content.replace(new RegExp(`${escapeRegExp(templateName)} Game Package`, "g"), `${variantName} Game Package`);
  content = content.replace(/variantName:\s*"[^"]+"/, `variantName: "${variantName}"`);
  content = content.replace(/regulatorGameId:\s*"[^"]+"/, `regulatorGameId: "reg-${gameCode}-001"`);
  content = content.replace(/const OUTPUT_PATH = path\.join\(__dirname, "[^"]+"\);/, `const OUTPUT_PATH = path.join(__dirname, "${outputFileName}");`);
  content = content.replace(/const ENGINE_URL = "[^"]+";/, `const ENGINE_URL = "${gameCode}-fsp-gcs:${gcsPort}";`);
  content = content.replace(/const PACKAGE_ID_TOKEN = "[^"]+";/, `const PACKAGE_ID_TOKEN = "${packageIdToken}";`);
  content = content.replace(/async function seed[^\s(]+\(/, `async function ${seedFunctionName}(`);
  content = content.replace(/seed[^\s(]+\(\)\.catch\(/, `${seedFunctionName}().catch(`);
  content = content.replace(
    /betConfiguration:\s*{\s*type:\s*"[^"]+",\s*(?:list:\s*\[[^\]]*\],|min:\s*[^,]+,\s*max:\s*[^,]+,\s*step:\s*[^,]+,\s*default:\s*[^,]+,)\s*},/g,
    [
      "betConfiguration: {",
      '        type: "range",',
      `        min: ${betRange.min},`,
      `        max: ${betRange.max},`,
      `        step: ${betRange.step},`,
      `        default: ${betRange.defaultValue},`,
      "      },",
    ].join("\n"),
  );

  writeFile(filePath, content);
}

async function canListenOnPort(port) {
  return new Promise((resolve) => {
    const server = net.createServer();

    server.once("error", () => resolve(false));
    server.once("listening", () => {
      server.close(() => resolve(true));
    });

    server.listen(port, "127.0.0.1");
  });
}

async function findAvailablePort(startPort) {
  for (let port = startPort; port < startPort + 200; port += 1) {
    // eslint-disable-next-line no-await-in-loop
    if (await canListenOnPort(port)) {
      return port;
    }
  }

  throw new Error(`No free port found starting at ${startPort}`);
}

async function main() {
  const parsedArgs = parseArgs(process.argv.slice(2));

  if (parsedArgs.help) {
    printUsage();
    process.exit(0);
  }

  if (!parsedArgs.name || !parsedArgs.code) {
    printUsage();
    throw new Error("Both --name and --code are required.");
  }

  const plan = buildPlan();
  const gameCode = normalizeCode(parsedArgs.code);
  const variantName = parsedArgs.name.trim();
  const targetRootPath = parsedArgs.dir
    ? path.resolve(parsedArgs.dir)
    : path.join(githubRoot, variantName.replace(/\//g, "-"));
  const platformRoot = parsedArgs["platform-root"]
    ? path.resolve(parsedArgs["platform-root"])
    : path.join(githubRoot, "fsp-platform-local");
  const betRange = resolveBetRange(parsedArgs);

  const gcsPort = parsedArgs["gcs-port"]
    ? Number(parsedArgs["gcs-port"])
    : await findAvailablePort(plan.templatePorts.gcsPort);
  const mathPort = parsedArgs["math-port"]
    ? Number(parsedArgs["math-port"])
    : await findAvailablePort(plan.templatePorts.mathPort);

  if (!Number.isInteger(gcsPort) || !Number.isInteger(mathPort)) {
    throw new Error("Ports must be integers.");
  }

  const bundleToken = gameCode.toUpperCase().replace(/[^A-Z0-9]/g, "");
  const outputFileName = `${gameCode}-output.json`;
  const composeFileName = `docker-compose.${gameCode}.yml`;
  const seedScriptName = `seed-${gameCode}.js`;
  const startScriptName = `start-${gameCode}.sh`;
  const publishScriptName = `publish-${gameCode}.sh`;
  const runScriptName = `run-${gameCode}.sh`;

  console.log(
    JSON.stringify(
      {
        templateRoot,
        templateCode: plan.templateCode,
        templateName: plan.templateName,
        targetRoot: targetRootPath,
        variantName,
        gameCode,
        betRange,
        gcsPort,
        mathPort,
      },
      null,
      2,
    ),
  );

  if (parsedArgs.dryRun) {
    return;
  }

  if (fs.existsSync(targetRootPath)) {
    throw new Error(`Target directory already exists: ${targetRootPath}`);
  }

  copyTemplate(templateRoot, targetRootPath);

  renameIfPresent(
    path.join(targetRootPath, plan.composeFileName),
    path.join(targetRootPath, composeFileName),
  );
  renameIfPresent(
    path.join(targetRootPath, "seed", plan.seedScriptName),
    path.join(targetRootPath, "seed", seedScriptName),
  );
  renameIfPresent(
    path.join(targetRootPath, plan.startScriptName),
    path.join(targetRootPath, startScriptName),
  );
  renameIfPresent(
    path.join(targetRootPath, plan.publishScriptName),
    path.join(targetRootPath, publishScriptName),
  );
  renameIfPresent(
    path.join(targetRootPath, plan.runScriptName),
    path.join(targetRootPath, runScriptName),
  );
  renameIfPresent(
    path.join(targetRootPath, "client", "src", "Types", `${plan.templateCode}.ts`),
    path.join(targetRootPath, "client", "src", "Types", `${gameCode}.ts`),
  );

  const replacements = [
    [templateRoot, targetRootPath],
    [plan.composeFileName, composeFileName],
    [plan.seedScriptName, seedScriptName],
    [plan.startScriptName, startScriptName],
    [plan.publishScriptName, publishScriptName],
    [plan.runScriptName, runScriptName],
    [plan.templateCode.toUpperCase(), bundleToken],
    [plan.templateCode, gameCode],
    [plan.templateName, variantName],
  ];

  applyTextReplacements(targetRootPath, replacements);

  updateComposeFile(path.join(targetRootPath, composeFileName), gameCode, gcsPort, mathPort);
  updateViteConfig(path.join(targetRootPath, "client", "vite.config.ts"), bundleToken);
  updateSeedPackageJson(path.join(targetRootPath, "seed", "package.json"), gameCode, seedScriptName);
  updateClientPackageJson(path.join(targetRootPath, "client", "package.json"), gameCode);
  updateClientSourceIdentifiers(targetRootPath, variantName);
  updateSeedScriptMetadata(
    path.join(targetRootPath, "seed", seedScriptName),
    plan.templateName,
    variantName,
    gameCode,
    betRange,
    gcsPort,
    outputFileName,
  );
  updateRoutingEnv(path.join(targetRootPath, "routing.env"), platformRoot);

  const outputPath = path.join(targetRootPath, "seed", plan.templateCode === gameCode ? outputFileName : `${plan.templateCode}-output.json`);
  if (fs.existsSync(outputPath)) {
    fs.rmSync(outputPath, { force: true });
  }

  setExecutable(path.join(targetRootPath, startScriptName));
  setExecutable(path.join(targetRootPath, publishScriptName));
  setExecutable(path.join(targetRootPath, runScriptName));
  setExecutable(path.join(targetRootPath, "create-variant.mjs"));

  console.log(`Created ${variantName} at ${targetRootPath}`);
  console.log(`Run ${path.join(targetRootPath, runScriptName)} when you want to start and publish it.`);
}

main().catch((error) => {
  console.error(error.message);
  process.exit(1);
});