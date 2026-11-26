# API Protegida — Hash de Senha, JWT, RBAC e Documentacao OpenAPI

API REST em Node.js/Express com autenticacao de usuarios, senhas armazenadas como **hash bcrypt**,
login com **JWT**, controle de acesso por perfil (**RBAC**) e documentacao interativa em
**Swagger UI**, com campo para colar o token e testar as rotas protegidas na propria interface.

> Atividade — Desenvolvimento de APIs e Backend, Semana 7 (Seguranca, Autenticacao e Documentacao de APIs).

## Stack

| Item | Escolha |
|---|---|
| Runtime | Node.js 20+ (ES Modules) |
| Framework | Express |
| Hash de senha | bcryptjs (implementacao pura de bcrypt, sem compilacao nativa) |
| Token | jsonwebtoken (HS256) |
| Validacao | Zod |
| Documentacao | swagger-ui-express + OpenAPI 3.0.3 |
| Testes | `node:test` nativo (26 testes) |

## Como rodar

```bash
npm install
cp .env.example .env     # no Windows: copy .env.example .env
npm start                # http://localhost:3000
npm test                 # 26 testes
```

Documentacao interativa: **http://localhost:3000/api-docs**
Contrato em JSON (para importar no Postman/Insomnia): **http://localhost:3000/api-docs.json**

Na primeira subida, um administrador e criado automaticamente a partir do `.env`
(`ADMIN_EMAIL` / `ADMIN_PASSWORD`, padrao `admin@exemplo.com` / `admin12345`). Sem isso nao
haveria como testar as rotas de admin numa base vazia.

### Sobre o `JWT_SECRET`

- Fica **somente** no `.env`, que esta no `.gitignore` — nao ha segredo commitado neste repositorio.
- Em **producao** e obrigatorio: se faltar, o processo nao sobe. Falhar na partida e melhor do que
  rodar assinando tokens com um valor padrao que qualquer um conhece.
- Em desenvolvimento/teste, se nao existir, um segredo aleatorio e gerado em memoria (com aviso no
  log) para que `npm test` e `npm start` funcionem sem configuracao. O efeito colateral e que cada
  restart invalida os tokens emitidos antes.

Gerar um segredo forte:

```bash
node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"
```

## Estrutura

```
src/
├── app.js                       # Express, Swagger UI e ordem dos middlewares
├── server.js                    # bootstrap + criacao do admin inicial
├── config/
│   ├── env.js                   # .env validado com Zod; falha rapido em producao
│   ├── logger.js                # Winston
│   └── zodPtBr.js               # mensagens de validacao em portugues
├── docs/openapi.js              # CONTRATO OPENAPI 3.0 (fonte do Swagger UI)
├── errors/                      # AppError + 401/403/404/409 tipados
├── middlewares/
│   ├── autenticar.js            # AUTENTICACAO: valida o Bearer token
│   ├── autorizar.js             # AUTORIZACAO: RBAC por perfil
│   ├── validate.js              # validacao de corpo/params com Zod
│   ├── asyncHandler.js
│   ├── notFoundHandler.js
│   └── errorHandler.js          # tratamento global de excecoes
├── schemas/auth.schema.js
├── services/auth.service.js     # hash, comparacao, assinatura do token
├── repositories/usuarioRepository.js   # "banco" em memoria + sanitizar()
├── controllers/
└── routes/index.js              # arquivo de rotas
```

## Endpoints

| Metodo | Rota | Acesso | Descricao |
|---|---|---|---|
| `GET` | `/health` | Publico | Disponibilidade |
| `POST` | `/register` | Publico | Cria usuario (sempre perfil `comum`) |
| `POST` | `/login` | Publico | Valida credenciais e devolve o token |
| `GET` | `/perfil` | **Token** | Dados do usuario autenticado |
| `GET` | `/usuarios` | **Admin** | Lista usuarios (403 para perfil comum) |
| `DELETE` | `/usuarios/:id` | **Admin** | Remove usuario (403 para perfil comum) |
| `GET` | `/api-docs` | Publico | Swagger UI |
| `GET` | `/api-docs.json` | Publico | Documento OpenAPI |

## Parte 1 — Modelo, registro e hash

O usuario tem `nome`, `email` (unico), `senhaHash` e `perfil` (`comum` ou `admin`).

```bash
curl -X POST localhost:3000/register -H "Content-Type: application/json" \
  -d '{"nome":"Ana Souza","email":"ana@exemplo.com","senha":"senhaforte123"}'
```

Tres decisoes de seguranca neste fluxo:

1. **O campo persistido e `senhaHash`, nunca `senha`.** O texto plano existe somente na variavel
   local do service durante a requisicao.
