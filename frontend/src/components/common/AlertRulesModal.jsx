import React, { useState, useEffect, useMemo } from 'react';
import { useMachineConfig } from '../../contexts/machineConfigContext';
import { ALL_TELEMETRY_ADDRESSES } from '../../constants/telemetryAddresses';

export const AlertRulesModal = ({
  isOpen,
  machineId,
  machineName,
  customLabels = {},
  initialRules = {},
  liveValues = {},
  onClose,
}) => {
  const { allTelemetryAddresses = ALL_TELEMETRY_ADDRESSES, updateMachineAlertRules } = useMachineConfig();
  const [rules, setRules] = useState({});
  const [isSaving, setIsSaving] = useState(false);
  const [feedback, setFeedback] = useState({ type: '', message: '' });

  useEffect(() => {
    if (isOpen && machineId) {
      const normalized = {};
      Object.entries(initialRules || {}).forEach(([k, r]) => {
        if (r && typeof r === 'object') {
          normalized[k] = {
            enabled: Boolean(r.enabled),
            min: r.min !== null && r.min !== undefined ? String(r.min) : '',
            max: r.max !== null && r.max !== undefined ? String(r.max) : '',
            cooldownSec: r.cooldownSec || 60,
          };
        }
      });
      setRules(normalized);
      setFeedback({ type: '', message: '' });
    }
  }, [isOpen, machineId, initialRules]);

  useEffect(() => {
    const handleKeyDown = (e) => {
      if (e.key === 'Escape') onClose();
    };
    if (isOpen) window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  const addressRows = useMemo(() => {
    const map = new Map();
    allTelemetryAddresses.forEach((a) => {
      if (a && a.key) {
        map.set(a.key, {
          key: a.key,
          name: (customLabels[a.key] && customLabels[a.key].trim()) || a.name || a.key,
          unit: a.unit || '',
          badgeColor: a.badgeColor || 'bg-slate-100 text-slate-700 border-slate-200',
        });
      }
    });
    // Include any live registers sent by the device that aren't in the preset list
    Object.keys(liveValues || {}).forEach((k) => {
      if (!map.has(k)) {
        map.set(k, {
          key: k,
          name: (customLabels[k] && customLabels[k].trim()) || k,
          unit: '',
          badgeColor: 'bg-indigo-50 text-indigo-700 border-indigo-200',
        });
      }
    });
    return Array.from(map.values());
  }, [allTelemetryAddresses, customLabels, liveValues]);

  if (!isOpen || !machineId) return null;

  const getRule = (key) =>
    rules[key] || { enabled: false, min: '', max: '', cooldownSec: 60 };

  const updateField = (key, field, value) => {
    setRules((prev) => ({
      ...prev,
      [key]: {
        ...getRule(key),
        [field]: value,
      },
    }));
  };

  const enabledCount = Object.values(rules).filter((r) => r?.enabled).length;

  const handleSave = async () => {
    setIsSaving(true);
    setFeedback({ type: '', message: '' });
    try {
      await updateMachineAlertRules(machineId, rules);
      setFeedback({
        type: 'success',
        message: `Saved ${enabledCount} active alert rule${enabledCount === 1 ? '' : 's'} for ${machineId}.`,
      });
      setTimeout(() => {
        onClose();
      }, 700);
    } catch (err) {
      setFeedback({ type: 'error', message: err.message || 'Failed to save alert rules.' });
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-6 bg-slate-950/70 backdrop-blur-md animate-fadeIn"
      onClick={onClose}
    >
      <div
        className="w-full max-w-4xl max-h-[90vh] flex flex-col bg-white rounded-2xl shadow-2xl border border-gray-200 overflow-hidden text-gray-800"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between px-5 sm:px-6 py-4 bg-gradient-to-r from-amber-600 via-orange-600 to-rose-600 text-white">
          <div className="flex items-center gap-3 min-w-0">
            <div className="px-2.5 py-1 rounded-lg bg-white/20 font-brand font-black text-xs sm:text-sm tracking-wider shrink-0">
              {machineId}
            </div>
            <div className="min-w-0">
              <h2 className="text-base sm:text-lg font-bold tracking-tight truncate">
                {machineName || machineId} — Address Alert Thresholds
              </h2>
              <p className="text-[11px] sm:text-xs text-amber-100">
                Get real-time notifications when any register drops below Min or exceeds Max ({enabledCount} active)
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-xl text-white/80 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
            aria-label="Close"
          >
            <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        </div>

        {/* Feedback */}
        {feedback.message && (
          <div className={`mx-5 sm:mx-6 mt-3 p-3 rounded-xl text-xs font-semibold flex items-center justify-between ${
            feedback.type === 'success'
              ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
              : 'bg-red-50 text-red-700 border border-red-200'
          }`}>
            <span>{feedback.message}</span>
            <button type="button" onClick={() => setFeedback({ type: '', message: '' })} className="font-bold ml-2">✕</button>
          </div>
        )}

        {/* Register Rules List */}
        <div className="flex-1 overflow-y-auto p-5 sm:p-6 space-y-2.5">
          {addressRows.map((reg) => {
            const r = getRule(reg.key);
            const currentVal = liveValues?.[reg.key];
            const hasLive = currentVal !== undefined && currentVal !== null;
            return (
              <div
                key={reg.key}
                className={`p-3 rounded-xl border transition-all flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
                  r.enabled
                    ? 'bg-amber-50/50 border-amber-300 shadow-xs'
                    : 'bg-slate-50/70 border-slate-200'
                }`}
              >
                <div className="flex items-center gap-2.5 min-w-0 sm:w-56">
                  <input
                    type="checkbox"
                    checked={Boolean(r.enabled)}
                    onChange={(e) => updateField(reg.key, 'enabled', e.target.checked)}
                    className="w-4 h-4 text-amber-600 rounded focus:ring-amber-500 cursor-pointer shrink-0"
                    title="Enable alert for this address"
                  />
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <span className={`px-1.5 py-0.2 rounded font-mono font-bold text-[10px] border ${reg.badgeColor}`}>
                        {reg.key}
                      </span>
                      {reg.unit && (
                        <span className="text-[10px] font-semibold text-slate-400">{reg.unit}</span>
                      )}
                      {hasLive && (
                        <span className="text-[10px] font-mono font-bold text-emerald-700 bg-emerald-50 px-1.5 rounded border border-emerald-200">
                          Now: {typeof currentVal === 'number' ? currentVal.toFixed(1) : currentVal}
                        </span>
                      )}
                    </div>
                    <p className="text-xs font-bold text-slate-800 truncate mt-0.5">{reg.name}</p>
                  </div>
                </div>

                <div className="grid grid-cols-3 gap-2 sm:flex sm:items-center">
                  <div>
                    <label className="block text-[9px] font-bold text-slate-500 uppercase mb-0.5">
                      Low (Min &lt;)
                    </label>
                    <input
                      type="number"
                      step="any"
                      placeholder="No min"
                      value={r.min}
                      onChange={(e) => updateField(reg.key, 'min', e.target.value)}
                      className="w-full sm:w-24 px-2 py-1 text-xs font-mono bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-1 focus:ring-amber-500"
                    />
                  </div>

                  <div>
                    <label className="block text-[9px] font-bold text-slate-500 uppercase mb-0.5">
                      High (Max &gt;)
                    </label>
                    <input
                      type="number"
                      step="any"
                      placeholder="No max"
                      value={r.max}
                      onChange={(e) => updateField(reg.key, 'max', e.target.value)}
                      className="w-full sm:w-24 px-2 py-1 text-xs font-mono bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-1 focus:ring-amber-500"
                    />
                  </div>

                  <div>
                    <label className="block text-[9px] font-bold text-slate-500 uppercase mb-0.5">
                      Repeat Every
                    </label>
                    <select
                      value={r.cooldownSec || 60}
                      onChange={(e) => updateField(reg.key, 'cooldownSec', Number(e.target.value))}
                      className="w-full sm:w-24 px-2 py-1 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-1 focus:ring-amber-500 cursor-pointer"
                    >
                      <option value={5}>5 sec</option>
                      <option value={15}>15 sec</option>
                      <option value={30}>30 sec</option>
                      <option value={60}>1 min</option>
                      <option value={300}>5 min</option>
                      <option value={900}>15 min</option>
                    </select>
                  </div>
                </div>
              </div>
            );
          })}
        </div>

        {/* Footer */}
        <div className="px-5 sm:px-6 py-3 bg-slate-50 border-t border-slate-200 flex items-center justify-between gap-3">
          <span className="text-xs text-slate-500">
            Alerts trigger immediately on every MQTT / HTTP packet &amp; appear in the top notification bell.
          </span>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-200 rounded-xl cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={handleSave}
              disabled={isSaving}
              className="px-5 py-2 text-xs font-bold text-white bg-amber-600 hover:bg-amber-700 rounded-xl shadow-md shadow-amber-600/20 active:scale-95 cursor-pointer disabled:opacity-50"
            >
              {isSaving ? 'Saving...' : 'Save Alert Rules'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
