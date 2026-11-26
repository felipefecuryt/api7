import app from './app.js';
import env from './config/env.js';
import logger from './config/logger.js';
import { garantirAdmin } from './services/auth.service.js';

const iniciar = async () => {
  const admin = await garantirAdmin();
  if (admin) logger.info(`Administrador inicial criado: ${admin.email}`);

  if (env.SEGREDO_EFEMERO) {
    logger.warn(
      'JWT_SECRET nao definido: um segredo aleatorio foi gerado para esta execucao. Os tokens expiram ao reiniciar. Defina JWT_SECRET no .env.'
    );
  }

  const server = app.listen(env.PORT, () => {
    logger.info(`Servidor ouvindo em http://localhost:${env.PORT}`);
    logger.info(`Documentacao em http://localhost:${env.PORT}/api-docs`);
  });

  process.on('unhandledRejection', (reason) => {
    logger.error('unhandledRejection', { reason: reason instanceof Error ? reason.stack : reason });
  });

  process.on('uncaughtException', (err) => {
    logger.error('uncaughtException', { name: err.name, message: err.message, stack: err.stack });
  });

  const encerrar = (sinal) => () => {
    logger.info(`${sinal} recebido, encerrando o servidor.`);
    server.close(() => process.exit(0));
  };

  process.on('SIGTERM', encerrar('SIGTERM'));
  process.on('SIGINT', encerrar('SIGINT'));
};

iniciar();
