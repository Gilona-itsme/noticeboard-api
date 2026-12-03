import 'dotenv/config';
import express from 'express';
import swaggerUi from 'swagger-ui-express';
import errorHandler from './src/middleware/errorHandler.ts';
import notFoundHandler from './src/middleware/notFoundHandler.ts';
import authRoutes from './src/routes/auth.routes.ts';
import announcementsRoutes from './src/routes/announcements.routes.ts';
import { generateOpenApiDocument } from './src/openapi.ts';
import logger, { httpLogger } from './src/logger.ts';

const app = express();

app.use(express.json());
app.use(httpLogger);
app.use('/auth', authRoutes);
app.use('/announcements', announcementsRoutes);

const openApiDocument = generateOpenApiDocument();
app.use('/api-docs', swaggerUi.serve, swaggerUi.setup(openApiDocument));

app.use(notFoundHandler);
app.use(errorHandler);

export default app;

