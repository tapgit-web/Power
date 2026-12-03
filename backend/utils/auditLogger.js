const mongoose = require('mongoose');
const UserLog = require('../models/UserLog');

/**
 * Non-blocking audit logger storing user login, logout, and administrative actions in `userlogs`.
 */
const logUserActivity = async ({
  req = null,
  userEmail,
  userRole = '',
  action,
  target = '',
  details = '',
}) => {
  try {
    if (mongoose.connection.readyState !== 1) return;

    const email = (userEmail || req?.user?.email || '').trim().toLowerCase();
    if (!email || !action) return;

    const role = userRole || req?.user?.role || 'user';
    const forwarded = req?.headers?.['x-forwarded-for'];
    const ipAddress =
      (typeof forwarded === 'string' ? forwarded.split(',')[0].trim() : '') ||
      req?.ip ||
      req?.socket?.remoteAddress ||
      '';
    const userAgent = (req?.headers?.['user-agent'] || '').slice(0, 200);

    await UserLog.create({
      userEmail: email,
      userRole: role,
      action,
      target: String(target || ''),
      details: String(details || ''),
      ipAddress,
      userAgent,
      timestamp: new Date(),
    });
  } catch (err) {
    console.warn('⚠️ [AuditLog] Failed to save user log:', err.message);
  }
};

module.exports = { logUserActivity };
