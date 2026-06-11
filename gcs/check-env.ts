import * as fs from 'fs';

function parseEnvFile(filePath: string): Record<string, string> {
  const fileContent = fs.readFileSync(filePath, 'utf8');
  return fileContent
    .split('\n')
    .filter(line => line && !line.startsWith('#') && line.includes('='))
    .reduce((acc: Record<string, string>, line: string) => {
      const [key] = line.split('=');
      if (key) {
        acc[key.trim()] = line;
      }
      return acc;
    }, {});
}

const envFilePath = '.env';
const envExampleFilePath = '.env.example';

const envKeys = Object.keys(parseEnvFile(envFilePath));
const envExampleKeys = Object.keys(parseEnvFile(envExampleFilePath));

const missingKeys = envExampleKeys.filter(key => !envKeys.includes(key));

if (missingKeys.length > 0) {
  console.error('.env is missing the following keys:');
  console.error(missingKeys.join('\n'));
  process.exit(1);
}

console.log('All keys in .env.example exist in .env!');