2. **`sanitizar()` no repositorio remove o hash antes de qualquer resposta.** Toda saida de usuario
   passa por essa funcao — e a barreira que impede o hash de vazar em um JSON por descuido. Tres
   testes verificam isso, inclusive procurando a substring `$2` (prefixo do hash bcrypt) no corpo
   das respostas.
3. **O registro publico nao aceita o campo `perfil`.** O schema e `.strict()`, entao enviar
   `{"perfil":"admin"}` retorna `400` em vez de criar um administrador. Escalonamento de privilegio
   por campo extra no corpo e uma falha classica, e aqui ela e barrada pelo contrato.

Sobre o bcrypt: e uma funcao de **mao unica** e lenta de proposito. O custo (`BCRYPT_ROUNDS`)
define quantas vezes a derivacao e repetida, encarecendo forca bruta. O **salt e gerado por senha**
e embutido no hash, entao duas pessoas com a mesma senha produzem hashes diferentes — o que
inviabiliza rainbow tables. Ha um teste exatamente para isso.

## Parte 2 — Login e protecao com JWT

```bash
# devolve { token, tokenType, expiresIn, usuario }
curl -X POST localhost:3000/login -H "Content-Type: application/json" \
  -d '{"email":"ana@exemplo.com","senha":"senhaforte123"}'

# rota privada
curl localhost:3000/perfil -H "Authorization: Bearer <token>"
```

O login compara a senha enviada com o hash salvo via `bcrypt.compare` — **nada e
descriptografado**, porque nao ha como descriptografar um hash. O payload do token carrega
`sub` (id), `perfil` e `email`, mais `iat`/`exp`.

**E-mail inexistente e senha errada devolvem a mesma resposta** (`401 INVALID_CREDENTIALS`, mesma
mensagem). Diferenciar as duas entregaria ao atacante a lista de quem tem conta no sistema
(*user enumeration*) — util para ataques direcionados e para cruzar com vazamentos de outros
servicos. Um teste compara as duas respostas campo a campo.

O middleware `autenticar.js` distingue os casos de falha com codigos proprios, para o cliente saber
o que fazer:

| Situacao | Status | `error` |
|---|---|---|
| Sem header `Authorization` | 401 | `TOKEN_MISSING` |
| Header fora do formato `Bearer <token>` | 401 | `TOKEN_MALFORMED` |
| Assinatura invalida / token forjado | 401 | `TOKEN_INVALID` |
| Token valido, mas vencido | 401 | `TOKEN_EXPIRED` |

Separar `TOKEN_EXPIRED` de `TOKEN_INVALID` importa: expirado significa "renove a sessao";
invalido significa "este token nao foi emitido por nos".

## Parte 3 — RBAC e documentacao

```bash
# perfil comum tentando rota de admin -> 403
curl -i -X DELETE localhost:3000/usuarios/1 -H "Authorization: Bearer <token-comum>"
```

`autorizar('admin')` roda **depois** de `autenticar` e separa as duas perguntas:

- **401** (autenticar) — "quem e voce?" Nao sei, nao ha token valido.
- **403** (autorizar) — "voce pode?" Sei quem e voce, e nao pode.

Confundir os dois e comum e tem consequencia pratica: um cliente que recebe 401 tenta renovar o
token; com 403, ele sabe que renovar nao resolve. O perfil vem do **payload assinado do token**,
nunca do corpo da requisicao — o cliente nao consegue se promover a admin.

### Swagger UI

Em `/api-docs`, o `securityScheme` e do tipo `bearerAuth` (HTTP bearer, formato JWT). Para testar
rotas protegidas na interface:

1. `POST /login` → copie o `token` da resposta.
2. Clique em **Authorize** (cadeado, no topo) e cole **apenas o token**, sem a palavra `Bearer`.
3. As rotas privadas passam a enviar o header automaticamente. `persistAuthorization` esta ligado,
   entao o token sobrevive a um recarregamento da pagina.

O mesmo contrato esta em `/api-docs.json`, pronto para importar no Postman ou no Insomnia.

## Testes

```bash
npm test
```

26 testes cobrindo registro, hash e salt, nao vazamento de senha, login, payload do token, token
ausente/malformado/forjado/expirado, 401 vs 403, rotas de admin, 404, JSON malformado e a
disponibilidade da documentacao.

## Parte 4 — Reflexao

### Por que armazenar senhas em texto plano (ou com criptografia reversivel) e uma das maiores falhas de seguranca?

Porque parte do principio de que o banco nunca sera lido por quem nao deveria — e essa aposta falha
com frequencia. Vazamentos acontecem por SQL injection, backup esquecido em bucket publico, dump
copiado para a maquina de um desenvolvedor, credencial de banco em repositorio, ou simplesmente
alguem de dentro com acesso. Nenhuma dessas rotas depende de "derrubar" o servidor.

