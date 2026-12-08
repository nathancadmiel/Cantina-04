// Reinicia somente Produção, mantendo Pedidos, Cardápio e Gateway ativos.
// Útil para demonstrar independência e recuperação de mensagens pendentes.
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

const pasta = resolve(process.env.CANTINA_DADOS || '.dados-locais');
const senhas = JSON.parse(readFileSync(resolve(pasta, 'senhas.json'), 'utf8'));
const porta = Number(process.env.CANTINA_PORTA || 8080);
if (!senhas.producao || !Number.isInteger(porta)) {
  throw new Error('Produção precisa de um banco inicializado com npm run local.');
}
process.env.PORT = String(porta + 3);
process.env.BIND_HOST = '127.0.0.1';
process.env.DATABASE_URL = `postgresql://producao:${senhas.producao}@127.0.0.1:${porta + 4}/producao`;
process.env.AMQP_URL ||= 'amqp://cantina_local:cantina_local_123@127.0.0.1:5672';
await import('../services/producao/index.js');
