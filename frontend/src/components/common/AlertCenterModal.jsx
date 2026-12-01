import React, { useEffect, useState } from 'react';

const formatAlertTime = (ts) => {
  if (!ts) return '-';
  const d = new Date(ts);
  const day = String(d.getDate()).padStart(2, '0');
  const month = String(d.getMonth() + 1).padStart(2, '0');
  let hours = d.getHours();
  const minutes = String(d.getMinutes()).padStart(2, '0');
  const seconds = String(d.getSeconds()).padStart(2, '0');
  const ampm = hours >= 12 ? 'PM' : 'AM';
  hours = hours % 12 || 12;
  return `${day}/${month} ${hours}:${minutes}:${seconds} ${ampm}`;
};

export const AlertCenterModal = ({
  isOpen,
  alerts = [],
  unreadCount = 0,
  onAcknowledge,
  onAcknowledgeAll,
  onRefresh,
  onClose,
}) => {
  const [browserPerm, setBrowserPerm] = useState(
    typeof Notification !== 'undefined' ? Notification.permission : 'unsupported'
  );

  useEffect(() => {
    const handleKeyDown = (e) => {
      if (e.key === 'Escape') onClose();
    };
    if (isOpen) window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const requestDesktopNotif = async () => {
    if (typeof Notification === 'undefined') return;
    const result = await Notification.requestPermission();
    setBrowserPerm(result);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-6 bg-slate-950/70 backdrop-blur-md animate-fadeIn"
      onClick={onClose}
    >
      <div
        className="w-full max-w-3xl max-h-[88vh] flex flex-col bg-white rounded-2xl shadow-2xl border border-gray-200 overflow-hidden text-gray-800"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between px-5 sm:px-6 py-4 bg-gradient-to-r from-rose-700 via-red-600 to-orange-600 text-white">
          <div className="flex items-center gap-3">
            <div className="p-2 bg-white/15 rounded-xl">
              <svg className="w-5 h-5 text-white" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M15 17h5l-1.405-1.405A2.032 2.032 0 0118 14.158V11a6.002 6.002 0 00-4-5.659V5a2 2 0 10-4 0v.341C7.67 6.165 6 8.388 6 11v3.159c0 .538-.214 1.055-.595 1.436L4 17h5m6 0v1a3 3 0 11-6 0v-1m6 0H9" />
              </svg>
            </div>
            <div>
              <h2 className="text-base sm:text-lg font-bold tracking-tight">
                Alert Notifications {unreadCount > 0 ? `(${unreadCount} Unread)` : ''}
              </h2>
              <p className="text-xs text-rose-100">
                Real-time threshold violations across your monitored machines
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-xl text-white/80 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
          >
            ✕
          </button>
        </div>

        {/* Action Toolbar */}
        <div className="px-5 sm:px-6 py-2.5 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            {browserPerm === 'default' && (
              <button
                type="button"
                onClick={requestDesktopNotif}
                className="px-3 py-1 rounded-lg bg-amber-100 hover:bg-amber-200 text-amber-900 border border-amber-300 text-xs font-bold cursor-pointer"
              >
                🔔 Enable Browser Popups
              </button>
            )}
            {browserPerm === 'granted' && (
              <span className="text-[11px] font-semibold text-emerald-700 bg-emerald-50 px-2.5 py-1 rounded-lg border border-emerald-200">
                ✓ Browser Popups Active
              </span>
            )}
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onRefresh}
              className="px-3 py-1 rounded-lg bg-white hover:bg-slate-100 border border-slate-300 text-xs font-semibold text-slate-700 cursor-pointer"
            >
              ↻ Refresh
            </button>
            {unreadCount > 0 && (
              <button
                type="button"
                onClick={onAcknowledgeAll}
                className="px-3 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold cursor-pointer"
              >
                ✓ Acknowledge All
              </button>
            )}
          </div>
        </div>

        {/* Alerts List */}
        <div className="flex-1 overflow-y-auto p-5 sm:p-6 space-y-2.5">
          {alerts.length === 0 ? (
            <div className="text-center py-14 px-4 bg-slate-50 rounded-2xl border border-dashed border-slate-200">
              <p className="text-sm font-bold text-slate-700">No alerts triggered yet</p>
              <p className="text-xs text-slate-500 mt-1">
                Click the <strong>Alerts</strong> button on any machine card to set Min / Max limits for each register address.
              </p>
            </div>
          ) : (
            alerts.map((alert) => {
              const isHigh = alert.condition === 'HIGH';
              return (
                <div
                  key={alert._id}
                  className={`p-3.5 rounded-xl border transition-all flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 ${
                    alert.acknowledged
                      ? 'bg-slate-50 border-slate-200 opacity-75'
                      : isHigh
                      ? 'bg-rose-50/70 border-rose-300 shadow-xs'
                      : 'bg-amber-50/70 border-amber-300 shadow-xs'
                  }`}
                >
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5 mb-1">
                      <span className={`px-2 py-0.5 rounded text-[10px] font-black uppercase ${
                        isHigh ? 'bg-rose-600 text-white' : 'bg-amber-600 text-white'
                      }`}>
                        {alert.condition}
                      </span>
                      <span className="px-2 py-0.5 rounded bg-slate-800 text-white text-[10px] font-bold">
                        {alert.machineId}
                      </span>
                      <span className="px-1.5 py-0.5 rounded bg-white border border-slate-200 font-mono text-[10px] font-bold text-slate-700">
                        {alert.registerKey}
                      </span>
                      <span className="text-[11px] text-slate-500 font-medium">
                        {formatAlertTime(alert.timestamp)}
                      </span>
                    </div>
                    <p className="text-xs sm:text-sm font-bold text-slate-900">
                      {alert.message}
                    </p>
                    {alert.acknowledged && alert.acknowledgedBy && (
                      <p className="text-[10px] text-slate-500 mt-0.5">
                        Acknowledged by {alert.acknowledgedBy}
                      </p>
                    )}
                  </div>

                  {!alert.acknowledged && (
                    <button
                      type="button"
                      onClick={() => onAcknowledge(alert._id)}
                      className="px-3 py-1.5 rounded-lg bg-white hover:bg-emerald-50 border border-slate-300 hover:border-emerald-300 text-xs font-bold text-slate-700 hover:text-emerald-700 cursor-pointer shrink-0"
                    >
                      Acknowledge
                    </button>
                  )}
                </div>
              );
            })
          )}
        </div>

        {/* Footer */}
        <div className="px-5 sm:px-6 py-3 bg-slate-50 border-t border-slate-200 flex justify-end">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-1.5 rounded-xl bg-white hover:bg-slate-100 border border-slate-300 text-xs font-semibold text-slate-700 cursor-pointer"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
};
