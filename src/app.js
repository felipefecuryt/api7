import express from 'express';
import swaggerUi from 'swagger-ui-express';
import './config/zodPtBr.js';
import openapi from './docs/openapi.js';
import routes from './routes/index.js';
import notFoundHandler from './middlewares/notFoundHandler.js';
import errorHandler from './middlewares/errorHandler.js';

const app = express();

app.use(express.json());

// Documentacao interativa. `persistAuthorization` mantem o token colado no
// cadeado entre recarregamentos da pagina.
app.use(
  '/api-docs',
  swaggerUi.serve,
  swaggerUi.setup(openapi, {
    swaggerOptions: { persistAuthorization: true },
    customSiteTitle: 'API de Autenticacao - Documentacao'
  })
);

// O mesmo contrato em JSON, para importar no Postman/Insomnia.
app.get('/api-docs.json', (_req, res) => res.json(openapi));

app.use(routes);

// A ordem importa: 404 primeiro, handler global de erros sempre por ultimo.
app.use(notFoundHandler);
app.use(errorHandler);

export default app;
