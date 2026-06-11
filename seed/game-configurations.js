import axios from "axios";
import { exec } from "child_process";
import { promisify } from "util";

const execAsync = promisify(exec);
const GCM_BASE_URL = "http://localhost:3070";

const GAME_ENGINE_CONFIGURATION = {
  clientConfiguration: {
    maxBetValue: 5,
    autoplayOptions: [],
    playDurationLimits: 67,
    anteBetEnabled: false,
    lockSettingDuringSpin: false,
    turboMode: true,
    quickSpin: true,
    slamStop: false,
    boosterBet: true,
    betRepetition: false,
  },
  gameConfiguration: {
    maxBetValue: 5,
    autoplayOptions: [],
    playDurationLimits: 67,
    anteBetEnabled: false,
    lockSettingDuringSpin: false,
    turboMode: true,
    quickSpin: true,
    slamStop: false,
    boosterBet: true,
    betRepetition: false,
  },
};

async function seedGameConfigurationEngine({
  gameVariantId,
  configVersion,
  customConfiguration,
}) {
  const url = `${GCM_BASE_URL}/game-configuration-engines?gameVariantId=${gameVariantId}&configVersion=${configVersion}`;
  const configuration = JSON.stringify(
    customConfiguration || GAME_ENGINE_CONFIGURATION,
  );

  const existing = await axios.get(`${GCM_BASE_URL}/game-configuration-engines`);
  const found = existing.data.results.find((entry) => entry.gameVariant === gameVariantId);
  if (found) {
    return found;
  }

  const response = await axios.post(url, {
    configuration,
  });
  return response.data;
}

async function seedGameConfigurations({
  gameId,
  brandEnvironmentId,
  configVersion,
  brandId,
  jurisdictionId,
}) {
  const timestamp = new Date().toISOString().replace("T", " ").slice(0, 23);
  const configurationPath = `configs/${gameId}/${brandEnvironmentId}/${brandId}/${jurisdictionId}/configuration-${gameId}.${configVersion}.json`;

  const insertCQL = `
INSERT INTO fsp_core.game_configurations(
    game_id, environment_id, config_version, brand_id, configuration_path,
    created_at, created_by, critical_configuration_checksum, jurisdiction_id, updated_at, updated_by
) VALUES(
    ${gameId},
    ${brandEnvironmentId},
    '${configVersion}',
    ${brandId},
    '${configurationPath}',
    '${timestamp}', 'seed data', '-',
    ${jurisdictionId},
    '${timestamp}', 'seed data'
);
  `.trim();

  await execAsync(`echo \"${insertCQL}\" | docker exec -i cassandra cqlsh`);
}

export async function seedAllGameConfigurations(gameData) {
  const {
    gameVariant,
    brandEnvironment,
    brand,
    licencingAuthority,
    customConfiguration,
  } = gameData;

  await seedGameConfigurationEngine({
    gameVariantId: gameVariant.entityId,
    configVersion: gameVariant.gameVersion || "1.0.0",
    customConfiguration,
  });

  await seedGameConfigurations({
    gameId: gameVariant.entityId,
    brandEnvironmentId: brandEnvironment.entityId,
    configVersion: gameVariant.gameVersion || "1.0.0",
    brandId: brand.entityId,
    jurisdictionId: licencingAuthority.entityId,
  });
}
