import axios from "axios";
import fs from "fs";
import path from "path";
import { exec } from "child_process";
import { fileURLToPath } from "url";
import { promisify } from "util";
import { seedAllGameConfigurations } from "./game-configurations.js";

const execAsync = promisify(exec);
const __dirname = path.dirname(fileURLToPath(import.meta.url));

const PLATFORM_LOCAL_ROOT = "/Users/shaun.baruzi/Documents/GitHub/fsp-platform-local";
const CRASHFROG_ROOT = "/Users/shaun.baruzi/Documents/GitHub/fsp-crashfrog";
const CLIENT_ROOT = path.join(CRASHFROG_ROOT, "client");
const ROUTING_ENV_PATH = path.join(CRASHFROG_ROOT, "routing.env");
const OUTPUT_PATH = path.join(__dirname, "crashfrog-output.json");
const ENGINE_URL = "crashfrog-fsp-gcs:3042";
const PACKAGE_ID_TOKEN = "__PACKAGE_ID__";

const CONFIGURATION = {
  globalConfigManager: {
    baseUrl: "http://localhost:3070",
    endpoint: {
      brand: "/brands",
      licencingAuthority: "/licencing-authorities",
      brandEnvironment: "/brand-environments",
      operation: "/operations",
      locale: "/locales",
      currency: "/currencies",
      studio: "/studios",
      gameFeature: "/game-features",
      gamePackage: "/game-packages",
      gameProject: "/game-projects",
      gameVariant: "/game-variants",
      runProfile: "/run-profiles",
    },
  },
};

const BRAND_DATA = { name: "FanDuel" };
const LICENCING_AUTHORITY_DATA = { name: "FANDUEL-LA" };
const BRAND_ENVIRONMENT_DATA = {
  name: "FanDuel-NJ-Environment",
  supportedPlayModes: ["REAL", "DEMO"],
  type: "sandbox",
};
const OPERATION_DATA = { name: "FanDuel-NJ-Operation" };
const LOCALE_DATA = {
  languageName: "English",
  languageCode: "en-US",
  currencyFormat: "USD",
  dateFormat: "MM/DD/YYYY",
};
const CURRENCY_DATA = { isoCode: "USD", name: "US Dollar", symbol: "$" };
const GAME_FEATURE_DATA = {
  name: "Free spins",
  description: "Allows players to spin the reels without wagering their own money",
};
const STUDIO_DATA = { name: "CoreGaming" };

const CRASHFROG_GAME = {
  GAME_PROJECT_DATA: {
    name: "CrashFrog Project",
    description: "A crash game for local development",
    gameType: "Casual",
  },
  GAME_PACKAGE_DATA: {
    name: "CrashFrog Game Package",
    gameImageDetails: "docker.image.url",
  },
  GAME_VARIANT_DATA: {
    variantName: "CrashFrog",
    variantDescription: "A crash game variant",
    gameVersion: "1.0.0",
    rtp: "99.9%",
    expectedRtpDeviance: "99",
    standardDeviance: "1.0",
    volatility: "High",
    gameDynamic: 1,
    unregulated: false,
    enabled: true,
    releasedByStudio: true,
  },
  RUN_PROFILE_DATA: {
    gameVersion: "1.0.0",
    gameCode: "crashfrog",
    regulatorGameId: "reg-crashfrog-001",
    gameStatus: "enabled",
    deploymentStatus: 2,
  },
  GAME_ENGINE_CONFIGURATION: {
    clientConfiguration: {
      betConfiguration: {
        type: "range",
        min: 1,
        max: 10000,
        step: 1,
        default: 1,
      },
      brand: "FAN_DUEL",
      gameUIOptions: {
        cheats: true,
        secure: false,
        supportedCultures: [
          {
            cultureCode: "en-US",
            name: "english",
          },
        ],
      },
      historyUIOptions: {
        name: "history",
      },
      license: "UST",
      mathsConfig: {
        host: "localhost:3020",
      },
      version: 3,
    },
    gameConfiguration: {
      betConfiguration: {
        type: "range",
        min: 1,
        max: 10000,
        step: 1,
        default: 1,
      },
      brand: "FAN_DUEL",
      gameUIOptions: {
        cheats: true,
        secure: false,
        supportedCultures: [
          {
            cultureCode: "en-US",
            name: "english",
          },
        ],
      },
      historyUIOptions: {
        name: "history",
      },
      license: "UST",
      mathsConfig: {
        host: "localhost:3020",
      },
      version: 3,
    },
  },
};

async function createEntity(entityType, data) {
  const url = CONFIGURATION.globalConfigManager.baseUrl + CONFIGURATION.globalConfigManager.endpoint[entityType];
  const existingEntities = await axios.get(url);
  const existingEntity = existingEntities.data.results.find(
    (entity) =>
      (entity.name === data.name && entity.name) ||
      (entity.variantName === data.variantName && entity.variantName) ||
      (entity.languageName === data.languageName && entity.languageName) ||
      (entity.isoCode === data.isoCode && entity.isoCode) ||
      (entityType === "runProfile" &&
        entity.gameCode === data.gameCode &&
        entity.gameVariant === data.gameVariant),
  );

  if (existingEntity) {
    existingEntity.entityId = existingEntity.id;
    return existingEntity;
  }

  const response = await axios.post(url, data);
  return response.data;
}

function readCurrentRoutingMap() {
  const configPath = path.join(PLATFORM_LOCAL_ROOT, "config.env");
  const configContent = fs.readFileSync(configPath, "utf8");
  const match = configContent.match(/FSP_CS_LOCAL_GCS_URLS='([^']+)'/);
  if (!match) {
    throw new Error("FSP_CS_LOCAL_GCS_URLS not found in platform-local config.env");
  }
  return JSON.parse(match[1]);
}

