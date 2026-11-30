const http = require('http');
const express = require('express');
const cors = require('cors');
const dotenv = require('dotenv');
const connectDB = require('./config/db');
const { initializeSockets } = require('./sockets/socketManager');
const { initializeMqtt } = require('./services/mqttService');

// Load environment variables
dotenv.config();

const app = express();
const server = http.createServer(app);

// Initialize Socket.IO engine
const io = initializeSockets(server);

// Middleware
app.use(cors({ origin: '*' }));
app.use(express.json({ limit: '10mb' }));
app.use(express.text({ limit: '10mb', type: ['text/plain', 'text/*', 'application/octet-stream'] }));
app.use(express.urlencoded({ extended: true, limit: '10mb' }));

// Real-Time Request Logger for Render Logs Console
app.use((req, res, next) => {
  // Skip noisy socket.io heartbeats
  if (req.originalUrl.startsWith('/socket.io')) return next();
  const start = Date.now();
  res.on('finish', () => {
    const duration = Date.now() - start;
    const isGateway = req.originalUrl.includes('read') || req.originalUrl.includes('telemetry');
    const badge = isGateway ? '⚡ [IOT GATEWAY]' : '🌐 [HTTP]';
    console.log(`${badge} ${req.method} ${req.originalUrl} | Status: ${res.statusCode} (${duration}ms)`);
  });
  next();
});

// Health Check & Root
app.get('/api/health', async (req, res) => {
  const mongoose = require('mongoose');
  const readyState = mongoose.connection.readyState;
  const dbName = mongoose.connection.name;
  let machineCount = 0;
  let machineIds = [];
  try {
    if (readyState === 1) {
      const Machine = require('./models/Machine');
      const machines = await Machine.find({}, '_id machineId');
      machineCount = machines.length;
      machineIds = machines.map(m => m.machineId || m._id);
    }
  } catch (e) {
    console.error('Health check DB query error:', e.message);
  }

  res.status(200).json({
    status: 'online',
    timestamp: new Date().toISOString(),
    service: 'Power Monitoring & Control Backend',
    database: {
      connected: readyState === 1,
      readyState,
      dbName,
      machineCount,
      machineIds,
    },
  });
});

// Mount Routes
app.use('/api/auth', require('./routes/authRoutes'));
app.use('/api/admin/users', require('./routes/userRoutes'));
app.use('/api', require('./routes/telemetryRoutes'));
app.use('/api/machines', require('./routes/machineRoutes'));
app.use('/', require('./routes/telemetryRoutes')); // Backwards compatibility for root /:machineId/read.json

// 404 Handler
app.use((req, res) => {
  res.status(404).json({ error: `Route not found: ${req.method} ${req.originalUrl}` });
});

// Error handling middleware
app.use((err, req, res, next) => {
  if (err instanceof SyntaxError && (err.status === 400 || err.statusCode === 400)) {
    return res.status(400).json({
      error: 'Malformed JSON payload',
      message: err.message,
      suggestion: 'Check that your request body starts with "{" and ends with "}", with no missing braces or extra quotes.'
    });
  }
  console.error('Unhandled Server Error:', err);
  res.status(500).json({ error: 'Internal Server Error', message: err.message });
});

const PORT = process.env.PORT || 5000;

// Connect to MongoDB Atlas and start HTTP + Socket.IO server
const startServer = async () => {
  await connectDB();

  // Initialize background MQTT telemetry subscriber
  initializeMqtt();

  server.listen(PORT, () => {
    console.log(`=======================================================`);
    console.log(`🚀 Power Monitoring Backend Server Running on Port ${PORT}`);
    console.log(`📡 Ingestion API: POST http://localhost:${PORT}/api/machines/:machineId/read`);
    console.log(`🔌 WebSockets:   ws://localhost:${PORT}`);
    console.log(`🏥 Health Check: GET  http://localhost:${PORT}/api/health`);
    console.log(`=======================================================`);
  });
};

if (require.main === module) {
  startServer();
}

module.exports = { app, server, startServer };
