export const categorias = ['Salgados', 'Lanches', 'Doces', 'Bebidas'];
export const reais = centavos => new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(centavos / 100);

export async function api(rota, { method = 'GET', body, chave, signal } = {}) {
  const resposta = await fetch('/api' + rota, {
    method, signal,
    headers: { ...(body && { 'Content-Type': 'application/json' }), ...(chave && { 'Idempotency-Key': chave }) },
    body: body ? JSON.stringify(body) : undefined
  });
  const dados = await resposta.json();
  if (!resposta.ok) throw Object.assign(new Error(dados.erro || 'Falha na operação.'), { status: resposta.status });
  return dados;
}
