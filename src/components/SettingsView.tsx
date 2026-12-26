import { useEffect, useState } from 'react';
import { Check, Copy, RefreshCw, Save } from 'lucide-react';
import type { BusinessProfile } from '../types/hisaab';
import type { DesktopUpdaterStatus } from '../types/desktop';
import { saveBusinessProfile } from '../lib/db';
import { PWAInstallButton } from './PWAInstallButton';

interface SettingsViewProps {
  uid: string;
  profile: BusinessProfile;
  darkMode: boolean;
  onToggleDark: () => void;
  onToast: (msg: string) => void;
}

export function SettingsView({
  uid,
  profile,
  darkMode,
  onToggleDark,
  onToast,
}: SettingsViewProps) {
  const [businessName, setBusinessName] = useState(profile.businessName);
  const [tagline, setTagline] = useState(profile.tagline || 'Coal Trading & Depot Accounting');
  const [proprietorName, setProprietorName] = useState(profile.proprietorName || '');
  const [phone, setPhone] = useState(profile.phone || '');
  const [address, setAddress] = useState(profile.address || '');
  const [gstin, setGstin] = useState(profile.gstin || '');
  const [upiId, setUpiId] = useState(profile.upiId || '');
  const [defaultGstRate, setDefaultGstRate] = useState(String(profile.defaultGstRate ?? 5));
  const [defaultTcsRate, setDefaultTcsRate] = useState(String(profile.defaultTcsRate ?? 1));
  const [saving, setSaving] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);
  const [desktopVersion, setDesktopVersion] = useState<string | null>(null);
  const [updateStatus, setUpdateStatus] = useState<DesktopUpdaterStatus>({
    state: 'idle',
    message: '',
  });
  const isDesktop = typeof window !== 'undefined' && Boolean(window.desktopUpdater?.isDesktop);

  useEffect(() => {
    const api = window.desktopUpdater;
    if (!api?.isDesktop) return;
    api.getVersion().then(setDesktopVersion).catch(() => {});
    return api.onStatus((status) => {
      setUpdateStatus(status);
    });
  }, []);

  const handleCheckUpdate = async () => {
    const api = window.desktopUpdater;
    if (!api) return;
    setUpdateStatus({ state: 'checking', message: 'Checking for updates...' });
    await api.checkForUpdates();
  };

  const handleCopyLink = async () => {
    try {
      await navigator.clipboard.writeText(window.location.origin);
      setCopiedLink(true);
      onToast('App link copied');
      window.setTimeout(() => setCopiedLink(false), 2000);
    } catch {
      onToast('Copy failed — share URL from browser bar');
    }
  };

  useEffect(() => {
    setBusinessName(profile.businessName);
    setTagline(profile.tagline || 'Coal Trading & Depot Accounting');
    setProprietorName(profile.proprietorName || '');
    setPhone(profile.phone || '');
    setAddress(profile.address || '');
    setGstin(profile.gstin || '');
    setUpiId(profile.upiId || '');
    setDefaultGstRate(String(profile.defaultGstRate ?? 5));
    setDefaultTcsRate(String(profile.defaultTcsRate ?? 1));
  }, [profile]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await saveBusinessProfile(uid, {
        businessName,
        tagline,
        proprietorName,
        phone,
        address,
        gstin,
        upiId,
        defaultGstRate: Number(defaultGstRate) || 0,
        defaultTcsRate: Number(defaultTcsRate) || 0,
      });
      onToast('Settings saved');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="max-w-2xl space-y-5">
      <form
        onSubmit={handleSave}
        className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 space-y-4"
      >
        <div>
          <h1 className="font-display text-lg font-bold">Business & Tax Settings</h1>
          <p className="text-xs text-slate-500 mt-0.5">
            Shown on dashboard header, CSV/PDF reports, and Invoice-Name Hisaab exports. All records save directly on this device.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-medium mb-1">Business Name *</label>
            <input
              type="text"
              required
              maxLength={120}
              value={businessName}
              onChange={(e) => setBusinessName(e.target.value)}
              className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
            />
          </div>
          <div>
            <label className="block text-xs font-medium mb-1">Subtitle / Business Type</label>
            <input
              type="text"
              maxLength={160}
              value={tagline}
              onChange={(e) => setTagline(e.target.value)}
              className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-medium mb-1">Proprietor Name</label>
            <input
              type="text"
              maxLength={100}
              value={proprietorName}
              onChange={(e) => setProprietorName(e.target.value)}
              className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
            />
          </div>
          <div>
            <label className="block text-xs font-medium mb-1">Phone</label>
            <input
              type="tel"
              maxLength={24}
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              className="w-full px-3 py-2 text-sm font-mono rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
            />
          </div>
        </div>

        <div>
          <label className="block text-xs font-medium mb-1">Depot / Office Address</label>
          <textarea
            rows={2}
            maxLength={300}
            value={address}
            onChange={(e) => setAddress(e.target.value)}
            className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-medium mb-1">GSTIN</label>
            <input
              type="text"
              maxLength={24}
              value={gstin}
              onChange={(e) => setGstin(e.target.value.toUpperCase())}
              className="w-full px-3 py-2 text-sm font-mono uppercase rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
            />
          </div>
          <div>
            <label className="block text-xs font-medium mb-1">UPI ID</label>
            <input
              type="text"
              maxLength={100}
              value={upiId}
              onChange={(e) => setUpiId(e.target.value)}
              className="w-full px-3 py-2 text-sm font-mono rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
            />
          </div>
        </div>

        <div className="grid grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-medium mb-1">Default GST %</label>
            <input
              type="number"
              step="0.01"
              min="0"
              max="100"
              value={defaultGstRate}
              onChange={(e) => setDefaultGstRate(e.target.value)}
              className="w-full px-3 py-2 text-sm font-mono tabular-nums rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
            />
          </div>
          <div>
            <label className="block text-xs font-medium mb-1">Default TCS %</label>
            <input
              type="number"
              step="0.01"
              min="0"
              max="50"
              value={defaultTcsRate}
              onChange={(e) => setDefaultTcsRate(e.target.value)}
              className="w-full px-3 py-2 text-sm font-mono tabular-nums rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
            />
          </div>
        </div>

        <div className="flex items-center justify-between pt-3 border-t border-slate-200 dark:border-slate-800">
          <button
            type="button"
            onClick={onToggleDark}
            className="px-3.5 py-2 text-xs font-medium rounded-lg border border-slate-300 dark:border-slate-700 cursor-pointer"
          >
            Theme: {darkMode ? 'Dark' : 'Light'}
          </button>
          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center gap-1.5 px-5 py-2 text-sm font-medium rounded-lg bg-emerald-700 text-white hover:bg-emerald-800 cursor-pointer"
          >
            <Save className="w-4 h-4" />
            {saving ? 'Saving...' : 'Save Settings'}
          </button>
        </div>
      </form>

      {isDesktop && (
        <div className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div className="min-w-0">
            <h2 className="font-display text-base font-bold">
              Windows App Update {desktopVersion ? `(v${desktopVersion})` : ''}
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              {updateStatus.message || 'Naye features apne-aap GitHub Releases se update honge — data safe rahega.'}
            </p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            {updateStatus.state === 'ready' ? (
              <button
                type="button"
                onClick={() => window.desktopUpdater?.installUpdate()}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs sm:text-sm font-medium rounded-lg bg-emerald-700 text-white hover:bg-emerald-800 cursor-pointer whitespace-nowrap"
              >
                <RefreshCw className="w-4 h-4" />
                Restart & Update
              </button>
            ) : (
              <button
                type="button"
                disabled={updateStatus.state === 'checking' || updateStatus.state === 'downloading'}
                onClick={handleCheckUpdate}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs sm:text-sm font-medium rounded-lg bg-emerald-700 text-white hover:bg-emerald-800 disabled:opacity-60 cursor-pointer whitespace-nowrap"
              >
                <RefreshCw className={`w-4 h-4 ${updateStatus.state === 'checking' || updateStatus.state === 'downloading' ? 'animate-spin' : ''}`} />
                {updateStatus.state === 'checking'
                  ? 'Checking...'
                  : updateStatus.state === 'downloading'
                  ? `Downloading${updateStatus.percent ? ` ${updateStatus.percent}%` : '...'}`
                  : 'Check for Update'}
              </button>
            )}
          </div>
        </div>
      )}

      <div className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div className="min-w-0">
          <h2 className="font-display text-base font-bold">Install App (Windows PC / Phone)</h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Windows Desktop / Start Menu ya phone home screen par standalone app icon banayein — offline bhi chalta hai.
          </p>
        </div>
        <div className="flex items-center gap-2 shrink-0 flex-wrap">
          <button
            type="button"
            onClick={handleCopyLink}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs sm:text-sm font-medium rounded-lg border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer whitespace-nowrap"
          >
            {copiedLink ? <Check className="w-4 h-4 text-emerald-600" /> : <Copy className="w-4 h-4" />}
            {copiedLink ? 'Copied' : 'Copy Link'}
          </button>
          <PWAInstallButton variant="card" />
        </div>
      </div>
    </div>
  );
}
