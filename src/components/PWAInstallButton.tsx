import React, { useState } from 'react';
import { usePWAInstall } from '../hooks/usePWAInstall';
import { Download, Smartphone, X } from 'lucide-react';

export const PWAInstallButton: React.FC = () => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  if (isInstalled) {
    return null;
  }

  if (isInstallable) {
    return (
      <button
        onClick={install}
        className="flex items-center gap-2 rounded-lg bg-gradient-to-r from-[#D4AF37] to-[#AA7C11] px-3.5 py-1.5 text-xs font-semibold text-black shadow-md hover:brightness-110 transition cursor-pointer"
        title="Install BOUTIQUE RSP application on this device"
      >
        <Download className="w-3.5 h-3.5" />
        <span>Install App</span>
      </button>
    );
  }

  if (isIOS) {
    return (
      <>
        <button
          onClick={() => setShowIOSGuide(true)}
          className="flex items-center gap-1.5 rounded-lg border border-[#D4AF37]/40 bg-[#171717] px-3 py-1 text-xs font-medium text-[#F1D78A] hover:bg-[#252525] transition cursor-pointer"
        >
          <Smartphone className="w-3.5 h-3.5 text-[#D4AF37]" />
          <span>Install iOS</span>
        </button>

        {showIOSGuide && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-4">
            <div className="w-full max-w-sm rounded-xl border border-[#D4AF37]/30 bg-[#171717] p-5 shadow-2xl text-white">
              <div className="flex items-center justify-between pb-3 border-b border-zinc-800">
                <h3 className="text-sm font-bold text-[#F1D78A] font-cinzel">Install on iPhone / iPad</h3>
                <button
                  onClick={() => setShowIOSGuide(false)}
                  className="p-1 rounded-md text-zinc-400 hover:text-white"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <div className="mt-3 text-xs text-zinc-300 space-y-2">
                <p>1. Tap the <strong className="text-amber-300">Share</strong> button in Safari's bottom bar.</p>
                <p>2. Scroll down and choose <strong className="text-amber-300">Add to Home Screen</strong>.</p>
                <p>3. Enjoy fast offline access and fullscreen boutique management!</p>
              </div>
              <button
                onClick={() => setShowIOSGuide(false)}
                className="mt-4 w-full rounded-lg bg-gradient-to-r from-[#D4AF37] to-[#AA7C11] py-2 text-xs font-semibold text-black hover:brightness-110 transition cursor-pointer"
              >
                Got It
              </button>
            </div>
          </div>
        )}
      </>
    );
  }

  return null;
};
