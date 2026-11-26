import { Router } from 'express';
import validate from '../middlewares/validate.js';
import asyncHandler from '../middlewares/asyncHandler.js';
import autenticar from '../middlewares/autenticar.js';
import autorizar from '../middlewares/autorizar.js';
import { registerSchema, loginSchema, idParamSchema } from '../schemas/auth.schema.js';
import * as auth from '../controllers/auth.controller.js';
import * as usuarios from '../controllers/usuario.controller.js';

const routes = Router();

routes.get('/health', (_req, res) => res.json({ status: 200, uptime: process.uptime() }));

// ---------- Rotas publicas ----------
routes.post('/register', validate(registerSchema), asyncHandler(auth.register));
routes.post('/login', validate(loginSchema), asyncHandler(auth.login));

// ---------- Rotas privadas (exigem token valido) ----------
routes.get('/perfil', autenticar, asyncHandler(auth.perfil));

// ---------- Rotas administrativas (token valido + perfil admin) ----------
routes.get('/usuarios', autenticar, autorizar('admin'), asyncHandler(usuarios.listar));
routes.delete(
  '/usuarios/:id',
  autenticar,
  autorizar('admin'),
  validate(idParamSchema, 'params'),
  asyncHandler(usuarios.remover)
);

export default routes;
