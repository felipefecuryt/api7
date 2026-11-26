import crypto from 'node:crypto';
import dotenv from 'dotenv';
import { z } from 'zod';

dotenv.config();

/**
 * Configuracao validada na subida do processo.
 *
 * Em producao o JWT_SECRET e OBRIGATORIO: sem ele o processo nem sobe, em vez de
 * rodar com um segredo fraco e descobrir isso depois. Em desenvolvimento/teste,
 * um segredo aleatorio e gerado em memoria para que `npm test` e `npm start`
 * funcionem sem .env - o efeito colateral e que todo restart invalida os tokens
 * emitidos antes, o que e aceitavel localmente.
 */
const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().positive().default(3000),
  JWT_SECRET: z.string().min(32, 'JWT_SECRET deve ter ao menos 32 caracteres.').optional(),
  JWT_EXPIRES_IN: z.string().default('1h'),
  BCRYPT_ROUNDS: z.coerce.number().int().min(4).max(15).default(10),
  ADMIN_EMAIL: z.string().email().default('admin@exemplo.com'),
  ADMIN_PASSWORD: z.string().min(8).default('admin12345'),
  LOG_LEVEL: z.string().default('info')
});

const resultado = envSchema.safeParse(process.env);

if (!resultado.success) {
  const problemas = resultado.error.issues.map((i) => `  - ${i.path.join('.')}: ${i.message}`);
  console.error(`Configuracao de ambiente invalida:\n${problemas.join('\n')}`);
  process.exit(1);
}

const env = resultado.data;

if (!env.JWT_SECRET) {
  if (env.NODE_ENV === 'production') {
    console.error('JWT_SECRET e obrigatorio em producao. Defina a variavel de ambiente.');
    process.exit(1);
  }
  env.JWT_SECRET = crypto.randomBytes(48).toString('hex');
  env.SEGREDO_EFEMERO = true;
}

export default env;
