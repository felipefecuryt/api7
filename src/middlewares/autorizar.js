import { ForbiddenError, UnauthorizedError } from '../errors/index.js';

/**
 * Middleware de AUTORIZACAO (RBAC).
 *
 * Roda sempre DEPOIS de `autenticar` e separa as duas perguntas:
 *  - 401 (autenticar): "quem e voce?" - nao sei, nao ha token valido.
 *  - 403 (autorizar):  "voce pode?"   - sei quem e voce, e nao pode.
 *
 * O perfil vem do payload assinado do token, nao do corpo da requisicao: o
 * cliente nao consegue se promover a admin enviando `{"perfil":"admin"}`.
 */
export const autorizar = (...perfisPermitidos) => (req, _res, next) => {
  if (!req.usuario) {
    return next(new UnauthorizedError('Autenticacao necessaria antes da autorizacao.'));
  }

  if (!perfisPermitidos.includes(req.usuario.perfil)) {
    return next(new ForbiddenError(perfisPermitidos));
  }

  return next();
};

export default autorizar;
