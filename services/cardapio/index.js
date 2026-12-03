import { pool } from '../../shared/db.js';
import { servidor, iniciar, Erro } from '../../shared/http.js';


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

iniciar(app);
