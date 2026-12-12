'use client';

import { useState, useEffect } from 'react';
import { supabase } from '@/lib/supabase';
import { Globe, Palette, Save, Copy, Check, ExternalLink, Smartphone, Loader2 } from 'lucide-react';

export default function ApplyAdminThemePage() {
  const [loading, setLoading] = useState(false);
  const [fetching, setFetching] = useState(true);
  const [copied, setCopied] = useState(false);

  const [settings, setSettings] = useState({
    banner_title: 'สมัครขอสินเชื่อออนไลน์ SUBLON819',
    banner_subtitle: 'อนุมัติไว ได้เงินจริง ขั้นตอนง่ายๆ ในไม่กี่นาที',
    theme_color: 'crimson-gold',
    line_contact: '@306fgwvw',
    is_frontend_open: true,
  });

  useEffect(() => {
    fetchSettings();
  }, []);

  const fetchSettings = async () => {
    setFetching(true);
    try {
      const { data, error } = await supabase
        .from('system_settings')
        .select('*');

      if (data && !error) {
        let loadedConfig = {};
        data.forEach(item => {
          if (item.key === 'banner_title') loadedConfig.banner_title = item.value;
          if (item.key === 'banner_subtitle') loadedConfig.banner_subtitle = item.value;
          if (item.key === 'theme_color') loadedConfig.theme_color = item.value;
          if (item.key === 'line_contact') loadedConfig.line_contact = item.value;
          if (item.key === 'is_frontend_open') {
            loadedConfig.is_frontend_open = item.value === 'true';
          }
        });
        setSettings(prev => ({ ...prev, ...loadedConfig }));
      }
    } catch (err) {
      console.error('Error fetching settings:', err.message);
    } finally {
      setFetching(false);
    }
  };

  const applyUrl = typeof window !== 'undefined' ? `${window.location.origin}/apply` : '';

  const handleCopy = () => {
    navigator.clipboard.writeText(applyUrl);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const handleSave = async (e) => {
    e.preventDefault();
    setLoading(true);

    try {
      const updates = [
        { key: 'banner_title', value: settings.banner_title },
        { key: 'banner_subtitle', value: settings.banner_subtitle },
        { key: 'theme_color', value: settings.theme_color },
        { key: 'line_contact', value: settings.line_contact },
        { key: 'is_frontend_open', value: settings.is_frontend_open ? 'true' : 'false' },
      ];

      for (let item of updates) {
        const { error } = await supabase
          .from('system_settings')
          .upsert({ key: item.key, value: item.value }, { onConflict: 'key' });

        if (error) throw error;
      }

      alert('บันทึกการตั้งค่าหน้าบ้านสมาชิกสำเร็จ!');
    } catch (err) {
      console.error('Error saving settings:', err);
      alert('เกิดข้อผิดพลาดในการบันทึก: ' + err.message);
    } finally {
      setLoading(false);
    }
  };

  // 🔴🟡 แมปสไตล์และสีธีม แดง-ทอง-ครีม สำหรับแสดงผล Preview
  const getPreviewThemeClasses = (color) => {
    switch (color) {
      case 'purple': // 🔴✨ ธีมแดงเข้ม-ทองคำอร่าม
        return {
          bg: 'bg-[#fffdf9] text-[#450a0a] border-[#D4AF37] shadow-xl',
          badge: 'bg-[#450a0a] text-[#FFD700] border border-[#D4AF37] font-black',
          button: 'bg-gradient-to-r from-[#450a0a] to-[#800000] text-[#FFD700] border border-[#D4AF37] font-black shadow-md',
          headerBg: 'bg-[#450a0a] text-[#FFD700]'
        };
      case 'pink': // 🔴🌸 ธีมแดงกุหลาบ-ครีมทอง
        return {
          bg: 'bg-[#fffdf9] text-[#450a0a] border-[#D4AF37] shadow-xl',
          badge: 'bg-[#800000] text-[#FFD700] font-bold',
          button: 'bg-gradient-to-r from-[#800000] to-[#5c0e0e] text-[#FFD700] border border-[#D4AF37] shadow-md',
          headerBg: 'bg-[#800000] text-[#FFD700]'
        };
      case 'yellow': // 🟡🔴 ธีมทองคำ-แดงเลือดหมู
        return {
          bg: 'bg-[#fffdf9] text-[#450a0a] border-[#D4AF37] shadow-xl',
          badge: 'bg-[#D4AF37] text-[#450a0a] font-black',
          button: 'bg-gradient-to-r from-[#800000] to-[#450a0a] text-[#FFD700] font-black shadow-md border border-[#D4AF37]',
          headerBg: 'bg-[#450a0a] text-[#FFD700]'
        };
      case 'BangkokBank': // 🔴🏛️ ธีมแดงเข้ม-ทองราชสำนัก
        return {
          bg: 'bg-[#fffdf9] text-[#450a0a] border-[#D4AF37] shadow-xl',
          badge: 'bg-[#800000] text-[#FFD700] font-bold',
          button: 'bg-gradient-to-r from-[#800000] to-[#450a0a] text-[#FFD700] border border-[#D4AF37] shadow-md',
          headerBg: 'bg-[#450a0a] text-[#FFD700]'
        };
      case 'mystic': // 🔴✨ ธีมแดงทองลึกลับ
        return {
          bg: 'bg-[#F5F2EB] text-[#450a0a] border-[#D4AF37] shadow-xl',
          badge: 'bg-[#450a0a] text-[#FFD700] border border-[#D4AF37] font-black',
          button: 'bg-gradient-to-r from-[#800000] to-[#450a0a] text-[#FFD700] font-black shadow-lg border border-[#D4AF37]',
          headerBg: 'bg-[#450a0a] text-[#FFD700] border-b border-[#D4AF37]'
        };
      case 'crimson-gold':
      case 'kbank':
      case 'emerald':
      default: // 🔴🟡 ธีมแดง-ทอง-ครีม (หลัก)
        return {
          bg: 'bg-[#fffdf9] text-[#450a0a] border-[#D4AF37] shadow-xl',
          badge: 'bg-[#800000] text-[#FFD700] font-bold',
          button: 'bg-gradient-to-r from-[#800000] to-[#450a0a] text-[#FFD700] border border-[#D4AF37] shadow-md font-bold',
          headerBg: 'bg-[#800000] text-[#FFD700]'
        };
    }
  };

  const themeClasses = getPreviewThemeClasses(settings.theme_color);

  if (fetching) {
    return (
      <div className="min-h-screen bg-[#F5F2EB] flex items-center justify-center text-[#450a0a]">
        <div className="text-center space-y-2">
          <Loader2 className="w-8 h-8 animate-spin text-[#800000] mx-auto" />
          <p className="text-xs text-[#450a0a]/70">กำลังโหลดข้อมูลการตั้งค่า...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen w-full bg-[#F5F2EB] p-4 sm:p-6 font-sans text-[#450a0a]">
      <div className="max-w-5xl mx-auto space-y-6">
        
        <div className="bg-gradient-to-r from-[#450a0a] via-[#800000] to-[#5c0e0e] border-2 border-[#D4AF37] p-6 rounded-3xl shadow-xl flex flex-col sm:flex-row justify-between items-center gap-4 text-[#F5F2EB]">
          <div className="flex items-center gap-3">
            <div className="w-12 h-12 bg-[#D4AF37]/20 border border-[#D4AF37] rounded-2xl flex items-center justify-center shrink-0">
              <Globe className="w-6 h-6 text-[#FFD700]" />
            </div>
            <div>
              <h1 className="text-xl sm:text-2xl font-black text-[#FFD700]">ระบบจัดการ & ปรับแต่งหน้าบ้านสมาชิก</h1>
              <p className="text-xs text-[#F5F2EB]/85">จัดการธีมสี ข้อความ และคัดลอกลิงก์ส่งให้ลูกค้า</p>
            </div>
          </div>

          <div className="flex items-center gap-2 w-full sm:w-auto">
            <button
              type="button"
              onClick={handleCopy}
              className="flex-1 sm:flex-none px-4 py-2 bg-[#2b0505]/60 hover:bg-[#2b0505]/80 text-[#FFD700] border border-[#D4AF37] rounded-xl text-xs font-bold flex items-center justify-center gap-2 transition-colors cursor-pointer"
            >
              {copied ? <Check className="w-4 h-4 text-[#FFD700]" /> : <Copy className="w-4 h-4 text-[#FFD700]" />}
              <span>{copied ? 'คัดลอกลิงก์แล้ว' : 'คัดลอกลิงก์หน้าสมัคร'}</span>
            </button>
            <a
              href="/apply"
              target="_blank"
              rel="noopener noreferrer"
              className="px-4 py-2 bg-[#fffdf9] text-[#800000] hover:bg-[#F5F2EB] border border-[#D4AF37] rounded-xl text-xs font-bold flex items-center gap-1.5 shadow-md transition-colors"
            >
              <span>ดูหน้าเว็บจริง</span>
              <ExternalLink className="w-3.5 h-3.5" />
            </a>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          
          <div className="lg:col-span-2 bg-[#fffdf9] border-2 border-[#D4AF37]/70 rounded-3xl p-6 shadow-md space-y-6">
            <h3 className="text-sm font-black text-[#450a0a] flex items-center gap-2 border-b border-[#D4AF37]/40 pb-3">
              <Palette className="w-4 h-4 text-[#800000]" />
              <span>ตั้งค่าข้อความและธีมหน้าบ้าน</span>
            </h3>

            <form onSubmit={handleSave} className="space-y-4 text-xs">
              <div>
                <label className="block text-[#450a0a] font-bold mb-1.5">หัวข้อแบนเนอร์หลัก</label>
                <input 
                  type="text"
                  value={settings.banner_title}
                  onChange={(e) => setSettings({...settings, banner_title: e.target.value})}
                  className="w-full border border-[#D4AF37] rounded-xl px-3.5 py-2.5 text-sm outline-none focus:border-[#800000] bg-white font-bold text-[#450a0a]"
                />
              </div>

              <div>
                <label className="block text-[#450a0a] font-bold mb-1.5">ข้อความรอง / คำโปรย</label>
                <input 
                  type="text"
                  value={settings.banner_subtitle}
                  onChange={(e) => setSettings({...settings, banner_subtitle: e.target.value})}
                  className="w-full border border-[#D4AF37] rounded-xl px-3.5 py-2.5 text-sm outline-none focus:border-[#800000] bg-white text-[#450a0a]"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-[#450a0a] font-bold mb-1.5">เลือกธีมสี</label>
                  <select
                    value={settings.theme_color}
                    onChange={(e) => setSettings({...settings, theme_color: e.target.value})}
                    className="w-full border border-[#D4AF37] rounded-xl px-3.5 py-2.5 text-sm outline-none focus:border-[#800000] bg-white font-semibold text-[#450a0a]"
                  >
                    <option value="crimson-gold">ธีมแดง-ทอง-ครีม (หลัก)</option>
                    <option value="purple">ธีมแดงเข้ม-ทองคำอร่าม</option>
                    <option value="pink">ธีมแดงกุหลาบ-ครีมทอง</option>
                    <option value="yellow">ธีมทองคำ-แดงเลือดหมู</option>
                    <option value="BangkokBank">ธีมแดงเข้ม-ทองราชสำนัก</option>
                    <option value="mystic">ธีมแดงทองลึกลับ</option>
                  </select>
                </div>

                <div>
                  <label className="block text-[#450a0a] font-bold mb-1.5">LINE สำหรับติดต่อ</label>
                  <input 
                    type="text"
                    value={settings.line_contact}
                    onChange={(e) => setSettings({...settings, line_contact: e.target.value})}
                    className="w-full border border-[#D4AF37] rounded-xl px-3.5 py-2.5 text-sm outline-none focus:border-[#800000] bg-white font-mono text-[#450a0a]"
                  />
                </div>
              </div>

              <div className="pt-2 border-t border-[#D4AF37]/40 flex items-center">
                <label className="flex items-center gap-2 cursor-pointer font-bold text-[#450a0a]">
                  <input 
                    type="checkbox"
                    checked={settings.is_frontend_open}
                    onChange={(e) => setSettings({...settings, is_frontend_open: e.target.checked})}
                    className="w-4 h-4 accent-[#800000] rounded cursor-pointer"
                  />
                  <span>เปิดฟอร์มรับสมัครออนไลน์ (สถานะเปิดใช้งาน)</span>
                </label>
              </div>

              <div className="pt-4 flex justify-end">
                <button
                  type="submit"
                  disabled={loading}
                  className="px-6 py-2.5 bg-[#800000] hover:bg-[#450a0a] text-[#FFD700] border border-[#D4AF37] font-bold rounded-xl shadow-md transition-colors cursor-pointer flex items-center gap-2"
                >
                  {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
                  <span>{loading ? 'กำลังบันทึก...' : 'บันทึกการตั้งค่า'}</span>
                </button>
              </div>
            </form>
          </div>

          {/* 📱 ตัวอย่างหน้าเว็บ (Preview) ดึงธีมจริงมาแสดงผล */}
          <div className="bg-[#fffdf9] border-2 border-[#D4AF37]/70 rounded-3xl p-6 shadow-md space-y-4 flex flex-col">
            <h3 className="text-sm font-black text-[#450a0a] flex items-center gap-2 border-b border-[#D4AF37]/40 pb-3">
              <Smartphone className="w-4 h-4 text-[#800000]" />
              <span>ตัวอย่างหน้าเว็บ (Preview)</span>
            </h3>

            <div className={`flex-1 ${themeClasses.bg} rounded-2xl overflow-hidden flex flex-col border-4 border-[#450a0a] shadow-inner min-h-[280px] transition-all duration-300`}>
              
              {/* Header Preview */}
              <div className={`${themeClasses.headerBg} p-3.5 text-center space-y-1 transition-colors duration-300`}>
                <div className={`inline-block px-2 py-0.5 ${themeClasses.badge} text-[9px] rounded-full`}>
                  SUBLON819
                </div>
                <h4 className="text-xs font-bold leading-snug">
                  {settings.banner_title || 'หัวข้อแบนเนอร์...'}
                </h4>
                <p className="text-[10px] opacity-90 text-[#F5F2EB]">
                  {settings.banner_subtitle || 'คำโปรย...'}
                </p>
              </div>

              {/* Body Preview */}
              <div className="p-3 flex-1 flex flex-col justify-between space-y-3 bg-[#F5F2EB] text-[#450a0a]">
                <div className="bg-[#fffdf9] border border-[#D4AF37] p-2 rounded-xl text-[10px] flex items-center gap-1.5 font-bold text-[#450a0a]">
                  <span className={`w-3.5 h-3.5 ${themeClasses.badge} rounded-full flex items-center justify-center text-[8px]`}>1</span>
                  <span>กรอกเบอร์โทรศัพท์มือถือ</span>
                </div>

                <div className="space-y-1.5">
                  <div className="text-[10px] text-[#450a0a] font-semibold">เบอร์โทรศัพท์มือถือ</div>
                  <div className="bg-white border border-[#D4AF37] rounded-lg px-2.5 py-1.5 text-[10px] font-mono text-[#450a0a]/50">
                    08x-xxx-xxxx
                  </div>
                </div>

                <div className={`w-full py-2 ${themeClasses.button} rounded-lg text-[11px] font-bold text-center shadow`}>
                  ถัดไป →
                </div>
              </div>

            </div>
          </div>

        </div>
      </div>
    </div>
  );
}
