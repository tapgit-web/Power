import React, { useState, useEffect, useCallback, useMemo } from 'react';
import api from '../../services/api';
import { useMachineConfig } from '../../contexts/machineConfigContext';
import { ALL_TELEMETRY_ADDRESSES } from '../../constants/telemetryAddresses';

const CARD_REGISTER_LABELS = {
  KWH: 'Active Energy',
  Frequency: 'Grid Frequency',
  R: 'Phase R',
  Y: 'Phase Y',
  B: 'Phase B',
  RY: 'Line R-Y',
  YB: 'Line Y-B',
  BR: 'Line B-R',
  I1: 'Phase R (I1)',
  I2: 'Phase Y (I2)',
  I3: 'Phase B (I3)',
};

const formatLogDate = (ts) => {
  if (!ts) return '-';
  const d = new Date(ts);
  const day = String(d.getDate()).padStart(2, '0');
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const year = d.getFullYear();
  let hours = d.getHours();
  const minutes = String(d.getMinutes()).padStart(2, '0');
  const seconds = String(d.getSeconds()).padStart(2, '0');
  const ampm = hours >= 12 ? 'PM' : 'AM';
  hours = hours % 12 || 12;
  return `${day}/${month}/${year} ${hours}:${minutes}:${seconds} ${ampm}`;
};

const toDateTimeLocal = (date) => {
  const pad = (n) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
};