Quando a senha esta em texto plano, **a invasao do banco e a invasao de todas as contas**, na hora,
sem nenhum trabalho extra. E o dano nao para no seu sistema: as pessoas reusam senhas, entao o
vazamento vira uma chave mestra para o e-mail, o banco e a rede social do usuario — o ataque de
*credential stuffing*. Um sistema que guarda senha em claro nao expoe apenas os seus dados; expoe a
vida digital de quem confiou nele.

**Criptografia reversivel (AES e afins) nao resolve**, e e um erro mais sutil porque parece
seguro. Se o servidor consegue decifrar para comparar no login, a chave esta no servidor — em uma
variavel de ambiente, em um arquivo de configuracao, no codigo. Quem conseguiu ler o banco
normalmente consegue ler a chave tambem, e ai a cifra vira um obstaculo de minutos. A pergunta
certa nao e "esta criptografado?", e sim **"existe alguma forma de voltar ao texto original?"**. Se
existe, o vazamento e questao de tempo.

O **hash** inverte essa logica: a operacao e de mao unica, nao ha chave para roubar e o servidor
nao precisa saber a senha. No login ele faz o hash do que foi enviado e compara os resultados — e
por isso que uma API bem feita **nao tem como** te enviar sua senha de volta, so oferecer
redefinicao. E nao e qualquer hash: `MD5` e `SHA-256` sao rapidos de proposito, e uma GPU moderna
testa bilhoes deles por segundo. bcrypt (como aqui), scrypt e Argon2 foram desenhados para serem
**lentos e com custo ajustavel**, mais o salt por senha que impede atacar milhoes de contas de uma
vez com a mesma tabela. O ataque sai de "instantaneo" para "economicamente inviavel".

Vale o limite honesto: hash **nao torna o vazamento inofensivo**. Senhas fracas (`123456`,
`senha2026`) caem rapido mesmo em bcrypt, porque o atacante testa as mais comuns primeiro. Ele
compra tempo — tempo para detectar o incidente, avisar os usuarios e forcar a troca.

### Por que Swagger/OpenAPI nao e "formalidade", mas ferramenta de seguranca e agilidade?

Porque e o **contrato executavel** da API, e nao um texto sobre ela.

Como ferramenta de **agilidade**:

- **Elimina a etapa de adivinhacao.** Sem documentacao, integrar e perguntar no chat, abrir o
  codigo do backend ou testar por tentativa e erro. Com o Swagger, o nome exato de cada campo, os
  tipos, o que e obrigatorio e os status possiveis estao na tela — inclusive os erros (400, 401,
  403, 404), que e o que ninguem documenta e todo mundo precisa.
- **Permite testar sem Postman.** O cadeado **Authorize** aceita o JWT e as rotas protegidas passam
  a ser testaveis ali mesmo. Para avaliar este projeto, basta logar, colar o token e chamar
  `DELETE /usuarios/:id` com perfil comum para ver o 403 — sem instalar nada.
- **Desbloqueia o frontend.** Com o contrato publicado, o time de frontend trabalha em paralelo
  (mocks a partir do schema) em vez de esperar o backend terminar. E o JSON em `/api-docs.json`
  gera client, collection ou tipos automaticamente — menos codigo escrito a mao, menos erro de
  digitacao em nome de campo.
- **Reduz a conversa de integracao a um link.** "Qual o formato do erro?" deixa de ser uma mensagem
  e passa a ser uma consulta.

Como ferramenta de **seguranca**:

- **Torna a superficie de ataque visivel.** O documento lista todos os endpoints e, em cada um,
  quais exigem token e quais sao publicos. Uma rota que deveria ser protegida e apareceu sem
  `security` salta aos olhos na revisao — e o tipo de erro que, sem essa visao, so e descoberto
  quando alguem explora.
- **Explicita o modelo de permissao.** Aqui o Swagger mostra, endpoint por endpoint, o que e
  publico, o que exige token e o que exige perfil admin. Isso transforma RBAC em algo revisavel por
  pessoas, e nao em conhecimento espalhado pelos arquivos de rota.
- **Documenta o que a resposta NAO traz.** O schema `Usuario` declara explicitamente que senha e
  hash nunca aparecem. Se um dia aparecerem, a diferenca entre contrato e realidade e evidente.
- **Padroniza o formato de erro.** Com `status`, `error`, `message`, `details`, `path` e
  `timestamp` declarados, o cliente trata falhas pelo codigo estavel em vez de ler a mensagem — e
  o backend pode melhorar textos sem quebrar integracao. Menos tratamento improvisado de erro
  significa menos caminho inseguro no cliente.
- **Previne vazamento por engano.** Quando o contrato e explicito sobre o que sai em cada resposta,
  incluir um campo sensivel "so para facilitar" deixa de ser uma escolha invisivel.

Uma API sem documentacao e sem testes pode estar correta, mas ninguem consegue **provar** isso — e
em integracao o que nao se pode provar, na pratica, nao se pode confiar.

## Licenca

MIT
