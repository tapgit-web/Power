import React, { useState, useEffect, useCallback } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useAuth } from '../../contexts/authContext'
import { doSignOut } from '../../services/auth'
import api from '../../services/api'
import { subscribeToAlerts, subscribeToAlertAcks } from '../../services/socket'
import { MachineManagerModal } from '../common/MachineManagerModal'
import { UserManagerModal } from '../common/UserManagerModal'
import { AlertCenterModal } from '../common/AlertCenterModal'

const Header = () => {
    const navigate = useNavigate()
    const { userLoggedIn, currentUser, isAdmin, canEditRegisterNames } = useAuth()
    const [isMachineModalOpen, setIsMachineModalOpen] = useState(false)
    const [isUserModalOpen, setIsUserModalOpen] = useState(false)
    const [isAlertModalOpen, setIsAlertModalOpen] = useState(false)
    const [alerts, setAlerts] = useState([])
    const [unreadCount, setUnreadCount] = useState(0)
    const [liveToast, setLiveToast] = useState(null)

    const refreshAlerts = useCallback(async () => {
        if (!userLoggedIn) return
        const res = await api.getRecentAlerts(100)
        if (res.success) {
            setAlerts(Array.isArray(res.data?.alerts) ? res.data.alerts : [])
            setUnreadCount(Number(res.data?.unreadCount) || 0)
        }
    }, [userLoggedIn])

    useEffect(() => {
        if (!userLoggedIn) {
            setAlerts([])
            setUnreadCount(0)
            return
        }
        refreshAlerts()
        const unsubscribe = subscribeToAlerts((newAlert) => {
            setAlerts((prev) => {
                if (newAlert._id && prev.some((a) => a._id === newAlert._id)) return prev
                setUnreadCount((c) => c + 1)
                return [newAlert, ...prev].slice(0, 100)
            })
            setLiveToast(newAlert)
            if (typeof Notification !== 'undefined' && Notification.permission === 'granted') {
                try {
                    new Notification(`🚨 ${newAlert.machineId} Alert`, {
                        body: newAlert.message,
                    })
                } catch {}
            }
        })
        const unsubscribeAcks = subscribeToAlertAcks((ackData) => {
            if (ackData.alertId) {
                setAlerts((prev) => {
                    const target = prev.find((a) => String(a._id) === String(ackData.alertId))
                    if (target && !target.acknowledged) {
                        setUnreadCount((c) => Math.max(0, c - 1))
                    }
                    return prev.map((a) =>
                        String(a._id) === String(ackData.alertId)
                            ? {
                                  ...a,
                                  acknowledged: true,
                                  acknowledgedBy: ackData.acknowledgedBy,
                                  acknowledgedAt: ackData.acknowledgedAt,
                              }
                            : a
                    )
                })
            } else if (ackData.all && ackData.machineId) {
                setAlerts((prev) => {
                    let newlyAcked = 0
                    const updated = prev.map((a) => {
                        if (a.machineId === ackData.machineId && !a.acknowledged) {
                            newlyAcked += 1
                            return {
                                ...a,
                                acknowledged: true,
                                acknowledgedBy: ackData.acknowledgedBy,
                                acknowledgedAt: ackData.acknowledgedAt,
                            }
                        }
                        return a
                    })
                    if (newlyAcked > 0) {
                        setUnreadCount((c) => Math.max(0, c - newlyAcked))
                    }
                    return updated
                })
            }
        })
        return () => {
            unsubscribe()
            unsubscribeAcks()
        }
    }, [userLoggedIn, refreshAlerts])

    useEffect(() => {
        if (!liveToast) return
        const timer = setTimeout(() => setLiveToast(null), 8000)
        return () => clearTimeout(timer)
    }, [liveToast])

    const handleAckAlert = async (alertId) => {
        const res = await api.acknowledgeAlert(alertId)
        if (res.success) {
            setAlerts((prev) => {
                const target = prev.find((a) => String(a._id) === String(alertId))
                if (target && !target.acknowledged) {
                    setUnreadCount((c) => Math.max(0, c - 1))
                }
                return prev.map((a) =>
                    String(a._id) === String(alertId)
                        ? { ...a, acknowledged: true, acknowledgedBy: currentUser?.email }
                        : a
                )
            })
        }
    }

    const handleAckAllAlerts = async () => {
        const res = await api.acknowledgeAllAlerts()
        if (res.success) {
            setAlerts((prev) => prev.map((a) => ({ ...a, acknowledged: true, acknowledgedBy: currentUser?.email })))
            setUnreadCount(0)
        }
    }

    // Avoid rendering nav until login state is determined
    if (userLoggedIn === null) {
        return null
    }

    return (
        <>
            <nav className="w-full z-30 fixed top-0 left-0 h-14 sm:h-16 border-b border-emerald-800 bg-gradient-to-r from-emerald-800 via-emerald-700 to-green-700 flex items-center justify-between px-3 sm:px-6 md:px-12 shadow-md transition-all duration-300">
                {/* Left side: Pulsing telemetry status logo */}
                <div className="flex items-center gap-2 sm:gap-3">
                    <span className="relative flex h-2.5 w-2.5 sm:h-3 sm:w-3">
                        <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-green-300 opacity-75"></span>
                        <span className="relative inline-flex rounded-full h-2.5 w-2.5 sm:h-3 sm:w-3 bg-white"></span>
                    </span>
                    <Link to="/home" className="flex items-center select-none group py-0.5 active:scale-95 transition-transform" title="THE MONITOR">
                        <img 
                            src="/the-monitor-white-transparent.png" 
                            alt="THE MONITOR" 
                            className="h-7 sm:h-8 md:h-9 w-auto object-contain drop-shadow-sm transition-all group-hover:brightness-110"
                        />
                    </Link>
                </div>

                {/* Right side: Actions & User Info */}
                <div className="flex items-center gap-1.5 sm:gap-3">
                    {userLoggedIn ? (
                        <>
                            {/* Current Logged-in User Badge */}
                            <div className="flex items-center gap-1.5 sm:gap-2 px-2 sm:px-3 py-1 sm:py-1.5 rounded-lg sm:rounded-xl bg-white/10 border border-white/20 text-white backdrop-blur-sm select-none" title={currentUser?.email || ''}>
                                <div className="w-5 h-5 sm:w-6 sm:h-6 rounded-full bg-emerald-500/90 border border-white/30 flex items-center justify-center text-[10px] sm:text-xs font-black uppercase text-white shadow-inner">
                                    {currentUser?.email ? currentUser.email.charAt(0) : 'U'}
                                </div>
                                <span 
                                    className="hidden md:inline text-xs font-semibold text-white max-w-[120px] sm:max-w-[180px] truncate"
                                >
                                    {currentUser?.email || 'User'}
                                </span>
                            </div>

                            {/* Notification Bell (Live Alerts) */}
                            <button
                                onClick={() => setIsAlertModalOpen(true)}
                                className={`relative px-2.5 py-1 sm:px-3 sm:py-2 text-xs sm:text-sm font-bold rounded-lg sm:rounded-xl border transition-all duration-300 shadow-sm active:scale-95 flex items-center gap-1 cursor-pointer ${
                                    unreadCount > 0
                                        ? 'bg-rose-600 text-white border-rose-400 hover:bg-rose-700'
                                        : 'bg-white/15 text-white border-white/25 hover:bg-white/25'
                                }`}
                                title="View threshold alerts"
                            >
                                <svg className="w-3.5 h-3.5 sm:w-4 sm:h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M15 17h5l-1.405-1.405A2.032 2.032 0 0118 14.158V11a6.002 6.002 0 00-4-5.659V5a2 2 0 10-4 0v.341C7.67 6.165 6 8.388 6 11v3.159c0 .538-.214 1.055-.595 1.436L4 17h5m6 0v1a3 3 0 11-6 0v-1m6 0H9" />
                                </svg>
                                {unreadCount > 0 && (
                                    <span className="px-1.5 py-0.2 rounded-full text-[10px] font-black bg-white text-rose-700">
                                        {unreadCount > 99 ? '99+' : unreadCount}
                                    </span>
                                )}
                            </button>

                            {/* User Access Manager button (Admin only) */}
                            {isAdmin && (
                                <button
                                    onClick={() => setIsUserModalOpen(true)}
                                    className="px-2.5 py-1 sm:px-3 sm:py-2 text-xs sm:text-sm font-bold text-emerald-950 bg-emerald-100 hover:bg-emerald-200 rounded-lg sm:rounded-xl border border-emerald-300 transition-all duration-300 shadow-sm active:scale-95 flex items-center gap-1 cursor-pointer"
                                    title="Create users and assign machines"
                                >
                                    <svg className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-emerald-800" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 4.354a4 4 0 110 5.292M15 21H3v-1a6 6 0 0112 0v1zm0 0h6v-1a6 6 0 00-9-5.197M13 7a4 4 0 11-8 0 4 4 0 018 0z" />
                                    </svg>
                                    <span className="hidden sm:inline">Users</span>
                                </button>
                            )}

                            {/* Settings / Machine Manager button (accessible to users who can edit register names and admins) */}
                            {(isAdmin || canEditRegisterNames) && (
                                <button
                                    onClick={() => setIsMachineModalOpen(true)}
                                    className="px-2.5 py-1 sm:px-3 sm:py-2 text-xs sm:text-sm font-bold text-emerald-950 bg-white hover:bg-emerald-50 rounded-lg sm:rounded-xl border border-emerald-200 transition-all duration-300 shadow-sm active:scale-95 flex items-center gap-1 cursor-pointer"
                                    title="Configure machines and visible register names"
                                >
                                    <svg className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-emerald-700" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M10.325 4.317c.426-1.756 2.924-1.756 3.35 0a1.724 1.724 0 002.573 1.066c1.543-.94 3.31.826 2.37 2.37a1.724 1.724 0 001.065 2.572c1.756.426 1.756 2.924 0 3.35a1.724 1.724 0 00-1.066 2.573c.94 1.543-.826 3.31-2.37 2.37a1.724 1.724 0 00-2.572 1.065c-.426 1.756-2.924 1.756-3.35 0a1.724 1.724 0 00-2.573-1.066c-1.543.94-3.31-.826-2.37-2.37a1.724 1.724 0 00-1.065-2.572c-1.756-.426-1.756-2.924 0-3.35a1.724 1.724 0 001.066-2.573c-.94-1.543.826-3.31 2.37-2.37.996.608 2.296.07 2.572-1.065z" />
                                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
                                    </svg>
                                    <span className="hidden sm:inline">Settings</span>
                                </button>
                            )}

                            <button
                                onClick={() => {
                                    doSignOut().then(() => navigate('/login'))
                                }}
                                className="px-2.5 py-1 sm:px-3 sm:py-2 text-xs sm:text-sm font-bold text-white bg-red-600/85 hover:bg-red-600 rounded-lg sm:rounded-xl border border-red-500/30 hover:border-transparent transition-all duration-300 shadow-sm active:scale-95 cursor-pointer"
                            >
                                Logout
                            </button>
                        </>
                    ) : (
                        <Link
                            to="/login"
                            className="px-5 py-2 text-xs md:text-sm font-bold text-emerald-800 bg-white hover:bg-emerald-50 rounded-xl transition-all duration-300 shadow-sm active:scale-95"
                        >
                            Login
                        </Link>
                    )}
                </div>
            </nav>

            {userLoggedIn && (
                <>
                    <MachineManagerModal
                        isOpen={isMachineModalOpen}
                        onClose={() => setIsMachineModalOpen(false)}
                    />
                    {isAdmin && (
                        <UserManagerModal
                            isOpen={isUserModalOpen}
                            onClose={() => setIsUserModalOpen(false)}
                        />
                    )}
                    <AlertCenterModal
                        isOpen={isAlertModalOpen}
                        alerts={alerts}
                        unreadCount={unreadCount}
                        onAcknowledge={handleAckAlert}
                        onAcknowledgeAll={handleAckAllAlerts}
                        onRefresh={refreshAlerts}
                        onClose={() => setIsAlertModalOpen(false)}
                    />

                    {/* Real-time Alert Toast Banner */}
                    {liveToast && (
                        <div className="fixed top-16 sm:top-20 right-3 sm:right-6 z-40 max-w-sm bg-rose-700 text-white px-4 py-3 rounded-2xl shadow-2xl border border-rose-400 flex items-start gap-3 animate-fadeIn">
                            <span className="text-lg leading-none mt-0.5">🚨</span>
                            <div className="flex-1 min-w-0">
                                <p className="text-xs font-black uppercase tracking-wider text-rose-200">
                                    Threshold Alert • {liveToast.machineId}
                                </p>
                                <p className="text-xs font-bold mt-0.5">{liveToast.message}</p>
                            </div>
                            <button
                                onClick={() => setLiveToast(null)}
                                className="text-white/80 hover:text-white text-xs font-bold cursor-pointer"
                            >
                                ✕
                            </button>
                        </div>
                    )}
                </>
            )}
        </>
    )
}

export default Header