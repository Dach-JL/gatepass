import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const rootDir = path.resolve(__dirname, '..');

function detectLanIp() {
  const interfaces = os.networkInterfaces();
  const candidates = [];

  for (const [name, entries] of Object.entries(interfaces)) {
    if (!entries) continue;
    for (const info of entries) {
      if (info.family !== 'IPv4' || info.internal) continue;
      if (info.address.startsWith('169.254.')) continue;
      const lower = name.toLowerCase();
      const score =
        (lower.includes('wi-fi') || lower.includes('wifi') || lower.includes('wlan') ? 4 : 0) +
        (info.address.startsWith('192.168.') ? 3 : info.address.startsWith('10.') ? 2 : 1);
      candidates.push({ name, address: info.address, score });
    }
  }

  candidates.sort((a, b) => b.score - a.score);
  return candidates[0]?.address ?? 'localhost';
}

function syncFrontendEnv(lanIp) {
  const envPath = path.join(rootDir, 'frontend', '.env');
  const nextUrl = `http://${lanIp}:4000/api/v1`;
  let content = fs.existsSync(envPath) ? fs.readFileSync(envPath, 'utf8') : '';

  if (/^EXPO_PUBLIC_API_URL=.*$/m.test(content)) {
    content = content.replace(/^EXPO_PUBLIC_API_URL=.*$/m, `EXPO_PUBLIC_API_URL=${nextUrl}`);
  } else {
    const prefix = content && !content.endsWith('\n') ? '\n' : '';
    content = `${content}${prefix}EXPO_PUBLIC_API_URL=${nextUrl}\n`;
  }

  fs.writeFileSync(envPath, content, 'utf8');
  console.log(`[GatePass] Synced frontend/.env -> EXPO_PUBLIC_API_URL=${nextUrl}`);
}

const lanIp = detectLanIp();
syncFrontendEnv(lanIp);

const isWindows = process.platform === 'win32';
const npmCmd = isWindows ? 'npm.cmd' : 'npm';

const children = [
  spawn(npmCmd, ['run', 'dev', '--workspace=@gatepass/api'], {
    cwd: rootDir,
    stdio: 'inherit',
    shell: isWindows,
  }),
  spawn(npmCmd, ['run', 'dev', '--workspace=@gatepass/mobile'], {
    cwd: rootDir,
    stdio: 'inherit',
    shell: isWindows,
  }),
];

let exiting = false;
function shutdown(signal) {
  if (exiting) return;
  exiting = true;
  for (const child of children) {
    if (!child.killed) {
      child.kill(signal);
    }
  }
  process.exit(0);
}

process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));

for (const child of children) {
  child.on('exit', (code) => {
    if (!exiting && code && code !== 0) {
      console.error(`[GatePass] Child process exited with code ${code}`);
    }
  });
}
