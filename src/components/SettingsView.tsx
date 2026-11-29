import React, { useRef, useState } from 'react';
import { 
  Settings, 
  Palette, 
  Moon, 
  Sun, 
  Wifi, 
  Trash2, 
  Linkedin,
  Github,
  ExternalLink,
  Download,
  Upload,
  Check,
  Smartphone,
  Share,
  SquarePlus,
  Headphones
} from 'lucide-react';
import { AppSettings } from '../types';
import { exportUserData, importUserData } from '../services/storage';

interface SettingsViewProps {
  settings: AppSettings;
  onUpdateSettings: (newSettings: Partial<AppSettings>) => void;
  onResetAllData: () => void;
  onNavigate?: (tab: string) => void;
  onOpenIOSGuide?: () => void;
  onInstallPWA?: () => void;
  isIOS?: boolean;
  isStandalone?: boolean;
  hasDeferredPrompt?: boolean;
}

export const SettingsView: React.FC<SettingsViewProps> = ({
  settings,
  onUpdateSettings,
  onResetAllData,
  onNavigate,
  onOpenIOSGuide,
  onInstallPWA,
  isIOS,
  isStandalone,
  hasDeferredPrompt
}) => {
  const [importStatus, setImportStatus] = useState<'idle' | 'success' | 'error'>('idle');
  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleExport = () => {
    const jsonStr = exportUserData();
    const blob = new Blob([jsonStr], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `RadioCast_Yedek_${new Date().toISOString().slice(0, 10)}.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const handleImportFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (event) => {
      const content = event.target?.result as string;
      const success = importUserData(content);
      if (success) {
        setImportStatus('success');
        setTimeout(() => {
          window.location.reload();
        }, 1200);
      } else {
        setImportStatus('error');
      }
    };
    reader.readAsText(file);
  };

  const handleResetWithConfirm = () => {
    const isConfirmed = window.confirm(
      "Tüm favoriler, çalma listeleri ve uygulama ayarlarınız sıfırlanacaktır. Bu işlemi onaylıyor musunuz?"
    );
    if (isConfirmed) {
      onResetAllData();
    }
  };


  return (
    <div className="space-y-8 max-w-3xl pb-12">
      {/* Header */}
      <div className="border-b border-zinc-200 dark:border-zinc-800 pb-5">
        <h1 className="text-xl font-bold text-zinc-900 dark:text-zinc-100 flex items-center gap-3 tracking-tight">
          <Settings className="w-5 h-5 text-emerald-600 dark:text-emerald-400" strokeWidth={1.5} />
          <span>Uygulama Ayarları</span>
        </h1>
        <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-1.5">
          Görünüm, ses akış kalitesi ve bağlantılar
        </p>
      </div>

      {/* Mobil Uygulama Kurulum Kartı */}
      <div className="bg-white dark:bg-[#18181B] p-6 rounded-2xl border border-zinc-200 dark:border-zinc-800 space-y-4 transition-colors">
        <div className="flex items-center gap-2.5 text-xs font-semibold text-emerald-600 dark:text-emerald-400 uppercase tracking-wider">
          <Smartphone className="w-4 h-4" strokeWidth={1.5} />
          <span>Mobil & Masaüstü Uygulama Kurulumu (PWA)</span>
        </div>
        <p className="text-zinc-600 dark:text-zinc-300 text-xs leading-relaxed">
          RadioCast'i cihazınıza yükleyerek internetiniz koptuğunda indirilen podcast'leri kesintisiz dinleyebilir ve uygulamayı doğrudan ana ekranınızdan başlatabilirsiniz.
        </p>

        {isStandalone ? (
          <div className="p-3.5 rounded-xl bg-emerald-500/10 border border-emerald-500/25 text-emerald-700 dark:text-emerald-400 text-xs font-semibold flex items-center gap-2.5">
            <Check className="w-4 h-4 shrink-0" strokeWidth={1.5} />
            <span>RadioCast uygulamanız ana ekranınıza başarıyla yüklenmiş durumda!</span>
          </div>
        ) : (
          <div className="flex flex-wrap items-center gap-3 pt-1">
            {hasDeferredPrompt && onInstallPWA && (
              <button
                onClick={onInstallPWA}
                className="px-4 py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-zinc-950 font-semibold text-xs flex items-center gap-2 transition-colors active:scale-95 cursor-pointer"
              >
                <Smartphone className="w-4 h-4" strokeWidth={1.5} />
                <span>Tek Tıkla Yükle (Android / Chrome)</span>
              </button>
            )}

            {onOpenIOSGuide && (
              <button
                onClick={onOpenIOSGuide}
                className="px-4 py-2.5 rounded-xl bg-zinc-900 dark:bg-[#222226] hover:bg-zinc-800 dark:hover:bg-[#27272A] border border-zinc-800 dark:border-zinc-700 text-white font-semibold text-xs flex items-center gap-2 transition-colors active:scale-95 cursor-pointer"
              >
                <Share className="w-4 h-4 text-emerald-400" strokeWidth={1.5} />
                <span>iPhone / iPad Yükleme Rehberi (Safari)</span>
              </button>
            )}
          </div>
        )}
      </div>

      {/* Yasal & Telif Hakları Politikaları */}
      <div className="bg-white dark:bg-[#18181B] p-6 rounded-2xl border border-zinc-200 dark:border-zinc-800 space-y-4 transition-colors">
        <div className="flex items-center gap-2.5 text-xs font-semibold text-zinc-800 dark:text-zinc-200 uppercase tracking-wider">
          <Settings className="w-4 h-4 text-emerald-600 dark:text-emerald-400" strokeWidth={1.5} />
          <span>Yasal Haklar & Politikalar</span>
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 text-xs">
          <button
            onClick={() => onNavigate?.('copyright')}
            className="p-3 rounded-xl bg-zinc-50 dark:bg-[#121215] border border-zinc-200 dark:border-zinc-800 text-zinc-800 dark:text-zinc-200 hover:border-emerald-500/50 hover:text-emerald-600 dark:hover:text-emerald-400 font-medium transition-colors text-left cursor-pointer"
          >
            Telif Hakkı Politikası
          </button>
          <button
            onClick={() => onNavigate?.('dmca')}
            className="p-3 rounded-xl bg-zinc-50 dark:bg-[#121215] border border-zinc-200 dark:border-zinc-800 text-zinc-800 dark:text-zinc-200 hover:border-emerald-500/50 hover:text-emerald-600 dark:hover:text-emerald-400 font-medium transition-colors text-left cursor-pointer"
          >
            DMCA Bildirimi
          </button>
          <button
            onClick={() => onNavigate?.('takedown')}
            className="p-3 rounded-xl bg-zinc-50 dark:bg-[#121215] border border-zinc-200 dark:border-zinc-800 hover:border-emerald-500/50 text-emerald-600 dark:text-emerald-400 font-semibold transition-colors text-left cursor-pointer"
          >
            İçerik Kaldırma Formu
          </button>
          <button
            onClick={() => onNavigate?.('privacy')}
            className="p-3 rounded-xl bg-zinc-50 dark:bg-[#121215] border border-zinc-200 dark:border-zinc-800 text-zinc-800 dark:text-zinc-200 hover:border-emerald-500/50 hover:text-emerald-600 dark:hover:text-emerald-400 font-medium transition-colors text-left cursor-pointer"
          >
            Gizlilik Politikası
          </button>
          <button
            onClick={() => onNavigate?.('terms')}
            className="p-3 rounded-xl bg-zinc-50 dark:bg-[#121215] border border-zinc-200 dark:border-zinc-800 text-zinc-800 dark:text-zinc-200 hover:border-emerald-500/50 hover:text-emerald-600 dark:hover:text-emerald-400 font-medium transition-colors text-left cursor-pointer"
          >
            Kullanım Şartları
          </button>
          <button
            onClick={() => onNavigate?.('content-policy')}
            className="p-3 rounded-xl bg-zinc-50 dark:bg-[#121215] border border-zinc-200 dark:border-zinc-800 text-zinc-800 dark:text-zinc-200 hover:border-emerald-500/50 hover:text-emerald-600 dark:hover:text-emerald-400 font-medium transition-colors text-left cursor-pointer"
          >
            İçerik Politikası
          </button>
        </div>
      </div>

      {/* Theme Palettes Section */}
      <div className="bg-white dark:bg-[#18181B] p-6 rounded-2xl border border-zinc-200 dark:border-zinc-800 space-y-5 transition-colors">
        <div className="flex items-center gap-2.5 text-xs font-semibold text-zinc-800 dark:text-zinc-200 uppercase tracking-wider">
          <Palette className="w-4 h-4 text-emerald-600 dark:text-emerald-400" strokeWidth={1.5} />
          <span>Tema & Yüzey Derinliği</span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
          {/* Pure Carbon */}
          <button
            onClick={() => onUpdateSettings({ themePalette: 'pure-carbon' })}
            className={`p-3.5 rounded-xl border text-left flex items-center justify-between transition-colors cursor-pointer ${
              settings.themePalette === 'pure-carbon'
                ? 'bg-emerald-500/10 border-emerald-500/60 text-emerald-600 dark:text-emerald-400 font-semibold'
                : 'bg-zinc-50 dark:bg-[#121215] border-zinc-200 dark:border-zinc-800 text-zinc-800 dark:text-zinc-200 hover:border-zinc-300 dark:hover:border-zinc-700'
            }`}
          >
            <div>
              <span className="font-semibold block">Saf Karbon</span>
              <span className="text-[11px] text-zinc-500 dark:text-zinc-400">Derin OLED #09090B zemin</span>
            </div>
            <div className="w-5 h-5 rounded-full bg-[#09090B] border border-zinc-700" />
          </button>

          {/* Neon Ocean -> Antrasit */}
          <button
            onClick={() => onUpdateSettings({ themePalette: 'neon-ocean' })}
            className={`p-3.5 rounded-xl border text-left flex items-center justify-between transition-colors cursor-pointer ${
              settings.themePalette === 'neon-ocean'
                ? 'bg-emerald-500/10 border-emerald-500/60 text-emerald-600 dark:text-emerald-400 font-semibold'
                : 'bg-zinc-50 dark:bg-[#121215] border-zinc-200 dark:border-zinc-800 text-zinc-800 dark:text-zinc-200 hover:border-zinc-300 dark:hover:border-zinc-700'
            }`}
          >
            <div>
              <span className="font-semibold block">Antrasit Stüdyo</span>
              <span className="text-[11px] text-zinc-500 dark:text-zinc-400">Mat #0E0E10 antrasit tonları</span>
            </div>
            <div className="w-5 h-5 rounded-full bg-[#0E0E10] border border-zinc-600" />
          </button>

          {/* Cyber Orchid -> Zümrüt & Grafit */}
          <button
            onClick={() => onUpdateSettings({ themePalette: 'cyber-orchid' })}
            className={`p-3.5 rounded-xl border text-left flex items-center justify-between transition-colors cursor-pointer ${
              settings.themePalette === 'cyber-orchid'
                ? 'bg-emerald-500/10 border-emerald-500/60 text-emerald-600 dark:text-emerald-400 font-semibold'
                : 'bg-zinc-50 dark:bg-[#121215] border-zinc-200 dark:border-zinc-800 text-zinc-800 dark:text-zinc-200 hover:border-zinc-300 dark:hover:border-zinc-700'
            }`}
          >
            <div>
              <span className="font-semibold block">Zümrüt Vurgu</span>
              <span className="text-[11px] text-zinc-500 dark:text-zinc-400">Doğal #10B981 zümrüt kontrastı</span>
            </div>
            <div className="w-5 h-5 rounded-full bg-emerald-500 border border-emerald-400" />
          </button>

          {/* Cosmic Slate -> Gece Karbonu */}
          <button
            onClick={() => onUpdateSettings({ themePalette: 'cosmic-slate' })}
            className={`p-3.5 rounded-xl border text-left flex items-center justify-between transition-colors cursor-pointer ${
              settings.themePalette === 'cosmic-slate'
                ? 'bg-emerald-500/10 border-emerald-500/60 text-emerald-600 dark:text-emerald-400 font-semibold'
                : 'bg-zinc-50 dark:bg-[#121215] border-zinc-200 dark:border-zinc-800 text-zinc-800 dark:text-zinc-200 hover:border-zinc-300 dark:hover:border-zinc-700'
            }`}
          >
            <div>
              <span className="font-semibold block">Gece Karbonu</span>
              <span className="text-[11px] text-zinc-500 dark:text-zinc-400">Yumuşak #18181B kart derinliği</span>
            </div>
            <div className="w-5 h-5 rounded-full bg-[#18181B] border border-emerald-500/60" />
          </button>
        </div>

        {/* Dark/Light Mode Switch */}
        <div className="pt-4 border-t border-zinc-200 dark:border-zinc-800 flex flex-wrap items-center justify-between gap-3 text-xs">
          <div>
            <span className="font-semibold text-zinc-900 dark:text-zinc-100 block">Karanlık / Aydınlık Mod</span>
            <span className="text-[11px] text-zinc-500 dark:text-zinc-400">Gündüz ve Gece görünümü arasında geçiş yapın</span>
          </div>
          <div className="flex items-center gap-1 bg-zinc-100 dark:bg-[#121215] p-1 rounded-xl border border-zinc-200 dark:border-zinc-800">
            <button
              onClick={() => onUpdateSettings({ themeMode: 'dark' })}
              className={`px-3.5 py-1.5 rounded-lg flex items-center gap-1.5 transition-colors active:scale-95 cursor-pointer ${
                settings.themeMode === 'dark'
                  ? 'bg-[#222226] text-emerald-400 font-semibold'
                  : 'text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-white'
              }`}
            >
              <Moon className="w-3.5 h-3.5" strokeWidth={1.5} />
              <span>Gece Modu</span>
            </button>
            <button
              onClick={() => onUpdateSettings({ themeMode: 'light' })}
              className={`px-3.5 py-1.5 rounded-lg flex items-center gap-1.5 transition-colors active:scale-95 cursor-pointer ${
                settings.themeMode === 'light'
                  ? 'bg-emerald-500 text-zinc-950 font-semibold'
                  : 'text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-white'
              }`}
            >
              <Sun className="w-3.5 h-3.5" strokeWidth={1.5} />
              <span>Gündüz Modu</span>
            </button>
          </div>
        </div>
      </div>

      {/* Network & Audio Quality Section */}
      <div className="bg-white dark:bg-[#18181B] p-6 rounded-2xl border border-zinc-200 dark:border-zinc-800 space-y-4 transition-colors">
        <div className="flex items-center gap-2.5 text-xs font-semibold text-zinc-800 dark:text-zinc-200 uppercase tracking-wider">
          <Wifi className="w-4 h-4 text-emerald-600 dark:text-emerald-400" strokeWidth={1.5} />
          <span>Ağ & Ses Akış Yönetimi</span>
        </div>

        <div className="flex items-center justify-between gap-4 text-xs">
          <div>
            <span className="font-semibold text-zinc-900 dark:text-zinc-100 block">Düşük Veri Modu (Low Data Mode)</span>
            <span className="text-[11px] text-zinc-500 dark:text-zinc-400 mt-0.5 block">
              Kotalı ve hücresel bağlantılarda varsayılan olarak daha düşük bitrate yayınlarını tercih eder
            </span>
          </div>

          <button
            onClick={() => onUpdateSettings({ lowDataMode: !settings.lowDataMode })}
            className={`w-12 h-6 rounded-full transition-colors relative p-0.5 shrink-0 cursor-pointer ${
              settings.lowDataMode ? 'bg-emerald-500' : 'bg-zinc-300 dark:bg-zinc-700'
            }`}
          >
            <div
              className={`w-5 h-5 rounded-full bg-white transition-transform ${
                settings.lowDataMode ? 'translate-x-6' : 'translate-x-0'
              }`}
            />
          </button>
        </div>
      </div>

      {/* Lock Screen & Background Media Controls Info */}
      <div className="bg-white dark:bg-[#18181B] p-6 rounded-2xl border border-zinc-200 dark:border-zinc-800 space-y-4 transition-colors">
        <div className="flex items-center gap-2.5 text-xs font-semibold text-zinc-800 dark:text-zinc-200 uppercase tracking-wider">
          <Headphones className="w-4 h-4 text-emerald-600 dark:text-emerald-400" strokeWidth={1.5} />
          <span>Kilit Ekranı & Arka Plan Medya Kontrolleri</span>
        </div>
        <p className="text-zinc-600 dark:text-zinc-400 text-xs leading-relaxed">
          RadioCast, modern <span className="font-semibold text-zinc-800 dark:text-zinc-200">Media Session API</span> standardını destekler. Ekranınız kapalıyken veya telefonunuz kilitliyken medya kontrollerini kullanabilirsiniz.
        </p>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1 text-xs">
          <div className="p-3.5 rounded-xl bg-zinc-50 dark:bg-[#121215] border border-zinc-200 dark:border-zinc-800 space-y-1.5">
            <span className="font-semibold text-zinc-900 dark:text-zinc-100 flex items-center gap-2">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-500"></span>
              Kilit Ekranı & Bildirim Paneli
            </span>
            <p className="text-[11px] text-zinc-500 dark:text-zinc-400 leading-relaxed">
              Android Bildirim Merkezi ve iOS Now Playing ekranından doğrudan Oynat / Duraklat ve komşu istasyonlara geçiş yapabilirsiniz.
            </p>
          </div>

          <div className="p-3.5 rounded-xl bg-zinc-50 dark:bg-[#121215] border border-zinc-200 dark:border-zinc-800 space-y-1.5">
            <span className="font-semibold text-zinc-900 dark:text-zinc-100 flex items-center gap-2">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-500"></span>
              Kulaklık & Bluetooth Tuşları
            </span>
            <p className="text-[11px] text-zinc-500 dark:text-zinc-400 leading-relaxed">
              Bluetooth kulaklık ve araç teybi tuşlarıyla tek basışta durdur/devam et, çift basışta sonraki yayına geç komutları çalışır.
            </p>
          </div>

          <div className="p-3.5 rounded-xl bg-zinc-50 dark:bg-[#121215] border border-zinc-200 dark:border-zinc-800 space-y-1.5">
            <span className="font-semibold text-zinc-900 dark:text-zinc-100 flex items-center gap-2">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-500"></span>
              Canlı Radyo & Podcast Ayrımı
            </span>
            <p className="text-[11px] text-zinc-500 dark:text-zinc-400 leading-relaxed">
              Canlı radyolarda sahte süre çubuğu gösterilmez; podcastlerde ise 15 sn geri / 30 sn ileri sarma ve gerçek süre çubuğu sunulur.
            </p>
          </div>

          <div className="p-3.5 rounded-xl bg-zinc-50 dark:bg-[#121215] border border-zinc-200 dark:border-zinc-800 space-y-1.5">
            <span className="font-semibold text-zinc-900 dark:text-zinc-100 flex items-center gap-2">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-500"></span>
              Arka Planda Kesintisiz Dinleme
            </span>
            <p className="text-[11px] text-zinc-500 dark:text-zinc-400 leading-relaxed">
              Uygulamayı Ana Ekrana (PWA) ekleyerek ve tarayıcınızın pil tasarruf kısıtlamasını kaldırarak arka planda kesintisiz dinleyebilirsiniz.
            </p>
          </div>
        </div>
      </div>

      {/* Backup & Restore Data */}
      <div className="bg-white dark:bg-[#18181B] p-6 rounded-2xl border border-zinc-200 dark:border-zinc-800 space-y-4 transition-colors">
        <div className="flex items-center gap-2.5 text-xs font-semibold text-zinc-800 dark:text-zinc-200 uppercase tracking-wider">
          <Download className="w-4 h-4 text-emerald-600 dark:text-emerald-400" strokeWidth={1.5} />
          <span>Veri Yedekleme & Geri Yükleme</span>
        </div>
        <p className="text-zinc-600 dark:text-zinc-400 text-xs leading-relaxed">
          Favorilerinizi, podcast dinleme geçmişinizi ve çalma listelerinizi JSON formatında cihazınıza indirebilir veya başka bir cihazdan yükleyebilirsiniz.
        </p>

        <div className="flex flex-wrap items-center gap-3 pt-1">
          <button
            onClick={handleExport}
            className="px-4 py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-zinc-950 font-semibold text-xs flex items-center gap-2 transition-colors cursor-pointer"
          >
            <Download className="w-4 h-4" strokeWidth={1.5} />
            <span>Yedeği İndir (.json)</span>
          </button>

          <input
            type="file"
            ref={fileInputRef}
            onChange={handleImportFile}
            accept=".json"
            className="hidden"
          />

          <button
            onClick={() => fileInputRef.current?.click()}
            className="px-4 py-2.5 rounded-xl bg-zinc-100 dark:bg-[#222226] hover:bg-zinc-200 dark:hover:bg-[#27272A] text-zinc-800 dark:text-zinc-200 font-semibold text-xs flex items-center gap-2 transition-colors cursor-pointer"
          >
            <Upload className="w-4 h-4" strokeWidth={1.5} />
            <span>Yedekten Geri Yükle</span>
          </button>

          {importStatus === 'success' && (
            <span className="text-xs font-semibold text-emerald-500 flex items-center gap-1">
              <Check className="w-4 h-4" strokeWidth={1.5} /> Yükleme başarılı, yenileniyor...
            </span>
          )}
          {importStatus === 'error' && (
            <span className="text-xs font-semibold text-rose-500">
              Yedek dosyası okunamadı veya geçersiz.
            </span>
          )}
        </div>
      </div>

      {/* Danger Zone: Reset Data */}
      <div className="bg-rose-500/10 border border-rose-500/30 p-6 rounded-2xl space-y-3 text-xs">
        <div className="flex items-center gap-2 font-semibold text-rose-600 dark:text-rose-400 uppercase tracking-wider">
          <Trash2 className="w-4 h-4" strokeWidth={1.5} />
          <span>Verileri Sıfırla</span>
        </div>
        <p className="text-zinc-600 dark:text-zinc-400 text-[11px]">
          Favori radyolarınızı, özel çalma listelerinizi ve tüm yerel tercihlerinizi siler.
        </p>
        <button
          onClick={handleResetWithConfirm}
          className="px-4 py-2.5 bg-rose-600 hover:bg-rose-500 text-white font-semibold rounded-xl transition-colors active:scale-95 cursor-pointer"
        >
          Tüm Hafızayı ve Favorileri Sıfırla
        </button>
      </div>

      {/* Social & Project Links Footer */}
      <div className="pt-4 border-t border-zinc-200 dark:border-zinc-800 flex flex-wrap items-center justify-center gap-3">
        <a
          href="https://github.com/aytekinet/radiocast/"
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-zinc-900 hover:bg-zinc-800 dark:bg-[#18181B] dark:hover:bg-[#222226] border border-zinc-800 text-white text-xs font-semibold transition-colors active:scale-95"
        >
          <Github className="w-4 h-4" strokeWidth={1.5} />
          <span>GitHub</span>
          <ExternalLink className="w-3.5 h-3.5 opacity-75" strokeWidth={1.5} />
        </a>

        <a
          href="https://www.linkedin.com/in/aytekin-tanrisever/"
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-zinc-900 hover:bg-zinc-800 dark:bg-[#18181B] dark:hover:bg-[#222226] border border-zinc-800 text-white text-xs font-semibold transition-colors active:scale-95"
        >
          <Linkedin className="w-4 h-4 text-emerald-400" strokeWidth={1.5} />
          <span>LinkedIn</span>
          <ExternalLink className="w-3.5 h-3.5 opacity-75" strokeWidth={1.5} />
        </a>
      </div>
    </div>
  );
};
