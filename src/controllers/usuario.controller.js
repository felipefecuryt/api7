import * as repo from '../repositories/usuarioRepository.js';
import { NotFoundError } from '../errors/index.js';

/** GET /usuarios - restrita a admin. Nunca devolve o hash das senhas. */
export const listar = async (_req, res) => {
  const usuarios = await repo.list();
  return res.status(200).json({ status: 200, data: usuarios.map(repo.sanitizar) });
};

/** DELETE /usuarios/:id - restrita a admin (403 para perfil comum). */
export const remover = async (req, res) => {
  const removido = await repo.remove(req.params.id);
  if (!removido) throw new NotFoundError(`Usuario com id ${req.params.id} nao encontrado.`);
  return res.status(200).json({ status: 200, data: repo.sanitizar(removido) });
};
