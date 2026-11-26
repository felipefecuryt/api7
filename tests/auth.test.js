process.env.NODE_ENV = 'test';
process.env.JWT_SECRET = 'segredo-de-teste-com-mais-de-32-caracteres-aqui';
process.env.BCRYPT_ROUNDS = '4'; // custo baixo so nos testes, para rodarem rapido

const { test, before, after, describe } = await import('node:test');
const assert = (await import('node:assert/strict')).default;
const { default: app } = await import('../src/app.js');
const repo = await import('../src/repositories/usuarioRepository.js');
const { garantirAdmin } = await import('../src/services/auth.service.js');

let server;
let base;

const COMUM = { nome: 'Ana Souza', email: 'ana@exemplo.com', senha: 'senhaforte123' };
const ADMIN_EMAIL = process.env.ADMIN_EMAIL ?? 'admin@exemplo.com';
const ADMIN_SENHA = process.env.ADMIN_PASSWORD ?? 'admin12345';

const req = async (metodo, rota, { corpo, token } = {}) => {
  const headers = {};
  if (corpo !== undefined) headers['Content-Type'] = 'application/json';
  if (token) headers.Authorization = `Bearer ${token}`;

  const res = await fetch(`${base}${rota}`, {
    method: metodo,
    headers,
    body: corpo === undefined ? undefined : JSON.stringify(corpo)
  });

  return { status: res.status, corpo: await res.json().catch(() => null) };
};

const logar = async (email, senha) => {
  const { corpo } = await req('POST', '/login', { corpo: { email, senha } });
  return corpo.data.token;
};

before(async () => {
  server = app.listen(0);
  await new Promise((resolve) => server.once('listening', resolve));
  base = `http://127.0.0.1:${server.address().port}`;
  await garantirAdmin();
});

after(() => server.close());

describe('Parte 1 - registro e hash de senha', () => {
  test('POST /register cria usuario com perfil comum', async () => {
    const { status, corpo } = await req('POST', '/register', { corpo: COMUM });
    assert.equal(status, 201);
    assert.equal(corpo.data.email, COMUM.email);
    assert.equal(corpo.data.perfil, 'comum');
  });

  test('a resposta NUNCA contem senha nem hash', async () => {
    const { corpo } = await req('POST', '/register', {
      corpo: { ...COMUM, email: 'sem-hash@exemplo.com' }
    });
    const texto = JSON.stringify(corpo);
    assert.equal(corpo.data.senha, undefined);
    assert.equal(corpo.data.senhaHash, undefined);
    assert.ok(!texto.includes(COMUM.senha), 'a senha em texto plano vazou na resposta');
    assert.ok(!texto.includes('$2'), 'o hash bcrypt vazou na resposta');
  });

  test('a senha e persistida como hash bcrypt, nunca em texto plano', async () => {
    const usuario = await repo.findByEmail(COMUM.email);
    assert.ok(usuario.senhaHash.startsWith('$2'), 'nao parece um hash bcrypt');
    assert.notEqual(usuario.senhaHash, COMUM.senha);
    assert.equal(usuario.senha, undefined);
  });

  test('hashes de senhas iguais sao diferentes (salt por usuario)', async () => {
    await req('POST', '/register', { corpo: { ...COMUM, email: 'outra@exemplo.com' } });
    const a = await repo.findByEmail(COMUM.email);
    const b = await repo.findByEmail('outra@exemplo.com');
    assert.notEqual(a.senhaHash, b.senhaHash);
  });

  test('e-mail duplicado retorna 409', async () => {
    const { status, corpo } = await req('POST', '/register', { corpo: COMUM });
    assert.equal(status, 409);
    assert.equal(corpo.error, 'USER_ALREADY_EXISTS');
  });

  test('dados invalidos retornam 400 com os campos problematicos', async () => {
    const { status, corpo } = await req('POST', '/register', {
      corpo: { nome: 'Jo', email: 'invalido', senha: '123' }
    });
    assert.equal(status, 400);
    const campos = corpo.details.map((d) => d.field);
    for (const campo of ['nome', 'email', 'senha']) assert.ok(campos.includes(campo), campo);
  });

  test('registro publico nao permite escolher o perfil', async () => {
    const { status, corpo } = await req('POST', '/register', {
      corpo: { ...COMUM, email: 'hacker@exemplo.com', perfil: 'admin' }
    });
    assert.equal(status, 400, 'perfil deveria ser recusado como campo nao previsto');
    assert.equal(corpo.error, 'VALIDATION_ERROR');
  });
});

