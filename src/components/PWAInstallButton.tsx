import React, {useState} from 'react';
import {Download, Share, X} from 'lucide-react';
import {usePWAInstall} from '../hooks/usePWAInstall';

export const PWAInstallButton: React.FC = () => {
  const {canInstall, isInstalled, isIOS, promptInstall} = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  if (isInstalled || (!canInstall && !isIOS)) {
    return null;
  }

  const handleClick = async () => {
    if (canInstall) {
      await promptInstall();
    } else if (isIOS) {
      setShowIOSGuide(true);
    }
  };

  return (
    <>
      <button
        type="button"
        onClick={() => void handleClick()}
        title="Tətbiqi cihaza quraşdır (Offline istifadə üçün)"
        className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-slate-100 bg-slate-800 border border-slate-700 rounded-lg hover:bg-slate-700 transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-400"
      >
        <Download className="w-3.5 h-3.5 text-teal-400 shrink-0" />
        <span className="hidden md:inline">Tətbiqi quraşdır</span>
        <span className="md:hidden">Quraşdır</span>
      </button>

      {showIOSGuide && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-[1px] flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="ios-pwa-title"
          onClick={() => setShowIOSGuide(false)}
        >
          <div
            className="bg-white border border-slate-200 rounded-xl shadow-xl max-w-sm w-full p-5 space-y-4 text-slate-900"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3">
              <h3
                id="ios-pwa-title"
                className="font-display text-base font-bold text-slate-900"
              >
                Ana ekrana əlavə et
              </h3>
              <button
                type="button"
                onClick={() => setShowIOSGuide(false)}
                aria-label="Bağla"
                className="p-1 text-slate-400 hover:text-slate-700 rounded-lg cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="text-xs text-slate-600 leading-relaxed">
              İnternetsiz rejimdə birbaşa istifadə etmək üçün Safari brauzerində
              bu tətbiqi cihazınızın ana ekranına əlavə edin:
            </p>
            <ol className="text-xs text-slate-700 space-y-2.5 bg-slate-50 border border-slate-200 rounded-lg p-3.5">
              <li className="flex items-center gap-2">
                <span className="font-mono font-bold text-teal-700">1.</span>
                <span>
                  Aşağıdakı{' '}
                  <Share className="w-3.5 h-3.5 inline text-teal-700 mx-0.5" />{' '}
                  <strong>Paylaş (Share)</strong> düyməsinə toxunun
                </span>
              </li>
              <li className="flex items-center gap-2">
                <span className="font-mono font-bold text-teal-700">2.</span>
                <span>
                  <strong>Ana ekrana əlavə et (Add to Home Screen)</strong>{' '}
                  seçimini edin
                </span>
              </li>
              <li className="flex items-center gap-2">
                <span className="font-mono font-bold text-teal-700">3.</span>
                <span>
                  Sağ yuxarıda <strong>Əlavə et</strong> düyməsini sıxın
                </span>
              </li>
            </ol>
            <button
              type="button"
              onClick={() => setShowIOSGuide(false)}
              className="w-full py-2 text-xs font-semibold text-white bg-teal-700 hover:bg-teal-800 rounded-lg transition-colors cursor-pointer"
            >
              Başa düşdüm
            </button>
          </div>
        </div>
      )}
    </>
  );
};
