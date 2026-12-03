# API (prefixo `/api`) — autenticação por cookie httpOnly `rc_token` (ou `Authorization: Bearer`)

Papéis: VIEWER < ANALYST < ADMIN.

| Método e caminho | Papel | Descrição |
|---|---|---|
| POST `/auth/login` `{email,password}` | — | Inicia sessão |
| POST `/auth/logout`, GET `/auth/me` | auth | |
| GET/POST `/users`, PATCH `/users/:id` | ADMIN | Gestão de utilizadores |
| POST `/imports/preview` (multipart `file`, opc. `sheet`,`headerRow`,`headerLevels`,`mapping` JSON) | ANALYST | Lê, detecta cabeçalhos, valida e cria lote PENDING. Se `needsMapping:true`, devolve colunas para mapeamento manual |
| POST `/imports/:id/confirm` `{includeSuspected}` | ANALYST | Grava numa transacção |
| POST `/imports/:id/cancel` | ANALYST | |
| GET `/imports`, GET `/imports/:id/errors?page&pageSize&severity` | VIEWER | Histórico e erros por linha/coluna |
| GET `/records?from&to&reason&route&flightNo&search&incomplete&page&pageSize` | VIEWER | Registos |
| GET `/analytics/{report,periods,variations,routes-info,channels,assistants,top-routes}` | VIEWER | Filtros: `ref=AAAA-MM-DD`, `reasons`, `channels`, `assistants`, `routes` (listas separadas por vírgula) |
| GET `/exports/excel`, `/exports/pdf` | VIEWER | Mesmos filtros |
| `/config/*` | ADMIN (escrita) | Aeroportos, classificações manuais, percursos não classificados, aliases de nomes e de cabeçalhos |
