# Plano e evidências dos testes — Cantina 04

**Data de execução:** 03/12/2026. **Ambientes:** modo local Node.js + PostgreSQL embutido + RabbitMQ Docker e, posteriormente, Docker Compose completo com seis contêineres.

Este documento registra resultados observados nos terminais e consultas HTTP durante o desenvolvimento. Guarde capturas de tela e saídas completas dos comandos junto à entrega, se o professor exigir evidência visual.

## Cenários exigidos

| Cenário | Procedimento executado | Evidência observada | Resultado |
|---|---|---|---|
| 1. Integração | `npm run test:pedidos` e `npm run test:mensageria` | Pedidos confirma após reservar estoque por HTTP; `PedidoConfirmado` e `PedidoCancelado` recebidos por Produção | Aprovado |
| 2. Falha isolada | Interrupção do processo Produção no modo local, com demais serviços mantidos | Pedido confirmado enquanto Produção estava inacessível na porta 8083 | Aprovado |
| 3. Recuperação | Reinício da Produção com as variáveis locais; também parada e retorno do RabbitMQ | `consumidor_conectado` e `evento_processado`; consulta posterior do pedido pela API retornou HTTP 200 | Aprovado |
| 4. Concorrência | `npm run test:pedidos` com duas compras simultâneas da última unidade | Uma confirmação, um conflito, estoque zero; sem venda duplicada | Aprovado |
| 5. Reinício independente | `docker compose restart producao` | Produção voltou `healthy`; outros cinco serviços permaneceram `healthy`; reconectou à fila | Aprovado |
| 6. Persistência | Pedido criado, `docker compose down` e `docker compose up -d` | Mesmo pedido consultado com HTTP 200 depois de recriar os seis contêineres | Aprovado |

## Evidências técnicas específicas

### Comunicação e tratamento de eventos

```bash
npm run test:mensageria
```

Saída observada:

```text
OK: pedido confirmado normalmente.
OK: evento PedidoConfirmado entregue ao microsserviço Produção.
OK: Produção alterou o próprio estado sem acessar o banco Pedidos.
OK: evento PedidoCancelado processado.
Teste básico de mensageria aprovado.
```

### Concorrência, idempotência e reserva transacional

```bash
npm run test:pedidos
```

Saída observada:

```text
OK: concorrência - uma confirmação, um conflito e estoque zero.
OK: idempotência - mesma chave não descontou estoque novamente.
OK: cancelamento e reenvio - estoque recuperado uma única vez.
OK: transação - reserva parcial foi desfeita quando um produto faltou.
Todos os testes de Pedidos foram aprovados.
```

### Broker parado e recuperado

O RabbitMQ foi parado com `docker compose -f compose.rabbitmq.yml stop rabbitmq` no modo local. Pedidos continuou recebendo `POST /api/pedidos` com status **201**, enquanto os logs registravam `publicador_indisponivel` e `consumidor_indisponivel`.

Após religar o broker, Produção registrou `consumidor_conectado` e `evento_processado` para o pedido `939143bf-9808-4eb5-a2a3-9126ddf7b18b`. A API retornou HTTP 200 e estado `recebido`.

### Produção parada e recuperada

A Produção foi encerrada isoladamente no modo local, e a tentativa de acessar `127.0.0.1:8083/health` falhou, como previsto. Um novo pedido foi confirmado pelo restante da aplicação.

Com Produção reiniciada com configuração correta, os logs mostraram `servidor_iniciado` na porta 8083, `consumidor_conectado` e `evento_processado` para `e21ef0b7-8be5-4a4f-a9eb-11b1bd05769e`.

Consulta observada:

```text
GET /api/producao/pedidos/e21ef0b7-8be5-4a4f-a9eb-11b1bd05769e
HTTP 200 OK
estado: recebido
produto: Coxinha de frango
quantidade: 1
totalCentavos: 650
```

### Dados persistentes e reinício Docker

Pedido de persistência: `a27096d1-6829-4220-849a-bd05aa48baf3`, com **Pastel de queijo**, quantidade 1, valor total **R$ 7,50**, estado `recebido`.

Depois de `docker compose down` e `docker compose up -d`, a consulta abaixo retornou **HTTP 200**, preservando os mesmos dados:

```bash
curl.exe -i http://127.0.0.1:8080/api/producao/pedidos/a27096d1-6829-4220-849a-bd05aa48baf3
```

Em seguida, `docker compose restart producao` reiniciou apenas o microsserviço Produção. Os logs mostraram `servidor_iniciado` na porta 8083 e `consumidor_conectado`; uma nova consulta ao mesmo pedido retornou **HTTP 200**.

## Procedimento de demonstração em outra máquina

1. Iniciar Docker Desktop e, na raiz do projeto, executar `docker compose up -d --build`.
2. Conferir `docker compose ps` (seis serviços saudáveis) e `curl.exe -i http://127.0.0.1:8080/health` (HTTP 200).
3. Executar `npm run test:pedidos` e `npm run test:mensageria` em terminal separado, com Node.js instalado.
4. Criar um pedido pelo frontend e anotar seu ID. Consultá-lo na Produção.
5. Executar `docker compose restart producao`, confirmar que os demais serviços continuam disponíveis e consultar o mesmo ID.
6. Executar `docker compose down` e `docker compose up -d`, então repetir a consulta ao mesmo ID para demonstrar persistência.

**Cuidados:** executar apenas em ambiente de desenvolvimento; os testes automatizados criam registros e produtos fictícios. Não utilizar `docker compose down -v` durante o teste de persistência. As credenciais incluídas no Compose são demonstrativas e não devem ser utilizadas em produção.

## Pontos a reunir para a entrega

- Captura de `docker compose ps` com seis contêineres `healthy`.
- Saída completa de `npm run test:pedidos`.
- Saída completa de `npm run test:mensageria`.
- Logs de interrupção/recuperação do RabbitMQ e da Produção.
- Capturas da interface e consultas HTTP ao pedido persistido.
- Resumo dos mecanismos de estoque condicional, outbox e deduplicação por evento.
