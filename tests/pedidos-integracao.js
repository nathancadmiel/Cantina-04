// Teste de integração (executar DEPOIS de "npm run local").
// Usa somente bibliotecas nativas do Node.js e uma base de desenvolvimento.
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';

const base = process.env.TEST_BASE_URL || 'http://127.0.0.1:8080';

async function req(metodo, rota, corpo, chave) {
  const res = await fetch(base + rota, {
    method: metodo,
    headers: { ...(corpo !== undefined && { 'Content-Type': 'application/json' }),
      ...(chave && { 'Idempotency-Key': chave }) },
    body: corpo === undefined ? undefined : JSON.stringify(corpo),
    signal: AbortSignal.timeout(12000)
  });
  const dados = await res.json();
  return { status: res.status, dados };
}

const produtosCriados = [];
async function produto(estoque, nome) {
  const resposta = await req('POST', '/api/produtos', {
    nome: `TESTE ${nome} ${randomUUID().slice(0, 8)}`,
    categoria: 'Salgados', descricao: 'Produto fictício para integração de pedidos.',
    preco: 199, estoque, imagem: 'pao', ativo: true
  });
  assert.equal(resposta.status, 201, JSON.stringify(resposta.dados));
  produtosCriados.push(resposta.dados.id);
  return resposta.dados;
}
async function consultar(id) {
  const resultado = await req('GET', '/api/produtos?todos=1');
  assert.equal(resultado.status, 200);
  return resultado.dados.find(produto => produto.id === id);
}
async function desativarProdutos() {
  for (const id of produtosCriados) {
    const p = await consultar(id);
    await req('PUT', '/api/produtos/' + id, {
      nome: p.nome, categoria: p.categoria, descricao: p.descricao,
      preco: p.preco, estoque: p.estoque, estoqueAnterior: p.estoque,
      imagem: p.imagem, ativo: false
    });
  }
}

try {
  const health = await req('GET', '/health');
  assert.equal(health.status, 200);
  const p = await produto(1, 'concorrencia');
  const dados = { itens: [{ produtoId: p.id, quantidade: 1 }] };
  const chaves = [randomUUID(), randomUUID()];

  // Duas solicitações simultâneas disputam a última unidade disponível.
  const tentativas = await Promise.all(chaves.map(chave => req('POST', '/api/pedidos', dados, chave)));
  assert.deepEqual(tentativas.map(x => x.status).sort(), [201, 409],
    'Somente uma compra da última unidade deve ser confirmada.');
  assert.equal((await consultar(p.id)).estoque, 0);
  console.log('OK: concorrência - uma confirmação, um conflito e estoque zero.');

  const indice = tentativas.findIndex(x => x.status === 201);
  const idPedido = tentativas[indice].dados.id;
  const repetir = await req('POST', '/api/pedidos', dados, chaves[indice]);
  assert.equal(repetir.status, 200);
  assert.equal(repetir.dados.id, idPedido);
  assert.equal((await consultar(p.id)).estoque, 0);
  console.log('OK: idempotência - mesma chave não descontou estoque novamente.');

  const cancelado = await req('POST', `/api/pedidos/${idPedido}/cancelar`);
  assert.equal(cancelado.status, 200);
  assert.equal(cancelado.dados.estado, 'cancelado');
  assert.equal((await consultar(p.id)).estoque, 1);
  const canceladoNovamente = await req('POST', `/api/pedidos/${idPedido}/cancelar`);
  assert.equal(canceladoNovamente.status, 200);
  assert.equal((await consultar(p.id)).estoque, 1);
  console.log('OK: cancelamento e reenvio - estoque recuperado uma única vez.');

  const p1 = await produto(2, 'rollback A');
  const p2 = await produto(1, 'rollback B');
  const falhou = await req('POST', '/api/pedidos', { itens: [
    { produtoId: p1.id, quantidade: 1 }, { produtoId: p2.id, quantidade: 2 }
  ]}, randomUUID());
  assert.equal(falhou.status, 409);
  assert.equal((await consultar(p1.id)).estoque, 2);
  assert.equal((await consultar(p2.id)).estoque, 1);
  console.log('OK: transação - reserva parcial foi desfeita quando um produto faltou.');
  console.log('\nTodos os testes de Pedidos foram aprovados.');
} catch (erro) {
  console.error('\nFalha no teste:', erro);
  process.exitCode = 1;
} finally {
  try { await desativarProdutos(); }
  catch (e) { console.error('Não foi possível desativar um produto de teste:', e.message); }
}