describe('Parte 2 - login e protecao com JWT', () => {
  test('login com credenciais corretas devolve token', async () => {
    const { status, corpo } = await req('POST', '/login', {
      corpo: { email: COMUM.email, senha: COMUM.senha }
    });
    assert.equal(status, 200);
    assert.equal(corpo.data.tokenType, 'Bearer');
    assert.equal(corpo.data.token.split('.').length, 3, 'token JWT deve ter 3 partes');
    assert.equal(corpo.data.usuario.senhaHash, undefined);
  });

  test('o payload do token carrega id e perfil', async () => {
    const token = await logar(COMUM.email, COMUM.senha);
    const payload = JSON.parse(Buffer.from(token.split('.')[1], 'base64url').toString());
    assert.equal(typeof payload.sub, 'number');
    assert.equal(payload.perfil, 'comum');
    assert.ok(payload.exp > payload.iat, 'o token deve ter expiracao');
  });

  test('senha errada e e-mail inexistente devolvem a MESMA resposta 401', async () => {
    const senhaErrada = await req('POST', '/login', {
      corpo: { email: COMUM.email, senha: 'senha-errada-123' }
    });
    const inexistente = await req('POST', '/login', {
      corpo: { email: 'ninguem@exemplo.com', senha: 'senha-errada-123' }
    });

    assert.equal(senhaErrada.status, 401);
    assert.equal(inexistente.status, 401);
    assert.equal(senhaErrada.corpo.error, inexistente.corpo.error);
    assert.equal(senhaErrada.corpo.message, inexistente.corpo.message);
  });

  test('GET /perfil sem token retorna 401', async () => {
    const { status, corpo } = await req('GET', '/perfil');
    assert.equal(status, 401);
    assert.equal(corpo.error, 'TOKEN_MISSING');
  });

  test('GET /perfil com header malformado retorna 401', async () => {
    const res = await fetch(`${base}/perfil`, { headers: { Authorization: 'abc123' } });
    const corpo = await res.json();
    assert.equal(res.status, 401);
    assert.equal(corpo.error, 'TOKEN_MALFORMED');
  });

  test('GET /perfil com token adulterado retorna 401', async () => {
    const token = await logar(COMUM.email, COMUM.senha);
    const adulterado = `${token.slice(0, -4)}aaaa`;
    const { status, corpo } = await req('GET', '/perfil', { token: adulterado });
    assert.equal(status, 401);
    assert.equal(corpo.error, 'TOKEN_INVALID');
  });

  test('GET /perfil com token valido libera o acesso', async () => {
    const token = await logar(COMUM.email, COMUM.senha);
    const { status, corpo } = await req('GET', '/perfil', { token });
    assert.equal(status, 200);
    assert.equal(corpo.data.email, COMUM.email);
    assert.equal(corpo.data.perfil, 'comum');
  });

  test('token expirado retorna 401 TOKEN_EXPIRED', async () => {
    const jwt = (await import('jsonwebtoken')).default;
    const expirado = jwt.sign({ sub: 1, perfil: 'comum' }, process.env.JWT_SECRET, {
      expiresIn: '-1s'
    });
    const { status, corpo } = await req('GET', '/perfil', { token: expirado });
    assert.equal(status, 401);
    assert.equal(corpo.error, 'TOKEN_EXPIRED');
  });

  test('token assinado com outro segredo e rejeitado', async () => {
    const jwt = (await import('jsonwebtoken')).default;
    const forjado = jwt.sign({ sub: 1, perfil: 'admin' }, 'outro-segredo-qualquer-bem-grande', {
      expiresIn: '1h'
    });
    const { status } = await req('GET', '/perfil', { token: forjado });
    assert.equal(status, 401);
  });
});

