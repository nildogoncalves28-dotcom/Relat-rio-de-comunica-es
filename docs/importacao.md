# Importação, acumulação, LIMPAR e REVERTER

- **Acumulação**: cada importação confirmada acrescenta registos; nunca substitui nem apaga os anteriores. Os indicadores usam todo o histórico (as secções filtram por semana de **Data de envio**).
- **Deduplicação**: com identificador único → idempotente; sem identificador → chave de negócio (data de envio, data de voo, voo, percurso, horário, motivo, quantidades, responsáveis). Coincidências ficam "suspeitas" e **não** são apagadas.
- **LIMPAR IMPORTAÇÃO** (antes de confirmar): cancela o lote pendente, limpa a pré-visualização; a base principal não é tocada. Nenhum registo é gravado antes da confirmação.
- **REVERTER IMPORTAÇÃO** (depois de confirmar, no Histórico): mostra ficheiro, ID do lote, data, responsável, registos adicionados e afectados. Só remove os registos **desse lote**; bloqueia se a contagem divergir ou se algum registo tiver sido alterado depois (`editedAt`). Transacção única; permissão `import.revert`; fica na auditoria; o lote passa a "Revertida" e mantém-se no histórico.
- **Eliminação global**: só administrador, com palavra-passe, código MFA e texto "ELIMINAR TUDO".
- Estados do lote: Pendente, Em processamento, Concluída, Concluída com advertências, Rejeitada, Revertida (+ Falhada, Cancelada).
