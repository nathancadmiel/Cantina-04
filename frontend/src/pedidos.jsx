import React, { useEffect, useRef, useState } from 'react';
import { api, reais } from './api.js';

const estados = {
  pendente: 'Pendente', confirmado: 'Confirmado', recebido: 'Recebido pela Produção',
  em_preparo: 'Em preparo', pronto: 'Pronto para retirada', retirado: 'Retirado',
  cancelando: 'Cancelando', cancelado: 'Cancelado', rejeitado: 'Rejeitado'
};

export function Compra({ itens, quantidade, confirmar, enviando, setEnviando }) {
  const tentativa = useRef(null);
  const [erro, setErro] = useState('');
  const [aviso, setAviso] = useState('');

  async function enviar(event) {
    event.preventDefault();
    if (enviando) return;
    const body = { itens: itens.map(({ produto, quantidade }) => ({ produtoId: produto.id, quantidade })) };
    const assinatura = JSON.stringify(body);
    if (tentativa.current?.assinatura !== assinatura) tentativa.current = { assinatura, chave: crypto.randomUUID() };
    setEnviando(true);
    setErro('');
    setAviso('');
    try {
      const pedido = await api('/pedidos', { method: 'POST', body, chave: tentativa.current.chave });
      tentativa.current = null;
      confirmar(pedido.id);
      setAviso('Pedido confirmado. Confira o código e o status em Acompanhar.');
    } catch (err) {
      setErro(err.message + (err.status >= 500 || !err.status ? ' Para retentar, confirme novamente com os mesmos itens.' : ''));
    } finally { setEnviando(false); }
  }

  const total = itens.reduce((soma, item) => soma + item.produto.preco * item.quantidade, 0);
  return <section id="carrinho" className="operacao">
    <h2>Carrinho</h2>
    {itens.length ? <form onSubmit={enviar}>
      <ul className="lista-pedidos">{itens.map(item => <li key={item.produto.id}>
        <span>{item.quantidade} × {item.produto.nome}</span>
        <div className="acoes">
          <button type="button" disabled={enviando} onClick={() => quantidade(item.produto, item.quantidade - 1)} aria-label={'Diminuir ' + item.produto.nome}>−</button>
          <button type="button" disabled={enviando || item.quantidade >= Math.min(item.produto.estoque, 99)}
            onClick={() => quantidade(item.produto, item.quantidade + 1)} aria-label={'Aumentar ' + item.produto.nome}>+</button>
        </div>
      </li>)}</ul>
      <p>Total estimado <strong>{reais(total)}</strong></p>
      <button className="botao" disabled={enviando}>{enviando ? 'Confirmando…' : 'Confirmar pedido'}</button>
    </form> : <p>Selecione os itens no cardápio.</p>}
    {erro && <p className="erro" role="alert">{erro}</p>}
    {aviso && <p role="status">{aviso} <a href="#acompanhar">Acompanhar pedido</a></p>}
  </section>;
}

function useConsulta(carregar, intervalo = 3500) {
  const [resultado, setResultado] = useState({});
  useEffect(() => {
    const controle = new AbortController();
    let timer;
    async function atualizar() {
      try {
        const dados = await carregar(controle.signal);
        if (!controle.signal.aborted) setResultado({ dados });
      } catch (err) {
        if (!controle.signal.aborted) setResultado({ erro: err.message });
      } finally {
        if (!controle.signal.aborted) timer = setTimeout(atualizar, intervalo);
      }
    }
    void atualizar();
    return () => { controle.abort(); clearTimeout(timer); };
  }, [carregar, intervalo]);
  return resultado;
}

function StatusPedido({ id }) {
  const consultar = React.useCallback(async signal => {
    const pedido = await api('/pedidos/' + id, { signal });
    if (pedido.estado !== 'confirmado') return { pedido };
    try {
      return { pedido, ficha: await api('/producao/pedidos/' + id, { signal }) };
    } catch (err) {
      if (![404,503].includes(err.status)) throw err;
      return { pedido, aguardando: err.status === 404 };
    }
  }, [id]);
  const { dados, erro } = useConsulta(consultar);
  if (erro) return <p className="erro" role="alert">{erro}</p>;
  if (!dados) return <p role="status">Consultando pedido…</p>;
  const { pedido, ficha, aguardando } = dados;
  return <div className="ficha-pedido">
    <p>Identificador para retirada</p>
    <p><code>{pedido.id}</code></p>
    <strong aria-live="polite">{estados[ficha?.estado || pedido.estado]}</strong>
    {pedido.estado === 'confirmado' && !ficha && <p>{aguardando ? 'Aguardando ficha de preparo.' : 'Sem atualização da Produção no momento.'}</p>}
    {pedido.totalCentavos != null && <p>Total confirmado {reais(pedido.totalCentavos)}</p>}
    <Itens itens={pedido.itens}/>
  </div>;
}

function Itens({ itens }) {
  return itens?.length > 0 && <ul>{itens.map(item => <li key={item.produtoId}>{item.quantidade} × {item.nome || 'Produto ' + item.produtoId}</li>)}</ul>;
}

export function Acompanhamento({ id, setId }) {
  const [busca, setBusca] = useState('');
  return <section id="acompanhar" className="operacao">
    <h2>Acompanhar pedido</h2>
    <form className="acoes" onSubmit={e => { e.preventDefault(); setId(busca.trim().toLowerCase()); }}>
      <label>Identificador do pedido<input required value={busca} onChange={e => setBusca(e.target.value)} maxLength={36}
        pattern="[0-9A-Fa-f]{8}-[0-9A-Fa-f]{4}-[0-9A-Fa-f]{4}-[0-9A-Fa-f]{4}-[0-9A-Fa-f]{12}"/></label>
      <button className="botao">Consultar</button>
    </form>
    {id && <StatusPedido key={id} id={id}/>}
  </section>;
}

export function Producao() {
  const consultar = React.useCallback(signal => api('/producao/pedidos', { signal }), []);
  const [revisao, setRevisao] = useState(0);
  return <section id="producao" className="operacao">
    <h2>Fila de preparo</h2>
    <ListaProducao key={revisao} consultar={consultar} atualizar={() => setRevisao(n => n + 1)}/>
  </section>;
}

function ListaProducao({ consultar, atualizar }) {
  const { dados, erro } = useConsulta(consultar);
  const [ocupado, setOcupado] = useState(false);
  const [erroAcao, setErroAcao] = useState('');
  const botoes = { recebido: 'Iniciar preparo', em_preparo: 'Marcar como pronto', pronto: 'Registrar retirada' };
  async function avancar(id) {
    setOcupado(true);
    setErroAcao('');
    try {
      await api('/producao/pedidos/' + id + '/avancar', { method: 'POST' });
      atualizar();
    } catch (err) { setErroAcao(err.message); }
    finally { setOcupado(false); }
  }
  return <>
    {erro && <p className="erro" role="alert">{erro}</p>}
    {erroAcao && <p className="erro" role="alert">{erroAcao}</p>}
    {!dados && !erro && <p role="status">Consultando a fila…</p>}
    {dados?.length === 0 && <p>Nenhum pedido recebido.</p>}
    {dados?.map(ficha => <article className="ficha-pedido" key={ficha.pedidoId}>
      <strong>{estados[ficha.estado]}</strong>
      <p><code>{ficha.pedidoId}</code></p>
      <Itens itens={ficha.itens}/>
      {botoes[ficha.estado] && <button className="botao" disabled={ocupado} onClick={() => avancar(ficha.pedidoId)}>{botoes[ficha.estado]}</button>}
    </article>)}
  </>;
}