describe('Parte 3 - RBAC e documentacao', () => {
  test('perfil comum recebe 403 em rota administrativa', async () => {
    const token = await logar(COMUM.email, COMUM.senha);
    const { status, corpo } = await req('DELETE', '/usuarios/1', { token });
    assert.equal(status, 403);
    assert.equal(corpo.error, 'FORBIDDEN');
  });

  test('perfil comum recebe 403 ao listar usuarios', async () => {
    const token = await logar(COMUM.email, COMUM.senha);
    const { status } = await req('GET', '/usuarios', { token });
    assert.equal(status, 403);
  });

  test('rota administrativa sem token retorna 401, nao 403', async () => {
    const { status } = await req('DELETE', '/usuarios/1');
    assert.equal(status, 401);
  });

  test('admin lista usuarios sem nenhum hash na resposta', async () => {
    const token = await logar(ADMIN_EMAIL, ADMIN_SENHA);
    const { status, corpo } = await req('GET', '/usuarios', { token });
    assert.equal(status, 200);
    assert.ok(corpo.data.length > 0);
    assert.ok(!JSON.stringify(corpo.data).includes('$2'), 'hash vazou na listagem');
  });

  test('admin remove usuario e o recurso deixa de existir', async () => {
    const token = await logar(ADMIN_EMAIL, ADMIN_SENHA);
    const criado = await req('POST', '/register', {
      corpo: { nome: 'Para Remover', email: 'remover@exemplo.com', senha: 'senhaforte123' }
    });

    const remocao = await req('DELETE', `/usuarios/${criado.corpo.data.id}`, { token });
    assert.equal(remocao.status, 200);

    const novamente = await req('DELETE', `/usuarios/${criado.corpo.data.id}`, { token });
    assert.equal(novamente.status, 404);
  });

  test('admin com id invalido na rota recebe 400', async () => {
    const token = await logar(ADMIN_EMAIL, ADMIN_SENHA);
    const { status } = await req('DELETE', '/usuarios/abc', { token });
    assert.equal(status, 400);
  });

  test('/api-docs responde e /api-docs.json expoe o contrato com bearerAuth', async () => {
    const html = await fetch(`${base}/api-docs/`);
    assert.equal(html.status, 200);

    const { status, corpo } = await req('GET', '/api-docs.json');
    assert.equal(status, 200);
    assert.equal(corpo.openapi, '3.0.3');
    assert.equal(corpo.components.securitySchemes.bearerAuth.bearerFormat, 'JWT');
    for (const rota of ['/register', '/login', '/perfil', '/usuarios', '/usuarios/{id}']) {
      assert.ok(corpo.paths[rota], `${rota} ausente na documentacao`);
    }
  });
});

describe('Erros gerais', () => {
  test('rota inexistente retorna 404 padronizado', async () => {
    const { status, corpo } = await req('GET', '/nao-existe');
    assert.equal(status, 404);
    assert.equal(corpo.error, 'NOT_FOUND');
    assert.ok(corpo.timestamp);
  });

  test('JSON malformado retorna 400 BAD_JSON', async () => {
    const res = await fetch(`${base}/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: '{"email":"a@a.com",}'
    });
    const corpo = await res.json();
    assert.equal(res.status, 400);
    assert.equal(corpo.error, 'BAD_JSON');
  });

  test('nenhuma resposta de erro expoe stack trace', async () => {
    for (const r of [await req('GET', '/perfil'), await req('GET', '/nao-existe')]) {
      assert.equal(r.corpo.stack, undefined);
    }
  });
});
