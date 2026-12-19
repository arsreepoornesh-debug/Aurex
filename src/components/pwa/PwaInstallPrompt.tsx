'use client';

import React, { useEffect, useState } from 'react';
import { Download, Monitor, Laptop, CheckCircle2, X, Apple, Share, Globe } from 'lucide-react';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
}

export function PwaInstallPrompt() {
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [isStandalone, setIsStandalone] = useState(false);
  const [showModal, setShowModal] = useState(false);
  const [isMac, setIsMac] = useState(false);
  const [isSafari, setIsSafari] = useState(false);

  useEffect(() => {
    const checkStandalone = () => {
      const isStandaloneMode =
        window.matchMedia('(display-mode: standalone)').matches ||
        (window.navigator as unknown as { standalone?: boolean }).standalone === true ||
        document.referrer.includes('android-app://');
      setIsStandalone(Boolean(isStandaloneMode));
    };

    checkStandalone();

    if (typeof window !== 'undefined') {
      const ua = window.navigator.userAgent;
      const uaLower = ua.toLowerCase();
      const platform =
        (window.navigator as unknown as { userAgentData?: { platform?: string } }).userAgentData?.platform?.toLowerCase() ||
        window.navigator.platform.toLowerCase();
      const macDetected = platform.includes('mac') || uaLower.includes('macintosh') || uaLower.includes('mac os');
      const safariDetected = /safari/i.test(ua) && !/(chrome|chromium|crios|edg|opr|firefox)/i.test(ua);
      setIsMac(macDetected);
      setIsSafari(safariDetected);
    }

    const handleBeforeInstallPrompt = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e as BeforeInstallPromptEvent);
    };

    const handleAppInstalled = () => {
      setDeferredPrompt(null);
      setIsStandalone(true);
      setShowModal(false);
    };

    window.addEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
    window.addEventListener('appinstalled', handleAppInstalled);

    return () => {
      window.removeEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
      window.removeEventListener('appinstalled', handleAppInstalled);
    };
  }, []);

  const handleInstallClick = async () => {
    // macOS Safari never fires beforeinstallprompt; always show macOS Web App guide
    if (deferredPrompt && !(isMac && isSafari)) {
      try {
        await deferredPrompt.prompt();
        const choiceResult = await deferredPrompt.userChoice;
        if (choiceResult.outcome === 'accepted') {
          setDeferredPrompt(null);
          setShowModal(false);
        }
        return;
      } catch (err) {
        console.error('Error installing PWA:', err);
      }
    }
    setShowModal(true);
  };

  if (isStandalone) {
    return (
      <div
        className="hidden md:flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-emerald-500/10 border border-emerald-500/20 text-emerald-600 text-[11px] font-semibold"
        title="AUREX is running as an installed desktop app"
      >
        <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
        <span>Desktop App</span>
      </div>
    );
  }

  return (
    <>
      <button
        type="button"
        onClick={handleInstallClick}
        className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-emerald-400 hover:text-emerald-300 text-xs font-bold transition shadow-sm border border-emerald-500/30 group"
        title="Install AUREX Desktop App (macOS & Windows)"
      >
        <Download className="w-3.5 h-3.5 text-emerald-400 group-hover:translate-y-0.5 transition-transform" />
        <span className="hidden sm:inline">{isMac ? 'Install on Mac' : 'Install App'}</span>
      </button>

      {showModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/70 backdrop-blur-sm animate-in fade-in-50">
          <div className="bg-[#0B1120] border border-[#26354D] rounded-2xl p-6 max-w-lg w-full shadow-2xl relative text-white">
            <button
              onClick={() => setShowModal(false)}
              className="absolute top-4 right-4 text-slate-400 hover:text-white p-1 rounded-lg hover:bg-slate-800 transition"
            >
              <X className="w-5 h-5" />
            </button>

            <div className="flex items-center gap-3 mb-4">
              <div className="w-10 h-10 rounded-xl bg-black flex items-center justify-center shadow-lg border border-amber-500/30 overflow-hidden">
                <img src="/icon-192.png" alt="AUREX" className="w-full h-full object-contain" />
              </div>
              <div>
                <h3 className="text-base font-extrabold text-white">Install AUREX Desktop App</h3>
                <p className="text-xs text-slate-400">Run natively on macOS and Windows without browser tabs</p>
              </div>
            </div>

            {deferredPrompt && (
              <div className="mb-4 p-3.5 rounded-xl bg-emerald-950/40 border border-emerald-500/40 flex items-center justify-between gap-2">
                <div>
                  <div className="text-xs font-bold text-emerald-300">1-Click Install Ready</div>
                  <div className="text-[11px] text-slate-300">Add AUREX directly to your Dock / Desktop</div>
                </div>
                <button
                  type="button"
                  onClick={handleInstallClick}
                  className="px-3.5 py-1.5 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-bold transition shadow shrink-0"
                >
                  Install Now
                </button>
              </div>
            )}

            <div className="space-y-3 text-xs text-slate-300">
              {/* macOS Instructions */}
              <div className={`p-3.5 rounded-xl border ${isMac ? 'bg-slate-900 border-emerald-500/50' : 'bg-slate-900/60 border-slate-800'}`}>
                <div className="flex items-center gap-2 font-bold text-white mb-2">
                  <Apple className="w-4 h-4 text-emerald-400" />
                  <span>On Mac (macOS Sonoma / Sequoia):</span>
                  {isMac && (
                    <span className="text-[10px] px-1.5 py-0.5 rounded bg-emerald-500/20 text-emerald-400 font-semibold">
                      Detected
                    </span>
                  )}
                </div>
                <ul className="space-y-2 text-[11px] text-slate-300 pl-4 list-disc">
                  <li>
                    <strong className="text-white">Safari (Recommended on Mac):</strong> Click{' '}
                    <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-slate-800 border border-slate-700 text-white font-mono">
                      File
                    </span>{' '}
                    in the top Mac menu bar →{' '}
                    <span className="px-1.5 py-0.5 rounded bg-slate-800 border border-slate-700 text-emerald-400 font-semibold">
                      Add to Dock…
                    </span>{' '}
                    (or click the{' '}
                    <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-slate-800 border border-slate-700 text-white">
                      <Share className="w-3 h-3" /> Share
                    </span>{' '}
                    button → <strong className="text-emerald-400">Add to Dock</strong>).
                  </li>
                  <li>
                    <strong className="text-white">Chrome / Edge / Arc on Mac:</strong> Click the{' '}
                    <span className="px-1.5 py-0.5 rounded bg-slate-800 border border-slate-700 text-emerald-400 font-semibold">
                      Install AUREX
                    </span>{' '}
                    icon in the right side of the address bar (or menu <code className="text-white">⋮ → Cast, save, and share → Install page as app</code>).
                  </li>
                  <li className="text-slate-400">
                    <span className="inline-flex items-center gap-1"><Globe className="w-3 h-3 text-amber-400" /> Note:</span>{' '}
                    On older macOS or local HTTP URLs, Safari&apos;s <strong className="text-white">File → Add to Dock</strong> works on macOS 14+; Chrome requires HTTPS or <code className="text-white">localhost</code>.
                  </li>
                </ul>
              </div>

              {/* Windows Instructions */}
              <div className={`p-3.5 rounded-xl border ${!isMac ? 'bg-slate-900 border-emerald-500/50' : 'bg-slate-900/60 border-slate-800'}`}>
                <div className="flex items-center gap-2 font-bold text-white mb-2">
                  <Monitor className="w-4 h-4 text-teal-400" />
                  <span>On Windows Desktop:</span>
                  {!isMac && (
                    <span className="text-[10px] px-1.5 py-0.5 rounded bg-teal-500/20 text-teal-400 font-semibold">
                      Detected
                    </span>
                  )}
                </div>
                <ul className="space-y-1.5 text-[11px] text-slate-300 pl-4 list-disc">
                  <li>
                    <strong className="text-white">Chrome or Edge:</strong> Click the{' '}
                    <strong className="text-emerald-400">Install icon</strong> in your address bar (or click &quot;Install Now&quot; above).
                  </li>
                  <li>
                    Launches AUREX in a standalone window from your Desktop and Start Menu.
                  </li>
                </ul>
              </div>
            </div>

            <div className="mt-5 pt-4 border-t border-slate-800 flex items-center justify-between text-[11px] text-slate-400">
              <span className="flex items-center gap-1.5">
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />
                macOS Dock &amp; Windows Shortcut Ready
              </span>
              <button
                type="button"
                onClick={() => setShowModal(false)}
                className="px-3 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-white font-medium transition"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
