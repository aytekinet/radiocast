import React from 'react';
import { createPortal } from 'react-dom';
import { Share, SquarePlus, X, Smartphone, Check, ArrowDown } from 'lucide-react';

interface IOSInstallGuideModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const IOSInstallGuideModal: React.FC<IOSInstallGuideModalProps> = ({ isOpen, onClose }) => {
  if (!isOpen) return null;

  return createPortal(
    <div
      className="fixed inset-0 z-[10000] flex items-center justify-center p-4 bg-black/80 backdrop-blur-md animate-fadeIn"
      onClick={onClose}
    >
      <div
        className="relative w-full max-w-md bg-white dark:bg-[#18181B] rounded-2xl border border-zinc-200 dark:border-zinc-800 p-6 shadow-2xl space-y-6 text-zinc-900 dark:text-zinc-100 overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-start justify-between">
          <div className="flex items-center gap-3.5">
            <div className="p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/25 text-emerald-600 dark:text-emerald-400 shrink-0">
              <Smartphone className="w-6 h-6" strokeWidth={1.5} />
            </div>
            <div>
              <h3 className="text-base font-bold text-zinc-900 dark:text-zinc-100">
                iPhone Uygulama Yükleme
              </h3>
              <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
                RadioCast'i iPhone ana ekranınıza ekleyin
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-2 rounded-xl bg-zinc-100 dark:bg-[#222226] text-zinc-400 hover:text-zinc-700 dark:hover:text-white transition-colors cursor-pointer"
            title="Kapat"
          >
            <X className="w-5 h-5" strokeWidth={1.5} />
          </button>
        </div>

        {/* Informative alert box */}
        <div className="p-4 rounded-xl bg-emerald-500/10 border border-emerald-500/25 text-xs text-emerald-700 dark:text-emerald-300 space-y-1">
          <p className="font-semibold">Apple iOS (Safari) Güvenlik Gereksinimi:</p>
          <p className="leading-relaxed opacity-90">
            iPhone cihazlarda uygulamalar doğrudan yükleme butonu yerine Safari'nin <b>"Ana Ekrana Ekle"</b> özelliği ile kurulur.
          </p>
        </div>

        {/* Steps */}
        <div className="space-y-3 pt-1">
          {/* Step 1 */}
          <div className="flex items-start gap-3.5 p-3.5 rounded-xl bg-zinc-50 dark:bg-[#121215] border border-zinc-200 dark:border-zinc-800">
            <div className="w-7 h-7 rounded-full bg-emerald-500 text-zinc-950 font-bold text-xs flex items-center justify-center shrink-0 mt-0.5 font-mono">
              1
            </div>
            <div className="space-y-1 text-xs">
              <p className="font-semibold text-zinc-900 dark:text-zinc-100 flex items-center gap-1.5 flex-wrap">
                Safari alt/üst çubuğundaki <Share className="w-4 h-4 text-emerald-500 shrink-0 inline" strokeWidth={1.5} /> <b>Paylaş</b> butonuna dokunun.
              </p>
              <p className="text-zinc-500 dark:text-zinc-400 text-[11px]">
                Ekranın en altındaki kare ve yukarı ok simgesine basın.
              </p>
            </div>
          </div>

          {/* Step 2 */}
          <div className="flex items-start gap-3.5 p-3.5 rounded-xl bg-zinc-50 dark:bg-[#121215] border border-zinc-200 dark:border-zinc-800">
            <div className="w-7 h-7 rounded-full bg-emerald-500 text-zinc-950 font-bold text-xs flex items-center justify-center shrink-0 mt-0.5 font-mono">
              2
            </div>
            <div className="space-y-1 text-xs">
              <p className="font-semibold text-zinc-900 dark:text-zinc-100 flex items-center gap-1.5 flex-wrap">
                Menüyü kaydırıp <SquarePlus className="w-4 h-4 text-emerald-500 shrink-0 inline" strokeWidth={1.5} /> <b>"Ana Ekrana Ekle"</b> seçeneğine basın.
              </p>
              <p className="text-zinc-500 dark:text-zinc-400 text-[11px]">
                Açılan menüdeki artı kare simgesine tıklayın.
              </p>
            </div>
          </div>

          {/* Step 3 */}
          <div className="flex items-start gap-3.5 p-3.5 rounded-xl bg-zinc-50 dark:bg-[#121215] border border-zinc-200 dark:border-zinc-800">
            <div className="w-7 h-7 rounded-full bg-emerald-500 text-zinc-950 font-bold text-xs flex items-center justify-center shrink-0 mt-0.5 font-mono">
              3
            </div>
            <div className="space-y-1 text-xs">
              <p className="font-semibold text-zinc-900 dark:text-zinc-100 flex items-center gap-1.5 flex-wrap">
                Sağ üstteki <Check className="w-4 h-4 text-emerald-500 shrink-0 inline" strokeWidth={1.5} /> <b>"Ekle"</b> butonuna dokunun.
              </p>
              <p className="text-zinc-500 dark:text-zinc-400 text-[11px]">
                RadioCast logosu anında iPhone ana ekranınıza ikon olarak yerleşir!
              </p>
            </div>
          </div>
        </div>

        {/* Pointer hint */}
        <div className="flex items-center justify-center gap-2 text-center text-emerald-600 dark:text-emerald-400 font-semibold text-xs pt-1 animate-bounce">
          <ArrowDown className="w-4 h-4" strokeWidth={1.5} />
          <span>Paylaş butonu ekranınızın en alt ortasındadır</span>
          <ArrowDown className="w-4 h-4" strokeWidth={1.5} />
        </div>

        {/* Action button */}
        <button
          onClick={onClose}
          className="w-full py-3 rounded-xl bg-emerald-500 hover:bg-emerald-400 active:scale-[0.98] text-zinc-950 font-semibold text-xs transition-colors cursor-pointer"
        >
          Anladım, Kapat
        </button>
      </div>
    </div>,
    document.body
  );
};
