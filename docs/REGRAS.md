# Regras de cálculo (referência)

## Dois métodos independentes (obrigatório)

| Análise | Método | Unidade | Funções (`server/src/services/analytics/counting.ts`) |
|---|---|---|---|
| Motivo de contacto, categoria de percurso, **assistente**, **rota** | **Contagem de linhas**: cada linha operacional válida vale 1 | Número de registos (linhas) | `countRecordsByReason`, `countRecordsByRoute`, `countRecordsByAssistant`, `rankRecordsByRoute` |
| Canal | **Soma das quantidades** de mensagens | Quantidade de mensagens por canal | `sumMessagesByChannel` |

Não existe função genérica comum aos dois métodos. Os indicadores gerais são dois e **não se somam**:
**A. Total de registos operacionais** (linhas válidas, sem duplicados) e **B. Total de mensagens registadas** (soma dos cinco canais).

## Secções
Semana Actual/Passada/Homóloga: tabela de registos por motivo **e** tabela de mensagens por canal · Variação: duas tabelas separadas ·
Percursos: registos por categoria e motivo · Canal: soma · Assistentes: linhas por assistente, com motivos e rotas mais comunicados · Top 10 rotas: linhas por rota.

## Regras comuns
1. **Referência temporal**: Data de envio. A Data de voo é só informativa.
2. **Linhas**: contam as linhas válidas (mesmo com todas as quantidades a 0). Não contam linhas vazias, cabeçalhos repetidos, rejeitadas, duplicados excluídos nem registos «para revisão».
3. **Motivo vazio ou inválido** → «Sem motivo identificado» (aviso; a linha é mantida para validação, nunca se atribui um motivo por palpite).
4. **Quantidades**: vazio = 0 (campo registado como em falta); negativo, decimal ou texto → linha rejeitada com erro por linha e coluna.
5. **Semanas**: segunda a domingo. Passada = −7 dias. Homóloga = −364 dias (52 semanas), preservando os dias da semana.
6. **Variação %** = (actual − referência) ÷ **o maior dos dois valores** × 100. Fica sempre entre −100% e +100% (a fórmula ÷ referência dava, por exemplo, +4300% para 88 contra 2). Referência 0 → `N/A`.
7. **Filtros**: motivo, percurso (nas duas métricas); canal e assistente (as mensagens filtram-se; as linhas só entram se tiverem mensagens correspondentes).
8. **Assistentes (linhas)**: cada linha válida conta **uma só vez** para o responsável da linha: o 1.º campo preenchido entre «Quem tratou SMS & E-Mail?», «Quem tratou IVR?» e «Quem tratou Whatsapp?» (por esta ordem), seja qual for o nº de canais ou de mensagens. Linhas com mais de um responsável diferente são assinaladas (contadas para o primeiro). Linhas sem responsável ficam em «sem assistente identificado» (à parte, nunca atribuídas). «Quem validou?» nunca conta. Nomes: diferenças de maiúsculas, acentos e espaços são unificadas; nunca se funde por semelhança. Por assistente apresenta-se: total de linhas, motivos (linhas), rotas por frequência, motivo mais comunicado e rota mais comunicada (empates: ordem oficial dos motivos / ordem alfabética das rotas), e a comparação entre os três períodos.
9. **Percursos**: 6 letras = origem+destino, só com aeroportos configurados; desconhecido → «Não classificado».
10. **Top 10 das rotas (linhas)**: nº de linhas com rota identificada por rota, ordem decrescente, empate por ordem alfabética; ida e volta separadas. **% = linhas da rota ÷ total de linhas válidas com rota identificada** no período; o Top 10 + «Restantes rotas» fecha em 100,00%. Linhas sem rota ficam à parte e fora da percentagem. A rota normaliza-se assim: o voo da lista (Origem → Destino; Nacional = Doméstico) tem precedência; na falta do voo usa-se o código de 6 letras (origem+destino) convertido em cidades; sem nenhum dos dois não se atribui rota. A categoria «Regional» só existe se o administrador configurar regiões.
11. **Duplicados**: com identificador único → idempotente. Sem identificador: chave de negócio exacta → «suspeito»; mesmo envio+voo+percurso+motivo+hora com quantidades iguais → «provável duplicado» (por omissão não entra). Nada é apagado automaticamente.
12. **100% exactos**: as percentagens de participação (assistentes; Top 10 das rotas com «Restantes rotas» e «Sem percurso») fecham sempre em 100,00%. Usa-se o método do maior resto com 2 casas decimais; cada quota difere do valor real em menos de 0,01 pontos. As variações percentuais não são quotas: usam a fórmula do ponto 6 (limitada a ±100%).
