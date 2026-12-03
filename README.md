# Cantina 04

Projeto de Sistemas Distribuídos do curso de ADS do IFBA – Campus Eunápolis.

**Equipe** · Caio Oliveira, Milena Brasil, Maria Eduarda e Natan Cadmiel.

A proposta é organizar pedidos da cantina para retirada no balcão. Nesta etapa, a equipe pode revisar uma primeira versão funcional do cardápio e usar o repositório para evoluir a aplicação.

## O que está implementado na etapa inicial

- Cardápio web com pesquisa, filtro de categoria, preços e disponibilidade.
- API REST do Cardápio com consulta, cadastro e edição de produtos.
- PostgreSQL com tabela de produtos e dados fictícios.
- Gateway HTTP separado do serviço de Cardápio. O Gateway serve o site e encaminha requisições.

**Próximas etapas** · Carrinho e pedidos, reserva de estoque contra compras simultâneas, Produção e notificações, RabbitMQ, Docker Compose e os testes da entrega final. Esta é uma versão intermediária do projeto.

## Como rodar

Instale [Node.js 24 LTS](https://nodejs.org/) e abra esta pasta no VS Code. No terminal:

```bash
npm ci
npm run local
```

No Windows x64, você também pode abrir `iniciar-windows.cmd`. O script inicializa o PostgreSQL local e os dois processos. Quando aparecer **Cantina 04 disponível**, abra [localhost:8080](http://localhost:8080). Use Ctrl+C para encerrar. Os dados de execução ficam em `.dados-locais/`, fora do Git.

## Organização

| Pasta | Conteúdo |
|---|---|
| `frontend/` | Página de cardápio em React e Vite |
| `gateway/` | Servidor do site e encaminhamento HTTP |
| `services/cardapio/` | API Express de produtos |
| `database/` | Estrutura da tabela e carga inicial |
| `scripts/` | Inicialização local |

### Conferir a versão

Abra o site, procure por “pão de queijo” e teste o filtro “Bebidas”. Para checar a API, abra [localhost:8080/api/produtos](http://localhost:8080/api/produtos). A rota interna do Cardápio roda em `127.0.0.1:8081`. Veja [roteiro de evolução](docs/etapas.md) e [como publicar](CONTRIBUTING.md).
