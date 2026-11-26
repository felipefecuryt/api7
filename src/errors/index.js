import AppError from './AppError.js';

/** 400 - corpo ou parametros invalidos. */
export class ValidationError extends AppError {
  constructor(details = [], message = 'Os dados fornecidos sao invalidos.') {
    super(message, 400, 'VALIDATION_ERROR', details);
  }
}

/** 404 - recurso ou rota inexistente. */
export class NotFoundError extends AppError {
  constructor(message = 'Recurso nao encontrado.') {
    super(message, 404, 'NOT_FOUND');
  }
}

/** 409 - e-mail ja cadastrado. */
export class UserAlreadyExistsError extends AppError {
  constructor(email) {
    super(`Ja existe um usuario cadastrado com o e-mail ${email}.`, 409, 'USER_ALREADY_EXISTS', [
      { field: 'email', message: 'E-mail ja cadastrado.' }
    ]);
  }
}

/**
 * 401 - credenciais invalidas no login.
 *
 * A mensagem e deliberadamente generica: dizer "e-mail nao existe" versus
 * "senha errada" entrega ao atacante a lista de quem tem conta no sistema
 * (user enumeration).
 */
export class InvalidCredentialsError extends AppError {
  constructor() {
    super('E-mail ou senha incorretos.', 401, 'INVALID_CREDENTIALS');
  }
}

/** 401 - token ausente, malformado ou com assinatura invalida. */
export class UnauthorizedError extends AppError {
  constructor(message = 'Autenticacao necessaria.', code = 'UNAUTHORIZED') {
    super(message, 401, code);
  }
}

/** 401 - token valido, mas expirado (codigo proprio para o cliente renovar). */
export class TokenExpiredError extends AppError {
  constructor() {
    super('Token expirado. Faca login novamente.', 401, 'TOKEN_EXPIRED');
  }
}

/** 403 - autenticado, porem sem o perfil exigido pela rota. */
export class ForbiddenError extends AppError {
  constructor(perfisPermitidos = []) {
    super('Voce nao tem permissao para acessar este recurso.', 403, 'FORBIDDEN', [
      { field: 'perfil', message: `Perfil necessario: ${perfisPermitidos.join(' ou ')}.` }
    ]);
  }
}

export { AppError };
