const mongoose = require('mongoose');

const alertLogSchema = new mongoose.Schema(
  {
    machineId: {
      type: String,
      required: true,
      index: true,
    },
    deviceId: {
      type: String,
      default: '',
    },
    registerKey: {
      type: String,
      required: true,
    },
    registerLabel: {
      type: String,
      default: '',
    },
    value: {
      type: Number,
      required: true,
    },
    condition: {
      type: String,
      enum: ['HIGH', 'LOW'],
      required: true,
    },
    threshold: {
      type: Number,
      required: true,
    },
    message: {
      type: String,
      required: true,
    },
    acknowledged: {
      type: Boolean,
      default: false,
      index: true,
    },
    acknowledgedBy: {
      type: String,
      default: null,
    },
    acknowledgedAt: {
      type: Date,
      default: null,
    },
    timestamp: {
      type: Date,
      default: Date.now,
    },
  },
  {
    timestamps: false,
    versionKey: false,
  }
);

alertLogSchema.index({ machineId: 1, timestamp: -1 });
alertLogSchema.index({ timestamp: 1 }, { expireAfterSeconds: 7776000 }); // 90-day retention

module.exports = mongoose.model('AlertLog', alertLogSchema);
