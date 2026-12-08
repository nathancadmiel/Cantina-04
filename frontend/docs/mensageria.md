# Produção/Notificações e RabbitMQ — implementação validada

## Arquitetura e responsabilidades

- **Cardápio:** produtos, preços e estoque; banco PostgreSQL `cardapio`.
- **Pedidos:** confirmações, cancelamentos e eventos pendentes; banco PostgreSQL `pedidos`.
- **Produção/Notificações:** recebe eventos e controla `recebido → em_preparo → pronto → retirado`; banco PostgreSQL `producao`.
- **RabbitMQ:** entrega assíncrona dos eventos `PedidoConfirmado` e `PedidoCancelado` pela fila `cantina.pedidos.eventos.v1`.
- **Gateway:** expõe as rotas HTTP e o frontend React.

Cada microsserviço possui seu banco lógico separado e não acessa diretamente as tabelas dos outros.

## Garantias da mensageria

1. Pedidos grava os eventos na tabela `outbox_pedidos` junto com a alteração da situação do pedido, na mesma transação de seu banco.
2. Um publicador consulta eventos não entregues, utiliza fila durável e mensagens persistentes e espera a confirmação de publicação do RabbitMQ antes de marcar cada evento como entregue.
3. Produção consome a fila, aplica o evento em uma transação de seu banco e registra o ID do evento em `eventos_processados`.
4. O consumidor confirma (`ack`) a mensagem **depois** de persistir o resultado. Em caso de falha antes do `ack`, uma nova entrega pode ocorrer.
5. A entrega é de **pelo menos uma vez (at-least-once)**; a deduplicação por ID evita aplicar o mesmo evento duas vezes. Um cancelamento recebido primeiro impede reativação posterior por uma confirmação atrasada.

**Falhas observadas:** com RabbitMQ parado, os pedidos continuaram sendo confirmados e seus eventos ficaram pendentes na outbox até o retorno do broker. Com Produção parada, mensagens foram recuperadas quando o consumidor voltou. Ambos os cenários foram testados em 03/12/2026.

## Executar a aplicação inteira com Docker (recomendado)

Pré-requisitos: Docker Desktop funcional, Docker Compose e portas locais 8080, 5672 e 15672 disponíveis.

```powershell
docker compose up -d --build
docker compose ps
curl.exe -i http://127.0.0.1:8080/health
```

Endereço da aplicação: `http://127.0.0.1:8080`.

Painel de administração do RabbitMQ: `http://127.0.0.1:15672` (credenciais demonstrativas definidas em `compose.yml`; não usar em produção).

```powershell
npm run test:pedidos
npm run test:mensageria
```

Para parar sem remover volumes e retornar:

```powershell
docker compose down
docker compose up -d
```

**Não usar `docker compose down -v`** para um teste de persistência: o `-v` remove os volumes. Os dados antigos da pasta `.dados-locais` são independentes dos volumes Docker e não são migrados automaticamente. O SQL de inicialização do Compose é executado apenas quando o volume PostgreSQL é criado vazio.

## Alternativa: execução local Node.js + RabbitMQ Docker

Defina `AMQP_URL=amqp://cantina_local:cantina_local_123@127.0.0.1:5672` no ambiente antes de iniciar. Sem essa variável, o modo local despacha a outbox por HTTP interno.

Esta alternativa usa PostgreSQL embutido em `.dados-locais`, e **não** os bancos do Compose completo:

```powershell
docker compose -f compose.rabbitmq.yml up -d
$env:AMQP_URL = "amqp://cantina_local:cantina_local_123@127.0.0.1:5672"
npm run local
```

Para os testes, abrir outro terminal. Para recuperar somente a Produção, usar `npm run producao:local` em uma janela separada quando o processo Produção do modo local estiver parado. A execução direta de `node services/producao/index.js` sem as variáveis de ambiente adequadas inicia na porta padrão e pode falhar ao conectar ao PostgreSQL.

Não rodar `npm run local` e o Compose completo ao mesmo tempo: podem disputar a porta 8080.

## API de Produção (via Gateway)

| Requisição | Operação |
|---|---|
| `GET /api/producao/pedidos` | Listar até 50 registros recentes |
| `GET /api/producao/pedidos/:id` | Consultar estado e itens do pedido |
| `POST /api/producao/pedidos/:id/avancar` | Avançar manualmente o estado do preparo |

O fluxo de avanço manual é `recebido → em_preparo → pronto → retirado`. O estado da Produção não substitui a situação comercial do pedido mantida por Pedidos.

O endpoint `/health` da Produção verifica disponibilidade HTTP/banco. Para comprovar conexão à fila, verificar o log `consumidor_conectado`, pois uma resposta HTTP saudável, isoladamente, não demonstra o estado do RabbitMQ.

## Evidências

O teste automatizado `npm run test:mensageria` confirmou criação de pedido, entrega de `PedidoConfirmado`, avanço do estado pela Produção e processamento de `PedidoCancelado` em 03/12/2026, inclusive na versão Docker.

Para os seis cenários obrigatórios (integração, falha, recuperação, concorrência, reinício independente e persistência), consultar [`testes.md`](testes.md).
