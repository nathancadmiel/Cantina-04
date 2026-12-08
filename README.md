# Cantina 04

Projeto de Sistemas Distribuídos do curso de ADS do IFBA – Campus Eunápolis.

**Equipe** · Caio Oliveira, Milena Brasil, Maria Eduarda Melo, Natan Cadmiel, Kauã Araujo e Gustavo Santana.

Consulte o cardápio, monte um pedido e acompanhe a retirada. O painel de Produção mostra as fichas recebidas e permite avançar o preparo.

## Executar com Docker Compose

Pré-requisito para a entrega acadêmica: Docker com Compose e contêineres Linux. No Windows, o Docker Desktop precisa estar com o motor iniciado. Node.js 24 é necessário no computador para rodar os scripts de teste.

1. Na raiz do projeto, crie `.env` a partir de `.env.example`, se quiser alterar a porta ou a configuração de testes. Os valores de exemplo já são o padrão.
2. Rode `docker compose up -d --build --wait` e confira `docker compose ps`.
3. Abra [localhost:8080](http://localhost:8080). Use a porta de `CANTINA_PORTA` se tiver alterado o valor padrão.

O Compose sobe PostgreSQL, RabbitMQ, Cardápio, Pedidos, Produção e Gateway. Para parar preservando os dados, execute `docker compose down`. O comando `docker compose down -v` apaga os volumes. A primeira inicialização do PostgreSQL cria os bancos, papéis e dados fictícios. As senhas fixas do Compose são exemplos para o ambiente local.

## Executar sem Docker

Com Node.js 24 LTS, rode `npm ci` uma vez e depois `npm run local`. No Windows x64 também é possível abrir `iniciar-windows.cmd`. Espere a mensagem **Cantina 04 disponível** e abra [localhost:8080](http://localhost:8080).

Nesse modo, o PostgreSQL embutido guarda dados em `.dados-locais/`, separadamente dos volumes Docker. A outbox entrega os eventos por HTTP interno em segundo plano. Para usar RabbitMQ também na execução local, defina `AMQP_URL` antes de executar. A demonstração acadêmica do broker usa o Compose.

## Demonstrar na interface

1. Adicione produtos ao carrinho e confirme. O sistema mostra um identificador para acompanhar a retirada.
2. Em **Fila de preparo**, localize a ficha com o mesmo identificador.
3. Use **Iniciar preparo**, **Marcar como pronto** e **Registrar retirada**. Confira os estados em **Acompanhar pedido**.

Os valores do carrinho são estimativas. O preço confirmado e o estoque vêm do Cardápio, que reserva o estoque dentro de uma transação. A compra continua disponível com Produção parada.

## Serviços e interfaces

| Componente | Responsabilidade | Porta interna |
|---|---|---:|
| Gateway | Serve o site e encaminha as requisições da interface | 8080 |
| Cardápio | Produtos, preços, estoque e reservas | 8081 |
| Pedidos | Confirmação, cancelamento e outbox de eventos | 8082 |
| Produção | Recebimento de eventos, ficha de preparo e retirada | 8083 |

Os microsserviços expõem `GET /health`. O Gateway publica as seguintes rotas em `/api`:

| Métodos | Rota |
|---|---|
| GET, POST | `/api/produtos` |
| PUT | `/api/produtos/:id` |
| GET, POST | `/api/pedidos` |
| GET, POST | `GET /api/pedidos/:id`, `POST /api/pedidos/:id/cancelar` |
| GET | `/api/producao/pedidos`, `/api/producao/pedidos/:id` |
| POST | `/api/producao/pedidos/:id/avancar` |

Cada criação por API usa um UUID no cabeçalho `Idempotency-Key` e um corpo como `{"itens":[{"produtoId":1,"quantidade":1}]}`. Veja [Pedidos](docs/pedidos.md) e [Mensageria](docs/mensageria.md) para os detalhes.

## Testes e entrega

- [Arquitetura e diagrama](docs/arquitetura.md)
- [Relatório técnico e checklist do enunciado](docs/relatorio-tecnico.md)
- [Roteiro e evidências dos seis testes](docs/testes.md)
- [Evolução do projeto](docs/etapas.md) e [colaboração no Git](CONTRIBUTING.md)

Com o Compose ativo, rode `npm run test:demonstracao:compose` em outro terminal para executar os seis cenários. O script reinicia serviços e usa dados fictícios. Use `npm run test:demonstracao:local` para ensaiar a mesma sequência com um banco temporário e sem Docker.
