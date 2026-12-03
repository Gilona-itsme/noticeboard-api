import 'dotenv/config';
import app from './app.ts';
import logger from './src/logger.ts';

const PORT = Number(process.env.PORT) || 3000;
app.listen(PORT, () => logger.info(`Server: http://localhost:${PORT} | docs: /api-docs`));

