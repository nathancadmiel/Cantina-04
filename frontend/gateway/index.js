import express from 'express';
import { servidor, iniciar, Erro } from '../shared/http.js';

const app = servidor();

async function encaminhar(req, res, base, caminho) {
  let remoto, dados;
  try {
    remoto = await fetch(base + caminho, {
      method: req.method,
      signal: AbortSignal.timeout(8500),
      headers: {
        'Content-Type': 'application/json',
        ...(req.get('Idempotency-Key') && { 'Idempotency-Key': req.get('Idempotency-Key') })
      },
      body: req.body === undefined ? undefined : JSON.stringify(req.body)
    });
    dados = await remoto.json();
  } catch {
    throw new Erro(503, 'Serviço temporariamente indisponível. Tente novamente.');
  }
  res.status(remoto.status).json(dados);
}

for (const [recurso, base, rotas] of [
  ['produtos', process.env.CARDAPIO_URL, [['get',''],['post',''],['put','/:id']]],
  ['pedidos', process.env.PEDIDOS_URL, [['get',''],['post',''],['get','/:id'],['post','/:id/cancelar']]],
  ['producao/pedidos', process.env.PRODUCAO_URL, [['get',''],['get','/:id'],['post','/:id/avancar']]]
]) {
  for (const [metodo, sufixo] of rotas) {
    app[metodo]('/api/' + recurso + sufixo, (req, res) => {
      return encaminhar(req, res, base, req.url.slice(4));
    });
  }
}

app.use(express.static('dist'));
iniciar(app);
