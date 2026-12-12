'use client';

import { useState, useEffect, useRef } from 'react';
import { supabase } from '@/lib/supabase';
import { Calendar, DollarSign, User, CreditCard, CheckCircle, Phone, MapPin, Upload, ArrowRight, Loader2, Globe, AlertTriangle, Camera, RefreshCw, X, Send, Bot } from 'lucide-react';
import liff from '@line/liff'; // 🟢 นำเข้า LIFF SDK

// 📌 ฟังก์ชันดึงวันที่ปัจจุบัน (YYYY-MM-DD) ตามเวลาประเทศไทยแบบปลอดภัย
function getThaiTodayString() {
  if (typeof window === 'undefined') return '';
  const options = { timeZone: 'Asia/Bangkok', year: 'numeric', month: '2-digit', day: '2-digit' };
  const formatter = new Intl.DateTimeFormat('en-CA', options);
  return formatter.format(new Date());
}

// 📌 ฟังก์ชันดึงวันที่และเวลาปัจจุบันแบบ ISO / เรียลไทม์ตามเวลาประเทศไทย
function getThaiCurrentTimestamp() {
  if (typeof window === 'undefined') return new Date().toISOString();
  const now = new Date();
  return new Intl.DateTimeFormat('sv-SE', {
    timeZone: 'Asia/Bangkok',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false
  }).format(now).replace(' ', 'T');
}

