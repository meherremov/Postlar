import React, {useState} from 'react';
import {Check, Copy, Download, ExternalLink, Share, Smartphone, X} from 'lucide-react';
import {usePWAInstall} from '../hooks/usePWAInstall';

export const PWAInstallButton: React.FC = () => {
  const {canInstall, isInstalled, isIOS, promptInstall} = usePWAInstall();
  const [showGuide, setShowGuide] = useState(false);
  const [copiedUrl, setCopiedUrl] = useState(false);

  if (isInstalled) {
    return null;
  }

  const isInIframe =
    typeof window !== 'undefined' && window.self !== window.top;

  const handleClick = async () => {
    if (canInstall) {
      const accepted = await promptInstall();
      if (!accepted) {
        setShowGuide(true);
      }
      return;
    }
    setShowGuide(true);
  };

  const handleCopyLink = async () => {
    try {
      await navigator.clipboard.writeText(window.location.href);
      setCopiedUrl(true);
      window.setTimeout(() => setCopiedUrl(false), 1800);
    } catch {
      // Ignore clipboard error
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

      {showGuide && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-[1px] flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="pwa-install-title"
          onClick={() => setShowGuide(false)}
        >
          <div
            className="bg-white border border-slate-200 rounded-xl shadow-xl max-w-md w-full p-5 space-y-4 text-slate-900"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-2">
                <Smartphone className="w-4 h-4 text-teal-700 shrink-0" />
                <h3
                  id="pwa-install-title"
                  className="font-display text-base font-bold text-slate-900"
                >
                  Tətbiqi cihaza quraşdır
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setShowGuide(false)}
                aria-label="Bağla"
                className="p-1 text-slate-400 hover:text-slate-700 rounded-lg cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {isInIframe ? (
              <div className="space-y-3 text-xs text-slate-700 leading-relaxed">
                <p>
                  Tətbiq hazırda daxili önizləmə çərçivəsində (iframe) açıldığı
                  üçün brauzer birbaşa quraşdırma pəncərəsini məhdudlaşdırır.
                </p>
                <p>
                  Quraşdırmaq üçün tətbiqi ayrıca brauzer vərəqində açın və
                  sonra menyudan <strong>“Tətbiqi quraşdır”</strong> və ya{' '}
                  <strong>“Ana ekrana əlavə et”</strong> seçin:
                </p>
                <div className="flex flex-wrap items-center gap-2 pt-1">
                  <a
                    href={window.location.href}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-teal-700 hover:bg-teal-800 rounded-lg transition-colors"
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                    <span>Yeni vərəqdə aç</span>
                  </a>
                  <button
                    type="button"
                    onClick={() => void handleCopyLink()}
                    className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors cursor-pointer"
                  >
                    {copiedUrl ? (
                      <>
                        <Check className="w-3.5 h-3.5 text-emerald-700" />
                        <span>Link kopyalandı</span>
                      </>
                    ) : (
                      <>
                        <Copy className="w-3.5 h-3.5" />
                        <span>Linki kopyala</span>
                      </>
                    )}
                  </button>
                </div>
              </div>
            ) : isIOS ? (
              <div className="space-y-3">
                <p className="text-xs text-slate-600 leading-relaxed">
                  İnternetsiz rejimdə birbaşa istifadə etmək üçün Safari
                  brauzerində bu tətbiqi cihazınızın ana ekranına əlavə edin:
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
              </div>
            ) : (
              <div className="space-y-3">
                <p className="text-xs text-slate-600 leading-relaxed">
                  Tətbiqi telefon və ya kompüterə quraşdıraraq internetsiz
                  rejimdə birbaşa açmaq üçün:
                </p>
                <ol className="text-xs text-slate-700 space-y-2.5 bg-slate-50 border border-slate-200 rounded-lg p-3.5">
                  <li className="flex items-start gap-2">
                    <span className="font-mono font-bold text-teal-700">1.</span>
                    <span>
                      Brauzerin sağ yuxarı menyusunu (<strong>⋮</strong>) və ya
                      ünvan sətrindəki quraşdırma ikonasını açın
                    </span>
                  </li>
                  <li className="flex items-start gap-2">
                    <span className="font-mono font-bold text-teal-700">2.</span>
                    <span>
                      <strong>“Tətbiqi quraşdır”</strong> (Install app) və ya{' '}
                      <strong>“Ana ekrana əlavə et”</strong> seçiminə toxunun
                    </span>
                  </li>
                </ol>
              </div>
            )}

            <button
              type="button"
              onClick={() => setShowGuide(false)}
              className="w-full py-2 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 rounded-lg transition-colors cursor-pointer"
            >
              Bağla
            </button>
          </div>
        </div>
      )}
    </>
  );
};
