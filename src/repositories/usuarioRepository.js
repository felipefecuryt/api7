/**
 * "Banco de dados" de usuarios em memoria.
 *
 * O campo armazenado e `senhaHash`, nunca `senha`. A senha em texto plano
 * existe apenas na variavel local do service durante a requisicao e e
 * descartada em seguida.
 */
const usuarios = [];
let proximoId = 1;

export const PERFIS = ['comum', 'admin'];

export const findByEmail = async (email) => usuarios.find((u) => u.email === email) ?? null;

export const findById = async (id) => usuarios.find((u) => u.id === id) ?? null;

export const list = async () => [...usuarios];

export const create = async ({ nome, email, senhaHash, perfil = 'comum' }) => {
  const usuario = {
    id: proximoId++,
    nome,
    email,
    senhaHash,
    perfil,
    criadoEm: new Date().toISOString()
  };
  usuarios.push(usuario);
  return usuario;
};

export const remove = async (id) => {
  const indice = usuarios.findIndex((u) => u.id === id);
  if (indice === -1) return null;
  return usuarios.splice(indice, 1)[0];
};

export const reset = () => {
  usuarios.length = 0;
  proximoId = 1;
};

/**
 * Remove o hash antes de qualquer resposta HTTP.
 * Toda saida de usuario da API passa por aqui - e a unica barreira que impede
 * o hash de vazar em um JSON por descuido.
 */
export const sanitizar = ({ senhaHash, ...publico }) => publico;
