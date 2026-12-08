import amqp from 'amqplib';
import { chamar, log } from '../../shared/http.js';

export const FILA_EVENTOS = 'cantina.pedidos.eventos.v1';
const AMQP_URL = process.env.AMQP_URL || 'amqp://cantina_local:cantina_local_123@127.0.0.1:5672';

// O outbox fica no banco Pedidos. Mesmo com o RabbitMQ fora do ar, as
// confirmações HTTP continuam funcionando e os eventos aguardam nova tentativa.
export function iniciarPublicador(pool) {
  let conexao = null;
  let canal = null;
  let timer = null;
  let encerrado = false;
  let ultimaFalha = 0;

  async function obterCanal() {
    if (canal) return canal;
    const novaConexao = await amqp.connect(AMQP_URL);
    novaConexao.on('error', () => {});
    novaConexao.on('close', () => { conexao = null; canal = null; });
    try {
      const novoCanal = await novaConexao.createConfirmChannel();
      await novoCanal.assertQueue(FILA_EVENTOS, { durable: true });
      conexao = novaConexao;
      canal = novoCanal;
      return canal;
    } catch (erro) {
      await novaConexao.close().catch(() => {});
      throw erro;
    }
  }

  async function enviar() {
    let cliente;
    try {
      const token = process.env.EVENTO_LOCAL_TOKEN;
      const ativo = token ? null : await obterCanal();
      cliente = await pool.connect();
      await cliente.query('BEGIN');
      const { rows } = await cliente.query(
        `SELECT id, pedido_id, tipo, payload FROM outbox_pedidos
         WHERE entregue_em IS NULL ORDER BY criado_em, id
         LIMIT 10 FOR UPDATE SKIP LOCKED`
      );
      for (const evento of rows) {
        const mensagem = { id: evento.id, tipo: evento.tipo, pedidoId: evento.pedido_id, payload: evento.payload };
        if (token) {
          await chamar(process.env.PRODUCAO_URL, '/interno/eventos', 'POST', mensagem, {Authorization: 'Bearer ' + token});
        } else {
          ativo.sendToQueue(FILA_EVENTOS, Buffer.from(JSON.stringify(mensagem)), {
            persistent: true, contentType: 'application/json', messageId: evento.id
          });
          await ativo.waitForConfirms();
        }
        await cliente.query('UPDATE outbox_pedidos SET entregue_em=now() WHERE id=$1', [evento.id]);
      }
      await cliente.query('COMMIT');
    } catch (erro) {
      if (cliente) await cliente.query('ROLLBACK').catch(() => {});
      if (Date.now() - ultimaFalha > 15000) {
        log('publicador_indisponivel', { motivo: erro.message });
        ultimaFalha = Date.now();
      }
      canal = null;
      if (conexao) await conexao.close().catch(() => {});
      conexao = null;
    } finally {
      cliente?.release();
      if (!encerrado) timer = setTimeout(enviar, 1500);
    }
  }

  void enviar();
  return async () => {
    encerrado = true;
    clearTimeout(timer);
    if (conexao) await conexao.close().catch(() => {});
  };
}
