const mqtt = require('mqtt');
const { processTelemetryPacket } = require('../controllers/telemetryController');

let mqttClient = null;
const recentMqttMessages = new Map(); // Deduplicates overlapping broker deliveries

const MQTT_BROKER_URL = process.env.MQTT_BROKER_URL || 'mqtt://broker.emqx.io:1883';
const MQTT_USERNAME = process.env.MQTT_USERNAME || '';
const MQTT_PASSWORD = process.env.MQTT_PASSWORD || '';

// Topics to listen to from industrial IoT gateways (avoid overlapping wildcards)
const DEFAULT_TOPICS = [
  '+/read',
  'TAP001/#',
  'TAP002/#',
  'TAP003/#',
  'MC_001/#',
  '4423A77ED7EF3E57B57F1CD28C6E0122/#',
];

const initializeMqtt = () => {
  try {
    console.log(`🔌 [MQTT] Connecting to broker: ${MQTT_BROKER_URL}...`);

    const connectOptions = {
      clientId: `power_backend_${Math.random().toString(16).slice(2, 10)}`,
      protocolVersion: 4, // Enforces MQTT Protocol Version 3.1.1
      protocolId: 'MQTT',
      clean: true,
      connectTimeout: 10000,
      reconnectPeriod: 5000,
    };
    if (MQTT_USERNAME) connectOptions.username = MQTT_USERNAME;
    if (MQTT_PASSWORD) connectOptions.password = MQTT_PASSWORD;

    mqttClient = mqtt.connect(MQTT_BROKER_URL, connectOptions);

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

        // Deduplicate identical MQTT deliveries within 500ms
        const dedupKey = `${topic}::${rawString}`;
        const nowMs = Date.now();
        const prevMs = recentMqttMessages.get(dedupKey);
        if (prevMs && nowMs - prevMs < 500) {
          return;
        }
        recentMqttMessages.set(dedupKey, nowMs);
        if (recentMqttMessages.size > 200) {
          const oldestKey = recentMqttMessages.keys().next().value;
          recentMqttMessages.delete(oldestKey);
        }

        console.log(`⚡ [MQTT MESSAGE] Received on "${topic}" (${rawString.length} bytes)`);

        // Extract machine name from topic
        // Pattern 1: {machineId}/read (e.g. dark/read -> 'dark')
        // Pattern 2: power/{machineId}/telemetry
        const parts = topic.split('/');
        let fallbackMachine = '';

        if (parts.length >= 2 && parts[parts.length - 1] === 'read') {
          // Format: machineName/read (e.g. dark/read -> 'dark')
          fallbackMachine = parts[0];
        } else {
          for (const part of parts) {
            if (part.startsWith('TAP') || part.startsWith('MC_') || part.startsWith('SAFC_') || part.toLowerCase() === 'dark') {
              fallbackMachine = part;
              break;
            }
          }
          if (!fallbackMachine && !['power', 'v1', 'telemetry', 'devices', 'precisol'].includes(parts[0])) {
            fallbackMachine = parts[0];
          }
        }

        if (!fallbackMachine) {
          fallbackMachine = 'dark';
        }

        let parsedBody;
        try {
          parsedBody = JSON.parse(rawString);
        } catch (e) {
          parsedBody = rawString;
        }

        // Ignore unrelated public payloads on wildcard +/read from non-gateway clients
        const isKnownTopic =
          topic.startsWith('dark/') ||
          topic.startsWith('TAP') ||
          topic.startsWith('MC_') ||
          topic.startsWith('4423A77ED7EF3E57B57F1CD28C6E0122/');
        const looksLikePlcGateway =
          rawString.includes('plc_device') ||
          rawString.includes('"KWH"') ||
          rawString.includes('"bottle_count"');
        if (!isKnownTopic && !looksLikePlcGateway) {
          console.log(`⏭️ [MQTT] Ignored non-gateway public message on "${topic}"`);
          return;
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