function writeRoutingEnv(gamePackageId) {
  const currentMap = readCurrentRoutingMap();
  currentMap[gamePackageId] = ENGINE_URL;
  fs.writeFileSync(
    ROUTING_ENV_PATH,
    `FSP_CS_LOCAL_GCS_URLS=${JSON.stringify(currentMap)}\n`,
    "utf8",
  );
}

function updateClientBase(gamePackageId) {
  const viteConfigPath = path.join(CLIENT_ROOT, "vite.config.ts");
  const viteConfig = fs.readFileSync(viteConfigPath, "utf8");
  const nextConfig = viteConfig.replaceAll(PACKAGE_ID_TOKEN, gamePackageId);
  fs.writeFileSync(viteConfigPath, nextConfig, "utf8");
}

async function buildAndPublishClient(gamePackageId) {
  updateClientBase(gamePackageId);

  await execAsync("npm install", { cwd: CLIENT_ROOT });
  await execAsync("npm run build", { cwd: CLIENT_ROOT });

  const distPath = path.join(CLIENT_ROOT, "dist");
  const cdnDestPath = path.join(
    PLATFORM_LOCAL_ROOT,
    "cdn-assets",
    "assets",
    gamePackageId,
    "web",
  );

  fs.rmSync(cdnDestPath, { recursive: true, force: true });
  fs.mkdirSync(cdnDestPath, { recursive: true });
  fs.cpSync(distPath, cdnDestPath, { recursive: true });
}

async function recreateCommunicationService() {
  const command = [
    "docker compose",
    `-f ${path.join(PLATFORM_LOCAL_ROOT, "compose.yml")}`,
    `-f ${path.join(PLATFORM_LOCAL_ROOT, "compose.misc.yml")}`,
    `-f ${path.join(PLATFORM_LOCAL_ROOT, "compose.vendor.yml")}`,
    `-f ${path.join(PLATFORM_LOCAL_ROOT, "compose.games.yml")}`,
    `-f ${path.join(CRASHFROG_ROOT, "docker-compose.crashfrog.yml")}`,
    `--env-file ${path.join(PLATFORM_LOCAL_ROOT, "secrets.env")}`,
    `--env-file ${path.join(PLATFORM_LOCAL_ROOT, "config.env")}`,
    `--env-file ${ROUTING_ENV_PATH}`,
    "up -d --force-recreate fsp-communication-service",
  ].join(" ");

  await execAsync(command, { cwd: PLATFORM_LOCAL_ROOT });
}

async function seedCrashFrog() {
  const brand = await createEntity("brand", BRAND_DATA);
  const licencingAuthority = await createEntity("licencingAuthority", LICENCING_AUTHORITY_DATA);
  const operation = await createEntity("operation", {
    ...OPERATION_DATA,
    brand: brand.entityId,
    licencingAuthority: licencingAuthority.entityId,
  });
  const brandEnvironment = await createEntity("brandEnvironment", {
    ...BRAND_ENVIRONMENT_DATA,
    operation: operation.entityId,
  });
  const locale = await createEntity("locale", LOCALE_DATA);
  const currency = await createEntity("currency", CURRENCY_DATA);
  const studio = await createEntity("studio", STUDIO_DATA);
  const gameFeature = await createEntity("gameFeature", GAME_FEATURE_DATA);

  const gameProject = await createEntity("gameProject", {
    ...CRASHFROG_GAME.GAME_PROJECT_DATA,
    studio: studio.entityId,
    gameFeatures: [gameFeature.entityId],
  });
  const gamePackage = await createEntity("gamePackage", {
    ...CRASHFROG_GAME.GAME_PACKAGE_DATA,
    studio: studio.entityId,
    status: "valid",
  });
  const gameVariant = await createEntity("gameVariant", {
    ...CRASHFROG_GAME.GAME_VARIANT_DATA,
    expectedRtpDeviance: "99",
    studio: studio.entityId,
    gameProject: gameProject.entityId,
    gamePackage: gamePackage.entityId,
    supportedLocales: [locale.entityId],
    supportedCurrencies: [currency.entityId],
    gameFeatures: [gameFeature.entityId],
    constrainedToBrands: [brand.entityId],
  });
  const runProfile = await createEntity("runProfile", {
    ...CRASHFROG_GAME.RUN_PROFILE_DATA,
    gameVariant: gameVariant.entityId,
    brand: brand.entityId,
    operation: operation.entityId,
    licencingAuthority: licencingAuthority.entityId,
    brandEnvironment: brandEnvironment.entityId,
  });

  await seedAllGameConfigurations({
    gameVariant,
    brandEnvironment,
    brand,
    licencingAuthority,
    customConfiguration: CRASHFROG_GAME.GAME_ENGINE_CONFIGURATION,
  });

  writeRoutingEnv(gamePackage.entityId);
  await buildAndPublishClient(gamePackage.entityId);
  await recreateCommunicationService();

  const output = {
    gamePackageId: gamePackage.entityId,
    gameVariantId: gameVariant.entityId,
    runProfileId: runProfile.entityId,
    brandEnvironmentId: brandEnvironment.entityId,
    engineUrl: ENGINE_URL,
  };
  fs.writeFileSync(OUTPUT_PATH, JSON.stringify(output, null, 2), "utf8");
  console.log(JSON.stringify(output, null, 2));
}

seedCrashFrog().catch((error) => {
  console.error(error);
  process.exit(1);
});
