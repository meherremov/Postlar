import React, {useState} from 'react';
import {ArrowRight, MapPin, Navigation, ShieldCheck, WifiOff} from 'lucide-react';
import {useOnlineStatus} from '../hooks/useOnlineStatus';
import {signInWithGoogle} from '../lib/firebase';
import {PWAInstallButton} from './PWAInstallButton';

export const AuthGate: React.FC = () => {
  const isOnline = useOnlineStatus();
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSignIn = async () => {
    if (!isOnline) {
      setError('İlk giriş üçün internet bağlantısı tələb olunur.');
      return;
    }
    setIsLoading(true);
    setError(null);
    try {
      await signInWithGoogle();
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : 'Giriş zamanı xəta baş verdi.';
      if (!msg.includes('popup-closed-by-user')) {
        setError('Google hesabı ilə daxil olmaq mümkün olmadı. Yenidən cəhd edin.');
      }
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col justify-between p-6 md:p-10">
      <div className="max-w-5xl w-full mx-auto flex items-center justify-between gap-4">
        <span className="font-display text-lg font-bold tracking-tight text-slate-900">
          Mühafizə Nəzarət
        </span>
        <PWAInstallButton />
      </div>

      <main className="max-w-5xl w-full mx-auto my-auto py-10 grid grid-cols-1 lg:grid-cols-12 gap-10 items-center">
        <div className="lg:col-span-7 space-y-6">
          <h1 className="font-display text-3xl sm:text-4xl font-bold tracking-tight text-slate-900 leading-tight [text-wrap:balance]">
            Mühafizə olunan obyektlər və ünvanları vahid xəritədə
          </h1>
          <p className="text-base text-slate-600 leading-relaxed max-w-xl">
            Ərazidəki yeni obyektləri xəritə və ya ünvan axtarışı ilə sistemə
            əlavə edin, mövcud obyektlərin dəqiq ünvanına anında baxın və
            lazım olan ünvana marşrut açın.
          </p>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-5 pt-2">
            <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-2">
              <MapPin className="w-5 h-5 text-teal-700" />
              <h2 className="text-sm font-semibold text-slate-900">
                Dəqiq ünvanlar
              </h2>
              <p className="text-xs text-slate-600 leading-relaxed">
                Obyektlərin tam küçə ünvanı, rayon və giriş qeydləri bir baxışda.
              </p>
            </div>
            <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-2">
              <ShieldCheck className="w-5 h-5 text-teal-700" />
              <h2 className="text-sm font-semibold text-slate-900">
                Offline dəstək
              </h2>
              <p className="text-xs text-slate-600 leading-relaxed">
                Bir dəfə daxil olduqdan sonra bütün obyektlər və qeydlər internetsiz işləyir.
              </p>
            </div>
            <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-2">
              <Navigation className="w-5 h-5 text-teal-700" />
              <h2 className="text-sm font-semibold text-slate-900">
                Sürətli marşrut
              </h2>
              <p className="text-xs text-slate-600 leading-relaxed">
                Ünvanı bir kliklə kopyalayın və ya xəritədə birbaşa yol təyin edin.
              </p>
            </div>
          </div>
        </div>

        <div className="lg:col-span-5">
          <div className="bg-white border border-slate-200 rounded-xl p-6 sm:p-8 shadow-sm space-y-5">
            <div className="space-y-2">
              <h2 className="font-display text-xl font-semibold text-slate-900">
                Sistemə daxil olun
              </h2>
              <p className="text-sm text-slate-600 leading-relaxed">
                Obyekt siyahınız və ünvan məlumatlarınız hesabınıza bağlı
                şəkildə təhlükəsiz saxlanılır.
              </p>
            </div>

            {!isOnline && (
              <div
                role="status"
                className="flex items-start gap-2.5 text-xs text-amber-900 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2.5"
              >
                <WifiOff className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
                <span>
                  Hazırda internet bağlantısı yoxdur. İlk giriş üçün internetə
                  qoşulun — sonra tətbiq offline işləyəcək.
                </span>
              </div>
            )}

            {error && (
              <div
                role="alert"
                className="text-xs text-red-700 bg-red-50 border border-red-200 rounded-lg px-3 py-2.5"
              >
                {error}
              </div>
            )}

            <button
              type="button"
              onClick={handleSignIn}
              disabled={isLoading || !isOnline}
              className="w-full inline-flex items-center justify-center gap-2.5 px-4 py-3 text-sm font-semibold text-white bg-teal-700 rounded-lg hover:bg-teal-800 disabled:opacity-60 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-600 focus-visible:ring-offset-2"
            >
              <span>{isLoading ? 'Daxil olunur...' : 'Google ilə daxil ol'}</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      </main>

      <footer className="max-w-5xl w-full mx-auto text-xs text-slate-500">
        Mühafizə Nəzarət — Operativ obyekt və ünvan idarəetməsi
      </footer>
    </div>
  );
};
