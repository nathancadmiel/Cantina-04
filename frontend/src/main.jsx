import React, { useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { api, categorias, reais } from './api.js';
import './style.css';

function App() {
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
        <nav aria-label="Menu principal"><a href="#cardapio">Cardápio</a></nav>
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
              </div>
            </div>
          </article>)}
        </div>
      </section>
    </main>
    <footer><div className="largura">Cantina 04 · Sistemas Distribuídos · IFBA Eunápolis</div></footer>
  </>;
}

createRoot(document.getElementById('root')).render(<App/>);
