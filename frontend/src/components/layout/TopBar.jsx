import { useEffect, useRef, useState } from 'react';
import { Bell, Menu, LogOut, RefreshCw, CheckCheck, AlertTriangle, Info, CheckCircle2 } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { api } from '../../services/api';

export function TopBar({ onMenuClick, pageTitle }) {
  const { user, logout } = useAuth();
  const [notifOpen, setNotifOpen] = useState(false);
  const [notifications, setNotifications] = useState([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [loadingNotifs, setLoadingNotifs] = useState(false);
  const notifRef = useRef(null);

  useEffect(() => {
    function handleOutside(e) {
      if (notifRef.current && !notifRef.current.contains(e.target)) {
        setNotifOpen(false);
      }
    }
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, []);

  async function loadNotifications(refresh = false) {
    try {
      setLoadingNotifs(true);
      const res = await api.getNotifications(refresh);
      setNotifications(res.notifications || []);
      setUnreadCount(res.unreadCount || 0);
    } catch {
      // Ignore silent header poll error
    } finally {
      setLoadingNotifs(false);
    }
  }

  useEffect(() => {
    loadNotifications(false);
  }, []);

  async function handleMarkRead(id) {
    await api.markNotificationRead(id);
    loadNotifications(false);
  }

  async function handleMarkAllRead() {
    await api.markAllNotificationsRead();
    loadNotifications(false);
  }

  return (
    <header className="sticky top-0 z-20 bg-white border-b border-slate-200 px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
      <div className="flex items-center gap-3">
        <button
          onClick={onMenuClick}
          className="lg:hidden p-2 rounded-lg text-slate-600 hover:bg-slate-100"
          aria-label="Open menu"
        >
          <Menu className="w-5 h-5" />
        </button>
        <div>
          <h2 className="text-base sm:text-lg font-semibold text-slate-900 leading-tight">
            {pageTitle}
          </h2>
          <p className="text-xs text-slate-500 hidden sm:block">
            Intelligent Production. Optimized Performance.
          </p>
        </div>
      </div>

      <div className="flex items-center gap-3 relative">
        {/* Notifications Bell */}
        <div className="relative" ref={notifRef}>
          <button
            onClick={() => {
              const next = !notifOpen;
              setNotifOpen(next);
              if (next) loadNotifications(true);
            }}
            className="relative p-2 rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50 hover:text-slate-900"
            aria-label="Notifications"
          >
            <Bell className="w-4 h-4" />
            {unreadCount > 0 && (
              <span className="absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 rounded-full bg-red-600 text-white text-[10px] font-bold flex items-center justify-center">
                {unreadCount > 9 ? '9+' : unreadCount}
              </span>
            )}
          </button>

          {notifOpen && (
            <div className="absolute right-0 mt-2 w-80 sm:w-96 bg-white rounded-xl border border-slate-200 shadow-xl z-50 overflow-hidden">
              <div className="px-4 py-3 border-b border-slate-200 flex items-center justify-between bg-slate-50">
                <span className="text-xs font-semibold uppercase tracking-wider text-slate-700">
                  Factory Alerts ({unreadCount} unread)
                </span>
                <div className="flex items-center gap-2">
                  <button
                    onClick={() => loadNotifications(true)}
                    className="p-1 text-slate-500 hover:text-royal-600"
                    title="Re-evaluate alerts"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 ${loadingNotifs ? 'animate-spin' : ''}`} />
                  </button>
                  <button
                    onClick={handleMarkAllRead}
                    className="text-xs font-medium text-royal-600 hover:underline inline-flex items-center gap-1"
                  >
                    <CheckCheck className="w-3.5 h-3.5" /> Read all
                  </button>
                </div>
              </div>
              <div className="max-h-80 overflow-y-auto divide-y divide-slate-100">
                {notifications.length === 0 ? (
                  <p className="p-4 text-xs text-slate-500 text-center">No alerts recorded.</p>
                ) : (
                  notifications.map((n) => {
                    const sevColor =
                      n.severity === 'critical'
                        ? 'text-red-600'
                        : n.severity === 'warning'
                        ? 'text-amber-600'
                        : n.severity === 'success'
                        ? 'text-emerald-600'
                        : 'text-royal-600';
                    const SevIcon =
                      n.severity === 'critical' || n.severity === 'warning'
                        ? AlertTriangle
                        : n.severity === 'success'
                        ? CheckCircle2
                        : Info;
                    return (
                      <div
                        key={n._id}
                        onClick={() => !n.isRead && handleMarkRead(n._id)}
                        className={`p-3.5 text-xs flex items-start gap-2.5 cursor-pointer hover:bg-slate-50 ${
                          n.isRead ? 'opacity-65' : 'bg-blue-50/30'
                        }`}
                      >
                        <SevIcon className={`w-4 h-4 mt-0.5 shrink-0 ${sevColor}`} />
                        <div className="flex-1">
                          <div className="flex items-center justify-between gap-2">
                            <p className="font-semibold text-slate-900">{n.title}</p>
                            {!n.isRead && (
                              <span className="w-2 h-2 rounded-full bg-royal-600 shrink-0" />
                            )}
                          </div>
                          <p className="text-slate-600 mt-0.5 leading-relaxed">{n.message}</p>
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            </div>
          )}
        </div>

        {/* User Profile & Logout */}
        <div className="flex items-center gap-2.5 pl-2 border-l border-slate-200">
          <div className="hidden sm:block text-right">
            <p className="text-xs font-semibold text-slate-900">{user?.name || 'Manager'}</p>
            <p className="text-[11px] text-slate-500">{user?.role || 'Production Manager'}</p>
          </div>
          <button
            onClick={logout}
            className="p-2 rounded-lg border border-slate-200 text-slate-600 hover:bg-red-50 hover:text-red-600 hover:border-red-200 transition-colors"
            title="Sign out"
          >
            <LogOut className="w-4 h-4" />
          </button>
        </div>
      </div>
    </header>
  );
}
