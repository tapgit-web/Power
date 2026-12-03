const mongoose = require('mongoose');

const userLogSchema = new mongoose.Schema(
  {
    userEmail: {
      type: String,
      required: true,
      index: true,
      trim: true,
      lowercase: true,
    },
    userRole: {
      type: String,
      default: 'user',
    },
    action: {
      type: String,
      required: true,
      index: true,
    },
    target: {
      type: String,
      default: '',
    },
    details: {
      type: String,
      default: '',
    },
    ipAddress: {
      type: String,
      default: '',
    },
    userAgent: {
      type: String,
      default: '',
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

userLogSchema.index({ timestamp: -1 });
userLogSchema.index({ userEmail: 1, timestamp: -1 });
userLogSchema.index({ timestamp: 1 }, { expireAfterSeconds: 7776000 }); // 90-day retention

module.exports = mongoose.model('UserLog', userLogSchema);