export default function ApplyPage() {
  const [step, setStep] = useState('phone'); // เริ่มต้นที่หน้ากรอกเบอร์โทรศัพท์ (ตัด OTP ออก)
  const [phone, setPhone] = useState('');
  
  // 🟢 State สำหรับเก็บ LINE UID ของลูกค้า
  const [customerLineId, setCustomerLineId] = useState('');

  const [isOldCustomer, setIsOldCustomer] = useState(false);
  const [location, setLocation] = useState({ lat: null, lng: null, status: 'ยังไม่ได้ระบุพิกัด' });
  const [locationError, setLocationError] = useState(false);

  // 🔒 State สำหรับจัดการข้อมูลธีมและสถานะจากหลังบ้าน (Supabase)
  const [isSystemOpen, setIsSystemOpen] = useState(true);
  const [checkingSystem, setCheckingSystem] = useState(true);
  const [siteConfig, setSiteConfig] = useState({
    banner_title: 'สมัครขอสินเชื่อออนไลน์ SUBLON819',
    banner_subtitle: 'อนุมัติไว ได้เงินจริง ขั้นตอนง่ายๆ ในไม่กี่นาที',
    theme_color: 'crimson-gold',
    line_contact: '@306fgwvw',
  });

  const [formData, setFormData] = useState({
    full_name: '',
    facebook_link: '',
    principal_amount: '',
    loan_date: '',
    cycle_date: '',
    bank_name: 'ธนาคารกสิกรไทย (KBANK)',
    account_number: '',
  });

  // 📸 State สำหรับระบบสแกนหน้าแบบเต็มจอ ถ่ายคู่บัตรประชาชน
  const [scanModalOpen, setScanModalOpen] = useState(false);
  const [capturedImage, setCapturedImage] = useState(null);
  const [autoCaptureStatus, setAutoCaptureStatus] = useState('กำลังเตรียมกล้อง...');
  const videoRef = useRef(null);
  const canvasRef = useRef(null);

  const [file, setFile] = useState(null);
  const [loading, setLoading] = useState(false);
  const [success, setSuccess] = useState(false);

  // 🤖 State สำหรับ AI พี่ลลิล (Chatbot)
  const [chatOpen, setChatOpen] = useState(false);
  const [chatInput, setChatInput] = useState('');
  const [chatMessages, setChatMessages] = useState([
    { sender: 'bot', text: 'สวัสดีค่ะ! พี่ลลิล ผู้ช่วยดูแลระบบ SUBLON819 ยินดีให้บริการค่ะ มีข้อสงสัยเรื่องการกู้ยืม การระบุพิกัด หรือการถ่ายรูป สอบถามพี่ลลิลได้เลยนะคะ' }
  ]);
  const chatMessagesEndRef = useRef(null);

  useEffect(() => {
    const todayThai = getThaiTodayString();
    setFormData(prev => ({ 
      ...prev, 
      loan_date: todayThai, 
      cycle_date: prev.cycle_date || todayThai 
    }));
    fetchSiteSettings();

    // 🤖 เลื่อนแชทลงล่างสุดอัตโนมัติเมื่อมีการพิมพ์ตอบ
    if (chatOpen) {
      chatMessagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }

    // 🟢 ผสานการทำงานร่วมกับ LINE LIFF SDK เพื่อดึง User ID อัตโนมัติ
    const initLiffAndGetProfile = async () => {
      try {
        await liff.init({ liffId: process.env.NEXT_PUBLIC_LIFF_ID });
        
        if (liff.isInClient() || liff.isLoggedIn()) {
          const profile = await liff.getProfile();
          if (profile && profile.userId) {
            setCustomerLineId(profile.userId);
            localStorage.setItem('sublon_line_user_id', profile.userId);
            return;
          }
        } else {
          liff.login();
          return;
        }
      } catch (err) {
        console.warn('LIFF initialization failed, falling back to URL/LocalStorage:', err);
      }

      const params = new URLSearchParams(window.location.search);
      let lineIdFromUrl = params.get('lineUserId');
      
      if (!lineIdFromUrl && typeof window !== 'undefined') {
        lineIdFromUrl = localStorage.getItem('sublon_line_user_id');
      }

      if (lineIdFromUrl) {
        setCustomerLineId(lineIdFromUrl);
        localStorage.setItem('sublon_line_user_id', lineIdFromUrl);
      }
    };

    initLiffAndGetProfile();
  }, [chatOpen, chatMessages]);

  const fetchSiteSettings = async () => {
    setCheckingSystem(true);
    try {
      const { data, error } = await supabase
        .from('system_settings')
        .select('*');
      
      if (data && !error) {
        let configObj = {};
        data.forEach(item => {
          if (item.key === 'is_frontend_open') {
            setIsSystemOpen(item.value !== 'false');
          }
          if (item.key === 'banner_title') configObj.banner_title = item.value;
          if (item.key === 'banner_subtitle') configObj.banner_subtitle = item.value;
          if (item.key === 'theme_color') configObj.theme_color = item.value;
          if (item.key === 'line_contact') configObj.line_contact = item.value;
        });
        setSiteConfig(prev => ({ ...prev, ...configObj }));
      }
    } catch (err) {
      console.error('Error fetching system settings:', err.message);
    } finally {
      setCheckingSystem(false);
    }
  };

  const handleRefreshData = async () => {
    setLoading(true);
    try {
      await fetchSiteSettings();
      alert('รีเฟรชข้อมูลปัจจุบันสำเร็จ!');
    } catch (err) {
      alert('เกิดข้อผิดพลาดในการรีเฟรช: ' + err.message);
    } finally {
      setLoading(false);
    }
  };

  // 🔴🟡 ปรับแต่งธีมสีแดง-ทอง-ครีม
  const getThemeClasses = (color) => {
    switch (color) {
      case 'purple':
        return {
          pageBg: 'from-[#450a0a] via-[#800000] to-[#450a0a] text-[#450a0a]',
          cardBg: 'bg-[#fffdf9]/95 text-[#450a0a] border-[#D4AF37]',
          badge: 'bg-[#800000] text-[#FFD700] font-black',
          button: 'bg-gradient-to-r from-[#800000] to-[#450a0a] hover:from-[#450a0a] hover:to-[#2b0505] text-[#FFD700] border border-[#D4AF37]',
          headerBg: 'bg-[#800000] text-[#FFD700]',
          inputBg: 'bg-white text-[#450a0a] border-[#D4AF37] placeholder-[#450a0a]/45',
        };
      case 'pink':
        return {
          pageBg: 'from-[#450a0a] via-[#800000] to-[#450a0a] text-[#450a0a]',
          cardBg: 'bg-[#fffdf9] text-[#450a0a] border-[#D4AF37] shadow-xl',
          badge: 'bg-[#800000] text-[#FFD700] font-bold',
          button: 'bg-gradient-to-r from-[#800000] to-[#5c0e0e] hover:from-[#450a0a] hover:to-[#2b0505] text-[#FFD700] border border-[#D4AF37] shadow-md',
          headerBg: 'bg-[#800000] text-[#FFD700]',
          inputBg: 'bg-white text-[#450a0a] border-[#D4AF37]/70 placeholder-[#450a0a]/45',
        };
      case 'yellow':
        return {
          pageBg: 'from-[#450a0a] via-[#800000] to-[#450a0a] text-[#450a0a]',
          cardBg: 'bg-[#fffdf9] text-[#450a0a] border-[#D4AF37] shadow-2xl',
          badge: 'bg-[#D4AF37] text-[#450a0a] font-black',
          button: 'bg-gradient-to-r from-[#800000] to-[#450a0a] hover:from-[#450a0a] hover:to-[#2b0505] text-[#FFD700] font-black shadow-md border border-[#D4AF37]',
          headerBg: 'bg-[#450a0a] text-[#FFD700]',
          inputBg: 'bg-[#F5F2EB]/60 text-[#450a0a] border-[#D4AF37] focus:border-[#800000] placeholder-[#450a0a]/45',
        };
      case 'BangkokBank':
        return {
          pageBg: 'from-[#450a0a] via-[#800000] to-[#450a0a] text-[#450a0a]',
          cardBg: 'bg-[#fffdf9]/95 text-[#450a0a] border-[#D4AF37] shadow-2xl',
          badge: 'bg-[#800000] text-[#FFD700] font-bold',
          button: 'bg-gradient-to-r from-[#800000] to-[#450a0a] hover:from-[#450a0a] hover:to-[#2b0505] text-[#FFD700] border border-[#D4AF37] shadow-md',
          headerBg: 'bg-[#450a0a] text-[#FFD700]',
          inputBg: 'bg-white text-[#450a0a] border-[#D4AF37]/70 placeholder-[#450a0a]/45',
        };
      case 'kbank':
      case 'emerald':
      default:
        return {
          pageBg: 'from-[#450a0a] via-[#800000] to-[#450a0a] text-[#450a0a]',
          cardBg: 'bg-[#fffdf9] text-[#450a0a] border-[#D4AF37] shadow-2xl',
          badge: 'bg-[#800000] text-[#FFD700] font-bold',
          button: 'bg-gradient-to-r from-[#800000] to-[#450a0a] hover:from-[#450a0a] hover:to-[#2b0505] text-[#FFD700] border border-[#D4AF37] shadow-md font-bold',
          headerBg: 'bg-[#800000] text-[#FFD700]',
          inputBg: 'bg-white text-[#450a0a] border-[#D4AF37] placeholder-[#450a0a]/45 focus:border-[#800000] focus:ring-1 focus:ring-[#800000]',
        };
    }
  };

  const theme = getThemeClasses(siteConfig.theme_color);

  // 🤖 ระบบตอบคำถามอัตโนมัติของพี่ลลิล
  const handleSendChat = (e) => {
    e.preventDefault();
    if (!chatInput.trim()) return;

    const userText = chatInput.trim();
    const newMessages = [...chatMessages, { sender: 'user', text: userText }];
    setChatMessages(newMessages);
    setChatInput('');

    setTimeout(() => {
      let botReply = 'พี่ลลิลอาจจะยังไม่เข้าใจคำถามนี้อย่างถ่องแท้ค่ะ สามารถติดต่อแอดมินโดยตรงผ่าน LINE: ' + siteConfig.line_contact + ' ได้เลยนะคะ';
      const lower = userText.toLowerCase();

      if (lower.includes('เบอร์') || lower.includes('โทร')) {
        botReply = '📱 การกรอกเบอร์โทรศัพท์: ให้กรอกเบอร์มือถือ 10 หลักในช่องแรก ระบบจะตรวจสอบข้อมูลลูกค้าเก่าให้อัตโนมัติค่ะ';
      } else if (lower.includes('พิกัด') || lower.includes('gps') || lower.includes('เปิดไม่ได้')) {
        botReply = '📍 ปัญหาพิกัด GPS: หากกดแชร์พิกัดไม่ได้ พี่ลลิลแนะนำให้คัดลอกลิงก์เว็บไซต์ไปเปิดในแอป Google Chrome หรือ Safari โดยตรง (เพราะแอป Facebook/LINE มักบล็อก GPS) หรือกดปุ่มข้ามเพื่อใช้ภาพถ่ายหน้าบ้านแทนได้ค่ะ';
      } else if (lower.includes('สแกนหน้า') || lower.includes('กล้อง') || lower.includes('ถ่ายรูป')) {
        botReply = '📸 การถ่ายภาพคู่บัตร: ลูกค้าเก่าไม่ต้องถ่ายซ้ำค่ะ ส่วนลูกค้าใหม่ให้ถือบัตรประชาชนชิดใบหน้าในกรอบวงรีให้ชัดเจน ระบบจะจับภาพอัตโนมัติใน 3 วินาที หรือกดปุ่ม "กดถ่ายภาพทันที" ด้านล่างได้เลยค่ะ';
      } else if (lower.includes('ลูกค้าเก่า') || lower.includes('ประวัติ')) {
        botReply = '👤 ลูกค้าเก่า: ระบบจะตรวจสอบเบอร์โทรศัพท์ของคุณอัตโนมัติค่ะ หากเคยสมัครแล้ว ระบบจะดึงข้อมูลเดิมและไม่ต้องถ่ายรูปคู่บัตรซ้ำ สามารถเปลี่ยนธนาคารหรือแก้ไขเลขบัญชีได้เลยนะคะ';
      } else if (lower.includes('ติดต่อ') || lower.includes('แอดมิน') || lower.includes('line')) {
        botReply = `💬 ติดต่อแอดมิน: สามารถทักแชท LINE Official ของร้านได้ที่ LINE: ${siteConfig.line_contact} เลยค่ะ`;
      }

      setChatMessages(prev => [...prev, { sender: 'bot', text: botReply }]);
    }, 600);
  };

  const handlePhoneSubmit = async (e) => {
    e.preventDefault();
    if (!phone || phone.length < 10) {
      alert('กรุณากรอกเบอร์โทรศัพท์มือถือให้ถูกต้อง');
      return;
    }

    setLoading(true);
    try {
      const { data: existingLoans, error: fetchError } = await supabase
        .from('loans')
        .select('*')
        .eq('phone', phone)
        .order('id', { ascending: false })
        .limit(1);

      if (!fetchError && existingLoans && existingLoans.length > 0) {
        const oldData = existingLoans[0];
        setFormData(prev => ({
          ...prev,
          full_name: oldData.full_name || '',
          facebook_link: oldData.facebook_link || '',
          bank_name: oldData.bank_name || prev.bank_name,
          account_number: oldData.account_number || '',
        }));
        setIsOldCustomer(true);
      } else {
        setIsOldCustomer(false);
      }

      setStep('gps');
    } catch (err) {
      alert('เกิดข้อผิดพลาด: ' + err.message);
    } finally {
      setLoading(false);
    }
  };

  const handleGetLocation = () => {
    if (!navigator.geolocation) {
      alert('เบราว์เซอร์ของคุณไม่รองรับการระบุพิกัด GPS');
      return;
    }
    setLoading(true);
    setLocationError(false);

    const options = {
      enableHighAccuracy: true,
      timeout: 15000,
      maximumAge: 0
    };

    navigator.geolocation.getCurrentPosition(
      (position) => {
        setLocation({
          lat: position.coords.latitude,
          lng: position.coords.longitude,
          status: `พิกัดสำเร็จ: ${position.coords.latitude.toFixed(4)}, ${position.coords.longitude.toFixed(4)}`
        });
        setLoading(false);
        setStep('form');
      },
      (error) => {
        setLoading(false);
        setLocationError(true);
      },
      options
    );
  };

  const handlePreSubmitForm = async (e) => {
    e.preventDefault();
    const todayThai = getThaiTodayString();

    if (!formData.cycle_date) {
      alert('กรุณากรอกวันที่กำหนดคืน (วันคืน) ก่อนดำเนินการต่อครับ');
      return;
    }

    if (formData.cycle_date <= todayThai) {
      alert('กรุณากำหนดวันคืน (วันที่กำหนดคืน) ให้มากกว่าวันที่กู้ครับ');
      return;
    }

    // 🟢 ลูกค้าเก่าไม่ต้องผ่านขั้นตอนถ่ายภาพคู่บัตรประชาชน ส่งคำขอได้ทันที
    if (isOldCustomer) {
      await submitLoanApplication(null);
      return;
    }

    setScanModalOpen(true);
    startCamera();
  };

  const startCamera = async () => {
    setCapturedImage(null);
    setAutoCaptureStatus('กำลังเปิดกล้อง (กรุณาถือบัตรประชาชนคู่ใบหน้าให้ชัดเจน)...');
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ 
        video: { 
          facingMode: 'user',
          width: { ideal: 1280 },
          height: { ideal: 720 }
        } 
      });
      
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        
        videoRef.current.onloadedmetadata = () => {
          videoRef.current.play().then(() => {
            setAutoCaptureStatus('✨ กำลังจับภาพอัตโนมัติใน 3 วินาที...');
            
            setTimeout(() => {
              triggerAutoCapture();
            }, 3000);
          }).catch(err => {
            console.error("Video play error:", err);
            setAutoCaptureStatus('⚠️ กรุณากดปุ่มถ่ายภาพด้านล่าง');
          });
        };
      }
    } catch (err) {
      alert('ไม่สามารถเปิดกล้องได้ กรุณาอนุญาตสิทธิ์การเข้าถึงกล้องในเบราว์เซอร์');
    }
  };

  const stopCamera = () => {
    if (videoRef.current && videoRef.current.srcObject) {
      const stream = videoRef.current.srcObject;
      stream.getTracks().forEach(track => track.stop());
    }
    setScanModalOpen(false);
  };

  const triggerAutoCapture = () => {
    const video = videoRef.current;
    const canvas = canvasRef.current;
    if (video && canvas) {
      canvas.width = video.videoWidth || window.innerWidth;
      canvas.height = video.videoHeight || window.innerHeight;
      const ctx = canvas.getContext('2d');
      ctx.translate(canvas.width, 0);
      ctx.scale(-1, 1);
      ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
      
      const imageUrl = canvas.toDataURL('image/jpeg', 0.9);
      setCapturedImage(imageUrl);
      setAutoCaptureStatus('✅ จับภาพอัตโนมัติสำเร็จ!');
    }
  };

  const submitLoanApplication = async (imageDataUrl) => {
    const todayThai = getThaiTodayString();
    setLoading(true);

    try {
      let fileUrl = null;
      let faceUrl = null;

      if (!isOldCustomer && file) {
        const fileExt = file.name.split('.').pop();
        const fileName = `${phone}-${Date.now()}.${fileExt}`;
        
        const { error: uploadError } = await supabase.storage
          .from('fin-docs')
          .upload(fileName, file);

        if (uploadError) throw new Error('อัปโหลดไฟล์ไม่สำเร็จ: ' + uploadError.message);

        const { data: publicUrlData } = supabase.storage
          .from('fin-docs')
          .getPublicUrl(fileName);

        fileUrl = publicUrlData.publicUrl;
      }

      if (imageDataUrl) {
        const faceBlobRes = await fetch(imageDataUrl);
        const faceBlob = await faceBlobRes.blob();
        const faceFileName = `face-id-${phone}-${Date.now()}.jpg`;
        
        const { error: faceUploadErr } = await supabase.storage
          .from('fin-docs')
          .upload(faceFileName, faceBlob);

        if (faceUploadErr) throw new Error('อัปโหลดภาพถ่ายคู่บัตรไม่สำเร็จ: ' + faceUploadErr.message);

        const { data: facePublicUrlData } = supabase.storage
          .from('fin-docs')
          .getPublicUrl(faceFileName);

        faceUrl = facePublicUrlData.publicUrl;
      }

      // 1. บันทึกข้อมูลลงฐานข้อมูล Supabase ตามปกติ
      const { error } = await supabase.from('loans').insert([{
        bill_code: 'LN-' + Math.floor(100 + Math.random() * 900),
        full_name: formData.full_name,
        phone: phone,
        facebook_link: formData.facebook_link,
        loan_type: 'กำหนดช่วงวันที่',
        principal_amount: Number(formData.principal_amount),
        remaining_principal: Number(formData.principal_amount),
        installment_amount: Number(formData.principal_amount) * 0.1,
        status: 'รออนุมัติ',
        latitude: location.lat,
        longitude: location.lng,
        bank_name: formData.bank_name,
        account_number: formData.account_number,
        loan_date: todayThai,
        cycle_date: formData.cycle_date || null,
        id_card_url: fileUrl,
        face_image_url: faceUrl,
        line_user_id: customerLineId || null, 
        created_at: getThaiCurrentTimestamp(),
      }]);

      if (error) throw error;

      // 2. สร้างข้อความสรุปเพื่อให้ "ลูกค้าส่งเข้าแชทร้าน"
      const lineMessage = `✨ ส่งคำขอเรียบร้อยค่ะ.. \n\n` +
        `👤 ชื่อ-นามสกุล: ${formData.full_name}\n` +
        `📞 เบอร์โทรศัพท์: ${phone}\n` +
        `💵 ยอดเงินกู้: ฿${Number(formData.principal_amount || 0).toLocaleString()}\n` +
        `📅 รอบบิล: ${formData.cycle_date}\n` +
        `🏦 ธนาคารรับเงิน: ${formData.bank_name}\n` +
        `💳 เลขบัญชี: ${formData.account_number}\n\n` +
        `📌 พิกัด GPS: ${location.lat ? location.lat.toFixed(4) : 'ไม่ระบุ'}, ${location.lng ? location.lng.toFixed(4) : 'ไม่ระบุ'}\n`;

      const encodedMessage = encodeURIComponent(lineMessage);
      const lineShareUrl = `https://line.me/R/oaMessage/${siteConfig.line_contact}/?${encodedMessage}`;

      stopCamera();
      
      // 3. พาหน้าจอเปิดแอป LINE เพื่อให้ลูกค้ากดส่งข้อความเข้าหาแอดมิน
      window.location.href = lineShareUrl;

    } catch (err) {
      alert('เกิดข้อผิดพลาดในการส่งคำขอ: ' + err.message);
      setLoading(false);
    }
  };

  const handleFinalSubmit = async () => {
    if (!capturedImage) {
      alert('ยังไม่มีภาพถ่าย กรุณากดถ่ายภาพใหม่ครับ');
      return;
    }
    await submitLoanApplication(capturedImage);
  };

  if (checkingSystem) {
    return (
      <div className="min-h-screen bg-[#F5F2EB] flex items-center justify-center p-4 font-sans text-[#450a0a]">
        <div className="text-center space-y-3">
          <Loader2 className="w-8 h-8 animate-spin text-[#800000] mx-auto" />
          <p className="text-xs text-[#450a0a]/70">กำลังตรวจสอบสถานะระบบ...</p>
        </div>
      </div>
    );
  }

  if (!isSystemOpen) {
    return (
      <div className="min-h-screen bg-[#F5F2EB] flex items-center justify-center p-4 font-sans text-[#450a0a]">
        <div className="bg-[#fffdf9] border border-[#D4AF37] rounded-3xl p-6 sm:p-8 max-w-md w-full text-center space-y-4 shadow-xl">
          <div className="w-16 h-16 bg-[#800000]/15 text-[#800000] rounded-full flex items-center justify-center mx-auto">
            <AlertTriangle className="w-8 h-8 animate-pulse" />
          </div>
          <h2 className="text-xl sm:text-2xl font-bold text-[#800000]">ปิดปรับปรุงชั่วคราว</h2>
          <p className="text-xs sm:text-sm text-[#450a0a]/80">
            ขณะนี้ระบบปิดรับสมัครคำขอกู้ยืมชั่วคราวโดยผู้ดูแลระบบ กรุณาติดต่อแอดมินผ่าน LINE: <span className="font-bold">{siteConfig.line_contact}</span>
          </p>
          <button 
            onClick={() => window.location.reload()}
            className="w-full py-3 bg-[#800000] hover:bg-[#450a0a] text-[#FFD700] border border-[#D4AF37] rounded-xl text-sm font-bold transition-all cursor-pointer shadow-md"
          >
            รีเฟรชหน้าจอเพื่อตรวจสอบอีกครั้ง
          </button>
        </div>
      </div>
    );
  }

  if (success) {
    return (
      <div className="min-h-screen bg-[#F5F2EB] flex items-center justify-center p-4 font-sans text-[#450a0a]">
        <div className="bg-[#fffdf9] border border-[#D4AF37] rounded-3xl p-6 sm:p-8 max-w-md w-full text-center space-y-4 shadow-xl">
          <CheckCircle className="w-16 h-16 text-[#800000] mx-auto animate-bounce" />
          <h2 className="text-xl sm:text-2xl font-bold text-[#800000]">ส่งคำขอกู้และภาพยืนยันตัวตนสำเร็จ!</h2>
          <p className="text-xs sm:text-sm text-[#450a0a]/80">ระบบบันทึกข้อมูลและภาพถ่ายคู่บัตรประชาชนเรียบร้อยแล้ว กรุณารอแอดมินตรวจสอบ</p>
          <button 
            onClick={() => { setSuccess(false); setStep('phone'); setPhone(''); setLocation({ lat: null, lng: null, status: '' }); }}
            className="w-full py-3 bg-[#800000] hover:bg-[#450a0a] text-[#FFD700] border border-[#D4AF37] rounded-xl text-sm font-bold shadow-md cursor-pointer"
          >
            กลับสู่หน้าแรก
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className={`min-h-screen bg-gradient-to-br ${theme.pageBg} flex items-center justify-center p-2 sm:p-6 font-sans relative overflow-x-hidden transition-all duration-500`}>
      <div className={`${theme.cardBg} backdrop-blur-xl border rounded-3xl max-w-md w-full shadow-2xl relative z-10 overflow-hidden`}>
        
        {/* Header */}
        <div className={`${theme.headerBg} p-5 sm:p-6 text-center space-y-1.5 border-b border-[#D4AF37]/50 transition-colors duration-300 relative`}>
          <button 
            type="button"
            onClick={handleRefreshData}
            disabled={loading}
            className="absolute top-4 right-4 px-2.5 py-1 bg-[#D4AF37]/20 hover:bg-[#D4AF37]/30 text-[#FFD700] border border-[#D4AF37]/50 rounded-lg text-[10px] font-bold flex items-center gap-1 transition-all cursor-pointer"
            title="รีเฟรชข้อมูลปัจจุบัน"
          >
            <RefreshCw className={`w-3 h-3 ${loading ? 'animate-spin' : ''}`} />
            <span>รีเฟรช</span>
          </button>

          <h1 className="text-lg sm:text-2xl font-black tracking-wider leading-tight text-[#FFD700]">
            {siteConfig.banner_title}
          </h1>
          <p className="text-xs opacity-90 text-[#F5F2EB]">
            {siteConfig.banner_subtitle}
          </p>
        </div>

        <div className="p-3.5 sm:p-6 space-y-3 bg-[#F5F2EB]/60">
          
          {/* STEP 1: กรอกเบอร์โทรศัพท์ */}
          {step === 'phone' && (
            <form onSubmit={handlePhoneSubmit} className="space-y-3">
              <div className="text-[11px] font-bold px-3 py-2.5 rounded-xl border border-[#D4AF37] bg-[#fffdf9] text-[#450a0a] flex items-center gap-2">
                <span className={`w-4 h-4 ${theme.badge} rounded-full flex items-center justify-center text-[9px] shrink-0 font-bold`}>1</span>
                <span>กรอกเบอร์โทรศัพท์มือถือ (ตรวจสอบลูกค้าเก่าอัตโนมัติ)</span>
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-[#450a0a] flex items-center gap-1.5">
                  <Phone className="w-3.5 h-3.5 text-[#800000] shrink-0" />
                  <span>เบอร์โทรศัพท์มือถือ</span>
                </label>
                <input 
                  type="tel" required placeholder="08x-xxx-xxxx"
                  value={phone} onChange={(e) => setPhone(e.target.value)}
                  className={`w-full ${theme.inputBg} border rounded-xl px-3.5 py-2.5 text-base outline-none transition-all font-mono`}
                />
              </div>

              <button 
                type="submit" 
                disabled={loading} 
                className={`w-full py-3 ${theme.button} rounded-xl text-xs font-bold shadow-md transition-all flex items-center justify-center gap-2 uppercase tracking-wider cursor-pointer`}
              >
                {loading ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>กำลังตรวจสอบข้อมูล...</span>
                  </>
                ) : (
                  <>
                    <span>ถัดไป</span>
                    <ArrowRight className="w-4 h-4" />
                  </>
                )}
              </button>

              <div className="text-center text-xs text-[#450a0a]/70 pt-2 border-t border-[#D4AF37]/40 space-y-0.5">
                <p>สอบถามข้อมูลเพิ่มเติมผ่านเจ้าหน้าที่</p>
                <p>
                  LINE:{' '}
                  <a 
                    href="https://line.me/R/ti/p/@306fgwvw" 
                    target="_blank" 
                    rel="noopener noreferrer"
                    className="font-mono font-bold text-[#800000] underline transition-colors"
                  >
                    {siteConfig.line_contact}
                  </a>
                </p>
              </div>
            </form>
          )}

          {/* STEP 2: พิกัด GPS */}
          {step === 'gps' && (
            <div className="space-y-3">
              <div className="text-[11px] font-bold px-3 py-2.5 rounded-xl border border-[#D4AF37] bg-[#fffdf9] text-[#450a0a] flex items-center gap-2">
                <span className={`w-4 h-4 ${theme.badge} rounded-full flex items-center justify-center text-[9px] shrink-0 font-bold`}>2</span>
                <span>ระบุพิกัดตำแหน่ง GPS ปัจจุบัน ({phone})</span>
              </div>

              <div className="p-4 rounded-2xl border border-[#D4AF37]/70 bg-[#fffdf9] text-center space-y-3">
                <MapPin className="w-8 h-8 text-[#800000] mx-auto animate-pulse" />
                <p className="text-xs text-[#450a0a]/80">ระบบต้องการเข้าถึงพิกัดตำแหน่งของคุณเพื่อใช้ประกอบการอนุมัติสินเชื่อ</p>
                
                <div className="bg-[#F5F2EB] border border-[#D4AF37] p-3 rounded-xl text-left space-y-1.5 text-[11px] text-[#450a0a]">
                  <p className="font-bold flex items-center gap-1 text-[#800000]">
                    <AlertTriangle className="w-3.5 h-3.5 text-[#800000] shrink-0" />
                    <span>ทำไมบางครั้งถึงระบุพิกัดไม่ได้?</span>
                  </p>
                  <p className="opacity-90 leading-relaxed text-[#450a0a]/85">
1. เปิดเว็บผ่านแอป Facebook / LINE (ทำให้ระบบบล็อกพิกัด)<br/>
2. ปิดบริการระบุตำแหน่ง (Location) ในมือถือ<br/>
3. เผลอกดปฏิเสธสิทธิ์ (Block) บนเบราว์เซอร์
                  </p>
                  <p className="pt-1 font-semibold text-[#800000]">
                    👉 <b>วิธีแก้เบื้องต้น:</b> แนะนำให้คัดลอกลิงก์ไปเปิดในแอป **Google Chrome** หรือ **Safari** โดยตรงครับ
                  </p>
                </div>

                <div className="flex gap-2">
                  <button 
                    type="button" 
                    onClick={() => setStep('phone')} 
                    className="w-1/3 py-3 bg-[#F5F2EB] text-[#450a0a] border border-[#D4AF37] rounded-xl text-xs font-bold hover:bg-[#D4AF37]/25 transition-all cursor-pointer"
                  >
                    ย้อนกลับ
                  </button>
                  <button 
                    type="button"
                    onClick={handleGetLocation}
                    disabled={loading}
                    className={`w-2/3 py-3 ${theme.button} rounded-xl text-xs font-bold shadow-md flex items-center justify-center gap-2 uppercase tracking-wider cursor-pointer`}
                  >
                    {loading ? (
                      <>
                        <Loader2 className="w-4 h-4 animate-spin" />
                        <span>กำลังดึงพิกัด...</span>
                      </>
                    ) : (
                      <>
                        <MapPin className="w-4 h-4" />
                        <span>แชร์พิกัด GPS</span>
                      </>
                    )}
                  </button>
                </div>

                <div className="pt-2 border-t border-[#D4AF37]/40 space-y-2">
                  <p className="text-[11px] text-[#450a0a]/65">หากลองแล้วยังไม่ได้ สามารถใช้แอปถ่ายภาพพิกัดแทนได้</p>
                  <button 
                    type="button"
                    onClick={() => {
                      setLocation({ lat: null, lng: null, status: 'ลูกค้าใช้ภาพถ่ายหน้าบ้านแทนพิกัด GPS' });
                      setStep('form');
                    }}
                    className="w-full py-2.5 bg-[#F5F2EB] hover:bg-[#D4AF37]/25 border border-[#D4AF37] text-[#450a0a] rounded-xl text-xs font-bold transition-all cursor-pointer flex items-center justify-center gap-2"
                  >
                    <Upload className="w-4 h-4 text-[#800000]" />
                    <span>ข้ามพิกัด & ใช้แอปถ่ายภาพหน้าบ้านแทน</span>
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* STEP 3 & 4: กรอกข้อมูลฟอร์มหลัก */}
          {step === 'form' && (
            <form onSubmit={handlePreSubmitForm} className="space-y-2.5">
              <div className="text-[11px] font-bold px-3 py-2 rounded-xl border border-[#D4AF37] bg-[#fffdf9] text-[#450a0a] text-center">
                {isOldCustomer ? '👤 ข้อมูลลูกค้าเก่า (ไม่ต้องถ่ายรูปคู่บัตรซ้ำ เปลี่ยนธนาคารหรือเลขบัญชีได้ทันที)' : '✨ กรอกข้อมูลกู้ & แนบเอกสารสำคัญ'}
              </div>

              <div className="space-y-1">
                <label className="text-xs font-semibold text-[#450a0a] flex items-center gap-1.5">
                  <User className="w-3.5 h-3.5 text-[#800000] shrink-0" />
                  <span>ชื่อ-นามสกุลจริง <span className="text-[#800000]">*</span></span>
                </label>
                <input 
                  type="text" required placeholder="กรอกชื่อ-นามสกุล..."
                  value={formData.full_name} onChange={(e) => setFormData({...formData, full_name: e.target.value})}
                  className={`w-full ${theme.inputBg} border rounded-xl px-3 py-2.5 text-base outline-none font-bold text-[#450a0a]`}
                />
              </div>

              {!isOldCustomer && (
                <div className="space-y-1">
                  <label className="text-xs font-semibold text-[#450a0a] flex items-center gap-1.5">
                    <Globe className="w-3.5 h-3.5 text-[#800000] shrink-0" />
                    <span>ลิงค์ Facebook ส่วนตัว <span className="text-[#800000]">*</span></span>
                  </label>
                  <input 
                    type="url" required placeholder="https://www.facebook.com/yourname"
                    value={formData.facebook_link} onChange={(e) => setFormData({...formData, facebook_link: e.target.value})}
                    className={`w-full ${theme.inputBg} border rounded-xl px-3 py-2.5 text-base outline-none font-mono text-[#450a0a]`}
                  />
                </div>
              )}

              <div className="space-y-1">
                <label className="text-xs font-semibold text-[#450a0a] flex items-center gap-1.5">
                  <DollarSign className="w-3.5 h-3.5 text-[#800000] shrink-0" />
                  <span>ยอดเงินที่ต้องการกู้/ยืม <span className="text-[#800000]">*</span></span>
                </label>
                <input 
                  type="number" required placeholder="เช่น 3000"
                  value={formData.principal_amount} onChange={(e) => setFormData({...formData, principal_amount: e.target.value})}
                  className={`w-full ${theme.inputBg} border rounded-xl px-3 py-2.5 text-base font-bold outline-none font-mono text-[#450a0a]`}
                />
              </div>

              <div className="space-y-1">
                <label className="text-xs font-semibold text-[#450a0a] flex items-center gap-1.5 flex-wrap">
                  <Calendar className="w-3.5 h-3.5 text-[#800000] shrink-0" />
                  <span>กำหนดคืน <span className="text-[#800000]">*</span> <span className="text-[10px] opacity-75">(ต้องมากกว่าวันกู้)</span></span>
                </label>
                <div className="flex">
                  <input 
                    type="date"
                    required
                    min={formData.loan_date || ''}
                    value={formData.cycle_date}
                    onChange={(e) => setFormData({...formData, cycle_date: e.target.value})}
                    className="w-auto inline-block bg-white border border-[#D4AF37] rounded-xl px-4 py-2.5 text-base outline-none font-mono font-bold cursor-pointer text-[#450a0a] focus:border-[#800000] focus:ring-1 focus:ring-[#800000]"
                    style={{ colorScheme: 'light' }}
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <div className="space-y-1">
                  <label className="text-xs font-semibold text-[#450a0a] flex items-center gap-1.5">
                    <CreditCard className="w-3.5 h-3.5 text-[#800000] shrink-0" />
                    <span>ธนาคารรับเงิน (เปลี่ยนได้)</span>
                  </label>
                  <select
                    value={formData.bank_name} 
                    onChange={(e) => setFormData({...formData, bank_name: e.target.value})}
                    className="w-full bg-white text-[#450a0a] border border-[#D4AF37] rounded-xl px-3 py-2.5 text-base outline-none font-bold cursor-pointer focus:border-[#800000] focus:ring-1 focus:ring-[#800000]"
                  >
                    <option value="ธนาคารทหารไทยธนชาติ (TTB)">ธนาคารทหารไทยธนชาติ (TTB)</option>
                    <option value="ธนาคารกสิกรไทย (KBANK)">ธนาคารกสิกรไทย (KBANK)</option>
                    <option value="ธนาคารไทยพาณิชย์ (SCB)">ธนาคารไทยพาณิชย์ (SCB)</option>
                    <option value="ธนาคารกรุงไทย (KTB)">ธนาคารกรุงไทย (KTB)</option>
                    <option value="ธนาคารกรุงศรีอยุธยา (Krungsri)">ธนาคารกรุงศรีอยุธยา (Krungsri)</option>
                    <option value="ธนาคารเกียรตินาคินภัทร (KKP)">ธนาคารเกียรตินาคินภัทร (KKP)</option>
                    <option value="ธนาคารออมสิน (GSB)">ธนาคารออมสิน (GSB)</option>
                    <option value="ธ.ก.ส. (BAAC)">ธ.ก.ส. (BAAC)</option>
                    <option value="ธนาคารกรุงเทพ (BBL)">ธนาคารกรุงเทพ (BBL)</option>
                    <option value="พร้อมเพย์ (PromptPay)">พร้อมเพย์ (PromptPay)</option>
                    <option value="วอเลต">วอเลต (TrueMoney Wallet)</option>
                  </select>
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-semibold text-[#450a0a]">เลขบัญชี / พร้อมเพย์ <span className="text-[#800000]">*</span></label>
                  <input 
                    type="text" required placeholder="เลขบัญชี หรือเบอร์..."
                    value={formData.account_number} 
                    onChange={(e) => setFormData({...formData, account_number: e.target.value})}
                    className={`w-full ${theme.inputBg} border rounded-xl px-3 py-2.5 text-base font-mono font-bold outline-none text-[#450a0a]`}
                  />
                </div>
              </div>

              {!isOldCustomer ? (
                <div className="space-y-1 pt-1 border-t border-[#D4AF37]/40">
                  <label className="text-xs font-semibold text-[#450a0a] flex items-center gap-1.5">
                    <Upload className="w-3.5 h-3.5 text-[#800000] shrink-0" />
                    <span>แนบเอกสาร (บัตรประชาชน / ภาพถ่ายพิกัดหน้าบ้าน) <span className="text-[#800000]">*</span></span>
                  </label>
                  
                  <div className="border border-[#D4AF37] bg-[#fffdf9] rounded-xl p-2 flex items-center justify-between gap-2">
                    <label className={`px-2.5 py-1.5 ${theme.badge} rounded-lg text-xs font-bold cursor-pointer transition-all shrink-0`}>
                      เลือกไฟล์
                      <input 
                        type="file" required
                        accept="image/*"
                        onChange={(e) => setFile(e.target.files[0])}
                        className="hidden" 
                      />
                    </label>
                    <span className="text-xs text-[#450a0a]/65 truncate text-right flex-1">{file ? file.name : 'ไม่ได้เลือกไฟล์ใด'}</span>
                  </div>
                </div>
              ) : (
                <div className="bg-[#fffdf9] border border-[#D4AF37] p-2 rounded-xl text-xs text-[#800000] text-center font-bold">
                  ✅ ลูกค้าเก่า: ไม่ต้องถ่ายรูปคู่บัตรซ้ำ สามารถกดส่งคำขอได้ทันที
                </div>
              )}

              <div className="border border-[#D4AF37]/60 bg-[#fffdf9] p-2 rounded-xl text-[10px] text-[#450a0a]/80 leading-relaxed">
                💡 <strong>หมายเหตุ:</strong> "ข้าพเจ้ารับทราบว่าเงินกู้ยืมนี้ไม่ใช่รายได้ แต่เป็นเครดิตที่เอาไว้ใช้ในยามฉุกเฉิน..."
              </div>

              <button 
                type="submit"
                disabled={loading}
                className={`w-full py-3 ${theme.button} rounded-xl text-xs sm:text-sm font-bold shadow-md transition-all uppercase tracking-wider flex items-center justify-center gap-2 cursor-pointer`}
              >
                {loading && isOldCustomer ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>กำลังส่งคำขอ...</span>
                  </>
                ) : isOldCustomer ? (
                  <>
                    <span>ส่งคำขอกู้ทันที</span>
                    <ArrowRight className="w-4 h-4" />
                  </>
                ) : (
                  <>
                    <span>ถัดไป: ถ่ายภาพหน้าคู่บัตรประชาชน</span>
                    <Camera className="w-4 h-4" />
                  </>
                )}
              </button>

              <div className="text-center text-xs text-[#450a0a]/70 pt-2 border-t border-[#D4AF37]/40 space-y-0.5">
                <p>สอบถามข้อมูลเพิ่มเติมผ่านเจ้าหน้าที่</p>
                <p>
                  LINE:{' '}
                  <a 
                    href="https://line.me/R/ti/p/@306fgwvw" 
                    target="_blank" 
                    rel="noopener noreferrer"
                    className="font-mono font-bold text-[#800000] underline transition-colors"
                  >
                    {siteConfig.line_contact}
                  </a>
                </p>
              </div>
            </form>
          )}

        </div>
      </div>

      {/* ================= 🤖 พี่ลลิล (AI ผู้ช่วยแนะนำปัญหาหน้าบ้าน) ================= */}
      <div className="fixed bottom-4 right-4 z-50">
        {!chatOpen ? (
          <button
            onClick={() => setChatOpen(true)}
            className="bg-[#800000] hover:bg-[#450a0a] text-[#FFD700] p-3.5 rounded-full shadow-2xl flex items-center gap-2 transition-all transform hover:scale-105 cursor-pointer border-2 border-[#D4AF37] animate-bounce"
            title="ปรึกษาพี่ลลิล ผู้ช่วย AI"
          >
            <Bot className="w-6 h-6" />
            <span className="text-xs font-bold pr-1 hidden sm:inline">ปรึกษา "พี่ลลิล" AI</span>
          </button>
        ) : (
          <div className="bg-[#fffdf9] border border-[#D4AF37] rounded-3xl w-80 sm:w-96 h-[420px] shadow-2xl flex flex-col overflow-hidden text-[#450a0a] animate-in fade-in zoom-in duration-200">
            {/* Header แชท */}
            <div className="bg-[#800000] p-3.5 flex justify-between items-center border-b border-[#D4AF37]/50 text-[#FFD700]">
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-full bg-[#D4AF37]/20 flex items-center justify-center">
                  <Bot className="w-5 h-5 text-[#FFD700]" />
                </div>
                <div>
                  <h4 className="text-xs font-bold text-[#FFD700]">พี่ลลิล (AI ผู้ช่วยดูแลระบบ)</h4>
                  <p className="text-[10px] text-[#F5F2EB]/85">พร้อมช่วยเหลือตลอด 24 ชม.</p>
                </div>
              </div>
              <button 
                onClick={() => setChatOpen(false)}
                className="w-8 h-8 rounded-full bg-[#2b0505]/30 hover:bg-[#2b0505]/50 text-[#FFD700] flex items-center justify-center transition-all cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* กล่องข้อความแชท */}
            <div className="flex-1 p-3 overflow-y-auto space-y-2.5 text-xs bg-[#F5F2EB]">
              {chatMessages.map((msg, index) => (
                <div key={index} className={`flex ${msg.sender === 'user' ? 'justify-end' : 'justify-start'}`}>
                  <div className={`max-w-[80%] p-2.5 rounded-2xl leading-relaxed ${msg.sender === 'user' ? 'bg-[#800000] text-[#FFD700] rounded-br-none shadow-sm' : 'bg-[#fffdf9] text-[#450a0a] rounded-bl-none border border-[#D4AF37]/60 shadow-sm'}`}>
                    {msg.text}
                  </div>
                </div>
              ))}
              <div ref={chatMessagesEndRef} />
            </div>

            {/* ปุ่มคำถามยอดฮิตเบื้องต้น */}
            <div className="px-3 py-1.5 bg-[#F5F2EB] border-t border-[#D4AF37]/40 flex gap-1 overflow-x-auto no-scrollbar text-[10px]">
              <button onClick={() => setChatInput('กรอกเบอร์โทรยังไงคะ?')} className="bg-[#fffdf9] hover:bg-[#D4AF37]/25 text-[#450a0a] px-2.5 py-1 rounded-full whitespace-nowrap border border-[#D4AF37]/60 cursor-pointer">📱 กรอกเบอร์โทร?</button>
              <button onClick={() => setChatInput('ระบุพิกัด GPS ไม่ได้ทำไงดี?')} className="bg-[#fffdf9] hover:bg-[#D4AF37]/25 text-[#450a0a] px-2.5 py-1 rounded-full whitespace-nowrap border border-[#D4AF37]/60 cursor-pointer">📍 พิกัด GPS ไม่ได้?</button>
              <button onClick={() => setChatInput('ถ่ายรูปยืนยันตัวตนยังไงคะ?')} className="bg-[#fffdf9] hover:bg-[#D4AF37]/25 text-[#450a0a] px-2.5 py-1 rounded-full whitespace-nowrap border border-[#D4AF37]/60 cursor-pointer">📸 ถ่ายรูปสแกนหน้า?</button>
            </div>

            {/* ช่องพิมพ์ข้อความ */}
            <form onSubmit={handleSendChat} className="p-2.5 bg-[#fffdf9] border-t border-[#D4AF37]/50 flex gap-2">
              <input 
                type="text" 
                placeholder="พิมพ์ถามพี่ลลิลได้เลยค่ะ..."
                value={chatInput}
                onChange={(e) => setChatInput(e.target.value)}
                className="flex-1 bg-white border border-[#D4AF37] rounded-xl px-3 py-2 text-xs text-[#450a0a] outline-none placeholder-[#450a0a]/45 focus:border-[#800000]"
              />
              <button 
                type="submit" 
                className="bg-[#800000] hover:bg-[#450a0a] text-[#FFD700] border border-[#D4AF37] p-2.5 rounded-xl cursor-pointer transition-all flex items-center justify-center"
              >
                <Send className="w-4 h-4" />
              </button>
            </form>
          </div>
        )}
      </div>

      {/* ================= 📸 MODAL สแกนหน้าเต็มจอ ================= */}
      {scanModalOpen && !isOldCustomer && (
        <div className="fixed inset-0 bg-[#2b0505] z-50 flex flex-col items-center justify-between p-4 text-[#F5F2EB]">
          <div className="w-full max-w-md pt-4 text-center space-y-1">
            <h3 className="text-base font-black text-[#FFD700]">📸 ถ่ายภาพคู่บัตรประชาชน</h3>
            <p className="text-xs text-[#F5F2EB]/80">กรุณาถือบัตรประชาชนชิดใบหน้าให้เห็นชัดเจน ระบบจะจับภาพให้อัตโนมัติ</p>
            <div className="bg-[#800000]/80 border border-[#D4AF37]/60 py-1.5 px-3 rounded-full text-xs font-bold text-[#FFD700] inline-block mt-1 animate-pulse">
              {autoCaptureStatus}
            </div>
          </div>

          <div className="relative w-full flex-1 max-w-lg my-3 bg-black rounded-3xl overflow-hidden flex items-center justify-center shadow-2xl border border-[#D4AF37]/50">
            {!capturedImage ? (
              <video 
                ref={videoRef} 
                autoPlay 
                playsInline 
                className="w-full h-full object-cover" 
                style={{ transform: 'scaleX(-1)' }} 
              />
            ) : (
              <img src={capturedImage} alt="Captured ID Face" className="w-full h-full object-cover" />
            )}
            <canvas ref={canvasRef} className="hidden" />
          </div>

          <div className="w-full max-w-md pb-4 space-y-2">
            {!capturedImage ? (
              <button 
                type="button"
                onClick={triggerAutoCapture}
                className="w-full py-3.5 bg-[#800000] hover:bg-[#450a0a] text-[#FFD700] border border-[#D4AF37] font-bold rounded-2xl shadow-lg cursor-pointer flex items-center justify-center gap-2 text-sm tracking-wider uppercase"
              >
                <Camera className="w-5 h-5" /> กดถ่ายภาพทันที
              </button>
            ) : (
              <div className="flex gap-2">
                <button 
                  type="button"
                  onClick={startCamera}
                  className="flex-1 py-3.5 bg-[#450a0a] hover:bg-[#800000] text-[#F5F2EB] border border-[#D4AF37]/50 font-bold rounded-2xl shadow cursor-pointer flex items-center justify-center gap-2 text-xs"
                >
                  <RefreshCw className="w-4 h-4" /> ถ่ายใหม่
                </button>
                <button 
                  type="button"
                  disabled={loading}
                  onClick={handleFinalSubmit}
                  className="flex-1 py-3.5 bg-[#800000] hover:bg-[#450a0a] disabled:opacity-50 text-[#FFD700] border border-[#D4AF37] font-bold rounded-2xl shadow cursor-pointer flex items-center justify-center gap-2 text-xs"
                >
                  <CheckCircle className="w-4 h-4" /> {loading ? 'กำลังส่งข้อมูล...' : 'ยืนยันรูปนี้และส่งคำขอ'}
                </button>
              </div>
            )}

            <button 
              type="button"
              onClick={stopCamera}
              className="w-full py-2 bg-transparent hover:bg-[#800000]/30 text-[#F5F2EB]/70 hover:text-[#FFD700] rounded-xl text-xs transition-all cursor-pointer"
            >
              ยกเลิก / กลับไปแก้ไขฟอร์ม
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
