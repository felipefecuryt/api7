import * as authService from '../services/auth.service.js';

/** POST /register - rota publica. */
export const register = async (req, res) => {
  const usuario = await authService.registrar(req.body);
  return res.status(201).json({ status: 201, data: usuario });
};

/** POST /login - rota publica, devolve o token. */
export const login = async (req, res) => {
  const resultado = await authService.autenticar(req.body);
  return res.status(200).json({ status: 200, data: resultado });
};

/**
 * GET /perfil - rota privada.
 * `req.usuario` foi preenchido pelo middleware de autenticacao a partir do token.
 */
export const perfil = async (req, res) => res.status(200).json({ status: 200, data: req.usuario });
