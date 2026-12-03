import { pool, transacao } from '../../shared/db.js';
import { servidor, iniciar, Erro, uuidValido, validarItens } from '../../shared/http.js';


const app = servidor(pool);
const imagens = ['coxinha','pastel','hamburguer','misto','pao','bolo','suco','refri','cafe'];
const categorias = ['Salgados','Lanches','Doces','Bebidas'];

app.get('/produtos', async (req, res) => {
  const { rows } = await pool.query('SELECT * FROM produtos WHERE ativo OR $1 ORDER BY id', [req.query.todos === '1']);
  res.json(rows);
});

function dadosProduto(body) {
  const { nome, categoria, descricao, preco, estoque, imagem, ativo = true } = body || {};
  if (typeof nome !== 'string' || !nome.trim() || nome.length > 100 ||
      typeof descricao !== 'string' || !descricao.trim() || descricao.length > 250 ||
      !imagens.includes(imagem) || !categorias.includes(categoria) ||
      !Number.isInteger(preco) || preco < 1 || preco > 1000000 ||
      !Number.isInteger(estoque) || estoque < 0 || estoque > 1000000 || typeof ativo !== 'boolean') {
    throw new Erro(400, 'Confira nome, descrição, categoria, imagem, preço e estoque.');
  }
  return [nome.trim(), categoria, descricao.trim(), preco, estoque, imagem, ativo];
}

app.post('/produtos', async (req, res) => {
  const { rows } = await pool.query(
    'INSERT INTO produtos(nome,categoria,descricao,preco,estoque,imagem,ativo) VALUES ($1,$2,$3,$4,$5,$6,$7) RETURNING *',
    dadosProduto(req.body)
  );
  res.status(201).json(rows[0]);
});

app.put('/produtos/:id', async (req, res) => {
  const id = Number(req.params.id);
  const antes = req.body?.estoqueAnterior;
  if (!Number.isInteger(id) || id < 1 || id > 2147483647 || !Number.isInteger(antes) || antes < 0 || antes > 2147483647) {
    throw new Erro(400, 'Produto ou estoque anterior inválido.');
  }
  const { rows } = await pool.query(
    'UPDATE produtos SET nome=$1,categoria=$2,descricao=$3,preco=$4,estoque=$5,imagem=$6,ativo=$7 WHERE id=$8 AND estoque=$9 RETURNING *',
    [...dadosProduto(req.body), id, antes]
  );
  if (!rows.length) {
    const atual = await pool.query('SELECT id FROM produtos WHERE id=$1', [id]);
    if (!atual.rowCount) throw new Erro(404, 'Produto não encontrado.');
    throw new Erro(409, 'O estoque mudou. Atualize a lista antes de editar.');
  }
  res.json(rows[0]);
});


// Reserva transacional: cada UPDATE bloqueia o produto e só desconta estoque
// quando ainda há unidades suficientes. IDs ordenados evitam deadlock.
app.post('/estoque/reservas', async (req, res) => {
  const id = req.body?.pedidoId;
  if (!uuidValido(id)) throw new Erro(400, 'pedidoId deve ser um UUID.');
  const itens = validarItens(req.body?.itens);
  const assinatura = JSON.stringify(itens);

  const resultado = await transacao(async conn => {
    const criado = await conn.query(
      `INSERT INTO reservas_estoque(pedido_id, assinatura)
       VALUES ($1,$2) ON CONFLICT (pedido_id) DO NOTHING RETURNING pedido_id`,
      [id, assinatura]
    );
    if (!criado.rowCount) {
      const { rows } = await conn.query(
        'SELECT * FROM reservas_estoque WHERE pedido_id=$1', [id]
      );
      const anterior = rows[0];
      if (!anterior || anterior.assinatura !== assinatura) {
        throw new Erro(409, 'Identificador já utilizado com itens diferentes.');
      }
      if (anterior.estado !== 'reservada') {
        throw new Erro(409, 'A reserva deste pedido já foi liberada.');
      }
      return { novo: false, valor: {
        pedidoId: id, estado: 'reservada', itens: anterior.itens,
        totalCentavos: anterior.total_centavos
      }};
    }

    const confirmados = [];
    let total = 0;
    for (const item of itens) {
      const { rows } = await conn.query(
        `UPDATE produtos SET estoque = estoque - $1
         WHERE id=$2 AND ativo AND estoque >= $1
         RETURNING id, nome, preco`,
        [item.quantidade, item.produtoId]
      );
      if (!rows.length) {
        const existe = await conn.query('SELECT id FROM produtos WHERE id=$1', [item.produtoId]);
        if (!existe.rowCount) throw new Erro(404, `Produto ${item.produtoId} não encontrado.`);
        throw new Erro(409, `Estoque indisponível para o produto ${item.produtoId}.`);
      }
      const produto = rows[0];
      const subtotalCentavos = produto.preco * item.quantidade;
      total += subtotalCentavos;
      if (!Number.isSafeInteger(total) || total > 2147483647) {
        throw new Erro(422, 'Total do pedido excede o limite permitido.');
      }
      confirmados.push({ produtoId: produto.id, nome: produto.nome,
        quantidade: item.quantidade, precoCentavos: produto.preco, subtotalCentavos });
    }
    await conn.query(
      `UPDATE reservas_estoque SET itens=$2::jsonb, total_centavos=$3 WHERE pedido_id=$1`,
      [id, JSON.stringify(confirmados), total]
    );
    return { novo: true, valor: { pedidoId: id, estado: 'reservada',
      itens: confirmados, totalCentavos: total }};
  });
  res.status(resultado.novo ? 201 : 200).json(resultado.valor);
});

app.get('/estoque/reservas/:pedidoId', async (req, res) => {
  if (!uuidValido(req.params.pedidoId)) throw new Erro(400, 'Identificador inválido.');
  const { rows } = await pool.query(
    'SELECT pedido_id, estado, itens, total_centavos FROM reservas_estoque WHERE pedido_id=$1',
    [req.params.pedidoId]
  );
  if (!rows.length) throw new Erro(404, 'Reserva não encontrada.');
  res.json({ pedidoId: rows[0].pedido_id, estado: rows[0].estado,
    itens: rows[0].itens, totalCentavos: rows[0].total_centavos });
});

app.post('/estoque/reservas/:pedidoId/liberar', async (req, res) => {
  const id = req.params.pedidoId;
  if (!uuidValido(id)) throw new Erro(400, 'Identificador inválido.');
  const resultado = await transacao(async conn => {
    const { rows } = await conn.query(
      `UPDATE reservas_estoque SET estado='liberada'
       WHERE pedido_id=$1 AND estado='reservada' RETURNING itens`, [id]
    );
    if (!rows.length) {
      const anterior = await conn.query('SELECT estado FROM reservas_estoque WHERE pedido_id=$1', [id]);
      if (!anterior.rowCount) throw new Erro(404, 'Reserva não encontrada.');
      return { pedidoId: id, estado: 'liberada' };
    }
    for (const item of rows[0].itens) {
      await conn.query('UPDATE produtos SET estoque=estoque+$1 WHERE id=$2',
        [item.quantidade, item.produtoId]);
    }
    return { pedidoId: id, estado: 'liberada' };
  });
  res.json(resultado);
});

iniciar(app);
