import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Bell, LogOut, Trash2 } from 'lucide-react';
import { apiDelete, apiGet, apiPost, formatDateTime } from '../lib/api';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';

interface NotificationItem {
  id: string;
  title: string;
  body: string;
  link: string | null;
  is_read: number;
  created_at: string;
}

export function NotificationsPage() {
  const { refreshAuth } = useAuth();
  const [items, setItems] = useState<NotificationItem[]>([]);
  const [loading, setLoading] = useState(true);

  const load = async () => {
    try {
      const res = await apiGet<{ notifications: NotificationItem[] }>('/api/notifications');
      setItems(res.notifications);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
  }, []);

  const markAllRead = async () => {
    await apiPost('/api/notifications/read-all');
    await load();
    await refreshAuth();
  };

  const markRead = async (id: string) => {
    await apiPost(`/api/notifications/${id}/read`);
    setItems((prev) => prev.map((n) => (n.id === id ? { ...n, is_read: 1 } : n)));
    await refreshAuth();
  };

  return (
    <div className="max-w-3xl mx-auto px-4 py-6 sm:py-8 space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <h1 className="font-display text-[clamp(1.5rem,4vw,1.875rem)] font-semibold text-mc-primary">Notifications</h1>
        {items.some((n) => n.is_read === 0) && (
          <button
            type="button"
            onClick={markAllRead}
            className="w-full sm:w-auto min-h-[44px] px-4 rounded-xl border border-mc-border bg-white text-xs font-semibold text-mc-soft-blue hover:bg-mc-light-blue transition-colors"
          >
            Mark all as read
          </button>
        )}
      </div>

      {loading ? (
        <div className="h-40 rounded-2xl bg-white border border-mc-border animate-pulse" />
      ) : items.length === 0 ? (
        <div className="bg-white rounded-2xl border border-mc-border p-6 sm:p-8 text-center">
          <Bell className="w-8 h-8 text-mc-muted mx-auto" />
          <h2 className="mt-3 font-display text-xl font-semibold text-mc-primary">No notifications yet</h2>
          <p className="mt-1 text-[15px] sm:text-sm text-mc-muted">
            Booking updates, verification notices, and messages will appear here.
          </p>
        </div>
      ) : (
        <div className="space-y-2.5">
          {items.map((n) => (
            <div
              key={n.id}
              className={`rounded-2xl border p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
                n.is_read === 0 ? 'bg-white border-mc-soft-blue' : 'bg-mc-bg border-mc-border'
              }`}
            >
              <div className="min-w-0">
                <p className="font-semibold text-[15px] sm:text-sm text-mc-primary break-words">{n.title}</p>
                <p className="text-[15px] sm:text-sm text-mc-muted mt-0.5 break-words">{n.body}</p>
                <p className="text-xs text-mc-muted mt-1">{formatDateTime(n.created_at)}</p>
              </div>
              <div className="flex flex-wrap items-center gap-2 shrink-0">
                {n.link && (
                  <Link
                    to={n.link}
                    onClick={() => void markRead(n.id)}
                    className="min-h-[44px] px-4 rounded-xl bg-mc-primary hover:bg-mc-soft-blue text-white text-xs font-semibold inline-flex items-center justify-center transition-colors"
                  >
                    Open
                  </Link>
                )}
                {n.is_read === 0 && (
                  <button
                    type="button"
                    onClick={() => void markRead(n.id)}
                    className="min-h-[44px] px-3 rounded-xl border border-mc-border text-mc-primary hover:bg-mc-light-blue text-xs font-medium transition-colors"
                  >
                    Mark read
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

export function ProfileSettingsPage() {
  const { user, signOut, refreshAuth } = useAuth();
  const { showToast, confirmAction } = useToast();
  const navigate = useNavigate();

  const handleSignOutAll = async () => {
    const ok = await confirmAction({
      title: 'Sign out of all devices?',
      description: 'This ends every active session on phones and browsers where you signed in.',
      confirmLabel: 'Sign out everywhere',
      destructive: true,
    });
    if (!ok) return;
    await apiPost('/api/auth/signout-all');
    await refreshAuth();
    showToast('You have signed out from all devices.', 'info');
    navigate('/');
  };

  const handleSignOut = async () => {
    await signOut();
    showToast('You have signed out', 'info');
    navigate('/');
  };

  const handleDeleteAccount = async () => {
    const ok = await confirmAction({
      title: 'Delete your account and personal data?',
      description: 'Your profile will be deactivated and personal contact details removed, subject to legal and safety retention records.',
      confirmLabel: 'Delete my account',
      destructive: true,
    });
    if (!ok) return;
    await apiDelete('/api/auth/account');
    await refreshAuth();
    showToast('Your account has been removed.', 'info');
    navigate('/');
  };

  if (!user) return null;

  return (
    <div className="max-w-3xl mx-auto px-4 py-6 sm:py-8 space-y-6">
      <div className="bg-white rounded-2xl border border-mc-border p-5 sm:p-6 space-y-4">
        <h1 className="font-display text-[clamp(1.5rem,4vw,1.875rem)] font-semibold text-mc-primary">Profile &amp; Account Settings</h1>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-[15px] sm:text-sm pt-2">
          <div className="min-w-0">
            <p className="text-mc-muted">Full name</p>
            <p className="font-semibold text-mc-primary mt-0.5 break-words">{user.full_name}</p>
          </div>
          <div className="min-w-0">
            <p className="text-mc-muted">Account role</p>
            <p className="font-semibold text-mc-primary mt-0.5 capitalize">{user.role}</p>
          </div>
          <div className="min-w-0">
            <p className="text-mc-muted">Email</p>
            <p className="font-semibold text-mc-primary mt-0.5 break-all">{user.email || 'Not set'}</p>
          </div>
          <div className="min-w-0">
            <p className="text-mc-muted">Phone number</p>
            <p className="font-semibold text-mc-primary mt-0.5 break-words">{user.phone_number || 'Not set'}</p>
          </div>
        </div>
      </div>

      <div className="bg-white rounded-2xl border border-mc-border p-5 sm:p-6 space-y-4">
        <h2 className="font-display text-xl font-semibold text-mc-primary">Security &amp; Data Controls</h2>
        <div className="flex flex-col sm:flex-row sm:flex-wrap gap-3">
          <button
            type="button"
            onClick={handleSignOut}
            className="w-full sm:w-auto min-h-[48px] px-5 rounded-xl border border-mc-border text-mc-primary hover:bg-mc-light-blue text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors"
          >
            <LogOut className="w-4 h-4" />
            <span>Sign Out</span>
          </button>
          <button
            type="button"
            onClick={handleSignOutAll}
            className="w-full sm:w-auto min-h-[48px] px-5 rounded-xl border border-mc-border text-mc-primary hover:bg-mc-light-blue text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors"
          >
            <span>Sign Out of All Devices</span>
          </button>
          <button
            type="button"
            onClick={handleDeleteAccount}
            className="w-full sm:w-auto min-h-[48px] px-5 rounded-xl bg-mc-light-blush border border-mc-accent text-mc-primary hover:bg-mc-accent text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors"
          >
            <Trash2 className="w-4 h-4" />
            <span>Delete Account</span>
          </button>
        </div>
      </div>
    </div>
  );
}