export const MachineLogsModal = ({
  isOpen,
  machineId,
  machineName,
  customLabels = {},
  selectedAddresses = [],
  onClose,
}) => {
  const { allTelemetryAddresses = ALL_TELEMETRY_ADDRESSES } = useMachineConfig();
  const [logs, setLogs] = useState([]);
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [limit, setLimit] = useState(100);
  const [isLoading, setIsLoading] = useState(false);
  const [isExporting, setIsExporting] = useState(false);
  const [error, setError] = useState('');

  const fetchLogs = useCallback(async (overrideFrom, overrideTo, overrideLimit) => {
    if (!machineId) return;
    setIsLoading(true);
    setError('');
    try {
      const f = overrideFrom !== undefined ? overrideFrom : fromDate;
      const t = overrideTo !== undefined ? overrideTo : toDate;
      const l = overrideLimit !== undefined ? overrideLimit : limit;
      const isoFrom = f ? new Date(f).toISOString() : '';
      const isoTo = t ? new Date(t).toISOString() : '';
      const res = await api.getLogs(machineId, isoFrom, isoTo, l);
      if (res.success) {
        setLogs(Array.isArray(res.data?.logs) ? res.data.logs : []);
      } else {
        setError(res.error || 'Failed to load logs');
      }
    } catch (err) {
      setError(err.message || 'Failed to load logs');
    } finally {
      setIsLoading(false);
    }
  }, [machineId, fromDate, toDate, limit]);

  useEffect(() => {
    if (isOpen && machineId) {
      fetchLogs();
    }
  }, [isOpen, machineId, fetchLogs]);

  useEffect(() => {
    const handleKeyDown = (e) => {
      if (e.key === 'Escape') onClose();
    };
    if (isOpen) {
      window.addEventListener('keydown', handleKeyDown);
    }
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  const regMetaMap = useMemo(() => {
    const map = {};
    allTelemetryAddresses.forEach((a) => {
      if (a && a.key) map[a.key] = a;
    });
    return map;
  }, [allTelemetryAddresses]);

  const registerColumns = useMemo(() => {
    const preferredOrder = [
      'KWH', 'Frequency', 'R', 'Y', 'B', 'RY', 'YB', 'BR', 'I1', 'I2', 'I3', 'W', 'PF', 'KVA', 'KVAR',
      ...selectedAddresses,
    ];
    const found = new Set();
    logs.forEach((log) => {
      if (log.values && typeof log.values === 'object') {
        Object.keys(log.values).forEach((k) => found.add(k));
      }
    });
    const uniquePreferred = Array.from(new Set(preferredOrder));
    const ordered = uniquePreferred.filter((k) => found.has(k));
    const others = Array.from(found).filter((k) => !uniquePreferred.includes(k)).sort();
    return [...ordered, ...others];
  }, [logs, selectedAddresses]);

  if (!isOpen || !machineId) return null;

  const handleQuickRange = (hours) => {
    if (!hours) {
      setFromDate('');
      setToDate('');
      fetchLogs('', '', limit);
      return;
    }
    const now = new Date();
    const start = new Date(now.getTime() - hours * 3600 * 1000);
    const f = toDateTimeLocal(start);
    const t = toDateTimeLocal(now);
    setFromDate(f);
    setToDate(t);
    fetchLogs(f, t, limit);
  };

  const handleExportCsv = async () => {
    setIsExporting(true);
    setError('');
    try {
      const isoFrom = fromDate ? new Date(fromDate).toISOString() : '';
      const isoTo = toDate ? new Date(toDate).toISOString() : '';
      await api.downloadLogsCsv(machineId, isoFrom, isoTo);
    } catch (err) {
      setError(err.message || 'CSV export failed');
    } finally {
      setIsExporting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-6 bg-slate-950/70 backdrop-blur-md animate-fadeIn"
      onClick={onClose}
    >
      <div
        className="w-full max-w-6xl max-h-[90vh] flex flex-col bg-white rounded-2xl shadow-2xl border border-gray-200 overflow-hidden text-gray-800"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between px-5 sm:px-6 py-4 bg-gradient-to-r from-emerald-800 via-emerald-700 to-teal-700 text-white">
          <div className="flex items-center gap-3 min-w-0">
            <div className="px-2.5 py-1 rounded-lg bg-white/20 font-brand font-black text-xs sm:text-sm tracking-wider shrink-0">
              {machineId}
            </div>
            <div className="min-w-0">
              <h2 className="text-base sm:text-lg font-bold tracking-tight truncate">
                {machineName || machineId} — Historical Telemetry Logs
              </h2>
              <p className="text-[11px] sm:text-xs text-emerald-100">
                Showing {logs.length} saved record{logs.length === 1 ? '' : 's'} from MongoDB Atlas
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => fetchLogs()}
              disabled={isLoading}
              className="px-3 py-1.5 rounded-xl bg-white/15 hover:bg-white/25 text-xs font-bold transition-colors cursor-pointer disabled:opacity-50"
              title="Refresh logs"
            >
              {isLoading ? 'Loading...' : '↻ Refresh'}
            </button>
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
        </div>

        {/* Filters & Export Bar */}
        <div className="px-5 sm:px-6 py-3 bg-slate-50 border-b border-slate-200 flex flex-wrap items-end justify-between gap-3">
          <div className="flex flex-wrap items-end gap-2.5">
            <div>
              <label className="block text-[10px] font-bold text-slate-500 uppercase mb-1">From</label>
              <input
                type="datetime-local"
                value={fromDate}
                onChange={(e) => setFromDate(e.target.value)}
                className="px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-500"
              />
            </div>
            <div>
              <label className="block text-[10px] font-bold text-slate-500 uppercase mb-1">To</label>
              <input
                type="datetime-local"
                value={toDate}
                onChange={(e) => setToDate(e.target.value)}
                className="px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-500"
              />
            </div>
            <div>
              <label className="block text-[10px] font-bold text-slate-500 uppercase mb-1">Limit</label>
              <select
                value={limit}
                onChange={(e) => setLimit(Number(e.target.value))}
                className="px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-500 cursor-pointer"
              >
                {[50, 100, 250, 500, 1000].map((val) => (
                  <option key={val} value={val}>{val} rows</option>
                ))}
              </select>
            </div>
            <button
              type="button"
              onClick={() => fetchLogs()}
              disabled={isLoading}
              className="px-3.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold shadow-xs cursor-pointer disabled:opacity-50"
            >
              Apply Filter
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => handleQuickRange(1)}
              className="px-2.5 py-1.5 rounded-lg bg-white border border-slate-300 hover:bg-emerald-50 hover:text-emerald-700 text-[11px] font-semibold cursor-pointer"
            >
              1H
            </button>
            <button
              type="button"
              onClick={() => handleQuickRange(24)}
              className="px-2.5 py-1.5 rounded-lg bg-white border border-slate-300 hover:bg-emerald-50 hover:text-emerald-700 text-[11px] font-semibold cursor-pointer"
            >
              24H
            </button>
            <button
              type="button"
              onClick={() => handleQuickRange(168)}
              className="px-2.5 py-1.5 rounded-lg bg-white border border-slate-300 hover:bg-emerald-50 hover:text-emerald-700 text-[11px] font-semibold cursor-pointer"
            >
              7D
            </button>
            <button
              type="button"
              onClick={() => handleQuickRange(null)}
              className="px-2.5 py-1.5 rounded-lg bg-white border border-slate-300 hover:bg-slate-100 text-[11px] font-semibold cursor-pointer"
            >
              All
            </button>

            <button
              type="button"
              onClick={handleExportCsv}
              disabled={isExporting || logs.length === 0}
              className="ml-1 px-3.5 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold flex items-center gap-1.5 shadow-xs cursor-pointer disabled:opacity-40"
              title="Download logs as CSV file for Excel"
            >
              <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4" />
              </svg>
              <span>{isExporting ? 'Exporting...' : 'Export CSV'}</span>
            </button>
          </div>
        </div>

        {/* Error Alert */}
        {error && (
          <div className="mx-5 sm:mx-6 mt-3 p-3 rounded-xl bg-red-50 border border-red-200 text-red-700 text-xs font-semibold flex items-center justify-between">
            <span>{error}</span>
            <button type="button" onClick={() => setError('')} className="font-bold ml-2">✕</button>
          </div>
        )}

        {/* Table Content */}
        <div className="flex-1 overflow-auto p-5 sm:p-6">
          {isLoading ? (
            <div className="flex flex-col items-center justify-center py-16 text-slate-500">
              <div className="w-8 h-8 border-4 border-emerald-200 border-t-emerald-600 rounded-full animate-spin mb-3"></div>
              <p className="text-xs font-semibold">Fetching historical telemetry logs...</p>
            </div>
          ) : logs.length === 0 ? (
            <div className="text-center py-14 px-4 bg-slate-50 rounded-2xl border border-dashed border-slate-200">
              <p className="text-sm font-bold text-slate-700">No historical logs found</p>
              <p className="text-xs text-slate-500 mt-1 max-w-md mx-auto">
                No records exist for this filter yet. Ensure both <strong>Global History Logging</strong> and this machine&apos;s <strong>History Log</strong> are enabled in <strong>Settings</strong>.
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto border border-slate-200 rounded-xl shadow-xs">
              <table className="min-w-full divide-y divide-slate-200 text-xs">
                <thead className="bg-slate-100 sticky top-0 z-10">
                  <tr>
                    <th className="px-3 py-2.5 text-left font-bold text-slate-700 uppercase tracking-wider whitespace-nowrap border-r border-slate-200">
                      Timestamp
                    </th>
                    {registerColumns.map((colKey) => {
                      const meta = regMetaMap[colKey];
                      const regName =
                        (customLabels[colKey] && customLabels[colKey].trim()) ||
                        CARD_REGISTER_LABELS[colKey] ||
                        meta?.name ||
                        colKey;
                      const unit = meta?.unit ? ` (${meta.unit})` : '';
                      return (
                        <th
                          key={colKey}
                          className="px-3 py-2.5 text-right font-bold text-slate-700 whitespace-nowrap"
                          title={`${regName}${unit} [${colKey}]`}
                        >
                          <div className="flex flex-col items-end gap-0.5">
                            <span className="text-[11px] font-bold text-slate-800">
                              {regName}
                            </span>
                            <div className="flex items-center gap-1">
                              <span className={`px-1.5 py-0.2 rounded font-mono font-bold text-[9px] border ${meta?.badgeColor || 'bg-emerald-50 text-emerald-700 border-emerald-200'}`}>
                                {colKey}
                              </span>
                              {meta?.unit && (
                                <span className="text-[9px] font-semibold text-slate-400">
                                  {meta.unit}
                                </span>
                              )}
                            </div>
                          </div>
                        </th>
                      );
                    })}
                  </tr>
                </thead>
                <tbody className="bg-white divide-y divide-slate-100">
                  {logs.map((log, idx) => (
                    <tr key={log._id || idx} className="hover:bg-emerald-50/40 transition-colors">
                      <td className="px-3 py-2 font-medium text-slate-700 whitespace-nowrap border-r border-slate-100 bg-slate-50/40">
                        {formatLogDate(log.timestamp)}
                      </td>
                      {registerColumns.map((colKey) => {
                        const rawVal = log.values?.[colKey];
                        const displayVal =
                          rawVal === undefined || rawVal === null
                            ? '--'
                            : typeof rawVal === 'number'
                            ? Number.isInteger(rawVal)
                              ? rawVal
                              : rawVal.toFixed(2)
                            : String(rawVal);
                        return (
                          <td key={colKey} className="px-3 py-2 text-right font-mono font-semibold text-slate-800 whitespace-nowrap">
                            {displayVal}
                          </td>
                        );
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-5 sm:px-6 py-3 bg-slate-50 border-t border-slate-200 flex items-center justify-between text-xs text-slate-500">
          <span>Sorted newest first • Retention: 90 days</span>
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-1.5 rounded-xl bg-white hover:bg-slate-100 border border-slate-300 font-semibold text-slate-700 cursor-pointer"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
};
