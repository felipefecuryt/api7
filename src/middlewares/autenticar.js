import jwt from 'jsonwebtoken';
import env from '../config/env.js';
import { UnauthorizedError, TokenExpiredError } from '../errors/index.js';

/**
 * Middleware de AUTENTICACAO.
 *
 * Intercepta rotas privadas, exige `Authorization: Bearer <token>`, verifica a
 * assinatura e a expiracao e anexa o usuario autenticado em `req.usuario`.
 * Nada depois dele roda se o token nao for valido.
 */
export const autenticar = (req, _res, next) => {
  const header = req.headers.authorization;

  if (!header) {
    return next(
      new UnauthorizedError(
        'Token nao informado. Envie o header Authorization: Bearer <token>.',
        'TOKEN_MISSING'
      )
    );
  }

  const [esquema, token] = header.split(' ');

  if (esquema !== 'Bearer' || !token) {
    return next(
      new UnauthorizedError(
        'Formato do header invalido. Use: Authorization: Bearer <token>.',
        'TOKEN_MALFORMED'
      )
    );
  }

  try {
    const payload = jwt.verify(token, env.JWT_SECRET);
    req.usuario = { id: payload.sub, perfil: payload.perfil, email: payload.email };
    return next();
  } catch (erro) {
    // Codigo proprio para expirado: o cliente sabe que deve renovar, e nao que
    // o token foi forjado.
    if (erro.name === 'TokenExpiredError') return next(new TokenExpiredError());
    return next(new UnauthorizedError('Token invalido.', 'TOKEN_INVALID'));
  }
};

export default autenticar;
