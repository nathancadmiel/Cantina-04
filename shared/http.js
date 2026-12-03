import express from 'express';

export class Erro extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

export function log(evento, dados = {}) {
  console.log(JSON.stringify({ hora: new Date().toISOString(), evento, ...dados }));
}

export function servidor(pool) {
  const app = express();
  app.disable('x-powered-by');
  app.use((req, res, next) => {
    res.on('finish', () => log('HTTP', { metodo: req.method, rota: req.path, status: res.statusCode }));
    next();
  });
  app.use(express.json({ limit: '48kb' }));
  app.get('/health', async (_, res) => {
    if (pool) {
      try { await pool.query('SELECT 1'); }
      catch { throw new Erro(503, 'Banco temporariamente indisponível.'); }
    }
    res.json({ status: 'ok' });
  });
  return app;
}

export function iniciar(app, porta = process.env.PORT || 3000) {
  app.use((_, res) => res.status(404).json({ erro: 'Rota inexistente.' }));
  app.use((err, req, res, next) => {
    if (res.headersSent) return next(err);
    const status = err.status >= 400 && err.status < 600 ? err.status : 500;
    if (status >= 500) log('erro', { rota: req.path, motivo: err.message });
    res.status(status).json({ erro: err instanceof Erro ? err.message : status === 400 ? 'JSON inválido.' : 'Falha ao processar a solicitação.' });
  });
  const host = process.env.BIND_HOST || '0.0.0.0';
  return app.listen(Number(porta), host, () => log('servidor_iniciado', { porta, host }));
}

export async function chamar(base, caminho, method = 'GET', body, headers = {}) {
  let res, dados;
  try {
    res = await fetch(base + caminho, {
      method, signal: AbortSignal.timeout(3500),
      headers: { 'Content-Type': 'application/json', ...headers },
      body: body === undefined ? undefined : JSON.stringify(body)
    });
    dados = await res.json();
  } catch {
    throw new Erro(503, 'Serviço temporariamente indisponível. Tente novamente.');
  }
  if (!res.ok) throw new Erro(res.status, dados.erro || 'Falha na comunicação.');
  return dados;
}

export const fluxo = ['confirmado', 'em_preparo', 'pronto', 'retirado'];
export const uuidValido = valor => typeof valor === 'string' && /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(valor);

export function validarItens(itens) {
  if (!Array.isArray(itens) || itens.length < 1 || itens.length > 30) {
    throw new Erro(400, 'Selecione de 1 a 30 produtos.');
  }
  const ids = new Set();
  return itens.map(item => {
    const { produtoId, quantidade } = item || {};
    if (!Number.isSafeInteger(produtoId) || produtoId < 1 || produtoId > 2147483647 ||
        !Number.isInteger(quantidade) || quantidade < 1 || quantidade > 99 || ids.has(produtoId)) {
      throw new Erro(400, 'Informe produtos distintos e quantidades entre 1 e 99.');
    }
    ids.add(produtoId);
    return { produtoId, quantidade };
  }).sort((a, b) => a.produtoId - b.produtoId);
}
