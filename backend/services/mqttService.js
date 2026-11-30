const mqtt = require('mqtt');
const { processTelemetryPacket } = require('../controllers/telemetryController');

let mqttClient = null;

const MQTT_BROKER_URL = process.env.MQTT_BROKER_URL || 'mqtt://broker.emqx.io:1883';

// Topics to listen to from industrial IoT gateways
const DEFAULT_TOPICS = [
  'power/#',
  'dark/#',
  'dark/read',
  'TAP12/#',
  'TAP001/#',
  'TAP002/#',
  'TAP003/#',
  'MC_001/#',
  '4423A77ED7EF3E57B57F1CD28C6E0122/#',
  'v1/devices/me/telemetry',
  'telemetry/#',
  'precisol/#',
  'devices/#',
  'read/#',
];

const initializeMqtt = () => {
  try {
    console.log(`🔌 [MQTT] Connecting to broker: ${MQTT_BROKER_URL}...`);

    mqttClient = mqtt.connect(MQTT_BROKER_URL, {
      clientId: `power_backend_${Math.random().toString(16).slice(2, 10)}`,
      protocolVersion: 4, // Enforces MQTT Protocol Version 3.1.1
      protocolId: 'MQTT',
      clean: true,
      connectTimeout: 10000,
      reconnectPeriod: 5000,
    });

    mqttClient.on('connect', () => {
      console.log(`✅ [MQTT] Successfully connected to broker: ${MQTT_BROKER_URL}`);

      mqttClient.subscribe(DEFAULT_TOPICS, (err, granted) => {
        if (err) {
          console.error('❌ [MQTT] Subscription error:', err.message);
        } else {
          console.log(`📡 [MQTT] Subscribed to ${granted.length} topic patterns:`, granted.map(g => g.topic).join(', '));
        }
      });
    });

    mqttClient.on('message', async (topic, message) => {
      try {
        const rawString = message.toString();
        console.log(`⚡ [MQTT MESSAGE] Received on "${topic}" (${rawString.length} bytes)`);

        // Extract possible machine name from topic (e.g. power/TAP002/telemetry -> TAP002)
        const parts = topic.split('/');
        let fallbackMachine = '';
        for (const part of parts) {
          if (part.startsWith('TAP') || part.startsWith('MC_') || part.startsWith('SAFC_')) {
            fallbackMachine = part;
            break;
          }
        }
        if (!fallbackMachine && !['power', 'v1', 'dark', 'read', 'devices', 'precisol'].includes(parts[0])) {
          fallbackMachine = parts[0];
        }
        if (!fallbackMachine) {
          fallbackMachine = 'TAP002';
        }

        let parsedBody;
        try {
          parsedBody = JSON.parse(rawString);
        } catch (e) {
          parsedBody = rawString;
        }

        const result = await processTelemetryPacket(parsedBody, fallbackMachine);
        if (result.success) {
          console.log(`✅ [MQTT INGEST] Processed for machine "${result.machineId}" (${result.registersCount} registers)`);
        } else {
          console.warn(`⚠️ [MQTT INGEST] Could not process payload from "${topic}":`, result.error);
        }
      } catch (err) {
        console.error('❌ [MQTT] Error processing message:', err.message);
      }
    });

    mqttClient.on('error', (err) => {
      console.error('❌ [MQTT] Client Error:', err.message);
    });

    mqttClient.on('offline', () => {
      console.warn('⚠️ [MQTT] Client went offline. Reconnecting in background...');
    });

    return mqttClient;
  } catch (error) {
    console.error('❌ [MQTT] Failed to initialize:', error.message);
    return null;
  }
};

module.exports = {
  initializeMqtt,
  getMqttClient: () => mqttClient,
};
