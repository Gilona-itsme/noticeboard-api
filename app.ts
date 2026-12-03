import 'dotenv/config';
import express from 'express';
import helmet from 'helmet';
import swaggerUi from 'swagger-ui-express';
import errorHandler from './src/middleware/errorHandler.ts';
import notFoundHandler from './src/middleware/notFoundHandler.ts';
import authRoutes from './src/routes/auth.routes.ts';
import announcementsRoutes from './src/routes/announcements.routes.ts';
import { generateOpenApiDocument } from './src/openapi.ts';
import logger, { httpLogger } from './src/logger.ts';
import { corsMiddleware} from './src//middleware//cors.ts'

const app = express();

app.use(httpLogger);

const openApiDocument = generateOpenApiDocument();
app.use('/api-docs', swaggerUi.serve, swaggerUi.setup(openApiDocument));

app.use(helmet());
app.use(corsMiddleware);
app.use(express.json());

app.use('/auth', authRoutes);
app.use('/announcements', announcementsRoutes);


app.use(notFoundHandler);
app.use(errorHandler);

export default app;

