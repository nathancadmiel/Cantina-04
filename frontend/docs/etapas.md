# Roteiro de evolução — Cantina 04

**Situação verificada em 03/12/2026:** integração entre serviços, mensageria, testes de concorrência, recuperação de falhas e execução integral com Docker Compose demonstradas. A interface agora permite concluir a compra e acompanhar a retirada. A revisão atual inclui roteiro automatizado e evidências locais.

## Etapas realizadas

1. **Cardápio e estoque:** API de produtos integrada ao frontend; Cardápio mantém o catálogo, os preços e as reservas de estoque em seu banco.
2. **Pedidos:** microsserviço integrado ao Cardápio por HTTP, com confirmação, cancelamento, idempotência e reserva transacional. A concorrência da última unidade foi aprovada no teste automatizado.
3. **Produção/Notificações:** terceiro microsserviço de negócio, com estado de preparo independente. Eventos `PedidoConfirmado` e `PedidoCancelado` são transportados via RabbitMQ.
4. **Tolerância a falhas:** testes demonstraram confirmação de pedido com o broker parado e com Produção parada, seguida de recuperação dos eventos pendentes.
5. **Docker Compose completo:** PostgreSQL, RabbitMQ, Cardápio, Pedidos, Produção e Gateway/React sobem com `docker compose up -d --build`. Os seis contêineres foram observados como `healthy`.
6. **Persistência e independência:** dados preservados após `docker compose down` seguido de `up -d`; Produção reiniciada isoladamente por `docker compose restart producao`, sem interromper os outros serviços.

## Pontos para revisão antes da entrega

- Organizar a interface em áreas de Cardápio, Carrinho e Meus Pedidos, sem modificar as regras de negócio aprovadas.
- Reunir capturas dos terminais, resultados dos testes e consultas HTTP, com o roteiro em [`testes.md`](testes.md).
- Conferir README, documentação de endpoints e instruções de instalação em máquina limpa.
- Reexecutar `npm run test:pedidos` e `npm run test:mensageria` após mudanças.
- Validar com a equipe a divisão do trabalho e revisar os arquivos antes do commit e do push.

## Git em equipe

Antes de iniciar novas alterações: `git fetch origin`, `git status -sb`, `git log --oneline HEAD..origin/main` e inspeção das diferenças. Trabalhar na branch da funcionalidade; revisar o staging antes de commitar. Não sobrescrever alterações de colegas nem usar `git reset --hard` para resolver divergências.
