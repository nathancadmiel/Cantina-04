import { existsSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { demonstrar } from './demonstracao.js';

if (existsSync('.env')) process.loadEnvFile('.env');

const docker = (...args) => execFileSync('docker', args, { encoding: 'utf8', timeout: 120000 }).trim();
const compose = (...args) => docker('compose', ...args);

await demonstrar({
  parar: nome => compose('stop', nome),
  ligar: nome => compose('start', nome),
  identidades: nomes => nomes.map(nome => docker('inspect', '-f', '{{.Id}} {{.State.StartedAt}}', compose('ps', '-q', nome))),
  reiniciarTodos: () => compose('restart')
}, process.env.TEST_BASE_URL || 'http://127.0.0.1:8080');
