import React, { useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { api, categorias, reais } from './api.js';
import { Compra, Acompanhamento, Producao } from './pedidos.jsx';
import './style.css';

function App() {
  const [pedido, setPedido] = useState(() => localStorage.getItem('cantina-ultimo-pedido') || '');
  const [carrinho, setCarrinho] = useState({});
  const [enviando, setEnviando] = useState(false);
  const itens = Object.values(carrinho);
  function quantidade(produto, valor) {
    setCarrinho(atual => {
      const novo = { ...atual };
      if (valor > 0) novo[produto.id] = { produto, quantidade: Math.min(valor, 99) };
      else delete novo[produto.id];
      return novo;
    });
  }
  function confirmar(id) {
    localStorage.setItem('cantina-ultimo-pedido', id);
    setPedido(id);
    setCarrinho({});
    void carregar();
  }
  const [produtos, setProdutos] = useState(null);
  const [erro, setErro] = useState('');
  const [busca, setBusca] = useState('');
  const [categoria, setCategoria] = useState('');

  async function carregar() {
    setErro('');
    try { setProdutos(await api('/produtos')); }
    catch (err) { setErro(err.message); }
  }

  useEffect(() => { void carregar(); }, []);

  const normalizar = texto => texto.toLowerCase().normalize('NFD').replace(/\p{Diacritic}/gu, '');
  const exibidos = produtos?.filter(p =>
    (!categoria || p.categoria === categoria) &&
    normalizar(p.nome).includes(normalizar(busca.trim()))
  );

  return <>
    <header className="cabecalho">
      <div className="barra largura">
        <a className="marca" href="#inicio"><span className="selo">04</span> Cantina</a>
        <nav aria-label="Menu principal"><a href="#cardapio">Cardápio</a> <a href="#carrinho">Carrinho ({itens.length})</a> <a href="#acompanhar">Acompanhar</a> <a href="#producao">Produção</a></nav>
      </div>
    </header>
    <main id="inicio" className="largura">
      <section className="hero">
        <div>
          <h1>Um lanche<br/>no intervalo.</h1>
          <p>Consulte os preços e a disponibilidade dos lanches da cantina.</p>
          <a className="botao" href="#cardapio">Ver cardápio</a>
        </div>
        <img src="/comidas/hamburguer.webp" alt="Ilustração de hambúrguer com queijo e salada" width="720" height="480"/>
      </section>
      <section id="cardapio">
        <h2>Cardápio</h2>
        <div className="filtros">
          <label>Buscar produto<input type="search" value={busca} onChange={e => setBusca(e.target.value)} placeholder="Ex. pão de queijo"/></label>
          <label>Categoria<select value={categoria} onChange={e => setCategoria(e.target.value)}>
            <option value="">Todas</option>{categorias.map(c => <option key={c}>{c}</option>)}
          </select></label>
        </div>
        {erro && <p className="erro" role="alert">{erro} <button onClick={carregar}>Tentar novamente</button></p>}
        {!produtos && !erro && <p role="status">Carregando cardápio…</p>}
        {exibidos?.length === 0 && <p>Nenhum produto encontrado.</p>}
        <div className="grade">
          {exibidos?.map(p => <article className="produto" key={p.id}>
            <img src={'/comidas/' + p.imagem + '.webp'} alt="" width="720" height="480"/>
            <div className="produto-corpo">
              <span className="categoria">{p.categoria}</span>
              <h3>{p.nome}</h3>
              <p>{p.descricao}</p>
              <div className="produto-acao">
                <strong>{reais(p.preco)}</strong>
                <span>{p.estoque ? p.estoque + ' disponíveis' : 'Esgotado'}</span>
                <button type="button" disabled={enviando || (carrinho[p.id]?.quantidade || 0) >= Math.min(p.estoque, 99)}
                  onClick={() => quantidade(p, (carrinho[p.id]?.quantidade || 0) + 1)}
                  aria-label={'Adicionar ' + p.nome}>Adicionar</button>
              </div>
            </div>
          </article>)}
        </div>
      </section>
      <Compra itens={itens} quantidade={quantidade} confirmar={confirmar} enviando={enviando} setEnviando={setEnviando}/>
      <Acompanhamento id={pedido} setId={setPedido}/>
      <Producao/>
    </main>
    <footer><div className="largura">Cantina 04 · Sistemas Distribuídos · IFBA Eunápolis</div></footer>
  </>;
}

createRoot(document.getElementById('root')).render(<App/>);
