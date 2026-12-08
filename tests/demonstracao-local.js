import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { prepararLocal } from '../scripts/local.js';
import { demonstrar } from './demonstracao.js';

const pasta = await mkdtemp(join(tmpdir(), 'cantina-demonstracao-'));
const porta = Number(process.env.TEST_PORT || 18080);
const mensagens = [];
let ambiente;
async function subir() {
  await ambiente.iniciarBanco();
  await ambiente.iniciarEsquemas();
  await ambiente.subirServicos();
}

try {
  console.log('Demonstração local | Node.js ' + process.version + ' | ' + process.platform);
  ambiente = await prepararLocal({ pasta, porta, log: (nome, linha) => mensagens.push(nome + ' ' + linha.trim()) });
  await subir();
  await demonstrar({
    parar: ambiente.parar, ligar: ambiente.ligar,
    identidades: nomes => nomes.map(nome => ambiente.processos.get(nome).pid),
    async reiniciarTodos() { await ambiente.pararTodos(); await subir(); }
  }, ambiente.url('gateway'));
} catch (err) {
  console.error(mensagens.slice(-24).join('\n'));
  throw err;
} finally {
  await ambiente?.pararTodos();
  await rm(pasta, { recursive: true, force: true });
}
