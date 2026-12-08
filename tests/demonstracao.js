import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { setTimeout as esperar } from 'node:timers/promises';

export async function demonstrar(controle, base) {
  async function api(caminho, method = 'GET', body, chave) {
    const resposta = await fetch(base + caminho, {
      method, signal: AbortSignal.timeout(10000),
      headers: {
        ...(body && { 'Content-Type': 'application/json' }),
        ...(chave && { 'Idempotency-Key': chave })
      },
      body: body ? JSON.stringify(body) : undefined
    });
    return { status: resposta.status, dados: await resposta.json() };
  }

  async function aguardar(consulta, validar) {
    for (let tentativa = 0; tentativa < 40; tentativa++) {
      const resposta = await consulta().catch(() => null);
      if (resposta && validar(resposta)) return resposta.dados;
      await esperar(800);
    }
    assert.fail('O serviço ou estado esperado não foi alcançado.');
  }

  const idsProdutos = [];
  async function criarProduto(estoque) {
    const item = await api('/api/produtos', 'POST', {
      nome: 'TESTE DEMONSTRAÇÃO ' + randomUUID().slice(0, 8),
      descricao: 'Produto fictício para os testes demonstrativos.',
      categoria: 'Salgados', preco: 325, imagem: 'pao', estoque
    });
    assert.equal(item.status, 201);
    idsProdutos.push(item.dados.id);
    return item.dados.id;
  }

  const comprar = (produtoId, chave = randomUUID()) => api('/api/pedidos', 'POST', {
    itens: [{ produtoId, quantidade: 1 }]
  }, chave);
  const pedido = id => api('/api/pedidos/' + id);
  const ficha = id => api('/api/producao/pedidos/' + id);
  const produtos = () => api('/api/produtos');
  const ids = ['gateway', 'pedidos', 'producao'];
  const ok = r => r.status === 200;

  try {
    await aguardar(produtos, ok);
    const idProduto = await criarProduto(2);
    const chave = randomUUID();
    const compra = await comprar(idProduto, chave);
    assert.equal(compra.status, 201);
    assert.equal(compra.dados.totalCentavos, 325);
    const replay = await comprar(idProduto, chave);
    assert.equal(replay.status, 200);
    assert.equal(replay.dados.id, compra.dados.id);
    assert.equal((await produtos()).dados.find(p => p.id === idProduto).estoque, 1);
    console.log('1 Integração: HTTP 201, preço do Cardápio e uma única reserva após reenvio.', compra.dados.id);

    await controle.parar('producao');
    let pendente;
    try {
      pendente = await comprar(idProduto);
      assert.equal(pendente.status, 201);
      assert.equal((await pedido(pendente.dados.id)).dados.estado, 'confirmado');
      assert.equal((await ficha(pendente.dados.id)).status, 503);
      console.log('2 Falha isolada: compra confirmada com Produção indisponível.', pendente.dados.id);
    } finally { await controle.ligar('producao'); }

    const id = pendente.dados.id;
    await aguardar(() => ficha(id), r => r.status === 200 && r.dados.estado === 'recebido');
    console.log('3 Recuperação: ficha pendente recebida após o retorno da Produção.', id);

    const exclusivo = await criarProduto(1);
    const simultaneos = await Promise.all([comprar(exclusivo), comprar(exclusivo)]);
    assert.deepEqual(simultaneos.map(r => r.status).sort(), [201,409]);
    assert.equal((await produtos()).dados.find(p => p.id === exclusivo).estoque, 0);
    console.log('4 Concorrência: HTTP 201 e HTTP 409, estoque final 0.');

    const anteriores = await controle.identidades(ids);
    await controle.parar('cardapio');
    try {
      assert.equal((await produtos()).status, 503);
      assert.equal((await pedido(id)).status, 200);
      assert.equal((await ficha(id)).status, 200);
    } finally { await controle.ligar('cardapio'); }
    await aguardar(produtos, ok);
    assert.deepEqual(await controle.identidades(ids), anteriores);
    console.log('5 Independência: os demais serviços mantiveram as mesmas execuções.');

    await controle.reiniciarTodos();
    await aguardar(() => ficha(id), ok);
    assert.equal((await pedido(id)).dados.id, id);
    assert.equal((await produtos()).dados.find(p => p.id === exclusivo).estoque, 0);
    console.log('6 Persistência: produto, pedido e ficha após o reinício.');

    for (const estado of ['em_preparo', 'pronto', 'retirado']) {
      const atualizado = await api('/api/producao/pedidos/' + id + '/avancar', 'POST');
      assert.equal(atualizado.status, 200);
      assert.equal(atualizado.dados.estado, estado);
    }
    console.log('Extra: ficha avançou de recebida até retirada.');
  } finally {
    const lista = await api('/api/produtos?todos=1').catch(() => null);
    for (const item of lista?.status === 200 ? lista.dados.filter(p => idsProdutos.includes(p.id)) : []) {
      await api('/api/produtos/' + item.id, 'PUT', { ...item, estoqueAnterior: item.estoque, ativo: false }).catch(() => {});
    }
  }
}
