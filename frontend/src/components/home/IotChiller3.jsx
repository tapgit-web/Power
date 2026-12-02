import React, { useEffect, useState } from "react";
import { useAuth } from "../../contexts/authContext";
import { useMachineConfig } from "../../contexts/machineConfigContext";
import { ALL_TELEMETRY_ADDRESSES, DEFAULT_ALL_ADDRESS_KEYS } from "../../constants/telemetryAddresses";
import { subscribeToMachine } from "../../services/socket";
import api from "../../services/api";
import { MachineLogsModal } from "../common/MachineLogsModal";
import { AlertRulesModal } from "../common/AlertRulesModal";

const formatTS = (ts) => {
  if (!ts) return "-";

  const d = new Date(ts);
  const day = String(d.getDate()).padStart(2, "0");
  const month = String(d.getMonth() + 1).padStart(2, "0");
  const year = d.getFullYear();

  let hours = d.getHours();
  const minutes = String(d.getMinutes()).padStart(2, "0");
  const seconds = String(d.getSeconds()).padStart(2, "0");

  const ampm = hours >= 12 ? "PM" : "AM";
  hours = hours % 12 || 12;

  return `${day}/${month}/${year} ${hours}:${minutes}:${seconds} ${ampm}`;
};

const LIVE_TIMEOUT_MS = 60 * 1000; // 1 minute timeout for LIVE ACTIVE status

