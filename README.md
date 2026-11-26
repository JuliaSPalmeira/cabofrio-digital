# Cabo Frio Digital

O workspace reúne dois frontends independentes e um servidor Express que centraliza a base simulada de chamados.

### 🌐 Links de Acesso
* 🔗 [Acessar App do Cidadão](http://localhost:5173)
* 🔗 [Acessar Painel da Prefeitura](http://localhost:5174)


## Aplicações

- `cabo-frio-cidadao`: aplicativo independente para cidadãos abrirem e acompanharem chamados.
- `cabo-frio-prefeitura`: aplicativo administrativo independente, iniciado no login dos funcionários e protegido pela lista simulada `funcionarios_autorizados`.
- `server`: API Express, persistência local em JSON, eventos em tempo real, autenticação demonstrativa e telemetria GenAI.

Os dois aplicativos usam a mesma API e base de chamados; não há navegação entre os portais.

O app cidadão pode ser usado e as notícias podem ser lidas sem login. O formulário só pede autenticação quando o cidadão envia o chamado. A API valida a sessão simulada e o CPF antes de salvar o protocolo.

## Executar localmente

Use terminais separados na raiz do workspace:

```sh
npm run server
npm run dev:cidadao
npm run dev:prefeitura
```

Endereços padrão: cidadão em `http://localhost:5173`, Prefeitura em `http://localhost:5174` e API em `http://localhost:3001`.

Os pacotes de cada frontend também podem ser iniciados independentemente com `npm run dev` dentro da respectiva pasta. O `npm run dev` da raiz inicia o app cidadão. O portal monolítico anterior continua disponível para comparação com `npm run dev:legacy`.

## Configuração

Copie `server/.env.example` para `server/.env` e preencha `GEMINI_API_KEY` para habilitar chamadas reais ao Gemini. Sem a chave, o assistente responde em modo de contingência. `CHAMADO_WEBHOOK_URL` é opcional e recebe notificações de abertura e mudança de status.

Para habilitar login Google no app cidadão, configure `VITE_GOOGLE_CLIENT_ID` no `.env` da raiz do workspace. A identificação simulada por CPF continua disponível sem Google; o fluxo Google também pede confirmação de CPF para enviar solicitações.

Os dois frontends carregam variáveis do mesmo `.env` na raiz do workspace. Configure `VITE_API_BASE_URL` ali para apontá-los juntos para a API do `server` (o padrão é `http://localhost:3001`). Não coloque segredos Gemini em variáveis `VITE_*`, pois elas são expostas no navegador.

## Base simulada e acesso administrativo

Chamados e a lista de autorizações ficam em `server/data/shared-db.json`, criado automaticamente no primeiro uso e ignorado pelo Git. Os apps compartilham os mesmos dados por meio da API; o painel usa Server-Sent Events e sincronização periódica como contingência.

Para demonstração local, o servidor inicia a lista autorizada com um operador por secretaria:

- Iluminação: `52998224725`
- Mobilidade: `11144477735`
- Zeladoria: `93541134780`

Cada sessão administrativa fica vinculada ao setor do operador. A API filtra os chamados e bloqueia consultas e alterações em protocolos de outras secretarias. Altere a lista de demonstração em `server/src/sharedStore.ts`.

## Telemetria

`/api/telemetria/genai` expõe contagem de requisições, estimativas de tokens e custos, disponibilidade registrada e uso de fallback. Os valores de tokens e custos são estimativas para observabilidade de demonstração, não uma fatura do provedor.
