// Teste de integração executado com RabbitMQ e os quatro processos locais ativos.
// Cria um pedido real de teste e verifica o registro assíncrono em Produção.
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';

const base = process.env.TEST_BASE_URL || 'http://127.0.0.1:8080';
const pausar = ms => new Promise(resolve => setTimeout(resolve, ms));

async function chamar(metodo, caminho, corpo, chave) {
  const resposta = await fetch(base + caminho, {
    method: metodo,
    headers: {
      ...(corpo !== undefined && { 'Content-Type': 'application/json' }),
      ...(chave && { 'Idempotency-Key': chave })
    },
    body: corpo === undefined ? undefined : JSON.stringify(corpo),
    signal: AbortSignal.timeout(10000)
  });
  return { status: resposta.status, dados: await resposta.json() };
}

async function aguardarEstado(id, esperado) {
  for (let tentativa = 0; tentativa < 25; tentativa++) {
    const resposta = await chamar('GET', `/api/producao/pedidos/${id}`);
    if (resposta.status === 200 && resposta.dados.estado === esperado) return resposta.dados;
    await pausar(1000);
  }
  throw new Error(`Produção não registrou o estado '${esperado}' dentro de 25 segundos.`);
}

let produto;
try {
  const criado = await chamar('POST', '/api/produtos', {
    nome: `TESTE EVENTO ${randomUUID().slice(0, 8)}`,
    categoria: 'Salgados', descricao: 'Produto fictício de teste da mensageria.',
    preco: 399, estoque: 2, imagem: 'pao', ativo: true
  });
  assert.equal(criado.status, 201, JSON.stringify(criado.dados));
  produto = criado.dados;

  const chave = randomUUID();
  const pedido = await chamar('POST', '/api/pedidos', {
    itens: [{ produtoId: produto.id, quantidade: 1 }]
  }, chave);
  assert.equal(pedido.status, 201, JSON.stringify(pedido.dados));
  assert.equal(pedido.dados.estado, 'confirmado');
  console.log('OK: pedido confirmado normalmente.');

  const recebido = await aguardarEstado(pedido.dados.id, 'recebido');
  assert.equal(recebido.totalCentavos, 399);
  console.log('OK: evento PedidoConfirmado entregue ao microsserviço Produção.');

  const avancado = await chamar('POST', `/api/producao/pedidos/${pedido.dados.id}/avancar`);
  assert.equal(avancado.status, 200);
  assert.equal(avancado.dados.estado, 'em_preparo');
  console.log('OK: Produção alterou o próprio estado sem acessar o banco Pedidos.');

  const cancelamento = await chamar('POST', `/api/pedidos/${pedido.dados.id}/cancelar`);
  assert.equal(cancelamento.status, 200);
  await aguardarEstado(pedido.dados.id, 'cancelado');
  console.log('OK: evento PedidoCancelado processado.');
  console.log('\nTeste básico de mensageria aprovado.');
} catch (erro) {
  console.error('\nFalha na integração da mensageria:', erro);
  process.exitCode = 1;
} finally {
  if (produto) {
    try {
      const encontrado = await chamar('GET', '/api/produtos?todos=1');
      const atual = encontrado.dados.find(item => item.id === produto.id);
      if (atual) await chamar('PUT', `/api/produtos/${produto.id}`, {
        nome: atual.nome, descricao: atual.descricao, categoria: atual.categoria,
        preco: atual.preco, estoque: atual.estoque, estoqueAnterior: atual.estoque,
        imagem: atual.imagem, ativo: false
      });
    } catch (erro) {
      console.error('Não foi possível desativar produto de teste:', erro.message);
    }
  }
}
