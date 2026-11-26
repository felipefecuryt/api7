import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import env from '../config/env.js';
import * as repo from '../repositories/usuarioRepository.js';
import { UserAlreadyExistsError, InvalidCredentialsError } from '../errors/index.js';

/**
 * Gera o hash da senha.
 *
 * bcrypt e uma funcao de mao unica e lenta de proposito: o custo (`rounds`)
 * define quantas vezes a derivacao e repetida, encarecendo ataque de forca
 * bruta. O salt e gerado por senha e embutido no proprio hash, entao duas
 * pessoas com a mesma senha produzem hashes diferentes - o que inviabiliza
 * rainbow tables.
 */
export const gerarHash = (senha) => bcrypt.hash(senha, env.BCRYPT_ROUNDS);

/** Compara a senha enviada com o hash salvo. Nunca descriptografa nada. */
export const conferirSenha = (senha, senhaHash) => bcrypt.compare(senha, senhaHash);

/** Assina o token com o id e o perfil - o que o middleware de RBAC precisa. */
export const assinarToken = (usuario) =>
  jwt.sign(
    { sub: usuario.id, perfil: usuario.perfil, email: usuario.email },
    env.JWT_SECRET,
    { expiresIn: env.JWT_EXPIRES_IN }
  );

/** Registro publico: sempre cria com perfil "comum". */
export const registrar = async ({ nome, email, senha }) => {
  if (await repo.findByEmail(email)) throw new UserAlreadyExistsError(email);

  const senhaHash = await gerarHash(senha);
  const usuario = await repo.create({ nome, email, senhaHash, perfil: 'comum' });
  return repo.sanitizar(usuario);
};

/**
 * Login: confere as credenciais e emite o token.
 *
 * E-mail inexistente e senha errada produzem a MESMA resposta (401
 * INVALID_CREDENTIALS), para nao revelar quais e-mails estao cadastrados.
 */
export const autenticar = async ({ email, senha }) => {
  const usuario = await repo.findByEmail(email);
  if (!usuario) throw new InvalidCredentialsError();

  const senhaConfere = await conferirSenha(senha, usuario.senhaHash);
  if (!senhaConfere) throw new InvalidCredentialsError();

  return {
    token: assinarToken(usuario),
    tokenType: 'Bearer',
    expiresIn: env.JWT_EXPIRES_IN,
    usuario: repo.sanitizar(usuario)
  };
};

/**
 * Cria o administrador inicial, se ainda nao existir.
 * Sem isso nao haveria como testar as rotas de admin numa base vazia.
 */
export const garantirAdmin = async () => {
  if (await repo.findByEmail(env.ADMIN_EMAIL)) return null;

  const senhaHash = await gerarHash(env.ADMIN_PASSWORD);
  return repo.create({ nome: 'Administrador', email: env.ADMIN_EMAIL, senhaHash, perfil: 'admin' });
};
