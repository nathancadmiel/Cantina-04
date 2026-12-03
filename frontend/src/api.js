export const categorias = ['Salgados', 'Lanches', 'Doces', 'Bebidas'];
export const reais = centavos => new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(centavos / 100);

export async function api(rota) {
  const resposta = await fetch('/api' + rota);
  const dados = await resposta.json();
  if (!resposta.ok) throw new Error(dados.erro || 'Falha ao consultar o cardápio.');
  return dados;
}
