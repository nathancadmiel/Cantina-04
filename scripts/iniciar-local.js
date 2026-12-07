import { prepararLocal } from './local.js';

const porta = Number(process.env.CANTINA_PORTA || 8080);
if (!Number.isInteger(porta) || porta < 1024 || porta > 65531) {
  throw new Error('CANTINA_PORTA deve ser um número entre 1024 e 65531.');
}

const ambiente = await prepararLocal({
  porta, log: (nome, mensagem) => {
    if (nome !== 'postgres' || /erro|error|fatal|failed/i.test(mensagem)) console.log(`[${nome}] ${mensagem.trimEnd()}`);
  }
});

let encerrando = false;
async function encerrar() {
  if (encerrando) return;
  encerrando = true;
  await ambiente.pararTodos();
}
process.once('SIGINT', () => void encerrar());
process.once('SIGTERM', () => void encerrar());

try {
  console.log('Iniciando PostgreSQL local…');
  await ambiente.iniciarBanco();
  if (!encerrando) {
    console.log('Preparando o banco da Cantina 04…');
    await ambiente.iniciarEsquemas();
    console.log('Iniciando Cardápio, Pedidos, Produção e Gateway…');
  }
  await ambiente.subirServicos(() => !encerrando);
  if (!encerrando) {
    console.log('\nCantina 04 disponível em ' + ambiente.url('gateway'));
    console.log('Mantenha este terminal aberto. Use Ctrl+C para encerrar.');
  }
} catch (err) {
  if (!encerrando) {
    console.error('Falha ao iniciar o modo local:', err?.message || 'PostgreSQL não iniciou. Confira os logs e se as portas estão livres.');
    process.exitCode = 1;
    await encerrar();
  }
}
