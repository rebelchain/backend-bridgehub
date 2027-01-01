const app = require('./app');
const config = require('./config/config');
const logger = require('./config/logger');
const prisma = require('../prisma/index');

let server;

const startServer = async () => {
  try {
    await prisma.$connect();
    logger.info('Connected to PostgreSQL database');

    server = app.listen(config.port, () => {
      logger.info(`BridgeHub API listening on port ${config.port} (${config.env})`);
      if (config.enableSwaggerDocs) {
        logger.info(`Swagger docs available at http://localhost:${config.port}/v1/docs`);
      }
    });
  } catch (error) {
    logger.error('Failed to start server:', error);
    process.exit(1);
  }
};

const shutdown = async (signal, exitCode = 0) => {
  logger.info(`${signal} received. Starting graceful shutdown...`);
  if (server) {
    server.close(async () => {
      logger.info('HTTP server closed');
      await prisma.$disconnect();
      logger.info('Database disconnected');
      process.exit(exitCode);
    });
  } else {
    await prisma.$disconnect();
    process.exit(exitCode);
  }
};

process.on('uncaughtException', (error) => {
  logger.error('Uncaught exception:', error);
  shutdown('uncaughtException', 1);
});

process.on('unhandledRejection', (error) => {
  logger.error('Unhandled rejection:', error);
  shutdown('unhandledRejection', 1);
});

process.on('SIGTERM', () => shutdown('SIGTERM', 0));
process.on('SIGINT', () => shutdown('SIGINT', 0));

startServer();