const MachineTelemetryCard = ({
  machine,
  locationName,
  latestRecord,
  nowMs = Date.now(),
  selectedAddresses = DEFAULT_ALL_ADDRESS_KEYS,
  customLabels = {},
  alertRules = {},
  canEditAlerts = false,
  onOpenLogs,
  onOpenAlerts,
}) => {
  const { allTelemetryAddresses = ALL_TELEMETRY_ADDRESSES } = useMachineConfig();

  const lastPacketMs = latestRecord?.receivedAt ?? null;
  const hasEverReported = Boolean(latestRecord && lastPacketMs !== null);
  const isOnline = hasEverReported && nowMs - lastPacketMs <= LIVE_TIMEOUT_MS;

  const liveValuesObj = latestRecord?.rawValues || latestRecord?.values || {};
  const enabledAlertCount = Object.values(alertRules || {}).filter((r) => r?.enabled).length;
  const activeBreaches = !isOnline
    ? []
    : Object.entries(alertRules || {}).reduce((acc, [key, rule]) => {
    if (!rule?.enabled) return acc;
    const raw = liveValuesObj[key];
    if (raw === undefined || raw === null || raw === "") return acc;
    const num = Number(raw);
    if (Number.isNaN(num)) return acc;
    const regMeta = allTelemetryAddresses.find((a) => a.key === key);
    const label = (customLabels?.[key] && customLabels[key].trim()) || regMeta?.name || key;
    const unit = regMeta?.unit ? ` ${regMeta.unit}` : "";
    const regPart = label !== key ? `${label} (${key})` : key;
    if (rule.max !== null && rule.max !== undefined && num > Number(rule.max)) {
      acc.push({
        key,
        text: `${regPart} reached ${num.toFixed(2)}${unit}, exceeding max ${Number(rule.max)}${unit}`,
      });
    } else if (rule.min !== null && rule.min !== undefined && num < Number(rule.min)) {
      acc.push({
        key,
        text: `${regPart} dropped to ${num.toFixed(2)}${unit}, below min ${Number(rule.min)}${unit}`,
      });
    }
    return acc;
  }, []);

  const isVisible = (key) =>
    Array.isArray(selectedAddresses) ? selectedAddresses.includes(key) : true;

  const getLabel = (key, defaultName) => {
    const custom = customLabels?.[key];
    return custom && custom.trim() ? custom.trim() : defaultName;
  };

  const showKwh = isVisible("KWH");
  const showFreq = isVisible("Frequency");
  const showHero = showKwh || showFreq;

  const showR = isVisible("R");
  const showY = isVisible("Y");
  const showB = isVisible("B");
  const vlnCount = [showR, showY, showB].filter(Boolean).length;
  const hasVln = vlnCount > 0;

  const showRY = isVisible("RY");
  const showYB = isVisible("YB");
  const showBR = isVisible("BR");
  const vllCount = [showRY, showYB, showBR].filter(Boolean).length;
  const hasVll = vllCount > 0;

  const showI1 = isVisible("I1");
  const showI2 = isVisible("I2");
  const showI3 = isVisible("I3");
  const iCount = [showI1, showI2, showI3].filter(Boolean).length;
  const hasI = iCount > 0;

  // Dynamic Power Metrics addresses from context
  const powerAddresses = allTelemetryAddresses.filter(
    (a) => a.group === "Power Metrics" && isVisible(a.key)
  );
  const hasPower = powerAddresses.length > 0;

  // Dynamic user-added or custom groups outside standard built-ins
  const standardGroups = [
    "Energy & Frequency",
    "Phase Voltages (VLN)",
    "Line Voltages (VLL)",
    "Phase Currents (I)",
    "Power Metrics",
  ];

  const additionalGroups = Array.from(
    new Set(
      allTelemetryAddresses
        .filter((a) => !standardGroups.includes(a.group) && isVisible(a.key))
        .map((a) => a.group)
    )
  );

  const hasVafR = showR || showI1 || showFreq;
  const hasVafY = showY || showI2 || showFreq;
  const hasVafB = showB || showI3 || showFreq;
  const hasVaf = hasVafR || hasVafY || hasVafB;

  const availableVafSubTabs = [
    hasVafR && { id: "R", label: "R Phase", color: "bg-rose-600" },
    hasVafY && { id: "Y", label: "Y Phase", color: "bg-amber-500" },
    hasVafB && { id: "B", label: "B Phase", color: "bg-blue-600" },
  ].filter(Boolean);

  const [vafSubTab, setVafSubTab] = useState("R");
  const effectiveVafSubTab = availableVafSubTabs.some((s) => s.id === vafSubTab)
    ? vafSubTab
    : availableVafSubTabs[0]?.id || "R";

  const vafRCount = [showR, showI1, showFreq].filter(Boolean).length;
  const vafYCount = [showY, showI2, showFreq].filter(Boolean).length;
  const vafBCount = [showB, showI3, showFreq].filter(Boolean).length;

  const availableTabs = [
    hasVln && {
      id: "VLN",
      label: "VLN",
      sub: [showR && "R", showY && "Y", showB && "B"].filter(Boolean).join(", "),
    },
    hasVll && {
      id: "VLL",
      label: "VLL",
      sub: [showRY && "RY", showYB && "YB", showBR && "BR"].filter(Boolean).join(", "),
    },
    hasI && {
      id: "I",
      label: "I",
      sub: [showI1 && "I1", showI2 && "I2", showI3 && "I3"].filter(Boolean).join(", "),
    },
    hasPower && {
      id: "POWER",
      label: "Power",
      sub: powerAddresses.map((a) => a.key).join(", "),
    },
    hasVaf && {
      id: "VAF",
      label: "VAF",
      sub: "V · A · F",
    },
  ].filter(Boolean);

  const [activeTab, setActiveTab] = useState("VLN");
  const effectiveActiveTab = availableTabs.some((t) => t.id === activeTab)
    ? activeTab
    : availableTabs[0]?.id || null;

  const v1Val = latestRecord?.v1 != null ? Number(latestRecord.v1).toFixed(2) : null;
  const v2Val = latestRecord?.v2 != null ? Number(latestRecord.v2).toFixed(2) : null;
  const v3Val = latestRecord?.v3 != null ? Number(latestRecord.v3).toFixed(2) : null;

  const ryVal = latestRecord?.ry != null ? Number(latestRecord.ry).toFixed(2) : null;
  const ybVal = latestRecord?.yb != null ? Number(latestRecord.yb).toFixed(2) : null;
  const brVal = latestRecord?.br != null ? Number(latestRecord.br).toFixed(2) : null;

  const i1Val = latestRecord?.i1 != null ? Number(latestRecord.i1).toFixed(2) : null;
  const i2Val = latestRecord?.i2 != null ? Number(latestRecord.i2).toFixed(2) : null;
  const i3Val = latestRecord?.i3 != null ? Number(latestRecord.i3).toFixed(2) : null;

  const kwhVal = latestRecord?.kwh != null ? Number(latestRecord.kwh).toFixed(2) : null;
  const freqVal = latestRecord?.frequency != null ? Number(latestRecord.frequency).toFixed(2) : null;

  const getRawVal = (key) => {
    if (!latestRecord) return null;
    const vals = latestRecord.rawValues || latestRecord.values || latestRecord;
    if (vals[key] !== undefined && vals[key] !== null) return vals[key];
    if (vals[key.toLowerCase()] !== undefined && vals[key.toLowerCase()] !== null) return vals[key.toLowerCase()];
    if (vals[key.toUpperCase()] !== undefined && vals[key.toUpperCase()] !== null) return vals[key.toUpperCase()];
    return null;
  };

  const formatRegisterVal = (raw) => {
    if (raw === null || raw === undefined) return "--";
    const num = Number(raw);
    if (isNaN(num)) return String(raw);
    return Number.isInteger(num) ? String(num) : num.toFixed(2);
  };

  // Average calculations (only from visible parameters)
  const vlnVoltages = [
    showR ? v1Val : null,
    showY ? v2Val : null,
    showB ? v3Val : null,
  ].filter((v) => v !== null).map(Number);
  const avgVln =
    vlnVoltages.length > 0
      ? (vlnVoltages.reduce((a, b) => a + b, 0) / vlnVoltages.length).toFixed(1)
      : null;

  const vllVoltages = [
    showRY ? ryVal : null,
    showYB ? ybVal : null,
    showBR ? brVal : null,
  ].filter((v) => v !== null).map(Number);
  const avgVll =
    vllVoltages.length > 0
      ? (vllVoltages.reduce((a, b) => a + b, 0) / vllVoltages.length).toFixed(1)
      : null;

  const currents = [
    showI1 ? i1Val : null,
    showI2 ? i2Val : null,
    showI3 ? i3Val : null,
  ].filter((i) => i !== null).map(Number);
  const avgCurrent =
    currents.length > 0
      ? (currents.reduce((a, b) => a + b, 0) / currents.length).toFixed(2)
      : null;

  return (
    <div className="bg-white rounded-2xl sm:rounded-3xl border border-slate-200/90 shadow-sm hover:shadow-xl transition-all duration-300 p-4 sm:p-6 lg:p-7 flex flex-col justify-between overflow-hidden relative group">
      {/* Decorative Top Accent Line */}
      <div
        className={`absolute top-0 left-0 right-0 h-1.5 ${
          isOnline
            ? "bg-gradient-to-r from-emerald-600 via-teal-500 to-green-500"
            : hasEverReported
            ? "bg-gradient-to-r from-rose-500 via-orange-400 to-slate-400"
            : "bg-slate-300"
        }`}
      ></div>

      {/* 1. Header: Machine ID, Location Name, Online Badge, Timestamp in Single Line */}
      <div className="flex flex-row items-center justify-between gap-1.5 sm:gap-3 pb-2.5 sm:pb-4 border-b border-slate-100">
        <div className="flex items-center gap-1.5 sm:gap-2.5 min-w-0">
          <div className="px-2 sm:px-3.5 py-0.5 sm:py-1 rounded-md sm:rounded-xl bg-gradient-to-r from-emerald-600 to-teal-600 text-white font-brand font-black text-[11px] sm:text-sm tracking-wider shadow-sm shadow-emerald-500/20 shrink-0">
            {machine}
          </div>
          <div className="flex items-center gap-1 sm:gap-1.5 min-w-0">
            <h2 className="text-xs sm:text-base lg:text-lg font-bold text-slate-900 leading-tight truncate">
              {locationName}
            </h2>
            {isOnline ? (
              <div
                className="flex items-center gap-1 shrink-0"
                title="Receiving live data within the last 1 minute"
              >
                <span className="relative flex h-2 w-2 shrink-0">
                  <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span>
                  <span className="relative inline-flex rounded-full h-2 w-2 bg-emerald-500"></span>
                </span>
                <span className="text-[9px] font-semibold text-emerald-700 uppercase sm:hidden">
                  Live
                </span>
                <span className="hidden sm:inline text-[10px] sm:text-[11px] font-semibold text-emerald-700 tracking-wide uppercase">
                  Live Active
                </span>
              </div>
            ) : hasEverReported ? (
              <div
                className="flex items-center gap-1 shrink-0"
                title="Offline: no data received for over 1 minute"
              >
                <span className="relative inline-flex rounded-full h-2 w-2 bg-rose-500 shrink-0"></span>
                <span className="text-[9px] sm:text-[11px] font-semibold text-rose-600 tracking-wide uppercase">
                  Offline
                </span>
              </div>
            ) : (
              <div
                className="flex items-center gap-1 shrink-0"
                title="Waiting for first packet from gateway"
              >
                <span className="relative inline-flex rounded-full h-2 w-2 bg-slate-400 shrink-0"></span>
                <span className="text-[9px] sm:text-[11px] font-semibold text-slate-500 tracking-wide uppercase">
                  No Data
                </span>
              </div>
            )}
          </div>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <div className="flex items-center gap-1 sm:gap-1.5 text-[10px] sm:text-xs text-slate-500 bg-slate-50 px-1.5 sm:px-2.5 py-0.5 sm:py-1 rounded-md sm:rounded-xl border border-slate-200/60 shrink-0">
            <svg className="w-3 h-3 sm:w-3.5 sm:h-3.5 text-slate-400 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" />
            </svg>
            <span className="font-medium whitespace-nowrap">
              {latestRecord ? formatTS(latestRecord.ts) : "No data"}
            </span>
          </div>

          <button
            type="button"
            onClick={() => onOpenLogs?.()}
            className="flex items-center gap-1 text-[10px] sm:text-xs font-bold text-emerald-800 bg-emerald-50 hover:bg-emerald-100 px-2 sm:px-2.5 py-0.5 sm:py-1 rounded-md sm:rounded-xl border border-emerald-200 transition-colors cursor-pointer shrink-0"
            title={`View saved history logs & export CSV for ${machine}`}
          >
            <svg className="w-3 h-3 sm:w-3.5 sm:h-3.5 text-emerald-600 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M9 17v-2m3 2v-4m3 4v-6m2 10H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
            </svg>
            <span>Logs</span>
          </button>

          {canEditAlerts && (
            <button
              type="button"
              onClick={() => onOpenAlerts?.()}
              className={`flex items-center gap-1 text-[10px] sm:text-xs font-bold px-2 sm:px-2.5 py-0.5 sm:py-1 rounded-md sm:rounded-xl border transition-colors cursor-pointer shrink-0 ${
                activeBreaches.length > 0
                  ? "text-white bg-rose-600 hover:bg-rose-700 border-rose-500 animate-pulse"
                  : enabledAlertCount > 0
                  ? "text-amber-900 bg-amber-50 hover:bg-amber-100 border-amber-300"
                  : "text-slate-700 bg-slate-50 hover:bg-amber-50 border-slate-200"
              }`}
              title={`Configure per-address alert thresholds for ${machine}`}
            >
              <svg className="w-3 h-3 sm:w-3.5 sm:h-3.5 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M15 17h5l-1.405-1.405A2.032 2.032 0 0118 14.158V11a6.002 6.002 0 00-4-5.659V5a2 2 0 10-4 0v.341C7.67 6.165 6 8.388 6 11v3.159c0 .538-.214 1.055-.595 1.436L4 17h5m6 0v1a3 3 0 11-6 0v-1m6 0H9" />
              </svg>
              <span>Alerts{enabledAlertCount > 0 ? ` (${enabledAlertCount})` : ""}</span>
            </button>
          )}
        </div>
      </div>

      {/* Live Threshold Violation Banner */}
      {activeBreaches.length > 0 && (
        <div className="mt-2.5 px-3 py-2 rounded-xl bg-rose-50 border border-rose-300 text-rose-800 text-[11px] font-bold flex flex-wrap items-center gap-2">
          <span>🚨 Active Alert:</span>
          {activeBreaches.map((b) => (
            <span key={b.key} className="px-2 py-0.5 rounded-md bg-rose-600 text-white text-[10px]">
              {b.text}
            </span>
          ))}
        </div>
      )}

      {/* 2. Hero Energy Card (KWH & Frequency - Dynamic based on admin selection) */}
      {showHero && (
        <div className="my-3 sm:my-4 p-3.5 sm:p-4 rounded-xl sm:rounded-2xl bg-gradient-to-br from-slate-900 via-emerald-950 to-slate-950 text-white shadow-md relative overflow-hidden">
          <div className="absolute -right-8 -bottom-8 w-28 h-28 sm:w-32 sm:h-32 rounded-full bg-emerald-500/20 blur-2xl pointer-events-none"></div>

          <div
            className={`grid ${
              showKwh && showFreq
                ? "grid-cols-1 sm:grid-cols-2 gap-3 sm:gap-4"
                : "grid-cols-1 gap-2"
            } relative z-10`}
          >
            {/* Address: KWH */}
            {showKwh && (
              <div
                className={`flex flex-col justify-between ${
                  showFreq
                    ? "pb-2.5 sm:pb-0 sm:pr-3 border-b sm:border-b-0 sm:border-r border-white/10"
                    : ""
                }`}
              >
                <div className="flex items-center gap-1.5 mb-1">
                  <span className="text-[9px] font-mono font-black px-1.5 py-0.5 rounded bg-emerald-500/25 text-emerald-300 border border-emerald-400/30">
                    KWH
                  </span>
                  <span className="text-[10px] sm:text-[11px] font-bold uppercase tracking-wider text-emerald-300">
                    {getLabel("KWH", "Active Energy")}
                  </span>
                </div>
                <div className="flex items-baseline gap-1 mt-0.5">
                  <span className="text-2xl sm:text-3xl font-telemetry font-bold tracking-tight text-white">
                    {kwhVal !== null ? kwhVal : "--"}
                  </span>
                  <span className="text-[10px] sm:text-xs font-bold text-emerald-300 uppercase">
                    kWh
                  </span>
                </div>
              </div>
            )}

            {/* Address: Frequency */}
            {showFreq && (
              <div
                className={`flex flex-col justify-between ${
                  showKwh ? "pt-0.5 sm:pt-0 sm:pl-3" : ""
                }`}
              >
                <div className="flex items-center gap-1.5 mb-1">
                  <span className="text-[9px] font-mono font-black px-1.5 py-0.5 rounded bg-teal-500/25 text-teal-300 border border-teal-400/30">
                    Frequency
                  </span>
                  <span className="text-[10px] sm:text-[11px] font-bold uppercase tracking-wider text-teal-300">
                    {getLabel("Frequency", "Grid Frequency")}
                  </span>
                </div>
                <div className="flex items-baseline gap-1 mt-0.5">
                  <span className="text-2xl sm:text-3xl font-telemetry font-bold tracking-tight text-white">
                    {freqVal !== null ? freqVal : "--"}
                  </span>
                  <span className="text-[10px] sm:text-xs font-bold text-teal-300 uppercase">
                    Hz
                  </span>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* 3. Main Navigation Tabs: [ VLN ] [ VLL ] [ I ] [ VAF ] (Only tabs with selected addresses) */}
      {availableTabs.length > 0 && (
        <div className="flex items-center gap-1 sm:gap-1.5 p-1 bg-slate-100 rounded-xl mb-3.5 border border-slate-200/80">
          {availableTabs.map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`flex-1 py-1.5 sm:py-2 px-1.5 rounded-lg text-xs sm:text-sm font-bold tracking-wide transition-all duration-200 flex flex-col items-center justify-center cursor-pointer ${
                effectiveActiveTab === tab.id
                  ? "bg-emerald-700 text-white shadow-sm"
                  : "text-slate-600 hover:text-slate-900 hover:bg-slate-200/70"
              }`}
            >
              <span>{tab.label}</span>
              {tab.sub && (
                <span
                  className={`text-[9px] font-medium leading-none mt-0.5 hidden sm:inline ${
                    effectiveActiveTab === tab.id ? "text-emerald-100" : "text-slate-400"
                  }`}
                >
                  {tab.sub}
                </span>
              )}
            </button>
          ))}
        </div>
      )}

      {/* 4. Tab Panels */}
      {/* 4A. TAB: VLN (R, Y, B) */}
      {effectiveActiveTab === "VLN" && (
        <div>
          <div className="flex items-center justify-between mb-2">
            <div className="flex items-center gap-1.5">
              <span className="text-[10px] sm:text-[11px] font-bold text-slate-700 uppercase tracking-wider">
                Phase Voltages (Line to Neutral)
              </span>
              <span className="text-[9px] font-mono text-slate-400 font-medium">
                [{[showR && "R", showY && "Y", showB && "B"].filter(Boolean).join(", ")}]
              </span>
            </div>
            {avgVln && (
              <span className="text-[10px] sm:text-[11px] font-semibold text-slate-500">
                Avg: <strong className="text-slate-800 font-telemetry font-bold">{avgVln} V</strong>
              </span>
            )}
          </div>

          <div
            className={`grid gap-2 sm:gap-2.5 ${
              vlnCount === 1
                ? "grid-cols-1"
                : vlnCount === 2
                ? "grid-cols-2"
                : "grid-cols-3"
            }`}
          >
            {/* R */}
            {showR && (
              <div className="p-2 sm:p-2.5 rounded-xl bg-slate-50 border border-slate-200/80 hover:border-rose-300 transition-all text-center flex flex-col justify-between">
                <div className="flex items-center justify-center gap-1 mb-0.5">
                  <span className="w-1.5 h-1.5 rounded-full bg-rose-500 shrink-0"></span>
                  <span className="text-[9px] font-mono font-black px-1 py-0.2 rounded bg-rose-50 text-rose-700 border border-rose-200">
                    R
                  </span>
                  <span className="text-[10px] sm:text-[11px] font-bold text-slate-700 truncate">
                    {getLabel("R", "Phase R")}
                  </span>
                </div>
                <div className="text-base sm:text-xl font-telemetry font-bold text-slate-900 my-0.5">
                  {v1Val !== null ? v1Val : "--"}
                </div>
                <div className="text-[9px] sm:text-[10px] font-semibold text-slate-400">
                  Volts (V)
                </div>
              </div>
            )}

            {/* Y */}
            {showY && (
              <div className="p-2 sm:p-2.5 rounded-xl bg-slate-50 border border-slate-200/80 hover:border-amber-300 transition-all text-center flex flex-col justify-between">
                <div className="flex items-center justify-center gap-1 mb-0.5">
                  <span className="w-1.5 h-1.5 rounded-full bg-amber-500 shrink-0"></span>
                  <span className="text-[9px] font-mono font-black px-1 py-0.2 rounded bg-amber-50 text-amber-700 border border-amber-200">
                    Y
                  </span>
                  <span className="text-[10px] sm:text-[11px] font-bold text-slate-700 truncate">
                    {getLabel("Y", "Phase Y")}
                  </span>
                </div>
                <div className="text-base sm:text-xl font-telemetry font-bold text-slate-900 my-0.5">
                  {v2Val !== null ? v2Val : "--"}
                </div>
                <div className="text-[9px] sm:text-[10px] font-semibold text-slate-400">
                  Volts (V)
                </div>
              </div>
            )}

            {/* B */}
            {showB && (
              <div className="p-2 sm:p-2.5 rounded-xl bg-slate-50 border border-slate-200/80 hover:border-blue-300 transition-all text-center flex flex-col justify-between">
                <div className="flex items-center justify-center gap-1 mb-0.5">
                  <span className="w-1.5 h-1.5 rounded-full bg-blue-500 shrink-0"></span>
                  <span className="text-[9px] font-mono font-black px-1 py-0.2 rounded bg-blue-50 text-blue-700 border border-blue-200">
                    B
                  </span>
                  <span className="text-[10px] sm:text-[11px] font-bold text-slate-700 truncate">
                    {getLabel("B", "Phase B")}
                  </span>
                </div>
                <div className="text-base sm:text-xl font-telemetry font-bold text-slate-900 my-0.5">
                  {v3Val !== null ? v3Val : "--"}
                </div>
                <div className="text-[9px] sm:text-[10px] font-semibold text-slate-400">
                  Volts (V)
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* 4B. TAB: VLL (RY, YB, BR) */}
      {effectiveActiveTab === "VLL" && (
        <div>
          <div className="flex items-center justify-between mb-2">
            <div className="flex items-center gap-1.5">
              <span className="text-[10px] sm:text-[11px] font-bold text-slate-700 uppercase tracking-wider">
                Line-to-Line Voltages
              </span>
              <span className="text-[9px] font-mono text-slate-400 font-medium">
                [{[showRY && "RY", showYB && "YB", showBR && "BR"].filter(Boolean).join(", ")}]
              </span>
            </div>
            {avgVll && (
              <span className="text-[10px] sm:text-[11px] font-semibold text-slate-500">
                Avg: <strong className="text-slate-800 font-telemetry font-bold">{avgVll} V</strong>
              </span>
            )}
          </div>

          <div
            className={`grid gap-2 sm:gap-2.5 ${
              vllCount === 1
                ? "grid-cols-1"
                : vllCount === 2
                ? "grid-cols-2"
                : "grid-cols-3"
            }`}
          >
            {/* RY */}
            {showRY && (
              <div className="p-2 sm:p-2.5 rounded-xl bg-slate-50 border border-slate-200/80 hover:border-indigo-300 transition-all text-center flex flex-col justify-between">
                <div className="flex items-center justify-center gap-1 mb-0.5">
                  <span className="text-[9px] font-mono font-black px-1 py-0.2 rounded bg-indigo-50 text-indigo-700 border border-indigo-200">
                    RY
                  </span>
                  <span className="text-[10px] sm:text-[11px] font-bold text-slate-700 truncate">
                    {getLabel("RY", "Line R-Y")}
                  </span>
                </div>
                <div className="text-base sm:text-xl font-telemetry font-bold text-slate-900 my-0.5">
                  {ryVal !== null ? ryVal : "--"}
                </div>
                <div className="text-[9px] sm:text-[10px] font-semibold text-slate-400">
                  Volts (V)
                </div>
              </div>
            )}

            {/* YB */}
            {showYB && (
              <div className="p-2 sm:p-2.5 rounded-xl bg-slate-50 border border-slate-200/80 hover:border-indigo-300 transition-all text-center flex flex-col justify-between">
                <div className="flex items-center justify-center gap-1 mb-0.5">
                  <span className="text-[9px] font-mono font-black px-1 py-0.2 rounded bg-indigo-50 text-indigo-700 border border-indigo-200">
                    YB
                  </span>
                  <span className="text-[10px] sm:text-[11px] font-bold text-slate-700 truncate">
                    {getLabel("YB", "Line Y-B")}
                  </span>
                </div>
                <div className="text-base sm:text-xl font-telemetry font-bold text-slate-900 my-0.5">
                  {ybVal !== null ? ybVal : "--"}
                </div>
                <div className="text-[9px] sm:text-[10px] font-semibold text-slate-400">
                  Volts (V)
                </div>
              </div>
            )}

            {/* BR */}
            {showBR && (
              <div className="p-2 sm:p-2.5 rounded-xl bg-slate-50 border border-slate-200/80 hover:border-indigo-300 transition-all text-center flex flex-col justify-between">
                <div className="flex items-center justify-center gap-1 mb-0.5">
                  <span className="text-[9px] font-mono font-black px-1 py-0.2 rounded bg-indigo-50 text-indigo-700 border border-indigo-200">
                    BR
                  </span>
                  <span className="text-[10px] sm:text-[11px] font-bold text-slate-700 truncate">
                    {getLabel("BR", "Line B-R")}
                  </span>
                </div>
                <div className="text-base sm:text-xl font-telemetry font-bold text-slate-900 my-0.5">
                  {brVal !== null ? brVal : "--"}
                </div>
                <div className="text-[9px] sm:text-[10px] font-semibold text-slate-400">
                  Volts (V)
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* 4C. TAB: I (I1, I2, I3) */}
      {effectiveActiveTab === "I" && (
        <div>
          <div className="flex items-center justify-between mb-2">
            <div className="flex items-center gap-1.5">
              <span className="text-[10px] sm:text-[11px] font-bold text-slate-700 uppercase tracking-wider">
                Phase Currents
              </span>
              <span className="text-[9px] font-mono text-slate-400 font-medium">
                [{[showI1 && "I1", showI2 && "I2", showI3 && "I3"].filter(Boolean).join(", ")}]
              </span>
            </div>
            {avgCurrent && (
              <span className="text-[10px] sm:text-[11px] font-semibold text-slate-500">
                Avg: <strong className="text-slate-800 font-telemetry font-bold">{avgCurrent} A</strong>
              </span>
            )}
          </div>

          <div
            className={`grid gap-2 sm:gap-2.5 ${
              iCount === 1
                ? "grid-cols-1"
                : iCount === 2
                ? "grid-cols-2"
                : "grid-cols-3"
            }`}
          >
            {/* I1 */}
            {showI1 && (
              <div className="p-2 sm:p-2.5 rounded-xl bg-slate-50 border border-slate-200/80 hover:border-teal-300 transition-all text-center flex flex-col justify-between">
                <div className="flex items-center justify-center gap-1 mb-0.5">
                  <span className="text-[9px] font-mono font-black px-1 py-0.2 rounded bg-teal-50 text-teal-700 border border-teal-200">
                    I1
                  </span>
                  <span className="text-[10px] sm:text-[11px] font-bold text-slate-700 truncate">
                    {getLabel("I1", "Current R")}
                  </span>
                </div>
                <div className="text-base sm:text-xl font-telemetry font-bold text-slate-900 my-0.5">
                  {i1Val !== null ? i1Val : "--"}
                </div>
                <div className="text-[9px] sm:text-[10px] font-semibold text-slate-400">
                  Amps (A)
                </div>
              </div>
            )}

            {/* I2 */}
            {showI2 && (
              <div className="p-2 sm:p-2.5 rounded-xl bg-slate-50 border border-slate-200/80 hover:border-teal-300 transition-all text-center flex flex-col justify-between">
                <div className="flex items-center justify-center gap-1 mb-0.5">
                  <span className="text-[9px] font-mono font-black px-1 py-0.2 rounded bg-teal-50 text-teal-700 border border-teal-200">
                    I2
                  </span>
                  <span className="text-[10px] sm:text-[11px] font-bold text-slate-700 truncate">
                    {getLabel("I2", "Current Y")}
                  </span>
                </div>
                <div className="text-base sm:text-xl font-telemetry font-bold text-slate-900 my-0.5">
                  {i2Val !== null ? i2Val : "--"}
                </div>
                <div className="text-[9px] sm:text-[10px] font-semibold text-slate-400">
                  Amps (A)
                </div>
              </div>
            )}

            {/* I3 */}
            {showI3 && (
              <div className="p-2 sm:p-2.5 rounded-xl bg-slate-50 border border-slate-200/80 hover:border-teal-300 transition-all text-center flex flex-col justify-between">
                <div className="flex items-center justify-center gap-1 mb-0.5">
                  <span className="text-[9px] font-mono font-black px-1 py-0.2 rounded bg-teal-50 text-teal-700 border border-teal-200">
                    I3
                  </span>
                  <span className="text-[10px] sm:text-[11px] font-bold text-slate-700 truncate">
                    {getLabel("I3", "Current B")}
                  </span>
                </div>
                <div className="text-base sm:text-xl font-telemetry font-bold text-slate-900 my-0.5">
                  {i3Val !== null ? i3Val : "--"}
                </div>
                <div className="text-[9px] sm:text-[10px] font-semibold text-slate-400">
                  Amps (A)
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* 4D. TAB: POWER (Dynamic Power Metrics) */}
      {effectiveActiveTab === "POWER" && (
        <div>
          <div className="flex items-center justify-between mb-2">
            <div className="flex items-center gap-1.5">
              <span className="text-[10px] sm:text-[11px] font-bold text-slate-700 uppercase tracking-wider">
                Power Metrics
              </span>
              <span className="text-[9px] font-mono text-slate-400 font-medium">
                [{powerAddresses.map((a) => a.key).join(", ")}]
              </span>
            </div>
          </div>

          <div
            className={`grid gap-2 sm:gap-2.5 ${
              powerAddresses.length === 1
                ? "grid-cols-1"
                : powerAddresses.length === 2
                ? "grid-cols-2"
                : powerAddresses.length === 3
                ? "grid-cols-3"
                : "grid-cols-2 sm:grid-cols-4"
            }`}
          >
            {powerAddresses.map((item) => {
              const val = formatRegisterVal(getRawVal(item.key));
              const label = getLabel(item.key, item.name);
              return (
                <div
                  key={item.key}
                  className="p-2 sm:p-2.5 rounded-xl bg-slate-50 border border-slate-200/80 hover:border-amber-300 transition-all text-center flex flex-col justify-between"
                >
                  <div className="flex items-center justify-center gap-1 mb-0.5">
                    <span className={`text-[9px] font-mono font-black px-1 py-0.2 rounded border ${item.badgeColor || "bg-amber-50 text-amber-700 border-amber-200"}`}>
                      {item.key}
                    </span>
                    <span className="text-[10px] sm:text-[11px] font-bold text-slate-700 truncate" title={label}>
                      {label}
                    </span>
                  </div>
                  <div className="text-base sm:text-xl font-telemetry font-bold text-slate-900 my-0.5">
                    {val}
                  </div>
                  <div className="text-[9px] sm:text-[10px] font-semibold text-slate-400">
                    {item.unit || "--"}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* 4E. TAB: VAF (Volt - Amp - Frequency) with Sub-tabs: R, Y, B */}
      {effectiveActiveTab === "VAF" && (
        <div>
          {/* Sub-tab header selector for R, Y, B */}
          <div className="flex items-center justify-between mb-2">
            <span className="text-[10px] sm:text-[11px] font-bold text-slate-700 uppercase tracking-wider">
              VAF by Phase
            </span>
            {availableVafSubTabs.length > 1 && (
              <div className="flex items-center gap-1 p-0.5 bg-slate-100 rounded-lg border border-slate-200/80">
                {availableVafSubTabs.map((sub) => (
                  <button
                    key={sub.id}
                    type="button"
                    onClick={() => setVafSubTab(sub.id)}
                    className={`px-2 py-0.5 rounded text-[10px] font-extrabold tracking-wide transition-all cursor-pointer ${
                      effectiveVafSubTab === sub.id
                        ? `${sub.color} text-white shadow-xs`
                        : "text-slate-600 hover:text-slate-900 hover:bg-slate-200/60"
                    }`}
                  >
                    {sub.label}
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Sub-tab R: R (Volt), I1 (Amp), Frequency */}
          {effectiveVafSubTab === "R" && (
            <div
              className={`grid gap-2 sm:gap-2.5 ${
                vafRCount === 1
                  ? "grid-cols-1"
                  : vafRCount === 2
                  ? "grid-cols-2"
                  : "grid-cols-3"
              }`}
            >
              {/* Volt R */}
              {showR && (
                <div className="p-2 sm:p-2.5 rounded-xl bg-slate-50 border border-slate-200/80 hover:border-rose-300 transition-all text-center flex flex-col justify-between">
                  <div className="flex items-center justify-center gap-1 mb-0.5">
                    <span className="w-1.5 h-1.5 rounded-full bg-rose-500 shrink-0"></span>
                    <span className="text-[9px] font-mono font-black px-1 py-0.2 rounded bg-rose-50 text-rose-700 border border-rose-200">
                      R
                    </span>
                    <span className="text-[10px] sm:text-[11px] font-bold text-slate-700 truncate">
                      {getLabel("R", "Voltage")}
                    </span>
                  </div>
                  <div className="text-base sm:text-xl font-telemetry font-bold text-slate-900 my-0.5">
                    {v1Val !== null ? v1Val : "--"}
                  </div>
                  <div className="text-[9px] sm:text-[10px] font-semibold text-slate-400">
                    Volts (V)
                  </div>
                </div>
              )}

              {/* Amp I1 */}
              {showI1 && (
                <div className="p-2 sm:p-2.5 rounded-xl bg-slate-50 border border-slate-200/80 hover:border-teal-300 transition-all text-center flex flex-col justify-between">
                  <div className="flex items-center justify-center gap-1 mb-0.5">
                    <span className="text-[9px] font-mono font-black px-1 py-0.2 rounded bg-teal-50 text-teal-700 border border-teal-200">
                      I1
                    </span>
                    <span className="text-[10px] sm:text-[11px] font-bold text-slate-700 truncate">
                      {getLabel("I1", "Current")}
                    </span>
                  </div>
                  <div className="text-base sm:text-xl font-telemetry font-bold text-slate-900 my-0.5">
                    {i1Val !== null ? i1Val : "--"}
                  </div>
                  <div className="text-[9px] sm:text-[10px] font-semibold text-slate-400">
                    Amps (A)
                  </div>
                </div>
              )}

              {/* Frequency */}
              {showFreq && (
                <div className="p-2 sm:p-2.5 rounded-xl bg-slate-50 border border-slate-200/80 hover:border-emerald-300 transition-all text-center flex flex-col justify-between">
                  <div className="flex items-center justify-center gap-1 mb-0.5">
                    <span className="text-[9px] font-mono font-black px-1 py-0.2 rounded bg-emerald-50 text-emerald-700 border border-emerald-200">
                      Freq
                    </span>
                    <span className="text-[10px] sm:text-[11px] font-bold text-slate-700 truncate">
                      {getLabel("Frequency", "Frequency")}
                    </span>
                  </div>
                  <div className="text-base sm:text-xl font-telemetry font-bold text-slate-900 my-0.5">
                    {freqVal !== null ? freqVal : "--"}
                  </div>
                  <div className="text-[9px] sm:text-[10px] font-semibold text-slate-400">
                    Hertz (Hz)
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Sub-tab Y: Y (Volt), I2 (Amp), Frequency */}
          {effectiveVafSubTab === "Y" && (
            <div
              className={`grid gap-2 sm:gap-2.5 ${
                vafYCount === 1
                  ? "grid-cols-1"
                  : vafYCount === 2
                  ? "grid-cols-2"
                  : "grid-cols-3"
              }`}
            >
              {/* Volt Y */}
              {showY && (
                <div className="p-2 sm:p-2.5 rounded-xl bg-slate-50 border border-slate-200/80 hover:border-amber-300 transition-all text-center flex flex-col justify-between">
                  <div className="flex items-center justify-center gap-1 mb-0.5">
                    <span className="w-1.5 h-1.5 rounded-full bg-amber-500 shrink-0"></span>
                    <span className="text-[9px] font-mono font-black px-1 py-0.2 rounded bg-amber-50 text-amber-700 border border-amber-200">
                      Y
                    </span>
                    <span className="text-[10px] sm:text-[11px] font-bold text-slate-700 truncate">
                      {getLabel("Y", "Voltage")}
                    </span>
                  </div>
                  <div className="text-base sm:text-xl font-telemetry font-bold text-slate-900 my-0.5">
                    {v2Val !== null ? v2Val : "--"}
                  </div>
                  <div className="text-[9px] sm:text-[10px] font-semibold text-slate-400">
                    Volts (V)
                  </div>
                </div>
              )}

              {/* Amp I2 */}
              {showI2 && (
                <div className="p-2 sm:p-2.5 rounded-xl bg-slate-50 border border-slate-200/80 hover:border-teal-300 transition-all text-center flex flex-col justify-between">
                  <div className="flex items-center justify-center gap-1 mb-0.5">
                    <span className="text-[9px] font-mono font-black px-1 py-0.2 rounded bg-teal-50 text-teal-700 border border-teal-200">
                      I2
                    </span>
                    <span className="text-[10px] sm:text-[11px] font-bold text-slate-700 truncate">
                      {getLabel("I2", "Current")}
                    </span>
                  </div>
                  <div className="text-base sm:text-xl font-telemetry font-bold text-slate-900 my-0.5">
                    {i2Val !== null ? i2Val : "--"}
                  </div>
                  <div className="text-[9px] sm:text-[10px] font-semibold text-slate-400">
                    Amps (A)
                  </div>
                </div>
              )}

              {/* Frequency */}
              {showFreq && (
                <div className="p-2 sm:p-2.5 rounded-xl bg-slate-50 border border-slate-200/80 hover:border-emerald-300 transition-all text-center flex flex-col justify-between">
                  <div className="flex items-center justify-center gap-1 mb-0.5">
                    <span className="text-[9px] font-mono font-black px-1 py-0.2 rounded bg-emerald-50 text-emerald-700 border border-emerald-200">
                      Freq
                    </span>
                    <span className="text-[10px] sm:text-[11px] font-bold text-slate-700 truncate">
                      {getLabel("Frequency", "Frequency")}
                    </span>
                  </div>
                  <div className="text-base sm:text-xl font-telemetry font-bold text-slate-900 my-0.5">
                    {freqVal !== null ? freqVal : "--"}
                  </div>
                  <div className="text-[9px] sm:text-[10px] font-semibold text-slate-400">
                    Hertz (Hz)
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Sub-tab B: B (Volt), I3 (Amp), Frequency */}
          {effectiveVafSubTab === "B" && (
            <div
              className={`grid gap-2 sm:gap-2.5 ${
                vafBCount === 1
                  ? "grid-cols-1"
                  : vafBCount === 2
                  ? "grid-cols-2"
                  : "grid-cols-3"
              }`}
            >
              {/* Volt B */}
              {showB && (
                <div className="p-2 sm:p-2.5 rounded-xl bg-slate-50 border border-slate-200/80 hover:border-blue-300 transition-all text-center flex flex-col justify-between">
                  <div className="flex items-center justify-center gap-1 mb-0.5">
                    <span className="w-1.5 h-1.5 rounded-full bg-blue-500 shrink-0"></span>
                    <span className="text-[9px] font-mono font-black px-1 py-0.2 rounded bg-blue-50 text-blue-700 border border-blue-200">
                      B
                    </span>
                    <span className="text-[10px] sm:text-[11px] font-bold text-slate-700 truncate">
                      {getLabel("B", "Voltage")}
                    </span>
                  </div>
                  <div className="text-base sm:text-xl font-telemetry font-bold text-slate-900 my-0.5">
                    {v3Val !== null ? v3Val : "--"}
                  </div>
                  <div className="text-[9px] sm:text-[10px] font-semibold text-slate-400">
                    Volts (V)
                  </div>
                </div>
              )}

              {/* Amp I3 */}
              {showI3 && (
                <div className="p-2 sm:p-2.5 rounded-xl bg-slate-50 border border-slate-200/80 hover:border-teal-300 transition-all text-center flex flex-col justify-between">
                  <div className="flex items-center justify-center gap-1 mb-0.5">
                    <span className="text-[9px] font-mono font-black px-1 py-0.2 rounded bg-teal-50 text-teal-700 border border-teal-200">
                      I3
                    </span>
                    <span className="text-[10px] sm:text-[11px] font-bold text-slate-700 truncate">
                      {getLabel("I3", "Current")}
                    </span>
                  </div>
                  <div className="text-base sm:text-xl font-telemetry font-bold text-slate-900 my-0.5">
                    {i3Val !== null ? i3Val : "--"}
                  </div>
                  <div className="text-[9px] sm:text-[10px] font-semibold text-slate-400">
                    Amps (A)
                  </div>
                </div>
              )}

              {/* Frequency */}
              {showFreq && (
                <div className="p-2 sm:p-2.5 rounded-xl bg-slate-50 border border-slate-200/80 hover:border-emerald-300 transition-all text-center flex flex-col justify-between">
                  <div className="flex items-center justify-center gap-1 mb-0.5">
                    <span className="text-[9px] font-mono font-black px-1 py-0.2 rounded bg-emerald-50 text-emerald-700 border border-emerald-200">
                      Freq
                    </span>
                    <span className="text-[10px] sm:text-[11px] font-bold text-slate-700 truncate">
                      {getLabel("Frequency", "Frequency")}
                    </span>
                  </div>
                  <div className="text-base sm:text-xl font-telemetry font-bold text-slate-900 my-0.5">
                    {freqVal !== null ? freqVal : "--"}
                  </div>
                  <div className="text-[9px] sm:text-[10px] font-semibold text-slate-400">
                    Hertz (Hz)
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* 5. Additional / Other Section (Displayed after the active tab in the empty space) */}
      {additionalGroups.length > 0 && (
        <div className="mt-4 pt-3.5 border-t border-slate-100 space-y-3.5">
          {additionalGroups.map((grp) => {
            const groupItems = allTelemetryAddresses.filter(
              (a) => a.group === grp && isVisible(a.key)
            );
            if (groupItems.length === 0) return null;

            return (
              <div key={grp}>
                <div className="flex items-center justify-between mb-2">
                  <div className="flex items-center gap-1.5">
                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-500"></span>
                    <span className="text-[10px] sm:text-[11px] font-bold text-slate-700 uppercase tracking-wider">
                      {grp}
                    </span>
                    <span className="text-[9px] font-mono text-slate-400 font-medium">
                      [{groupItems.map((a) => a.key).join(", ")}]
                    </span>
                  </div>
                </div>

                <div
                  className={`grid gap-2 sm:gap-2.5 ${
                    groupItems.length === 1
                      ? "grid-cols-1"
                      : groupItems.length === 2
                      ? "grid-cols-2"
                      : groupItems.length === 3
                      ? "grid-cols-3"
                      : "grid-cols-2 sm:grid-cols-4"
                  }`}
                >
                  {groupItems.map((item) => {
                    const val = formatRegisterVal(getRawVal(item.key));
                    const label = getLabel(item.key, item.name);
                    return (
                      <div
                        key={item.key}
                        className="p-2 sm:p-2.5 rounded-xl bg-slate-50 border border-slate-200/80 hover:border-emerald-300 transition-all text-center flex flex-col justify-between"
                      >
                        <div className="flex items-center justify-center gap-1 mb-0.5">
                          <span
                            className={`text-[9px] font-mono font-black px-1 py-0.2 rounded border ${
                              item.badgeColor || "bg-indigo-50 text-indigo-700 border-indigo-200"
                            }`}
                          >
                            {item.key}
                          </span>
                          <span
                            className="text-[10px] sm:text-[11px] font-bold text-slate-700 truncate"
                            title={label}
                          >
                            {label}
                          </span>
                        </div>
                        <div className="text-base sm:text-xl font-telemetry font-bold text-slate-900 my-0.5">
                          {val}
                        </div>
                        <div className="text-[9px] sm:text-[10px] font-semibold text-slate-400">
                          {item.unit || "--"}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Fallback when no addresses are selected for this machine */}
      {!showHero && availableTabs.length === 0 && (
        <div className="my-6 p-4 rounded-xl bg-slate-50 border border-dashed border-slate-200 text-center">
          <p className="text-xs font-semibold text-slate-600">No telemetry addresses selected</p>
          <p className="text-[10px] text-slate-400 mt-0.5">
            Configure visible addresses for this machine via the Settings (Machine Manager) modal.
          </p>
        </div>
      )}
    </div>
  );
};

export const Iot_chiller = ({ searchQuery = "" }) => {
  const { isAdmin, canEditRegisterNames, assignedMachines } = useAuth();
  const { getCategoryConfig } = useMachineConfig();
  const { allowedNumbers, machineNames, machineAddresses, machineCustomLabels, machineAlertRules, allAddressKeys } = getCategoryConfig("power_meters");

  const [machineKeys, setMachineKeys] = useState([]);
  const [allMachineData, setAllMachineData] = useState({});
  const [logsModalTarget, setLogsModalTarget] = useState(null);
  const [alertModalTarget, setAlertModalTarget] = useState(null);
  const [nowMs, setNowMs] = useState(() => Date.now());

  // Tick every 5 seconds to evaluate 1-minute live/offline status automatically
  useEffect(() => {
    const timer = setInterval(() => setNowMs(Date.now()), 5000);
    return () => clearInterval(timer);
  }, []);

  // 🔹 Fetch machine keys & initial snapshots from Custom Backend
  useEffect(() => {
    let isMounted = true;

    // Query custom backend machines (e.g. TAP001, SAFC_M33)
    api.listMachines().then((res) => {
      if (!isMounted) return;
      if (res.success && Array.isArray(res.data?.machines)) {
        const backendKeys = res.data.machines.map((m) => m.machineId || m._id).filter(Boolean);
        if (backendKeys.length > 0) {
          setMachineKeys((prev) => {
            const merged = Array.from(new Set([...prev, ...backendKeys]));
            return merged.sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));
          });
        }

        // Populate initial telemetry state from latestValues stored in MongoDB Atlas
        setAllMachineData((prev) => {
          const updated = { ...prev };
          res.data.machines.forEach((m) => {
            const mKey = m.machineId || m._id;
            if (m.latestValues && !updated[mKey]?.records?.length) {
              const vals = m.latestValues;
              const lastSeenTime = m.lastSeen ? new Date(m.lastSeen).getTime() : null;
              const initialRecord = {
                ts: lastSeenTime,
                receivedAt: lastSeenTime,
                v1: vals.R ?? vals.r ?? vals.V1 ?? vals.V_0 ?? null,
                v2: vals.Y ?? vals.y ?? vals.V2 ?? vals.V_1 ?? null,
                v3: vals.B ?? vals.b ?? vals.V3 ?? vals.V_2 ?? null,
                kwh: vals.KWH ?? vals.kwh ?? vals.kWh ?? vals.bottle_count ?? null,
                frequency: vals.Frequency ?? vals.frequency ?? vals.chiller ?? null,
                ry: vals.RY ?? vals.ry ?? null,
                yb: vals.YB ?? vals.yb ?? null,
                br: vals.BR ?? vals.br ?? null,
                i1: vals.I1 ?? vals.i1 ?? vals.pump ?? null,
                i2: vals.I2 ?? vals.i2 ?? vals.comp ?? null,
                i3: vals.I3 ?? vals.i3 ?? vals.fan ?? null,
                rawValues: vals,
              };
              updated[mKey] = {
                records: [initialRecord],
              };
            }
          });
          return updated;
        });
      }
    }).catch(() => {});

    return () => {
      isMounted = false;
    };
  }, [allowedNumbers]);

  // 🔹 Real-time telemetry streaming via Socket.IO
  useEffect(() => {
    const unsubscribes = [];

    machineKeys.forEach((machine) => {
      const unsubSocket = subscribeToMachine(machine, (packet) => {
        if (!packet || !packet.values) return;
        const vals = packet.values;

        const newRecord = {
          ts: packet.timestamp || Date.now(),
          receivedAt: packet.receivedAt || Date.now(),
          v1: vals.R ?? vals.r ?? vals.V1 ?? vals.V_0 ?? null,
          v2: vals.Y ?? vals.y ?? vals.V2 ?? vals.V_1 ?? null,
          v3: vals.B ?? vals.b ?? vals.V3 ?? vals.V_2 ?? null,
          kwh: vals.KWH ?? vals.kwh ?? vals.kWh ?? vals.bottle_count ?? null,
          frequency: vals.Frequency ?? vals.frequency ?? vals.chiller ?? null,
          ry: vals.RY ?? vals.ry ?? null,
          yb: vals.YB ?? vals.yb ?? null,
          br: vals.BR ?? vals.br ?? null,
          i1: vals.I1 ?? vals.i1 ?? vals.pump ?? null,
          i2: vals.I2 ?? vals.i2 ?? vals.comp ?? null,
          i3: vals.I3 ?? vals.i3 ?? vals.fan ?? null,
          rawValues: vals,
        };

        setAllMachineData((prev) => {
          const prevMachine = prev[machine] || {};
          const prevRecords = prevMachine.records || [];
          return {
            ...prev,
            [machine]: {
              ...prevMachine,
              records: [...prevRecords.slice(-49), newRecord],
            },
          };
        });
      });
      unsubscribes.push(unsubSocket);
    });

    return () => {
      unsubscribes.forEach((unsub) => unsub());
    };
  }, [machineKeys]);

  const filteredMachineKeys = machineKeys.filter((machine) => {
    const machineNumber = parseInt(machine.replace(/^(MC_|MC|M_|M)/i, "").trim(), 10);
    const rawName =
      machineNames[machine] ||
      (!isNaN(machineNumber) && machineNames[String(machineNumber)]) ||
      (!isNaN(machineNumber) && machineNames[machineNumber]) ||
      machine;
    const displayName = rawName ? (rawName.startsWith("-") ? rawName : ` - ${rawName}`) : "";
    const fullName = `${machine}${displayName}`.toLowerCase();
    const query = (searchQuery || "").toLowerCase().trim();

    if (!query) return true;
    return (
      fullName.includes(query) ||
      machine.toLowerCase().includes(query) ||
      (!isNaN(machineNumber) && `m${String(machineNumber).padStart(3, "0")}`.includes(query)) ||
      (!isNaN(machineNumber) && `mc_${String(machineNumber).padStart(3, "0")}`.includes(query)) ||
      (!isNaN(machineNumber) && String(machineNumber).includes(query))
    );
  });

  if (machineKeys.length > 0 && filteredMachineKeys.length === 0 && searchQuery) {
    return (
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12 text-center">
        <div className="p-8 bg-white rounded-2xl border border-slate-200/80 shadow-sm max-w-md mx-auto">
          <svg className="w-12 h-12 text-slate-400 mx-auto mb-3" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.5" d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
          </svg>
          <p className="text-sm font-semibold text-slate-700">No machine matches "{searchQuery}"</p>
          <p className="text-xs text-slate-500 mt-1">Try searching by ID (e.g. MC_001) or machine location name.</p>
        </div>
      </div>
    );
  }

  // If user is a standard user and has 0 assigned machines, show friendly empty assignment state
  if (!isAdmin && Array.isArray(assignedMachines) && assignedMachines.length === 0) {
    return (
      <div className="max-w-2xl mx-auto px-4 py-12 text-center">
        <div className="p-8 bg-white rounded-3xl border border-amber-200 shadow-sm text-center">
          <div className="w-14 h-14 rounded-2xl bg-amber-50 border border-amber-200 flex items-center justify-center text-amber-600 mx-auto mb-4">
            <svg className="w-7 h-7" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
            </svg>
          </div>
          <h2 className="text-lg font-bold text-slate-900">No Machines Assigned Yet</h2>
          <p className="text-sm text-slate-600 mt-2 max-w-md mx-auto">
            Your account is active, but an administrator has not yet assigned any machines to your profile.
          </p>
          <div className="mt-4 p-3 bg-amber-50/60 rounded-xl border border-amber-200/80 inline-block text-xs font-semibold text-amber-900">
            Please contact your system administrator to configure your machine access.
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-7xl mx-auto px-3 sm:px-6 lg:px-8 py-3 sm:py-6">
      {machineKeys.length === 0 ? (
        <div className="flex flex-col items-center justify-center p-8 sm:p-12 bg-white rounded-2xl sm:rounded-3xl border border-slate-200/80 shadow-sm text-center">
          <div className="relative flex h-4 w-4 sm:h-5 sm:w-5 mb-3 sm:mb-4">
            <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span>
            <span className="relative inline-flex rounded-full h-4 w-4 sm:h-5 sm:w-5 bg-emerald-500"></span>
          </div>
          <p className="text-sm sm:text-base font-semibold text-slate-800">Connecting to Telemetry Stream...</p>
          <p className="text-xs text-slate-500 mt-1">Scanning database for active MC-series machines.</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 sm:gap-6">
          {filteredMachineKeys.map((machine) => {
            const machineData = allMachineData[machine] || {};
            const records = machineData.records || [];
            const latestRecord =
              records.length > 0 ? records[records.length - 1] : null;

            const machineNumber = parseInt(
              machine.replace(/^(MC_|MC|M_|M)/i, "").trim(),
              10
            );
            const locationName =
              machineNames[machine] ||
              (!isNaN(machineNumber) && machineNames[String(machineNumber)]) ||
              (!isNaN(machineNumber) && machineNames[machineNumber]) ||
              machine.replace(/_/g, " ");

            const rawSelected =
              machineAddresses?.[machine] ??
              (!isNaN(machineNumber) && machineAddresses?.[String(machineNumber)]) ??
              (!isNaN(machineNumber) && machineAddresses?.[machineNumber]);
            const selectedAddresses = Array.isArray(rawSelected)
              ? rawSelected
              : allAddressKeys || DEFAULT_ALL_ADDRESS_KEYS;

            const customLabels =
              machineCustomLabels?.[machine] ||
              (!isNaN(machineNumber) && machineCustomLabels?.[String(machineNumber)]) ||
              (!isNaN(machineNumber) && machineCustomLabels?.[machineNumber]) ||
              {};

            const alertRules =
              machineAlertRules?.[machine] ||
              (!isNaN(machineNumber) && machineAlertRules?.[String(machineNumber)]) ||
              (!isNaN(machineNumber) && machineAlertRules?.[machineNumber]) ||
              {};

            const latestLiveValues = latestRecord?.rawValues || latestRecord?.values || {};

            return (
              <MachineTelemetryCard
                key={machine}
                machine={machine}
                locationName={locationName}
                latestRecord={latestRecord}
                nowMs={nowMs}
                selectedAddresses={selectedAddresses}
                customLabels={customLabels}
                alertRules={alertRules}
                canEditAlerts={isAdmin || canEditRegisterNames}
                onOpenLogs={() =>
                  setLogsModalTarget({
                    machineId: machine,
                    machineName: locationName,
                    customLabels,
                    selectedAddresses,
                  })
                }
                onOpenAlerts={() =>
                  setAlertModalTarget({
                    machineId: machine,
                    machineName: locationName,
                    customLabels,
                    alertRules,
                    liveValues: latestLiveValues,
                  })
                }
              />
            );
          })}
        </div>
      )}

      <MachineLogsModal
        isOpen={Boolean(logsModalTarget)}
        machineId={logsModalTarget?.machineId}
        machineName={logsModalTarget?.machineName}
        customLabels={logsModalTarget?.customLabels || {}}
        selectedAddresses={logsModalTarget?.selectedAddresses || []}
        onClose={() => setLogsModalTarget(null)}
      />

      <AlertRulesModal
        isOpen={Boolean(alertModalTarget)}
        machineId={alertModalTarget?.machineId}
        machineName={alertModalTarget?.machineName}
        customLabels={alertModalTarget?.customLabels || {}}
        initialRules={alertModalTarget?.alertRules || {}}
        liveValues={alertModalTarget?.liveValues || {}}
        onClose={() => setAlertModalTarget(null)}
      />
    </div>
  );
};
