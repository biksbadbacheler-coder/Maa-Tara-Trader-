import { useState } from 'react';
import { Download, Share, Smartphone } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';
import { Modal } from './Modal';

interface PWAInstallButtonProps {
  variant?: 'header' | 'sidebar' | 'card';
}

export function PWAInstallButton({ variant = 'header' }: PWAInstallButtonProps) {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  if (isInstalled) {
    return null;
  }

  const handleClick = () => {
    if (isInstallable) {
      void install();
    } else {
      setShowIOSGuide(true);
    }
  };

  const modal = (
    <Modal
      open={showIOSGuide}
      onClose={() => setShowIOSGuide(false)}
      title={isIOS ? 'iPhone / iPad par Install karein' : 'Windows PC / Phone par Install karein'}
      subtitle="MAA TARA TRADER"
      maxWidth="max-w-sm"
    >
      {isIOS ? (
        <ol className="space-y-3 text-sm text-slate-700 dark:text-slate-300">
          <li className="flex items-start gap-2.5">
            <span className="w-5 h-5 rounded-full bg-emerald-100 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-400 text-xs font-bold flex items-center justify-center shrink-0 mt-0.5">
              1
            </span>
            <span>
              Safari ke bottom bar me <strong className="inline-flex items-center gap-1"><Share className="w-3.5 h-3.5" /> Share</strong> button tap karein.
            </span>
          </li>
          <li className="flex items-start gap-2.5">
            <span className="w-5 h-5 rounded-full bg-emerald-100 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-400 text-xs font-bold flex items-center justify-center shrink-0 mt-0.5">
              2
            </span>
            <span>
              Neeche scroll karke <strong>Add to Home Screen</strong> select karein.
            </span>
          </li>
          <li className="flex items-start gap-2.5">
            <span className="w-5 h-5 rounded-full bg-emerald-100 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-400 text-xs font-bold flex items-center justify-center shrink-0 mt-0.5">
              3
            </span>
            <span>
              Top-right <strong>Add</strong> tap karte hi app home screen par aa jayegi.
            </span>
          </li>
        </ol>
      ) : (
        <div className="space-y-4 text-sm text-slate-700 dark:text-slate-300">
          <div className="space-y-2">
            <div className="text-xs font-semibold uppercase tracking-wide text-emerald-700 dark:text-emerald-400">
              Windows PC (Edge / Chrome)
            </div>
            <ol className="space-y-2">
              <li className="flex items-start gap-2.5">
                <span className="w-5 h-5 rounded-full bg-emerald-100 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-400 text-xs font-bold flex items-center justify-center shrink-0 mt-0.5">
                  1
                </span>
                <span>
                  Published link ko <strong>Microsoft Edge</strong> ya <strong>Chrome</strong> me kholein.
                </span>
              </li>
              <li className="flex items-start gap-2.5">
                <span className="w-5 h-5 rounded-full bg-emerald-100 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-400 text-xs font-bold flex items-center justify-center shrink-0 mt-0.5">
                  2
                </span>
                <span>
                  Address bar ke right side par <strong>Install</strong> icon par click karein (ya Edge menu <strong>⋯ → Apps → Install this site as an app</strong>).
                </span>
              </li>
              <li className="flex items-start gap-2.5">
                <span className="w-5 h-5 rounded-full bg-emerald-100 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-400 text-xs font-bold flex items-center justify-center shrink-0 mt-0.5">
                  3
                </span>
                <span>
                  Desktop / Start Menu shortcut aur alag Windows app window turant ban jayegi.
                </span>
              </li>
            </ol>
          </div>
          <div className="pt-3 border-t border-slate-200 dark:border-slate-800 space-y-1.5">
            <div className="text-xs font-semibold uppercase tracking-wide text-slate-500">
              Android Phone (Chrome)
            </div>
            <p className="text-xs text-slate-600 dark:text-slate-400">
              Published link Chrome me kholkar menu (<strong>⋮</strong>) → <strong>Install app</strong> ya <strong>Add to Home screen</strong> tap karein.
            </p>
          </div>
        </div>
      )}
      <button
        type="button"
        onClick={() => setShowIOSGuide(false)}
        className="mt-5 w-full rounded-lg bg-slate-100 dark:bg-slate-800 py-2 text-sm font-medium text-slate-800 dark:text-slate-200 hover:bg-slate-200 dark:hover:bg-slate-700 cursor-pointer"
      >
        Theek hai
      </button>
    </Modal>
  );

  // Header & sidebar only show when browser triggers beforeinstallprompt or on iOS
  if (variant !== 'card' && !isInstallable && !isIOS) {
    return null;
  }

  if (variant === 'card') {
    return (
      <>
        <button
          type="button"
          onClick={handleClick}
          className="inline-flex items-center gap-2 px-4 py-2 text-xs sm:text-sm font-medium rounded-lg bg-emerald-700 text-white hover:bg-emerald-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          {isInstallable ? <Download className="w-4 h-4" /> : <Smartphone className="w-4 h-4" />}
          {isInstallable ? 'Install App' : isIOS ? 'Install on iOS' : 'How to Install'}
        </button>
        {modal}
      </>
    );
  }

  if (variant === 'sidebar') {
    return (
      <>
        <button
          type="button"
          onClick={handleClick}
          className="w-full flex items-center justify-between px-3 py-2 text-xs font-medium rounded-lg bg-emerald-50 text-emerald-800 border border-emerald-200 hover:bg-emerald-100 dark:bg-emerald-950/60 dark:text-emerald-300 dark:border-emerald-900 dark:hover:bg-emerald-950 cursor-pointer"
        >
          <span>{isIOS ? 'Install on iOS' : 'Install App'}</span>
          <Download className="w-3.5 h-3.5" />
        </button>
        {modal}
      </>
    );
  }

  return (
    <>
      <button
        type="button"
        onClick={handleClick}
        className="inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
      >
        <Download className="w-3.5 h-3.5" />
        <span className="hidden sm:inline">{isIOS ? 'Install on iOS' : 'Install App'}</span>
        <span className="sm:hidden">Install</span>
      </button>
      {modal}
    </>
  );
}
