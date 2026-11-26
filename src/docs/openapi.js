import env from '../config/env.js';

/** Resposta de erro padronizada - referenciada por todos os endpoints. */
const erroSchema = {
  type: 'object',
  properties: {
    status: { type: 'integer', example: 401 },
    error: { type: 'string', example: 'TOKEN_MISSING' },
    message: { type: 'string', example: 'Token nao informado.' },
    details: {
      type: 'array',
      items: {
        type: 'object',
        properties: { field: { type: 'string' }, message: { type: 'string' } }
      }
    },
    path: { type: 'string', example: '/perfil' },
    timestamp: { type: 'string', format: 'date-time' }
  }
};

const respostaErro = (descricao, codigo) => ({
  description: descricao,
  content: { 'application/json': { schema: { $ref: '#/components/schemas/Erro' }, example: codigo } }
});

/**
 * Documento OpenAPI 3.0 servido pelo Swagger UI em /api-docs.
 *
 * Escrito como objeto JavaScript (em vez de anotacoes espalhadas pelo codigo)
 * para que o contrato possa ser lido num unico arquivo e exportado como JSON
 * em /api-docs.json, pronto para importar no Postman ou no Insomnia.
 */
const openapi = {
  openapi: '3.0.3',
  info: {
    title: 'API de Autenticacao, RBAC e Documentacao',
    version: '1.0.0',
    description:
      'API protegida com hash de senha (bcrypt), login com JWT e controle de acesso por perfil (RBAC).\n\n' +
      '**Como testar rotas protegidas aqui:**\n' +
      '1. `POST /register` cria um usuario de perfil `comum`.\n' +
      '2. `POST /login` devolve o token.\n' +
      '3. Clique em **Authorize** (cadeado, no topo) e cole apenas o token.\n' +
      '4. As rotas privadas passam a enviar `Authorization: Bearer <token>` automaticamente.\n\n' +
      `Para as rotas de admin, use as credenciais do administrador inicial (padrao: \`${env.ADMIN_EMAIL}\`).`
  },
  servers: [{ url: '/', description: 'Servidor atual' }],
  tags: [
    { name: 'Autenticacao', description: 'Registro, login e perfil do usuario logado' },
    { name: 'Usuarios (admin)', description: 'Rotas restritas ao perfil admin' },
    { name: 'Infra', description: 'Disponibilidade' }
  ],
  components: {
    securitySchemes: {
      bearerAuth: {
        type: 'http',
        scheme: 'bearer',
        bearerFormat: 'JWT',
        description: 'Cole o token devolvido por POST /login (sem a palavra Bearer).'
      }
    },
    schemas: {
      Erro: erroSchema,
      Usuario: {
        type: 'object',
        description: 'O campo senha/senhaHash NUNCA aparece na resposta.',
        properties: {
          id: { type: 'integer', example: 1 },
          nome: { type: 'string', example: 'Ana Souza' },
          email: { type: 'string', format: 'email', example: 'ana@exemplo.com' },
          perfil: { type: 'string', enum: ['comum', 'admin'], example: 'comum' },
          criadoEm: { type: 'string', format: 'date-time' }
        }
      },
      RegisterInput: {
        type: 'object',
        required: ['nome', 'email', 'senha'],
        properties: {
          nome: { type: 'string', minLength: 3, example: 'Ana Souza' },
          email: { type: 'string', format: 'email', example: 'ana@exemplo.com' },
          senha: { type: 'string', minLength: 8, format: 'password', example: 'senhaforte123' }
        }
      },
      LoginInput: {
        type: 'object',
        required: ['email', 'senha'],
        properties: {
          email: { type: 'string', format: 'email', example: 'ana@exemplo.com' },
          senha: { type: 'string', format: 'password', example: 'senhaforte123' }
        }
      },
      LoginOutput: {
        type: 'object',
        properties: {
          status: { type: 'integer', example: 200 },
          data: {
            type: 'object',
            properties: {
              token: { type: 'string', example: 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...' },
              tokenType: { type: 'string', example: 'Bearer' },
              expiresIn: { type: 'string', example: '1h' },
              usuario: { $ref: '#/components/schemas/Usuario' }
            }
          }
        }
      }
    }
  },
  paths: {
    '/health': {
      get: {
        tags: ['Infra'],
        summary: 'Checagem de disponibilidade',
        security: [],
        responses: { 200: { description: 'API no ar' } }
      }
    },
    '/register': {
      post: {
        tags: ['Autenticacao'],
        summary: 'Cria um usuario (perfil comum)',
        description: 'Rota publica. A senha e salva como hash bcrypt; o texto plano nao e persistido.',
        security: [],
        requestBody: {
          required: true,
          content: { 'application/json': { schema: { $ref: '#/components/schemas/RegisterInput' } } }
        },
        responses: {
          201: {
            description: 'Usuario criado',
            content: {
              'application/json': {
                schema: {
                  type: 'object',
                  properties: {
                    status: { type: 'integer' },
                    data: { $ref: '#/components/schemas/Usuario' }
                  }
                }
              }
            }
          },
          400: respostaErro('Dados invalidos (VALIDATION_ERROR)'),
          409: respostaErro('E-mail ja cadastrado (USER_ALREADY_EXISTS)')
        }
      }
    },
    '/login': {
      post: {
        tags: ['Autenticacao'],
        summary: 'Autentica e devolve o token JWT',
        security: [],
        requestBody: {
          required: true,
          content: { 'application/json': { schema: { $ref: '#/components/schemas/LoginInput' } } }
        },
        responses: {
          200: {
            description: 'Token emitido',
            content: { 'application/json': { schema: { $ref: '#/components/schemas/LoginOutput' } } }
          },
          400: respostaErro('Dados invalidos'),
          401: respostaErro('Credenciais incorretas (INVALID_CREDENTIALS)')
        }
      }
    },
    '/perfil': {
      get: {
        tags: ['Autenticacao'],
        summary: 'Dados do usuario autenticado',
        description: 'Rota privada: exige token valido. Os dados vem do payload do token.',
        security: [{ bearerAuth: [] }],
        responses: {
          200: { description: 'Usuario autenticado' },
          401: respostaErro('Token ausente, invalido ou expirado')
        }
      }
    },
    '/usuarios': {
      get: {
        tags: ['Usuarios (admin)'],
        summary: 'Lista usuarios',
        description: 'Exige token valido E perfil admin. Perfil comum recebe 403.',
        security: [{ bearerAuth: [] }],
        responses: {
          200: {
            description: 'Lista de usuarios (sem hash de senha)',
            content: {
              'application/json': {
                schema: {
                  type: 'object',
                  properties: {
                    status: { type: 'integer' },
                    data: { type: 'array', items: { $ref: '#/components/schemas/Usuario' } }
                  }
                }
              }
            }
          },
          401: respostaErro('Sem token valido'),
          403: respostaErro('Perfil insuficiente (FORBIDDEN)')
        }
      }
    },
    '/usuarios/{id}': {
      delete: {
        tags: ['Usuarios (admin)'],
        summary: 'Remove um usuario',
        description: 'Rota administrativa. Perfil comum recebe 403 Forbidden.',
        security: [{ bearerAuth: [] }],
        parameters: [
          {
            name: 'id',
            in: 'path',
            required: true,
            schema: { type: 'integer', minimum: 1 },
            description: 'Id do usuario'
          }
        ],
        responses: {
          200: { description: 'Usuario removido' },
          401: respostaErro('Sem token valido'),
          403: respostaErro('Perfil insuficiente (FORBIDDEN)'),
          404: respostaErro('Usuario inexistente (NOT_FOUND)')
        }
      }
    }
  }
};

export default openapi;
