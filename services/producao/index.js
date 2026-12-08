import amqp from 'amqplib';
import { pool, transacao } from '../../shared/db.js';
import { Erro, iniciar, log, servidor, uuidValido } from '../../shared/http.js';

const FILA = 'cantina.pedidos.eventos.v1';
const AMQP_URL = process.env.AMQP_URL || 'amqp://cantina_local:cantina_local_123@127.0.0.1:5672';
const app = servidor(pool);

function formatar(row) {
  return { pedidoId: row.pedido_id, estado: row.estado, itens: row.itens,
    totalCentavos: row.total_centavos, atualizadoEm: row.atualizado_em };
}

app.get('/producao/pedidos', async (_req, res) => {
  const { rows } = await pool.query('SELECT * FROM producao_pedidos ORDER BY atualizado_em DESC LIMIT 50');
  res.json(rows.map(formatar));
});

app.get('/producao/pedidos/:id', async (req, res) => {
  if (!uuidValido(req.params.id)) throw new Erro(400, 'Identificador inválido.');
  const { rows } = await pool.query('SELECT * FROM producao_pedidos WHERE pedido_id=$1', [req.params.id]);
  if (!rows.length) throw new Erro(404, 'Pedido ainda não foi recebido pela Produção.');
  res.json(formatar(rows[0]));
});

// Avanço manual do preparo para demonstração. Apenas Produção grava no seu banco.
const proximo = { recebido: 'em_preparo', em_preparo: 'pronto', pronto: 'retirado' };
app.post('/producao/pedidos/:id/avancar', async (req, res) => {
  if (!uuidValido(req.params.id)) throw new Erro(400, 'Identificador inválido.');
  const resultado = await transacao(async cliente => {
    const { rows } = await cliente.query(
      'SELECT * FROM producao_pedidos WHERE pedido_id=$1 FOR UPDATE', [req.params.id]
    );
    if (!rows.length) throw new Erro(404, 'Pedido não recebido pela Produção.');
    const destino = proximo[rows[0].estado];
    if (!destino) throw new Erro(409, 'Pedido já finalizado ou cancelado.');
    const atualizado = await cliente.query(
      `UPDATE producao_pedidos SET estado=$2, atualizado_em=now()
       WHERE pedido_id=$1 RETURNING *`, [req.params.id, destino]
    );
    return atualizado.rows[0];
  });
  res.json(formatar(resultado));
});

// Deduplicação por ID de evento, gravada na mesma transação do efeito no banco.
// Se o processo cair antes do ACK, o RabbitMQ entrega novamente com segurança.
async function processarEvento(evento) {
  if (!uuidValido(evento?.id) || !uuidValido(evento?.pedidoId) ||
      !['PedidoConfirmado', 'PedidoCancelado'].includes(evento?.tipo)) {
    throw new Error('Evento inválido.');
  }
  await transacao(async cliente => {
    const inserido = await cliente.query(
      'INSERT INTO eventos_processados (id) VALUES ($1) ON CONFLICT DO NOTHING RETURNING id',
      [evento.id]
    );
    if (!inserido.rowCount) return;
    if (evento.tipo === 'PedidoConfirmado') {
      const itens = evento.payload?.itens;
      const total = evento.payload?.totalCentavos;
      if (!Array.isArray(itens) || !Number.isInteger(total) || total < 0) {
        throw new Error('Dados de PedidoConfirmado inválidos.');
      }
      // Um evento de cancelamento recebido antes bloqueia confirmação tardia.
      await cliente.query(
        `INSERT INTO producao_pedidos (pedido_id, estado, itens, total_centavos)
         VALUES ($1, 'recebido', $2::jsonb, $3)
         ON CONFLICT (pedido_id) DO NOTHING`,
        [evento.pedidoId, JSON.stringify(itens), total]
      );
    } else {
      await cliente.query(
        `INSERT INTO producao_pedidos (pedido_id, estado)
         VALUES ($1, 'cancelado')
         ON CONFLICT (pedido_id) DO UPDATE
         SET estado='cancelado', atualizado_em=now()`,
        [evento.pedidoId]
      );
    }
  });
  log('evento_processado', { id: evento.id, tipo: evento.tipo, pedidoId: evento.pedidoId });
}

let conexao;
let canal;
async function consumir() {
  while (true) {
    try {
      conexao = await amqp.connect(AMQP_URL);
      conexao.on('error', () => {});
      canal = await conexao.createChannel();
      await canal.assertQueue(FILA, { durable: true });
      await canal.prefetch(1);
      log('consumidor_conectado', { fila: FILA });
      await new Promise((resolve, reject) => {
        conexao.once('close', resolve);
        canal.consume(FILA, async mensagem => {
          if (!mensagem) return;
          let evento;
          try {
            evento = JSON.parse(mensagem.content.toString('utf8'));
            await processarEvento(evento);
            canal.ack(mensagem);
          } catch (erro) {
            log('erro_processar_evento', { motivo: erro.message });
            // Eventos malformados não são reenfileirados indefinidamente.
            if (erro instanceof SyntaxError || erro.message.includes('inválid')) {
              canal.nack(mensagem, false, false);
            } else {
              // Encerrar canal causa nova entrega após reconexão, com pausa.
              await canal.close().catch(() => {});
              await conexao.close().catch(() => {});
            }
          }
        }, { noAck: false }).catch(reject);
      });
    } catch (erro) {
      log('consumidor_indisponivel', { motivo: erro.message });
    } finally {
      canal = null;
      if (conexao) await conexao.close().catch(() => {});
      conexao = null;
    }
    await new Promise(resolve => setTimeout(resolve, 2000));
  }
}

if (process.env.EVENTO_LOCAL_TOKEN) {
  app.post('/interno/eventos', async (req, res) => {
    if (req.get('Authorization') !== 'Bearer ' + process.env.EVENTO_LOCAL_TOKEN) {
      throw new Erro(401, 'Entrega de evento não autorizada.');
    }
    await processarEvento(req.body);
    res.json({ recebido: true });
  });
} else {
  void consumir();
}

iniciar(app);
