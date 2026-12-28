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
  Headphones,
  ChevronRight,
  Radio,
  Shield,
  SlidersHorizontal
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

const THEME_OPTIONS = [
  {
    id: 'pure-carbon' as const,
    name: 'Saf Karbon',
    desc: 'Derin #09090B zemin',
    swatch: 'bg-[#09090B] border-zinc-700'
  },
  {
    id: 'neon-ocean' as const,
    name: 'Antrasit Stüdyo',
    desc: 'Mat #0E0E10 antrasit',
    swatch: 'bg-[#0E0E10] border-zinc-600'
  },
  {
    id: 'cyber-orchid' as const,
    name: 'Zümrüt Vurgu',
    desc: 'Doğal #10B981 zümrüt',
    swatch: 'bg-emerald-500 border-emerald-400'
  },
  {
    id: 'cosmic-slate' as const,
    name: 'Gece Karbonu',
    desc: 'Mat #18181B yüzeyler',
    swatch: 'bg-[#18181B] border-emerald-500/60'
  }
];

const LEGAL_LINKS = [
  { tab: 'copyright', label: 'Telif Hakkı Politikası', accent: false },
  { tab: 'dmca', label: 'DMCA Bildirimi', accent: false },
  { tab: 'takedown', label: 'İçerik Kaldırma Formu', accent: true },
  { tab: 'privacy', label: 'Gizlilik Politikası', accent: false },
  { tab: 'terms', label: 'Kullanım Şartları', accent: false },
  { tab: 'content-policy', label: 'İçerik Politikası', accent: false }
];

