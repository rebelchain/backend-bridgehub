const { version } = require('../../package.json');
const config = require('../config/config');

const swaggerDef = {
  openapi: '3.0.0',
  info: {
    title: 'BridgeHub Spaces API',
    version,
    description:
      'Production-ready REST API for BridgeHub Coworking Space Management with stateful JWT refresh token rotation, RBAC, space approval workflow, availability slots, and transactional reservations.',
  },
  servers: [
    {
      url: `http://localhost:${config.port}/v1`,
      description: 'Local development server',
    },
    {
      url: 'https://bridgehubspaces.duckdns.org/v1',
      description: 'Production VPS (Caddy HTTPS)',
    },
  ],
};

module.exports = swaggerDef;
