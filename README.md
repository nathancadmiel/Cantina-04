# Cantina 04

Projeto de Sistemas Distribuídos do curso de ADS do IFBA – Campus Eunápolis.

**Equipe** · Caio Oliveira, Milena Brasil, Maria Eduarda Melo,  Natan Cadmiel, Kauã Araujo e Gustavo Santana.

A proposta é organizar pedidos da cantina para retirada no balcão. A equipe evolui o cardápio para permitir pedidos com controle de estoque em microsserviços independentes.

## O que está implementado na etapa inicial

- Cardápio web com pesquisa, filtro de categoria, preços e disponibilidade.
- API REST do Cardápio com consulta, cadastro e edição de produtos.
- PostgreSQL com tabela de produtos e dados fictícios.
- Gateway HTTP separado do serviço de Cardápio. O Gateway serve o site e encaminha requisições.

**Evolução na etapa Pedidos (branch de trabalho)**

- Microsserviço de Pedidos em processo e banco PostgreSQL próprios (porta 8082 no modo local).
- APIs de criação, listagem, consulta e cancelamento de pedidos, acessíveis pelo Gateway.
- Comunicação REST Pedidos → Cardápio para reservar e liberar estoque.
- Atualização transacional e condicional de estoque: apenas uma compra da última unidade pode ser confirmada.
- Chave de idempotência (`Idempotency-Key`) obrigatória na criação para permitir repetição sem estoque duplicado.
- Reserva e liberação idempotentes; pedidos pendentes ou em cancelamento podem ser reenviados após falhas transitórias.

**Ainda pendente** · Carrinho e histórico no frontend, Produção/Notificações, RabbitMQ, Docker Compose, testes de falha/recuperação com fila e demonstração integral. Esta é uma versão intermediária e **não** foi publicada em produção.

## Como rodar

Instale [Node.js 24 LTS](https://nodejs.org/) e abra esta pasta no VS Code. No terminal:

```bash
npm ci
npm run local
```

No Windows x64, você também pode abrir `iniciar-windows.cmd`. O script inicializa o PostgreSQL local e os três processos (além do PostgreSQL). Quando aparecer **Cantina 04 disponível**, abra [localhost:8080](http://localhost:8080). Use Ctrl+C para encerrar. Os dados de execução ficam em `.dados-locais/`, fora do Git.

## Organização

| Pasta | Conteúdo |
|---|---|
| `frontend/` | Página de cardápio em React e Vite |
| `gateway/` | Servidor do site e encaminhamento HTTP |
| `services/cardapio/` | API Express de produtos e reservas de estoque |
| `services/pedidos/` | API Express de pedidos, estados e cancelamento |
| `database/` | Estrutura da tabela e carga inicial |
| `scripts/` | Inicialização local |

### Conferir a versão

Abra o site, procure por “pão de queijo” e teste o filtro “Bebidas”. Para checar a API de produtos, abra [localhost:8080/api/produtos](http://localhost:8080/api/produtos). A rota interna do Cardápio roda em `127.0.0.1:8081`. Veja [roteiro de evolução](docs/etapas.md) e [como publicar](CONTRIBUTING.md).

## Operações de Pedidos (etapa em desenvolvimento)

Para criar um pedido, envie para `http://localhost:8080/api/pedidos`:

```http
POST /api/pedidos HTTP/1.1
Content-Type: application/json
Idempotency-Key: 550e8400-e29b-41d4-a716-446655440000

{"itens":[{"produtoId":1,"quantidade":2}]}
```

O total é calculado **no servidor** com os preços existentes no Cardápio, sempre em centavos. Se houver estoque, o estado será `confirmado` e o HTTP será 201. Repetir a mesma requisição com a mesma chave retorna o mesmo pedido (200), sem novo desconto de estoque. Uma chave reaproveitada com itens diferentes retorna 409.

| Método | Caminho | Função |
|---|---|---|
| POST | `/api/pedidos` | Reservar estoque e confirmar novo pedido (com `Idempotency-Key` UUID) |
| GET | `/api/pedidos` | Listar até 50 pedidos recentes |
| GET | `/api/pedidos/:id` | Consultar estado, itens e total |
| POST | `/api/pedidos/:id/cancelar` | Cancelar pedido e devolver estoque |

**Falhas:** quando a chamada ao Cardápio falha temporariamente, o pedido pode permanecer `pendente`. Reenvie a mesma requisição e a **mesma chave**, sem gerar outra reserva. Se houver falha durante o cancelamento, reenvie `/cancelar` até obter `cancelado`. Para testes locais, o endpoint `/health` existe em Cardápio, Pedidos e Gateway.

**Teste de concorrência:** com o sistema rodando, execute `npm run test:pedidos` em outro terminal. O script cria produtos de teste, envia duas compras simultâneas da última unidade, verifica a reserva única, repetições idempotentes, cancelamento e recuperação de estoque. Os produtos de teste são desativados ao final. O teste necessita dos serviços e banco iniciados com `npm run local`.

**Importante:** esta etapa entrega controle de estoque transacional com confirmação HTTP. Ainda não implementa confirmação por mensageria nem uma transação atômica distribuída entre serviços. A idempotência e os estados `pendente`/`cancelando` permitem retomar operações em caso de interrupção, mas uma recuperação automática sem reenvio será tratada em etapa posterior.


## Mensageria assíncrona — terceiro microsserviço

A integração com **Produção/Notificações e RabbitMQ** utiliza uma outbox
transacional em Pedidos. Veja [docs/mensageria.md](docs/mensageria.md) para
instalação, fluxo, novas rotas, testes e limitações.

```cmd
npm install amqplib@0.10.9
docker compose -f compose.rabbitmq.yml up -d
npm run local
```

Em outro terminal, execute `npm run test:mensageria`.

O arquivo Compose desta etapa executa apenas o RabbitMQ. A implantação
reproduzível de **todos** os serviços ainda precisa ser concluída.