export const SettingsView: React.FC<SettingsViewProps> = ({
  settings,
  onUpdateSettings,
  onResetAllData,
  onNavigate,
  onOpenIOSGuide,
  onInstallPWA,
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
    onResetAllData();
  };

  return (
    <div className="space-y-8 max-w-3xl pb-14 select-none">
      {/* Page Header */}
      <div className="border-b border-zinc-200 dark:border-zinc-800 pb-5">
        <h1 className="text-xl sm:text-2xl font-bold text-zinc-900 dark:text-zinc-100 flex items-center gap-3 tracking-tight">
          <Settings className="w-5 h-5 text-emerald-600 dark:text-emerald-400" strokeWidth={1.5} />
          <span>Uygulama Ayarları</span>
        </h1>
        <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-1.5">
          Görünüm, ses akış kalitesi, yedekleme ve gizlilik tercihleri
        </p>
      </div>

      {/* Group 1: PWA & Cihaz Kurulumu */}
      <section className="space-y-2.5">
        <h2 className="px-1 text-[11px] font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400 flex items-center gap-2">
          <Smartphone className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" strokeWidth={1.5} />
          <span>Mobil & Masaüstü Uygulama (PWA)</span>
        </h2>

        <div className="bg-white dark:bg-[#18181B] border border-zinc-200 dark:border-zinc-800 rounded-lg divide-y divide-zinc-200 dark:divide-zinc-800 overflow-hidden">
          <div className="px-4 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="space-y-0.5 min-w-0">
              <div className="text-xs font-semibold text-zinc-900 dark:text-zinc-100">
                Ana Ekrana Ekle & Çevrimdışı Dinleme
              </div>
              <p className="text-[11px] text-zinc-500 dark:text-zinc-400 leading-relaxed">
                İnternet kesildiğinde indirilen podcast&apos;leri kesintisiz dinlemek için uygulamayı cihazınıza yükleyin.
              </p>
            </div>

            {isStandalone && (
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-emerald-500/10 border border-emerald-500/25 text-emerald-600 dark:text-emerald-400 text-[11px] font-semibold shrink-0 self-start sm:self-center">
                <Check className="w-3.5 h-3.5" strokeWidth={1.5} />
                <span>Yüklü</span>
              </span>
            )}
          </div>

          {!isStandalone && (hasDeferredPrompt || onOpenIOSGuide) && (
            <div className="px-4 py-3 flex flex-wrap items-center gap-2.5 bg-zinc-50/70 dark:bg-[#121215]">
              {hasDeferredPrompt && onInstallPWA && (
                <button
                  onClick={onInstallPWA}
                  className="px-3.5 py-2 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-zinc-950 font-semibold text-xs flex items-center gap-2 transition-colors cursor-pointer"
                >
                  <Smartphone className="w-3.5 h-3.5" strokeWidth={1.5} />
                  <span>Tek Tıkla Yükle (Android / Chrome)</span>
                </button>
              )}

              {onOpenIOSGuide && (
                <button
                  onClick={onOpenIOSGuide}
                  className="px-3.5 py-2 rounded-lg bg-white dark:bg-[#18181B] hover:bg-zinc-100 dark:hover:bg-[#222226] border border-zinc-200 dark:border-zinc-800 text-zinc-800 dark:text-zinc-200 font-medium text-xs flex items-center gap-2 transition-colors cursor-pointer"
                >
                  <Share className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" strokeWidth={1.5} />
                  <span>iPhone / iPad Yükleme Rehberi (Safari)</span>
                </button>
              )}
            </div>
          )}
        </div>
      </section>

      {/* Group 2: Görünüm & Tema */}
      <section className="space-y-2.5">
        <h2 className="px-1 text-[11px] font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400 flex items-center gap-2">
          <Palette className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" strokeWidth={1.5} />
          <span>Görünüm & Tema</span>
        </h2>

        <div className="bg-white dark:bg-[#18181B] border border-zinc-200 dark:border-zinc-800 rounded-lg divide-y divide-zinc-200 dark:divide-zinc-800 overflow-hidden">
          {/* Dark/Light Mode Row */}
          <div className="px-4 py-3.5 flex flex-wrap items-center justify-between gap-3">
            <div className="space-y-0.5">
              <div className="text-xs font-semibold text-zinc-900 dark:text-zinc-100">
                Renk Modu
              </div>
              <div className="text-[11px] text-zinc-500 dark:text-zinc-400">
                Gündüz ve gece görünümü arasında geçiş yapın
              </div>
            </div>

            <div className="flex items-center gap-1 bg-zinc-100 dark:bg-[#121215] p-1 rounded-lg border border-zinc-200 dark:border-zinc-800 text-xs">
              <button
                onClick={() => onUpdateSettings({ themeMode: 'dark' })}
                className={`px-3 py-1.5 rounded-md flex items-center gap-1.5 transition-colors cursor-pointer ${
                  settings.themeMode === 'dark'
                    ? 'bg-[#222226] text-emerald-400 font-semibold'
                    : 'text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-white'
                }`}
              >
                <Moon className="w-3.5 h-3.5" strokeWidth={1.5} />
                <span>Gece</span>
              </button>
              <button
                onClick={() => onUpdateSettings({ themeMode: 'light' })}
                className={`px-3 py-1.5 rounded-md flex items-center gap-1.5 transition-colors cursor-pointer ${
                  settings.themeMode === 'light'
                    ? 'bg-emerald-500 text-zinc-950 font-semibold'
                    : 'text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-white'
                }`}
              >
                <Sun className="w-3.5 h-3.5" strokeWidth={1.5} />
                <span>Gündüz</span>
              </button>
            </div>
          </div>

          {/* Surface Depth Rows */}
          {THEME_OPTIONS.map((option) => {
            const isSelected = settings.themePalette === option.id;
            return (
              <button
                key={option.id}
                onClick={() => onUpdateSettings({ themePalette: option.id })}
                className={`w-full px-4 py-3 flex items-center justify-between gap-3 text-left transition-colors cursor-pointer ${
                  isSelected
                    ? 'bg-emerald-500/[0.08]'
                    : 'hover:bg-zinc-50 dark:hover:bg-[#202024]'
                }`}
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div className={`w-5 h-5 rounded-md border shrink-0 ${option.swatch}`} />
                  <div className="min-w-0">
                    <div
                      className={`text-xs font-semibold truncate ${
                        isSelected
                          ? 'text-emerald-600 dark:text-emerald-400'
                          : 'text-zinc-900 dark:text-zinc-100'
                      }`}
                    >
                      {option.name}
                    </div>
                    <div className="text-[11px] text-zinc-500 dark:text-zinc-400 truncate">
                      {option.desc}
                    </div>
                  </div>
                </div>

                {isSelected && (
                  <Check className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" strokeWidth={1.75} />
                )}
              </button>
            );
          })}
        </div>
      </section>

      {/* Group 3: Ağ & Ses Akış Yönetimi */}
      <section className="space-y-2.5">
        <h2 className="px-1 text-[11px] font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400 flex items-center gap-2">
          <Wifi className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" strokeWidth={1.5} />
          <span>Ağ & Ses Akışı</span>
        </h2>

        <div className="bg-white dark:bg-[#18181B] border border-zinc-200 dark:border-zinc-800 rounded-lg divide-y divide-zinc-200 dark:divide-zinc-800 overflow-hidden">
          <div className="px-4 py-3.5 flex items-center justify-between gap-4">
            <div className="space-y-0.5 min-w-0">
              <div className="text-xs font-semibold text-zinc-900 dark:text-zinc-100">
                Düşük Veri Modu (Low Data Mode)
              </div>
              <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
                Kotalı ve hücresel bağlantılarda daha düşük bitrate yayınlarını tercih eder
              </p>
            </div>

            <button
              type="button"
              role="switch"
              aria-checked={settings.lowDataMode}
              onClick={() => onUpdateSettings({ lowDataMode: !settings.lowDataMode })}
              className={`w-11 h-6 rounded-lg border p-0.5 transition-colors relative shrink-0 cursor-pointer ${
                settings.lowDataMode
                  ? 'bg-emerald-500 border-emerald-500'
                  : 'bg-zinc-200 dark:bg-[#222226] border-zinc-300 dark:border-zinc-700'
              }`}
            >
              <div
                className={`w-4 h-4 rounded-md bg-white transition-transform ${
                  settings.lowDataMode ? 'translate-x-5' : 'translate-x-0.5'
                }`}
              />
            </button>
          </div>

          <div className="px-4 py-3.5 flex items-center justify-between gap-4">
            <div className="space-y-0.5 min-w-0">
              <div className="text-xs font-semibold text-zinc-900 dark:text-zinc-100">
                Araçta devam et
              </div>
              <p className="text-[11px] text-zinc-500 dark:text-zinc-400 leading-relaxed">
                Uygulama yeniden açıldığında son dinlenen radyoyu tek dokunuşla açma kısayolu sunar. Web tarayıcıları kapalı uygulamayı Bluetooth bağlantısında otomatik başlatamaz.
              </p>
            </div>

            <button
              type="button"
              role="switch"
              aria-checked={Boolean(settings.carResumeEnabled)}
              onClick={() => onUpdateSettings({ carResumeEnabled: !settings.carResumeEnabled })}
              className={`w-11 h-6 rounded-lg border p-0.5 transition-colors relative shrink-0 cursor-pointer ${
                settings.carResumeEnabled
                  ? 'bg-emerald-500 border-emerald-500'
                  : 'bg-zinc-200 dark:bg-[#222226] border-zinc-300 dark:border-zinc-700'
              }`}
            >
              <div
                className={`w-4 h-4 rounded-md bg-white transition-transform ${
                  settings.carResumeEnabled ? 'translate-x-5' : 'translate-x-0.5'
                }`}
              />
            </button>
          </div>
        </div>
      </section>

      {/* Group 4: Kilit Ekranı & Medya Kontrolleri */}
      <section className="space-y-2.5">
        <h2 className="px-1 text-[11px] font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400 flex items-center gap-2">
          <Headphones className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" strokeWidth={1.5} />
          <span>Kilit Ekranı & Arka Plan Kontrolleri</span>
        </h2>

        <div className="bg-white dark:bg-[#18181B] border border-zinc-200 dark:border-zinc-800 rounded-lg divide-y divide-zinc-200 dark:divide-zinc-800 overflow-hidden">
          <div className="px-4 py-3 flex items-start gap-3">
            <Smartphone className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" strokeWidth={1.5} />
            <div className="space-y-0.5">
              <div className="text-xs font-semibold text-zinc-900 dark:text-zinc-100">
                Kilit Ekranı & Bildirim Paneli
              </div>
              <p className="text-[11px] text-zinc-500 dark:text-zinc-400 leading-relaxed">
                Android Bildirim Merkezi ve iOS Now Playing üzerinden Oynat / Duraklat ve istasyon geçişi yapılabilir.
              </p>
            </div>
          </div>

          <div className="px-4 py-3 flex items-start gap-3">
            <Headphones className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" strokeWidth={1.5} />
            <div className="space-y-0.5">
              <div className="text-xs font-semibold text-zinc-900 dark:text-zinc-100">
                Kulaklık & Araç Bluetooth Tuşları
              </div>
              <p className="text-[11px] text-zinc-500 dark:text-zinc-400 leading-relaxed">
                Bluetooth kulaklık ve araç direksiyon tuşlarıyla duraklatma ve sonraki/önceki kanal geçişi desteklenir.
              </p>
            </div>
          </div>

          <div className="px-4 py-3 flex items-start gap-3">
            <SlidersHorizontal className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" strokeWidth={1.5} />
            <div className="space-y-0.5">
              <div className="text-xs font-semibold text-zinc-900 dark:text-zinc-100">
                Canlı Radyo & Podcast Ayrımı
              </div>
              <p className="text-[11px] text-zinc-500 dark:text-zinc-400 leading-relaxed">
                Canlı radyolarda sahte süre gösterilmez; podcastlerde 15 sn geri / 30 sn ileri sarma ve süre çubuğu sunulur.
              </p>
            </div>
          </div>

          <div className="px-4 py-3 flex items-start gap-3">
            <Radio className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" strokeWidth={1.5} />
            <div className="space-y-0.5">
              <div className="text-xs font-semibold text-zinc-900 dark:text-zinc-100">
                Arka Planda Kesintisiz Dinleme
              </div>
              <p className="text-[11px] text-zinc-500 dark:text-zinc-400 leading-relaxed">
                Uygulamayı Ana Ekrana ekleyip pil optimizasyonunu kapatarak ekran kilitliyken kesintisiz yayın alabilirsiniz.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* Group 5: Veri Yedekleme & Geri Yükleme */}
      <section className="space-y-2.5">
        <h2 className="px-1 text-[11px] font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400 flex items-center gap-2">
          <Download className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" strokeWidth={1.5} />
          <span>Veri Yedekleme & Geri Yükleme</span>
        </h2>

        <div className="bg-white dark:bg-[#18181B] border border-zinc-200 dark:border-zinc-800 rounded-lg divide-y divide-zinc-200 dark:divide-zinc-800 overflow-hidden">
          <div className="px-4 py-3.5 space-y-0.5">
            <div className="text-xs font-semibold text-zinc-900 dark:text-zinc-100">
              JSON Yedeği Al veya Geri Yükle
            </div>
            <p className="text-[11px] text-zinc-500 dark:text-zinc-400 leading-relaxed">
              Favorilerinizi, podcast geçmişinizi ve çalma listelerinizi cihazınıza aktarın.
            </p>
          </div>

          <div className="px-4 py-3 flex flex-wrap items-center gap-2.5 bg-zinc-50/70 dark:bg-[#121215]">
            <button
              onClick={handleExport}
              className="px-3.5 py-2 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-zinc-950 font-semibold text-xs flex items-center gap-2 transition-colors cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" strokeWidth={1.5} />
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
              className="px-3.5 py-2 rounded-lg bg-white dark:bg-[#18181B] hover:bg-zinc-100 dark:hover:bg-[#222226] border border-zinc-200 dark:border-zinc-800 text-zinc-800 dark:text-zinc-200 font-medium text-xs flex items-center gap-2 transition-colors cursor-pointer"
            >
              <Upload className="w-3.5 h-3.5" strokeWidth={1.5} />
              <span>Yedekten Geri Yükle</span>
            </button>

            {importStatus === 'success' && (
              <span className="text-xs font-semibold text-emerald-600 dark:text-emerald-400 flex items-center gap-1">
                <Check className="w-3.5 h-3.5" strokeWidth={1.5} /> Yükleme başarılı, yenileniyor...
              </span>
            )}
            {importStatus === 'error' && (
              <span className="text-xs font-semibold text-rose-500">
                Yedek dosyası okunamadı veya geçersiz.
              </span>
            )}
          </div>
        </div>
      </section>

      {/* Group 6: Yasal Haklar & Politikalar */}
      <section className="space-y-2.5">
        <h2 className="px-1 text-[11px] font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400 flex items-center gap-2">
          <Shield className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" strokeWidth={1.5} />
          <span>Yasal Haklar & Politikalar</span>
        </h2>

        <div className="bg-white dark:bg-[#18181B] border border-zinc-200 dark:border-zinc-800 rounded-lg divide-y divide-zinc-200 dark:divide-zinc-800 overflow-hidden">
          {LEGAL_LINKS.map((item) => (
            <button
              key={item.tab}
              onClick={() => onNavigate?.(item.tab)}
              className="w-full px-4 py-3 flex items-center justify-between gap-3 text-left hover:bg-zinc-50 dark:hover:bg-[#202024] transition-colors cursor-pointer group"
            >
              <span
                className={`text-xs font-medium ${
                  item.accent
                    ? 'text-emerald-600 dark:text-emerald-400 font-semibold'
                    : 'text-zinc-800 dark:text-zinc-200 group-hover:text-emerald-600 dark:group-hover:text-emerald-400'
                }`}
              >
                {item.label}
              </span>
              <ChevronRight className="w-4 h-4 text-zinc-400 dark:text-zinc-500 group-hover:text-emerald-600 dark:group-hover:text-emerald-400 transition-colors shrink-0" strokeWidth={1.5} />
            </button>
          ))}
        </div>
      </section>

      {/* Group 7: Tehlikeli Alan */}
      <section className="space-y-2.5">
        <h2 className="px-1 text-[11px] font-semibold uppercase tracking-wider text-rose-600 dark:text-rose-400 flex items-center gap-2">
          <Trash2 className="w-3.5 h-3.5" strokeWidth={1.5} />
          <span>Verileri Sıfırla</span>
        </h2>

        <div className="bg-white dark:bg-[#18181B] border border-rose-500/30 rounded-lg px-4 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-0.5 min-w-0">
            <div className="text-xs font-semibold text-zinc-900 dark:text-zinc-100">
              Tüm Yerel Verileri Temizle
            </div>
            <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
              Favori radyolarınızı, çalma listelerinizi ve tüm tercihlerinizi kalıcı olarak siler.
            </p>
          </div>

          <button
            onClick={handleResetWithConfirm}
            className="px-3.5 py-2 bg-rose-600 hover:bg-rose-500 text-white text-xs font-semibold rounded-lg transition-colors cursor-pointer shrink-0 self-start sm:self-center"
          >
            Hafızayı Sıfırla
          </button>
        </div>
      </section>

      {/* Social & Project Links Footer */}
      <div className="pt-4 border-t border-zinc-200 dark:border-zinc-800 flex flex-wrap items-center justify-center gap-2.5">
        <a
          href="https://github.com/aytekinet/radiocast/"
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-white dark:bg-[#18181B] hover:bg-zinc-100 dark:hover:bg-[#222226] border border-zinc-200 dark:border-zinc-800 text-zinc-800 dark:text-zinc-200 text-xs font-medium transition-colors"
        >
          <Github className="w-4 h-4" strokeWidth={1.5} />
          <span>GitHub</span>
          <ExternalLink className="w-3.5 h-3.5 text-zinc-400" strokeWidth={1.5} />
        </a>

        <a
          href="https://www.linkedin.com/in/aytekin-tanrisever/"
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-white dark:bg-[#18181B] hover:bg-zinc-100 dark:hover:bg-[#222226] border border-zinc-200 dark:border-zinc-800 text-zinc-800 dark:text-zinc-200 text-xs font-medium transition-colors"
        >
          <Linkedin className="w-4 h-4 text-emerald-600 dark:text-emerald-400" strokeWidth={1.5} />
          <span>LinkedIn</span>
          <ExternalLink className="w-3.5 h-3.5 text-zinc-400" strokeWidth={1.5} />
        </a>
      </div>
    </div>
  );
};
