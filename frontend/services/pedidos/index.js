import { pool, transacao } from '../../shared/db.js';
import { randomUUID } from 'node:crypto';
import { iniciarPublicador } from './publicador.js';
import { servidor, iniciar, Erro, chamar, uuidValido, validarItens } from '../../shared/http.js';

const app = servidor(pool);
const cardapio = process.env.CARDAPIO_URL;
if (!cardapio) throw new Error('CARDAPIO_URL precisa estar configurada.');

function validarId(id) {
  if (!uuidValido(id)) throw new Erro(400, 'Identificador de pedido inválido.');
  return id;
}

function respostaPedido(pedido) {
  return {
    id: pedido.id,
    estado: pedido.estado,
    itens: pedido.itens_confirmados ?? pedido.itens,
    totalCentavos: pedido.total_centavos,
    erro: pedido.erro,
    criadoEm: pedido.criado_em,
    atualizadoEm: pedido.atualizado_em
  };
}

async function buscarPedido(id) {
  const { rows } = await pool.query('SELECT * FROM pedidos WHERE id=$1', [id]);
  if (!rows.length) throw new Erro(404, 'Pedido não encontrado.');
  return rows[0];
}

// Idempotency-Key é um UUID fornecido pelo chamador. O mesmo ID e os mesmos
// itens podem ser reenviados sem gerar uma segunda reserva de estoque.
app.post('/pedidos', async (req, res) => {
  const id = validarId(req.get('Idempotency-Key'));
  const itens = validarItens(req.body?.itens);
  const assinatura = JSON.stringify(itens);

  const insercao = await pool.query(
    `INSERT INTO pedidos(id,itens) VALUES ($1,$2::jsonb)
     ON CONFLICT (id) DO NOTHING RETURNING id`,
    [id, assinatura]
  );
  const novo = insercao.rowCount > 0;
  let pedido = await buscarPedido(id);

  if (JSON.stringify(validarItens(pedido.itens)) !== assinatura) {
    throw new Erro(409, 'Esta chave de idempotência já foi usada para outro pedido.');
  }
  if (pedido.estado === 'rejeitado') throw new Erro(409, pedido.erro || 'Pedido rejeitado.');
  if (pedido.estado !== 'pendente') {
    return res.status(200).json(respostaPedido(pedido));
  }

  let reserva;
  try {
    reserva = await chamar(cardapio, '/estoque/reservas', 'POST', { pedidoId: id, itens });
  } catch (err) {
    // Uma falha de rede deixa o pedido pendente. Reenviar a MESMA chave
    // permite recuperar uma reserva feita antes do timeout.
    if (err.status === 404 || err.status === 409 || err.status === 422) {
      await pool.query(
        `UPDATE pedidos SET estado='rejeitado', erro=$2, atualizado_em=now()
         WHERE id=$1 AND estado='pendente'`, [id, err.message]
      );
    }
    throw err;
  }

  // Confirmar o pedido e gravar o evento na MESMA transação do banco Pedidos.
  // Se o RabbitMQ estiver indisponível, o publicador enviará depois.
  await transacao(async conn => {
    const atualizado = await conn.query(
      `UPDATE pedidos SET estado='confirmado', itens_confirmados=$2::jsonb,
       total_centavos=$3, atualizado_em=now()
       WHERE id=$1 AND estado='pendente' RETURNING id`,
      [id, JSON.stringify(reserva.itens), reserva.totalCentavos]
    );
    if (!atualizado.rowCount) return;
    await conn.query(
      `INSERT INTO outbox_pedidos (id, pedido_id, tipo, payload)
       VALUES ($1,$2,'PedidoConfirmado',$3::jsonb)
       ON CONFLICT (pedido_id, tipo) DO NOTHING`,
      [randomUUID(), id, JSON.stringify({ itens: reserva.itens, totalCentavos: reserva.totalCentavos })]
    );
  });
  pedido = await buscarPedido(id);
  res.status(novo ? 201 : 200).json(respostaPedido(pedido));
});

app.get('/pedidos', async (_req, res) => {
  const { rows } = await pool.query('SELECT * FROM pedidos ORDER BY criado_em DESC LIMIT 50');
  res.json(rows.map(respostaPedido));
});

app.get('/pedidos/:id', async (req, res) => {
  res.json(respostaPedido(await buscarPedido(validarId(req.params.id))));
});

// O estado cancelando permite retentar a operação se o Cardápio cair.
// A liberação de estoque do Cardápio também é idempotente.
app.post('/pedidos/:id/cancelar', async (req, res) => {
  const id = validarId(req.params.id);
  await pool.query(
    `UPDATE pedidos SET estado='cancelando', atualizado_em=now()
     WHERE id=$1 AND estado='confirmado'`, [id]
  );
  const pedido = await buscarPedido(id);
  if (pedido.estado === 'cancelado') return res.json(respostaPedido(pedido));
  if (pedido.estado !== 'cancelando') {
    throw new Erro(409, 'Somente pedidos confirmados podem ser cancelados.');
  }
  await chamar(cardapio, `/estoque/reservas/${id}/liberar`, 'POST');
  await transacao(async conn => {
    const atualizado = await conn.query(
      `UPDATE pedidos SET estado='cancelado', atualizado_em=now()
       WHERE id=$1 AND estado='cancelando' RETURNING id`, [id]
    );
    if (!atualizado.rowCount) return;
    await conn.query(
      `INSERT INTO outbox_pedidos (id, pedido_id, tipo, payload)
       VALUES ($1,$2,'PedidoCancelado',$3::jsonb)
       ON CONFLICT (pedido_id, tipo) DO NOTHING`,
      [randomUUID(), id, JSON.stringify({})]
    );
  });
  res.json(respostaPedido(await buscarPedido(id)));
});

iniciar(app);
iniciarPublicador(pool);
