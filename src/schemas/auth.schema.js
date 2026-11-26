import { z } from 'zod';

/**
 * Regras de senha.
 * Comprimento minimo pesa mais que "caractere especial obrigatorio": senhas
 * longas resistem melhor a forca bruta do que senhas curtas e enfeitadas.
 */
const senha = z
  .string({ required_error: 'O campo senha e obrigatorio.' })
  .min(8, 'A senha deve ter ao menos 8 caracteres.')
  .max(72, 'A senha deve ter no maximo 72 caracteres (limite do bcrypt).');

export const registerSchema = z
  .object({
    nome: z
      .string({ required_error: 'O campo nome e obrigatorio.' })
      .trim()
      .min(3, 'O nome deve ter ao menos 3 caracteres.')
      .max(100),
    email: z
      .string({ required_error: 'O campo email e obrigatorio.' })
      .trim()
      .toLowerCase()
      .email('O formato do e-mail esta incorreto.'),
    senha
  })
  .strict();

export const loginSchema = z
  .object({
    email: z
      .string({ required_error: 'O campo email e obrigatorio.' })
      .trim()
      .toLowerCase()
      .email('O formato do e-mail esta incorreto.'),
    senha: z.string({ required_error: 'O campo senha e obrigatorio.' }).min(1, 'A senha e obrigatoria.')
  })
  .strict();

export const idParamSchema = z.object({
  id: z.coerce.number().int('O id deve ser um numero inteiro.').positive('O id deve ser maior que 0.')
});
