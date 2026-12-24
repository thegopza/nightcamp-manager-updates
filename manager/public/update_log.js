// ==========================================
// 📢 PMHEENC (NIGHTCAMP) UPDATE LOG & NOTIFICATION SYSTEM
// กฎการเขียน Update Log:
// 1. เขียนเฉพาะมุมมองผู้ใช้งานจริงเท่านั้น: "ทำอะไรได้บ้าง (ฟีเจอร์ใหม่)" และ "แก้อะไรบ้าง (ปรับปรุง/แก้บั๊ก)"
// 2. ห้ามใส่ชื่อไฟล์โค้ด ชื่อฟังก์ชัน ตัวแปร หรือศัพท์เทคนิคหลังบ้านเด็ดขาด
// 3. หากระบบไหนมีการเพิ่มหรือปรับปรุง UI ใหม่ ให้แนบภาพประกอบ UI (uiPreviews) แสดงใน Update Log Dialog เสมอ
// ==========================================

(function () {
  const UPDATE_LOGS = [
    {
      version: 'v2.3.296',
      date: '2026-12-24 09:00',
      type: 'patch',
      title: 'พบสาเหตุจริงที่จอติด Captcha ค้างข้ามชั่วโมง — ระบบ "กดปุ่ม" ไม่เคยโดนปุ่มเลยสักครั้ง',
      badge: 'FIX · กดปุ่มพลาดเงียบ ๆ มาตลอด',
      fixes: [
        'แก้สาเหตุหลักที่ทำให้จอติดหน้า "ยืนยันว่าคุณไม่ใช่บอท" ค้างยาวข้ามชั่วโมง (ตรวจพบจริง 3 จอ ค้าง 160, 377 และ 106 นาที) ทั้งที่ระบบรายงานว่ากดปุ่ม "ดำเนินการต่อ" ให้ตลอดเวลา',
        'สาเหตุ: ตอนจอถูกย่อเพื่อประหยัดเครื่อง พื้นที่แสดงผลของหน้าเกมจะเหลือสูงเพียง 151 จุด แต่กล่องยืนยันตัวตนสูงราว 253 จุด ทำให้ปุ่มทั้งสาม (ลองใหม่ / ดำเนินการต่อ / ยกเลิก) ตกอยู่ "นอก" พื้นที่แสดงผล ระบบจึงกดลงไปในที่ว่างซึ่งไม่มีปุ่มอยู่จริง แต่กลับรายงานกลับมาว่ากดสำเร็จทุกครั้ง จอเลยค้างไปเรื่อย ๆ โดยไม่มีใครรู้ว่าการกดไม่เคยได้ผล',
        'ตอนนี้ระบบจะตรวจสอบหลังกดทุกครั้งว่าจุดที่กดไปถึงตัวปุ่มจริงหรือไม่ ถ้าไม่ถึงจะเปลี่ยนไปสั่งกดที่ตัวปุ่มโดยตรงแทน ทำให้ปุ่มถูกกดได้แม้จอจะถูกย่อจนปุ่มหลุดออกนอกพื้นที่แสดงผล',
        'เพิ่มไม้ตายสุดท้าย: ถ้ากดจนครบรอบแล้วยังเข้าเกมไม่ได้ เพราะตัวตรวจบอทของผู้ให้บริการไม่ยอมสร้างหน้าต่างยืนยันขึ้นมาเลย (เกมจะตอบว่า "ยังต้องยืนยันก่อนเข้าเกม" ไม่ว่าจะกดกี่ครั้ง) ระบบจะโหลดหน้าเกมใหม่หนึ่งครั้งเพื่อสร้างตัวตรวจบอทขึ้นมาใหม่ — วิธีนี้กู้จอที่ค้าง 111 นาทีกลับมาได้จริง',
        'การโหลดหน้าใหม่จะเกิดเฉพาะเมื่อกดจนหมดทางแล้วเท่านั้น ไม่ใช่โหลดทิ้งตั้งแต่ต้นแบบเดิมที่ทำให้เสียสถานะการเชื่อมต่อในเกมไปเปล่า ๆ'
      ]
    },
    {
      version: 'v2.3.295',
      date: '2026-12-24 08:20',
      type: 'patch',
      title: 'จอที่ตั้งอยู่ในวงเน็ตบ้านอยู่แล้ว ติด Captcha ค้างข้ามชั่วโมงเพราะระบบกู้คืนข้ามไปเฉย ๆ',
      badge: 'FIX · จอในวงเน็ตบ้านไม่เคยถูกกดให้',
      fixes: [
        'แก้อาการจอที่ถูกตั้งค่าให้อยู่ในวงเน็ตบ้านถาวร ติดหน้า "ยืนยันว่าคุณไม่ใช่บอท" แล้วค้างยาวข้ามชั่วโมง (พบจริงรายหนึ่งค้าง 140 นาที) โดยระบบกู้คืนไม่กดปุ่ม "ดำเนินการต่อ" ให้เลยแม้แต่ครั้งเดียว',
        'สาเหตุ: วิธีกู้คืนเดิมมีไม้ตายเดียวคือย้ายจอเข้าวงเน็ตบ้าน พอเจอจอที่อยู่ในวงเน็ตบ้านอยู่แล้วก็ถือว่าไม่มีอะไรให้ทำ แล้วเลิกยุ่งทันที ทั้งที่จอนั้นยังต้องการให้กดปุ่มผ่านด่านอยู่',
        'ตอนนี้ถ้าจออยู่ในวงเน็ตบ้านอยู่แล้ว ระบบจะข้ามเฉพาะขั้นตอนย้ายเน็ต แล้วกดปุ่ม "ดำเนินการต่อ" ให้อยู่กับที่จนกว่าจะเข้าเกมสำเร็จ โดยไม่ไปแย่งช่องกู้คืนของจออื่นและไม่ต้องย้ายอะไรกลับ',
        'ทำให้ช่องกู้คืนที่มีจำกัดถูกสงวนไว้ให้จอที่ต้องย้ายเน็ตจริง ๆ จอที่อยู่วงบ้านอยู่แล้วได้รับการกดให้ขนานกันไปโดยไม่ต้องเข้าคิว'
      ]
    },
    {
      version: 'v2.3.294',
      date: '2026-12-24 01:50',
      type: 'patch',
      title: 'จอติด Captcha ค้างยาวทั้งที่ไม่มีจอไหนแย่งคิว — ใส่ตัวปลดล็อกอัตโนมัติกันค้างถาวรทุกกรณี',
      badge: 'FIX · กันระบบกู้คืนค้างถาวร',
      fixes: [
        'แก้อาการจอติดหน้า "ยืนยันว่าคุณไม่ใช่บอท" ค้างยาวเกิน 10 นาทีโดยระบบกู้คืนไม่แตะเลย ทั้งที่เป็นจอเดียวที่ติดและช่องกู้คืนว่างทั้งหมด (ไม่มีอะไรแย่งคิวสักอย่าง)',
        'สาเหตุ: ตัวจองคิวกู้คืนของจอนั้นค้างสถานะ "กำลังกู้คืนอยู่" ไว้ แต่ไม่มีงานกู้คืนทำงานจริง พอค้างแล้วระบบจะข้ามจอนั้นทั้งสองทาง คือทั้งไม่กดปุ่มลองใหม่ให้ และไม่ย้ายเข้าเน็ตบ้านให้ กลายเป็นจอนิ่งสนิทจนกว่าจะปิด-เปิดตัวจัดการใหม่',
        'เลิกไล่ปิดทีละสาเหตุแล้วเปลี่ยนมาใส่ตัวกันค้างที่ครอบทุกกรณี: สถานะจองคิวกู้คืนจะมีอายุไม่เกิน 4 นาที (นานกว่ารอบกู้คืนเต็ม ๆ ที่ใช้จริงราว 2 นาทีครึ่ง) ถ้าเกินนี้แปลว่าค้างแน่นอน ระบบจะปลดให้เองอัตโนมัติแล้วกลับมากู้จอนั้นใหม่ทันที',
        'ครอบคลุมสถานะค้างที่เกิดขึ้นก่อนอัปเดตนี้ด้วย จอที่ค้างอยู่แล้วจะถูกปลดและกู้คืนให้เองทันทีที่อัปเดตติดตั้งเสร็จ โดยไม่ต้องปิด-เปิดตัวจัดการ',
        'ผลลัพธ์: จอที่ติด Captcha จะถูกวนกู้ซ้ำเรื่อย ๆ จนเข้าเกมได้สำเร็จเสมอ ไม่มีกรณีที่ระบบเลิกยุ่งกับจอนั้นไปตลอดกาลอีกต่อไป'
      ]
    },
    {
      version: 'v2.3.293',
      date: '2026-12-24 01:35',
      type: 'major',
      title: 'เลิกบอกให้ไปกดยืนยันเอง — สถานะ Captcha เปลี่ยนเป็นบอกความคืบหน้าของระบบอัตโนมัติแทน',
      badge: 'UI ใหม่ · สถานะ Captcha บอกว่าระบบทำให้อยู่',
      features: [
        'เปลี่ยนสถานะบนการ์ดจอจาก "ติด Captcha (รอคนยืนยัน)" ที่สั่งให้ไปกดเองบนหน้าจอเกม มาเป็นข้อความที่บอกว่าระบบกำลังจัดการให้อยู่ เพราะตอนนี้มีตัวผ่านด่านตรวจบอทอัตโนมัติทำงานเต็มรูปแบบแล้ว',
        'สถานะจะไล่ระดับตามเวลาที่ติดจริง ทำให้รู้ได้ทันทีว่าระบบถึงขั้นไหนแล้ว: ช่วง 0–3 นาทีขึ้น "กำลังผ่าน Captcha อัตโนมัติ" (ระบบกดยืนยันให้เอง), เกิน 3 นาทีขึ้น "กำลังสลับ IP ผ่าน Captcha" พร้อมนับนาที (ระบบย้ายจอเข้าเน็ตบ้านแล้วจะย้ายกลับให้เอง), เกิน 10 นาทีจึงค่อยขึ้นเตือน "ติด Captcha นานผิดปกติ"',
        'คำอธิบายใต้สถานะเปลี่ยนตามไปด้วย จากเดิม "กรุณากดยืนยันบนหน้าจอเกม" เป็น "ระบบกำลังกดยืนยันว่าไม่ใช่บอทให้เอง ไม่ต้องทำอะไร" และจะแนะนำให้เข้าไปดูเองก็ต่อเมื่อติดนานเกิน 15 นาทีเท่านั้น',
        'ตัวนับเวลาเริ่มจับใหม่ทุกครั้งที่หน้าต่างยืนยันเปิดขึ้น และล้างทันทีที่ผ่านด่านได้ ทำให้ตัวเลขนาทีบนการ์ดตรงกับเวลาที่ติดอยู่จริงเสมอ'
      ],
      uiPreviews: [
        {
          label: 'UI ใหม่ · สถานะ Captcha บอกความคืบหน้าอัตโนมัติ',
          title: 'สถานะบนการ์ดจอขณะติดหน้ายืนยันว่าไม่ใช่บอท',
          desc: 'ดูที่แถบสถานะบนการ์ดจอได้เลยว่าระบบถึงขั้นไหน — เขียวคือกำลังกดยืนยันให้เอง, ฟ้าคือกำลังสลับเข้าเน็ตบ้านพร้อมนับนาที, เหลืองคือติดนานผิดปกติจึงค่อยเข้าไปดูเอง ไม่มีข้อความสั่งให้ไปกดเองตั้งแต่วินาทีแรกอีกต่อไป',
          img: 'assets/updates/captcha_auto_label_v23293.svg',
          mockupHtml: `
            <div style="background:linear-gradient(135deg,#0f172a,#1e293b);border:1px solid #34d399;border-radius:14px;padding:16px;font-family:Prompt,Segoe UI,sans-serif;">
              <div style="display:inline-block;background:linear-gradient(90deg,#34d399,#22d3ee);color:#0f172a;font-size:12px;font-weight:700;padding:5px 12px;border-radius:7px;margin-bottom:14px;">สถานะ Captcha แบบใหม่ · บอกว่าระบบทำให้อยู่</div>
              <div style="color:#94a3b8;font-size:12px;margin:4px 0 6px;">เดิม — ข้อความสั่งให้คนไปกดเอง</div>
              <div style="background:#1b1222;border:1px solid #f87171;border-radius:10px;padding:10px 12px;display:flex;align-items:center;gap:12px;flex-wrap:wrap;">
                <span style="background:rgba(127,29,29,.65);color:#fecaca;font-size:13px;font-weight:600;padding:5px 14px;border-radius:13px;">🤖 ติด Captcha (รอคนยืนยัน)</span>
                <span style="color:#f87171;font-size:11.5px;">กรุณากดยืนยันบนหน้าจอเกม ← ทั้งที่ระบบกดให้เองอยู่</span>
              </div>
              <div style="border-top:1px dashed #334155;margin:14px 0 8px;"></div>
              <div style="color:#94a3b8;font-size:12px;margin-bottom:8px;">ใหม่ — เปลี่ยนตามเวลาที่ติด บอกความคืบหน้าจริง</div>
              <div style="background:#0b1f1a;border:1px solid #34d399;border-radius:10px;padding:10px 12px;display:flex;align-items:center;gap:12px;flex-wrap:wrap;margin-bottom:8px;">
                <span style="background:rgba(6,95,70,.7);color:#a7f3d0;font-size:13px;font-weight:600;padding:5px 14px;border-radius:13px;">🤖 กำลังผ่าน Captcha อัตโนมัติ...</span>
                <span style="color:#6ee7b7;font-size:11.5px;">0–3 นาที · ระบบกดยืนยันให้เอง ไม่ต้องทำอะไร</span>
              </div>
              <div style="background:#0b1a26;border:1px solid #38bdf8;border-radius:10px;padding:10px 12px;display:flex;align-items:center;gap:12px;flex-wrap:wrap;margin-bottom:8px;">
                <span style="background:rgba(7,89,133,.7);color:#bae6fd;font-size:13px;font-weight:600;padding:5px 14px;border-radius:13px;">🔄 กำลังสลับ IP ผ่าน Captcha (4 นาที)</span>
                <span style="color:#7dd3fc;font-size:11.5px;">3–10 นาที · ย้ายเข้าเน็ตบ้านแล้วย้ายกลับให้เอง</span>
              </div>
              <div style="background:#241a05;border:1px solid #fbbf24;border-radius:10px;padding:10px 12px;display:flex;align-items:center;gap:12px;flex-wrap:wrap;">
                <span style="background:rgba(120,53,15,.75);color:#fde68a;font-size:13px;font-weight:600;padding:5px 14px;border-radius:13px;">⚠️ ติด Captcha นานผิดปกติ (12 นาที)</span>
                <span style="color:#fcd34d;font-size:11.5px;">เกิน 10 นาที · ค่อยเข้าไปดูเองถ้าเกิน 15 นาที</span>
              </div>
            </div>
          `
        }
      ]
    },
    {
      version: 'v2.3.292',
      date: '2026-12-24 01:25',
      type: 'patch',
      title: 'แก้จอที่ติด Captcha แล้วนิ่งสนิทถาวร — ระบบกู้คืนอัตโนมัติข้ามจอนั้นไปตลอดกาลโดยไม่กลับมาแตะอีกเลย',
      badge: 'FIX · จอค้าง Captcha ไม่ถูกกู้คืน',
      fixes: [
        'แก้บั๊กสำคัญที่ทำให้บางจอติดหน้า "ยืนยันว่าคุณไม่ใช่บอท" แล้วนิ่งสนิทข้ามคืนโดยระบบกู้คืนอัตโนมัติไม่แตะเลยสักครั้ง (ไม่กดลองใหม่ ไม่ย้ายเน็ตบ้าน ไม่กดดำเนินการต่อ) ทั้งที่จอข้าง ๆ ที่อาการเหมือนกันกลับถูกกู้คืนได้ปกติ',
        'สาเหตุ: เมื่อระบบกู้คืนเริ่มจองจอไว้แล้วแต่ต้องยกเลิกกลางคัน (เช่น จอนั้นบังเอิญอยู่ในวงเน็ตบ้านอยู่แล้ว, หน้าต่างเกมเพิ่งหลุดการเชื่อมต่อชั่วขณะ, หรือยังไม่ได้ตั้งค่าวงเน็ตบ้านกู้คืนไว้) ระบบจะปล่อยจอนั้นค้างสถานะ "กำลังกู้คืนอยู่" ไว้ถาวร ทำให้ทั้งระบบกดลองใหม่อัตโนมัติและระบบย้ายเน็ตบ้านมองข้ามจอนั้นตลอดไป และไม่มีอะไรมาล้างสถานะให้อีกเลยจนกว่าจะปิด-เปิดตัวจัดการใหม่',
        'ตอนนี้ทุกเส้นทางที่ระบบกู้คืนยกเลิกกลางคันจะคืนสถานะจอให้พร้อมกู้คืนรอบใหม่เสมอ จอที่ติด Captcha จึงถูกวนกลับมากู้ซ้ำได้เรื่อย ๆ จนกว่าจะเข้าเกมสำเร็จ'
      ]
    },
    {
      version: 'v2.3.291',
      date: '2026-12-24 01:10',
      type: 'patch',
      title: 'กู้จอค้างหน้า Captcha ที่วิดเจ็ตโหลดค้าง (ยังไม่ขึ้นข้อความ "โหลดตัวตรวจบอทไม่ได้") ภายใน 3 นาที',
      badge: 'AUTO-RECOVER · Captcha ค้าง 3 นาที',
      fixes: [
        'เพิ่มการกู้จอที่ค้างหน้า Captcha แบบที่วิดเจ็ต Cloudflare โหลดค้างอยู่ (ไม่มีข้อความ "โหลดตัวตรวจบอทไม่ได้" ขึ้น จึงไม่มีปุ่ม "ลองใหม่" ให้กด) — เดิมระบบกู้คืนอัตโนมัติรอเฉพาะเมื่อโมดอลขึ้นข้อความแจ้งโหลดด่านล้มเหลวเท่านั้น ทำให้จอที่วิดเจ็ตค้างเงียบ ๆ (บอทรายงานสถานะ "ติด Captcha (รอคนยืนยัน)" ตลอด) ติดถาวรโดยไม่ถูกย้าย IP กู้คืน',
        'ตั้งเวลารอ 3 นาทีสำหรับ Captcha ค้าง (สั้นกว่าหน้าล็อกอิน/สมัคร 10 นาทีเพราะ Captcha ควรผ่านภายในไม่กี่วินาที): ถ้าจอยังอยู่ในสถานะ "ติด Captcha" เกิน 3 นาที ระบบจะบังคับย้ายเข้าเน็ตบ้านและกดปุ่ม "ดำเนินการต่อ" ให้เองอัตโนมัติไม่ว่า CF จะขึ้นปุ่มหรือไม่',
        'ครอบคลุมกรณีจอที่ค้างข้ามคืนที่บอทรายงาน captchaModalOpen=true แต่ widget ของ Cloudflare ไม่เคยผ่านไปถึงสถานะโหลดด่านล้มเหลวเพื่อให้ระบบกดปุ่มรีเฟรช'
      ]
    },
    {
      version: 'v2.3.290',
      date: '2026-12-24 01:00',
      type: 'patch',
      title: 'กู้จอค้าง Captcha — ตัดขั้นตอนรีโหลดหน้าเกมออก กดดำเนินการต่อบนโมดอลเดิมโดยตรง',
      badge: 'AUTO-RECOVER · ไม่รีเฟรชหน้าเกมแล้ว',
      fixes: [
        'เอาขั้นตอนรีเฟรชหน้าเกม (รีโหลดครั้งเดียวหลังย้ายเข้าเน็ตบ้าน) ออกจากระบบกู้จอค้าง Captcha — ตอนนี้ระบบย้ายจอเข้าเน็ตบ้าน → รอ 2.5 วินาทีให้เน็ตใหม่ปรับทาง → กดปุ่ม "ดำเนินการต่อ" บนโมดอลเดิมโดยตรง → โมดอลปิด → เกมยืนยันผ่านด่าน CAPTCHA รอบต่อไปอัตโนมัติบน IP บ้าน',
        'ลดเวลากู้คืนต่อจอและไม่ทำให้หน้าเกมหลุดเซสชันสด (การเชื่อมต่อในเกม, แคชรายชื่อตัวละคร, สถานะการเชื่อมต่อ) ระหว่างกระบวนการกู้คืน',
        'สอดคล้องกับวิธีกู้คืนด้วยมือของผู้ใช้: คนทั่วไปแก้โดยสลับ IP แล้วกด "ดำเนินการต่อ" ไม่ได้รีเฟรชหน้าเกม'
      ]
    },
    {
      version: 'v2.3.289',
      date: '2026-12-23 18:05',
      type: 'feature',
      title: 'อัปเกรด Newรวมเงิน (Beta): เลือกตัวรับเงินข้ามเครื่องในบัญชีเดียวกันได้แล้ว (รองรับทั้งตลาดกลางและเดลตรง)',
      badge: 'Newรวมเงิน · รับเงินข้ามเครื่อง',
      features: [
        'เพิ่มตัวกรองเครื่องในหน้าต่างเลือกตัวรับเงิน: เลือกดูได้ทั้ง "🖥️ ทุกเครื่อง", "💻 เครื่องนี้", "🌐 เครื่องอื่นในบัญชีเดียวกัน" หรือกดเลือกดูเฉพาะเครื่องที่เชื่อมต่ออยู่ พร้อมปุ่ม "🔄 โหลดเครื่องอื่น" เพื่ออัปเดตรายชื่อตัวละครล่าสุดได้ทันที',
        'รองรับการเลือกตัวรับเงินจากเครื่องอื่นภายใต้บัญชีผู้ใช้งานเดียวกันได้หลายตัวพร้อมกัน โดยจะแสดงป้ายชื่อเครื่องปลายทาง 🌐, เซิร์ฟเวอร์, สถานะออนไลน์, ยอดเงินติดตัว/คลังร่วม, ภาษี VIP/Free และจำนวนช่องตลาดไว้ชัดเจนทั้งในแถบตัวรับด้านบนและหน้าต่างเลือก',
        'รองรับการโอนเงินข้ามเครื่องครบทุกโหมด (ทยอยดึงผ่านตลาดกลาง, โหมด Burst และโหมดเดลตรง) พร้อมแสดงป้ายชื่อเครื่องปลายทางกำกับในไทม์ไลน์การทำงานสด ตารางสรุปแยกตัวรับ และประวัติการโอนเงิน',
        'เพิ่มแถบแจ้งเตือนสถานะอัตโนมัติเมื่อยังไม่ได้เข้าสู่ระบบบัญชีผู้ใช้งาน หรือยังไม่พบเครื่องอื่นที่ออนไลน์ และขึ้นป้ายเตือน "⚠️ เครื่องนี้ยังไม่อัปเดต" พร้อมปิดปุ่มเลือกชั่วคราวสำหรับเครื่องปลายทางที่ยังเป็นเวอร์ชันเก่า'
      ],
      fixes: [
        'ปรับการนับจำนวนตัวรับเงินและสูตรจำลองภาษีเฉลี่ยให้รวมตัวรับข้ามเครื่องที่เลือกไว้อย่างถูกต้อง พร้อมแยกแสดงจำนวนตัวรับข้ามเครื่องในแถบด้านบนและสรุปภาพรวม',
        'ค้นหาตัวรับเงินในหน้าต่างเลือกได้ด้วยชื่อเครื่องปลายทางแล้ว ช่วยให้จัดการหลายเครื่องหลายตัวละครได้ง่ายและรวดเร็วขึ้น'
      ],
      uiPreviews: [
        {
          label: 'Newรวมเงิน · ตัวรับข้ามเครื่อง',
          title: 'หน้าเลือกตัวรับเงินข้ามเครื่อง & ไทม์ไลน์โอนเงินพร้อมป้ายชื่อเครื่อง',
          desc: 'กรองดูตัวละครแยกตาม "เครื่องนี้ / เครื่องอื่นในบัญชีเดียวกัน" พร้อมป้ายชื่อเครื่อง 🌐 แสดงชัดเจนในแถบตัวรับด้านบน หน้าเลือก ไทม์ไลน์สด และประวัติการโอน',
          img: 'assets/updates/stealth_cross_machine_v23289.svg',
          mockupHtml: `
            <div style="background:#0b1324;border:1px solid rgba(56,189,248,0.45);border-radius:10px;padding:12px;color:#f1f5f9;font-size:12px;">
              <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;margin-bottom:9px;flex-wrap:wrap;">
                <span style="background:linear-gradient(135deg,#059669,#0284c7);border-radius:7px;padding:4px 10px;font-weight:700;color:#fff;">🛡️ Newรวมเงิน · รับเงินข้ามเครื่อง</span>
                <span style="background:rgba(14,165,233,0.18);border:1px solid rgba(56,189,248,0.55);color:#7dd3fc;border-radius:999px;padding:2px 9px;font-size:10.5px;font-weight:700;">🌐 ออนไลน์ 2 เครื่อง</span>
              </div>
              <div style="display:flex;gap:5px;flex-wrap:wrap;margin-bottom:9px;font-size:10.5px;">
                <span style="background:#1e293b;border:1px solid #475569;color:#cbd5e1;border-radius:999px;padding:2px 8px;font-weight:700;">🖥️ ทุกเครื่อง (12)</span>
                <span style="background:#1e293b;border:1px solid #475569;color:#cbd5e1;border-radius:999px;padding:2px 8px;font-weight:700;">💻 เครื่องนี้ (7)</span>
                <span style="background:rgba(14,165,233,0.28);border:1px solid #38bdf8;color:#e0f2fe;border-radius:999px;padding:2px 8px;font-weight:700;">🌐 เครื่องอื่นในบัญชีเดียวกัน (5)</span>
                <span style="background:#0284c7;color:#fff;border-radius:6px;padding:2px 8px;font-weight:700;">🔄 โหลดเครื่องอื่น</span>
              </div>
              <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;background:rgba(14,165,233,0.14);border:1px solid rgba(56,189,248,0.55);border-radius:8px;padding:8px 10px;margin-bottom:6px;flex-wrap:wrap;">
                <div>
                  <span style="font-weight:800;color:#f8fafc;">🟢 MoonVault Lv.99</span>
                  <span style="margin-left:5px;background:rgba(14,165,233,0.24);border:1px solid rgba(56,189,248,0.6);color:#7dd3fc;border-radius:999px;padding:1px 7px;font-size:10px;font-weight:700;">🌐 เครื่องหลัก</span>
                  <div style="font-size:10.5px;color:#94a3b8;margin-top:2px;">VIP 10% · 10 ช่อง · เงินติดตัว <b style="color:#fde68a;">4,280,000 g</b></div>
                </div>
                <span style="background:rgba(239,68,68,0.22);border:1px solid rgba(248,113,113,0.55);color:#fca5a5;border-radius:6px;padding:2px 8px;font-size:10px;font-weight:700;">✓ เลือกแล้ว · นำออก</span>
              </div>
              <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;background:rgba(15,23,42,0.85);border:1px dashed rgba(251,191,36,0.45);border-radius:8px;padding:7px 10px;font-size:10.5px;flex-wrap:wrap;">
                <span style="color:#cbd5e1;">🟢 OldReceiver · <b style="color:#fde68a;">⚠️ เครื่องนี้ยังไม่อัปเดต</b></span>
                <span style="background:#334155;color:#94a3b8;border-radius:6px;padding:2px 8px;font-weight:700;font-size:10px;">ยังไม่อัปเดต</span>
              </div>
            </div>
          `
        }
      ]
    },
    {
      version: 'v2.3.288',
      date: '2026-12-23 13:40',
      type: 'feature',
      title: 'อัปเกรดแท็บตลาดกลาง: แดชบอร์ดวิเคราะห์ยอดขาย ประวัติขายและยกเลิกรวมทุกจอ จัดการของขายไม่ออกในคลิกเดียว และหมุนขายชิ้นอื่นอัตโนมัติ',
      badge: 'MARKET · วิเคราะห์ยอดขาย & หมุนของขาย',
      features: [
        'เพิ่มมุมมองใหม่ "📊 ภาพรวม & วิเคราะห์" ในแท็บตลาดกลาง สรุปยอดขายสุทธิหลังหักภาษี อัตราขายออก จำนวนยกเลิกและหมดเวลา ค่ามัดจำ 2% ที่เสียไป ไอเทมขายดีที่สุด และไอเทมที่ยกเลิกเปลืองค่ามัดจำที่สุด แยกดูได้ทั้ง วันนี้ / 24 ชม. / 7 วัน / 30 วัน / ทั้งหมด พร้อมกรองตามเซิร์ฟเวอร์และหมวดหมู่',
        'เพิ่มสรุปแยกตามหมวดหมู่ (อาวุธ ชุดเกราะ ประดับ การ์ด รูน วัตถุดิบ ยา) และตารางวิเคราะห์รายไอเทมพร้อมป้ายเตือน "⚠️ ยกเลิกซ้ำบ่อย · แนะนำเอาออก" ให้ติ๊กเลือกหลายรายการแล้วกด "ปิดกฎขายทุกจอ" หรือ "เอาออกจากรายการขายทุกจอ" (เลือกถอนของที่วางขายอยู่ด้วยได้) ในคลิกเดียว',
        'เพิ่มมุมมองใหม่ "📜 ประวัติขาย & ยกเลิก (ทุกจอ)" รวมประวัติของทุกตัวละครไว้ที่เดียว กรองเฉพาะที่ขายออกแล้ว / ยกเลิกหรือถอนคืน / หมดเวลา / กำลังวางขาย กรองตามช่วงเวลา หมวดหมู่ ตัวละคร ค้นหาชื่อ พร้อมแถบสรุปยอดรวมตามเงื่อนไขที่กรองและปุ่มส่งออกไฟล์ตาราง',
        'เพิ่มการตั้งค่า "พักของที่ยกเลิกขายไม่ออกแล้วหมุนไปขายชิ้นอื่นก่อน" ในแถบตั้งค่าตลาดกลางส่วนกลาง เลือกเวลาพักได้ตั้งแต่ 30 ถึง 360 นาที และเลือกหยุดพักอัตโนมัติเมื่อยกเลิกซ้ำครบ 3 / 5 / 10 รอบได้ เพื่อลดการเสียค่ามัดจำ 2% ซ้ำซาก'
      ],
      fixes: [
        'แก้ปัญหาบอทนำของที่ขายไม่ออกเดิมกลับไปตั้งขายซ้ำวนลูปจนเสียค่ามัดจำ 2% และบังช่องวางขายของชิ้นอื่นที่ขายออกง่ายกว่า',
        'เก็บบันทึกประวัติการขาย การยกเลิก และการหมดเวลาแยกไว้ถาวร ทำให้ตัวเลขยอดขายและค่ามัดจำที่เสียไปไม่หายแม้เปลี่ยนหน้าหรือรีสตาร์ทโปรแกรมจัดการ'
      ],
      uiPreviews: [
        {
          label: 'MARKET · แดชบอร์ด & ประวัติรวม',
          title: 'หน้าวิเคราะห์ยอดขาย ประวัติรวมทุกจอ & จัดการของขายไม่ออก',
          desc: 'ดูภาพรวมยอดขายสุทธิ ค่ามัดจำที่เสียไป แยกตามหมวดหมู่ คัดกรองประวัติรวมทุกตัวละคร และปิดหรือเอาของขายไม่ออกออกจากรายการขายทุกจอได้ในคลิกเดียว',
          img: 'assets/updates/market_analytics_v23288.svg',
          mockupHtml: `
            <div style="background:#0b1324;border:1px solid rgba(56,189,248,0.45);border-radius:10px;padding:12px;color:#f1f5f9;font-size:12px;">
              <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;margin-bottom:9px;flex-wrap:wrap;">
                <span style="background:linear-gradient(135deg,#0284c7,#4f46e5);border-radius:7px;padding:4px 10px;font-weight:700;color:#fff;">📊 ตลาดกลาง · ภาพรวม &amp; วิเคราะห์</span>
                <span style="background:rgba(16,185,129,0.16);border:1px solid rgba(52,211,153,0.45);color:#6ee7b7;border-radius:999px;padding:2px 9px;font-size:10.5px;font-weight:700;">♻️ หมุนของขายอัตโนมัติ</span>
              </div>
              <div style="display:grid;grid-template-columns:repeat(4,1fr);gap:6px;margin-bottom:9px;font-size:10.5px;">
                <div style="background:#111c33;border:1px solid rgba(16,185,129,0.4);border-radius:7px;padding:6px 8px;"><div style="color:#94a3b8;">ขายออกสุทธิ</div><strong style="color:#34d399;font-size:12.5px;">+1,482,500 z</strong></div>
                <div style="background:#111c33;border:1px solid rgba(56,189,248,0.4);border-radius:7px;padding:6px 8px;"><div style="color:#94a3b8;">อัตราขายออก</div><strong style="color:#7dd3fc;font-size:12.5px;">74.2%</strong></div>
                <div style="background:#111c33;border:1px solid rgba(245,158,11,0.4);border-radius:7px;padding:6px 8px;"><div style="color:#94a3b8;">ยกเลิก/หมดเวลา</div><strong style="color:#fbbf24;font-size:12.5px;">49 รายการ</strong></div>
                <div style="background:#2a121b;border:1px solid rgba(244,63,94,0.45);border-radius:7px;padding:6px 8px;"><div style="color:#fda4af;">มัดจำ 2% ที่เสีย</div><strong style="color:#fb7185;font-size:12.5px;">-84,200 z</strong></div>
              </div>
              <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;background:rgba(127,29,29,0.28);border:1px solid rgba(248,113,113,0.45);border-radius:7px;padding:7px 9px;font-size:11px;flex-wrap:wrap;">
                <span style="color:#fecaca;">⚠️ <b>การ์ดขายไม่ออก</b> · ยกเลิกซ้ำบ่อย (11 รอบ · แนะนำเอาออก)</span>
                <div style="display:flex;gap:5px;">
                  <span style="background:#334155;color:#f8fafc;border-radius:5px;padding:2px 7px;font-weight:700;font-size:10px;">⏸️ ปิดทุกจอ</span>
                  <span style="background:#991b1b;color:#fecaca;border-radius:5px;padding:2px 7px;font-weight:700;font-size:10px;">🗑️ เอาออก</span>
                  <span style="background:#0c4a6e;color:#bae6fd;border-radius:5px;padding:2px 7px;font-weight:700;font-size:10px;">📜 ประวัติ</span>
                </div>
              </div>
            </div>
          `
        }
      ]
    },
    {
      version: 'v2.3.287',
      date: '2026-12-23 11:32',
      type: 'feature',
      title: 'เพิ่มตัวเลือกโหมดเก็บของดรอปใน Upgrade BOT AI (ตีก่อนแล้วเก็บ / เก็บทันที / ไม่เดินเก็บ)',
      badge: 'UPGRADE AI · โหมดเก็บของดรอป',
      features: [
        'เพิ่มเมนู "🎒 ของดรอป" ไว้ใต้หัวข้อ Upgrade BOT AI ทั้งในหน้าต่างควบคุมส่วนกลาง หน้าจอบอท และหน้าต่างในเกม',
        'เลือกได้ครบ 3 โหมดเหมือนในตัวเกม: "⚔️ ตีก่อนแล้วเก็บ", "⚡ เก็บทันที" และ "🚫 ไม่เดินเก็บ"',
        'รองรับการซิงค์สองทางอัตโนมัติ: กดเปลี่ยนจากเมนูของเกมโดยตรง หรือจากหน้าจัดการ บอทจะจำค่าล่าสุดไว้และไม่บังคับเด้งกลับเป็น "ตีก่อนแล้วเก็บ" อีก'
      ],
      fixes: [
        'แก้ปัญหาผู้ใช้งานปรับ "ไม่เดินเก็บ" หรือ "เก็บทันที" ในเกมแล้วบอทเด้งกลับเป็น "ตีก่อนแล้วเก็บ" เองระหว่างฟาร์ม',
        'แก้ปัญหาตัวละครยังเดินตามเก็บของดรอปแม้ตั้ง "ไม่เดินเก็บ" ไว้ (ยังคงเก็บอัตโนมัติชั่วคราวเฉพาะช่วงฉุกเฉินเมื่อเงินหมดและต้องฟื้นตัวเท่านั้น แล้วคืนค่าเดิมทันทีหลังจบ)'
      ],
      uiPreviews: [
        {
          title: 'Upgrade BOT AI: เมนูเลือกโหมดของดรอป 3 แบบ',
          img: 'assets/updates/upgrade_ai_loot_mode_v23287.svg',
          mockupHtml: `
            <div style="background:#0f172a;border:1px solid rgba(56,189,248,0.45);border-radius:10px;padding:12px;color:#f1f5f9;font-size:12px;">
              <div style="font-weight:700;color:#7dd3fc;margin-bottom:8px;">🧠 Upgrade BOT AI</div>
              <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;background:rgba(8,47,73,0.55);border:1px solid rgba(56,189,248,0.5);border-radius:8px;padding:7px 9px;margin-bottom:8px;">
                <span style="color:#bae6fd;font-weight:700;white-space:nowrap;">🎒 ของดรอป:</span>
                <select disabled style="flex:1;background:#090d16;border:1px solid #38bdf8;color:#f8fafc;border-radius:5px;padding:3px 6px;font-weight:700;font-size:11.5px;">
                  <option selected>🚫 ไม่เดินเก็บ</option>
                </select>
              </div>
              <div style="display:grid;grid-template-columns:repeat(3,1fr);gap:5px;font-size:10.5px;text-align:center;">
                <div style="background:#090d16;border:1px solid #334155;border-radius:6px;padding:4px;color:#94a3b8;">ตีก่อนแล้วเก็บ</div>
                <div style="background:#090d16;border:1px solid #334155;border-radius:6px;padding:4px;color:#94a3b8;">เก็บทันที</div>
                <div style="background:#1d4ed8;border:1px solid #60a5fa;border-radius:6px;padding:4px;color:#fff;font-weight:700;">ไม่เดินเก็บ ✓</div>
              </div>
            </div>
          `
        }
      ]
    },
    {
      version: 'v2.3.286',
      date: '2026-12-23 11:30',
      type: 'patch',
      title: 'กู้จอค้างหน้าล็อกอิน/สมัคร/เลือกตัวละครอัตโนมัติ + บังคับรีสตาร์ท Manager เมื่อค้างรออัปเดตนานเกินไป',
      badge: 'AUTO-RECOVER · ล็อกอิน/สมัคร + บังคับรีสตาร์ท',
      features: [
        'ขยายระบบกู้จอค้างจากเดิมที่กู้เฉพาะหน้า Captcha ให้ครอบคลุมถึง "จอที่ค้างอยู่หน้าล็อกอิน / หน้าสมัครสมาชิก / หน้าเลือกตัวละคร / หน้าสร้างตัวละคร เกิน 10 นาที" โดยอัตโนมัติ — ย้ายจอมาใช้เน็ตบ้านชั่วคราว รีโหลดหน้าเกม ปล่อยให้บอทล็อกอินและเข้าเกมใหม่ แล้วย้ายกลับไปใช้ IP กลุ่มเดิมทันทีที่เข้าเกมสำเร็จ (ครอบคลุมกรณีเช่น จอ 54/55 ค้าง "สมัครสมาชิกหรือเข้าสู่ระบบก่อนเข้าฯ" ข้ามคืน)',
        'บังคับรีสตาร์ท Manager อัตโนมัติเมื่อมีอัปเดตใหม่พร้อมใช้งานแต่ติดรอเพราะมีงานหลังบ้าน (รีเฟรชเกม รวมเงิน รวมของ ขายของในตลาด) ค้างเกิน 5 นาที — เดิมรอให้ว่างค่อยรีสตาร์ท ทำให้ผู้ใช้ที่เปิดหลายสิบจอพร้อมกันไม่ว่างเลยและไม่ได้รับอัปเดตใหม่เลยสักครั้ง แม้ Manager จะดาวน์โหลดไฟล์ใหม่ลงเครื่องแล้วก็ตาม'
      ],
      fixes: [
        'แก้ปัญหาที่ผู้ใช้เปิดเครื่องทิ้งไว้ค้ามคืนแล้วจอที่ค้างหน้าล็อกอิน/สมัคร/เลือกตัวละครไม่ได้เข้าเกมสักที — ตอนนี้ระบบจะกู้ให้เองโดยอัตโนมัติด้วยวิธีเดียวกับระบบกู้จอค้าง Captcha (ย้ายเน็ตบ้าน → รีโหลด → กลับเน็ตเดิม)',
        'แก้ปัญหา Manager ติดสถานะ "รอให้รีเฟรชเกมหรือรวมเงินเสร็จก่อนรีสตาร์ท" ถาวร เพราะผู้ใช้เปิดบอทจำนวนมาก ทำให้งานหลังบ้านซ้อนกันตลอดเวลา Manager เลยไม่เคยว่าง และไม่เคยรีสตาร์ทเพื่อโหลดอัปเดตใหม่เข้าใช้งานจริง',
        'แสดงเวลาที่เหลือก่อนบังคับรีสตาร์ทในหน้าสถานะอัปเดต เพื่อให้เห็นชัดว่าระบบกำลังรออยู่และจะบังคับรีสตาร์ทในอีกกี่วินาที'
      ],
      uiPreviews: [
        {
          label: 'AUTO-RECOVER · ล็อกอิน/สมัคร 10 นาที',
          title: 'ระบบกู้จอค้างหน้าล็อกอิน/สมัคร/เลือกตัวละครอัตโนมัติ',
          desc: 'จอที่ค้างอยู่หน้า Login, Register, เลือกตัวละคร หรือสร้างตัวละคร เกิน 10 นาที จะถูกย้ายมาใช้เน็ตบ้านชั่วคราวให้รีโหลดเข้าเกม แล้วย้ายกลับไปใช้ IP กลุ่มเดิมทันทีที่เข้าเกมสำเร็จ',
          img: 'assets/updates/phase_stuck_escape_v23286.svg',
          mockupHtml: `
            <div style="background:#0f1529;border:1px solid rgba(34,211,238,0.45);border-radius:10px;padding:12px;color:#f1f5f9;font-size:12px;">
              <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;margin-bottom:10px;flex-wrap:wrap;">
                <span style="background:linear-gradient(135deg,#22d3ee,#0ea5e9);border-radius:7px;padding:4px 10px;font-weight:700;color:#0f172a;">🛟 กู้จอค้างอัตโนมัติ · v2.3.286</span>
                <span style="background:rgba(16,185,129,0.16);border:1px solid rgba(52,211,153,0.45);color:#6ee7b7;border-radius:999px;padding:2px 9px;font-size:10.5px;font-weight:700;">● เน็ตบ้าน → กลับเน็ตเดิม</span>
              </div>
              <div style="display:grid;grid-template-columns:repeat(4,1fr);gap:6px;font-size:10.5px;text-align:center;margin-bottom:10px;">
                <div style="background:rgba(59,130,246,0.14);border:1px solid rgba(59,130,246,0.45);border-radius:6px;padding:6px 4px;color:#93c5fd;">🔑 หน้า Login<br><strong>ค้าง 10 นาที → กู้</strong></div>
                <div style="background:rgba(168,85,247,0.14);border:1px solid rgba(168,85,247,0.45);border-radius:6px;padding:6px 4px;color:#e9d5ff;">📝 หน้าสมัคร<br><strong>ค้าง 10 นาที → กู้</strong></div>
                <div style="background:rgba(245,158,11,0.14);border:1px solid rgba(245,158,11,0.45);border-radius:6px;padding:6px 4px;color:#fcd34d;">👤 เลือกตัวละคร<br><strong>ค้าง 10 นาที → กู้</strong></div>
                <div style="background:rgba(236,72,153,0.14);border:1px solid rgba(236,72,153,0.45);border-radius:6px;padding:6px 4px;color:#f9a8d4;">🎨 สร้างตัวละคร<br><strong>ค้าง 10 นาที → กู้</strong></div>
              </div>
              <div style="background:#111c33;border:1px solid #334155;border-radius:7px;padding:8px 10px;font-size:11px;color:#cbd5e1;">
                <strong style="color:#fde047;">ขั้นตอนอัตโนมัติ:</strong> 1) ย้ายเข้าเน็ตบ้านวงกู้คืน · 2) รีโหลดหน้าเกม · 3) ล็อกอิน/สมัครใหม่ · 4) เข้าเกมสำเร็จ → ถือต่อ 20 วินาที · 5) ย้ายกลับไปใช้ IP กลุ่มเดิมของจอนั้น
              </div>
            </div>
          `
        },
        {
          label: 'UPDATE · บังคับรีสตาร์ท 5 นาที',
          title: 'บังคับรีสตาร์ท Manager อัตโนมัติเมื่อติดรองานหลังบ้านเกิน 5 นาที',
          desc: 'ถ้ามีอัปเดตใหม่พร้อมใช้งานแต่ Manager ติดรองานหลังบ้าน (รวมเงิน / รวมของ / ขายตลาด / รีเฟรชเกม) เกิน 5 นาที ระบบจะบังคับรีสตาร์ทให้เพื่อให้โหลดอัปเดตใหม่เข้าใช้งานได้จริง — รองรับผู้ใช้ที่เปิดหลายสิบจอพร้อมกัน',
          img: 'assets/updates/force_restart_v23286.svg',
          mockupHtml: `
            <div style="background:#0f172a;border:1px solid rgba(249,115,22,0.45);border-radius:10px;padding:12px;color:#f1f5f9;font-size:12px;">
              <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;margin-bottom:10px;flex-wrap:wrap;">
                <span style="background:linear-gradient(135deg,#f97316,#ea580c);border-radius:7px;padding:4px 10px;font-weight:700;">♻️ บังคับรีสตาร์ทเมื่อติดรอ 5 นาที</span>
                <span style="background:rgba(239,68,68,0.16);border:1px solid rgba(239,68,68,0.45);color:#fca5a5;border-radius:999px;padding:2px 9px;font-size:10.5px;font-weight:700;">● เดิมติดรอถาวร</span>
              </div>
              <div style="background:#111c33;border:1px solid #334155;border-radius:7px;padding:9px 11px;margin-bottom:8px;font-size:11.5px;">
                <div style="display:flex;justify-content:space-between;margin-bottom:4px;"><span>📥 อัปเดตใหม่พร้อมใช้งาน</span><b style="color:#6ee7b7;">v2.3.286</b></div>
                <div style="display:flex;justify-content:space-between;margin-bottom:4px;"><span>⏳ รองานหลังบ้านเสร็จ</span><b style="color:#fcd34d;">ติดรอ 287s</b></div>
                <div style="display:flex;justify-content:space-between;"><span>🔥 บังคับรีสตาร์ทในอีก</span><b style="color:#f87171;">13s</b></div>
              </div>
              <div style="font-size:10.5px;color:#94a3b8;text-align:center;">(เดิม Manager รอให้ว่างค่อยรีสตาร์ท — สำหรับผู้ใช้หลายจอ มักไม่ว่างเลยและไม่ได้รับอัปเดตใหม่สักครั้ง)</div>
            </div>
          `
        }
      ]
    },
    {
      version: 'v2.3.285',
      date: '2026-12-23 02:35',
      type: 'patch',
      title: 'แก้หน้าตลาดกลางโชว์ 0/3 ทั้งที่มีของวางขายอยู่จริง + ขยับยืนชิดลุงโกโก้มากขึ้น',
      badge: 'MARKET · แสดงของวางขายจริง',
      features: [
        'เก็บบันทึกรายการของที่วางขายอยู่และประวัติตลาดกลางแยกตามตัวละคร ทำให้ตัวเลขช่องวางขายจริง (เช่น 3/3) แสดงครบตลอดเวลาแม้ตัวละครวาร์ปไปฟาร์มหรือย้ายแชนแนล',
        'ซิงก์รายการตลาดกลางใหม่อัตโนมัติเป็นระยะแบบประหยัดคำสั่ง และเมื่อเปิดหน้าตรวจตัวละคร สลับเข้าแท็บของที่ลงขายอยู่ หรือกดปุ่มรีเฟรชตลาด ระบบจะรอข้อมูลจริงจากเซิร์ฟเวอร์ก่อนแสดงผล'
      ],
      fixes: [
        'แก้ปัญหาหลังวาร์ปแมพหรือย้ายแชนแนลแล้วตัวเลขช่องวางขายเด้งกลับเป็น 0/3 และประวัติหายชั่วคราว',
        'แก้ปัญหาปุ่มถอนของและตรวจสอบตลาดกลางเห็นรายการไม่ครบเพราะอ่านข้อมูลก่อนเซิร์ฟเวอร์ตอบกลับ',
        'ขยับระยะยืนข้างร้านลุงโกโก้ตอนทำตลาดกลางให้ชิดขึ้น และหากเซิร์ฟเวอร์แจ้งว่าอยู่ไกลเกินไป ระบบจะเดินขยับเข้าใกล้แล้วลองวางขายใหม่ให้อัตโนมัติ'
      ],
      uiPreviews: [
        {
          title: 'หน้าของที่ลงขายอยู่: แสดงจำนวนช่องจริงและซิงก์อัตโนมัติ',
          img: 'assets/updates/cmarket_listings_sync_v23285.svg',
          mockupHtml: `
            <div style="background:#0f172a;border:1px solid rgba(59,130,246,0.45);border-radius:10px;padding:12px;color:#f1f5f9;font-size:12px;">
              <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;margin-bottom:8px;flex-wrap:wrap;">
                <span style="background:linear-gradient(135deg,#2563eb,#1d4ed8);border-radius:7px;padding:4px 10px;font-weight:700;">📦 ของที่ลงขายอยู่ 3/3</span>
                <span style="background:rgba(16,185,129,0.16);border:1px solid rgba(52,211,153,0.45);color:#6ee7b7;border-radius:999px;padding:2px 9px;font-size:10.5px;font-weight:700;">● ซิงก์เซิร์ฟเวอร์ล่าสุด</span>
              </div>
              <div style="display:flex;flex-direction:column;gap:5px;font-size:11.5px;">
                <div style="display:flex;justify-content:space-between;background:#111c33;border:1px solid #334155;border-radius:6px;padding:5px 9px;"><span>🟢 เสื้อตั๊กแตนตำข้าว ×1</span><b style="color:#fde047;">19,993 g</b></div>
                <div style="display:flex;justify-content:space-between;background:#111c33;border:1px solid #334155;border-radius:6px;padding:5px 9px;"><span>🟢 เสื้อตั๊กแตนตำข้าว ×1</span><b style="color:#fde047;">19,993 g</b></div>
                <div style="display:flex;justify-content:space-between;background:#111c33;border:1px solid #334155;border-radius:6px;padding:5px 9px;"><span>🟢 เสื้อตั๊กแตนตำข้าว ×1</span><b style="color:#fde047;">19,993 g</b></div>
              </div>
            </div>
          `
        }
      ]
    },
    {
      version: 'v2.3.284',
      date: '2026-12-23 01:55',
      type: 'patch',
      title: 'ปรับเงื่อนไขล็อกออปชันเป็น 4 แถวเท่านั้น — ของ 3 แถวขายอัตโนมัติได้ทันที',
      badge: 'AUTO-SELL · ล็อกออปชัน 4 แถว',
      features: [
        'ปรับตัวเลือก "✨ ล็อกของมีออปชัน 4 แถว / ประกายจันทร์ (✦)" ให้ล็อกป้องกันการขายเฉพาะอุปกรณ์ที่มีออปชันครบ 4 แถวเท่านั้น',
        'อุปกรณ์ที่มีออปชัน 3 แถว (ที่ไม่ใช่ของประกายจันทร์ ✦ และไม่ติดเงื่อนไขล็อกอื่น) สามารถขายให้ร้านค้าอัตโนมัติได้ตามปกติ ไม่ค้างรกกระเป๋า',
        'อัปเดตข้อความแสดงผลให้ตรงกันทั้งในหน้าจัดการและหน้าต่างควบคุมในเกม'
      ],
      fixes: [
        'อุปกรณ์ประกายจันทร์ (✦) ยังคงถูกล็อกป้องกันการขายอัตโนมัติตามเดิมเมื่อเปิดใช้งานตัวเลือกนี้',
        'กู้คืนชุดอัปเดตระบบบอทล่าสุดให้ครบถ้วน (รวมถึงการจัดการตลาดกลาง ระบบล่าบอส การป้องกันการสลับของเมื่อปิดโหมดจัดของอัตโนมัติ และการขายเมล็ดพันธุ์)'
      ],
      uiPreviews: [
        {
          title: 'ล็อกความปลอดภัย: เปลี่ยนจาก 3–4 แถว เป็น 4 แถวเท่านั้น',
          img: 'assets/updates/lock_option_4_rows_v23284.svg',
          mockupHtml: `
            <div style="background:#0f1529;border:1px solid rgba(124,58,237,0.45);border-radius:10px;padding:12px;color:#f1f5f9;font-size:12px;">
              <div style="font-weight:700;color:#e9d5ff;margin-bottom:8px;">🔒 ล็อกความปลอดภัย &amp; บริการในค่าย</div>
              <label style="display:flex;align-items:center;gap:6px;background:rgba(168,85,247,0.12);border:1px solid rgba(168,85,247,0.35);border-radius:7px;padding:7px 9px;margin-bottom:8px;">
                <input type="checkbox" checked disabled style="accent-color:#a855f7;">
                <span>✨ ล็อกของมีออปชัน <strong>4 แถว</strong> / ประกายจันทร์ (✦)</span>
              </label>
              <div style="display:grid;grid-template-columns:repeat(3,1fr);gap:6px;font-size:11px;text-align:center;">
                <div style="background:rgba(16,185,129,0.14);border:1px solid rgba(16,185,129,0.45);border-radius:6px;padding:5px;color:#6ee7b7;">3 แถวปกติ<br><strong>ขาย NPC ได้</strong></div>
                <div style="background:rgba(168,85,247,0.18);border:1px solid rgba(168,85,247,0.5);border-radius:6px;padding:5px;color:#e9d5ff;">4 แถวปกติ<br><strong>ล็อกกันขาย</strong></div>
                <div style="background:rgba(245,158,11,0.16);border:1px solid rgba(245,158,11,0.45);border-radius:6px;padding:5px;color:#fcd34d;">ประกายจันทร์ ✦<br><strong>ล็อกกันขาย</strong></div>
              </div>
            </div>
          `
        }
      ]
    },
    {
      version: 'v2.3.260',
      date: '2026-12-22 05:30',
      type: 'patch',
      title: 'กู้จอค้าง "โหลดตัวตรวจบอทไม่ได้" อัตโนมัติ — สลับใช้เน็ตบ้านผ่านด่าน แล้วส่งกลับเน็ตเดิมให้เอง',
      badge: 'AUTO-RECOVER · กู้จอค้าง CAPTCHA',
      features: [
        'ปลดจอที่ค้างหน้า "ยืนยันว่าคุณไม่ใช่บอท" + ข้อความ "โหลดตัวตรวจบอทไม่ได้ ปิดตัวบล็อกโฆษณาแล้วลองใหม่" โดยอัตโนมัติ: หลังจากระบบกดปุ่ม "ลองใหม่" แล้วยังไม่ผ่าน บอทจะย้ายจอนั้นมาใช้เน็ตบ้านชั่วคราวให้ด่านโหลดผ่าน แล้วส่งกลับไปใช้ IP กลุ่มเดิม (หรือเข้าพูลอัตโนมัติเดิม) ทันทีที่เข้าเกมสำเร็จ — ไม่ต้องเข้ามากดเองอีกต่อไป',
        'ประมวลผลทีละจอ: จอที่ค้างจะเข้าคิวและกู้คืนทีละตัว เพื่อไม่ให้เน็ตบ้านรับโหลดหลายจอพร้อมกัน',
        'ปลอดภัยต่อการตั้งค่าของคุณ: หากตั้งให้จอใดอยู่ "วง IP บ้าน" อยู่แล้ว ระบบจะไม่ย้ายซ้ำ และจะกลับไปใช้ Device/IP กลุ่มเดิมที่คุณกำหนดไว้เสมอหลังผ่านด่าน'
      ],
      fixes: [
        'แก้ปัญหาจอ bot ที่ค้างหน้า CAPTCHA แล้วไม่มีปุ่มกด (ต้องเข้ามากดเองหรือเปลี่ยน IP เอง) ตอนนี้ระบบจัดการให้เอง',
        'แก้ปัญหาที่ระบบกด "ลองใหม่" ซ้ำเรื่อย ๆ แต่ด่านก็ไม่ยอมโหลดเพราะ IP โดน Cloudflare เพ่งเล็ง — เปลี่ยนมาใช้วิธีสลับ IP แทนการกดซ้ำ',
        'ปรับให้ระบบรอจนตัวละครเข้าเกมจริง ๆ แล้วถือต่ออีก 20 วินาทีก่อนย้ายกลับ IP เดิม เพื่อให้เซสชันของเกมมั่นคงก่อนสลับ IP ป้องกัน CAPTCHA เด้งซ้ำทันทีหลังย้ายกลับ (เดิมย้ายกลับไวเกินไปตอนเพิ่งผ่านด่านทำให้จอติดซ้ำวนไม่รู้จบ)',
        'เพิ่มการกดปุ่ม "ดำเนินการต่อ" อัตโนมัติหลังย้ายเข้าเน็ตบ้าน: เมื่อโมดอล "โหลดตัวตรวจบอทไม่ได้" โผล่มาแม้อยู่บนเน็ตบ้านแล้ว (เพราะหน้าเดิมค้างสคริปต์) ระบบจะกด "ดำเนินการต่อ" ให้เองเพื่อ bypass เข้าหน้าเลือกตัวละคร → Auto-Login → เข้าเกม แล้วค่อยย้ายกลับ IP เดิม (เดิมระบบกดแต่ "ลองใหม่" ซึ่งไม่มีวันผ่าน)',
        'กัน race condition: ระหว่างที่ระบบกำลังย้ายจอเข้า-ออกเน็ตบ้าน ปุ่ม "ลองใหม่" อัตโนมัติจะหยุดชั่วคราวเพื่อไม่กดแข่งกับกระบวนการกู้คืน'
      ]
    },
    {
      version: 'v2.3.259',
      date: '2026-12-14 16:15',
      type: 'feature',
      title: 'อัปเกรดระบบ Smart ปรุงอาหาร: ปั้นสกิลชีวิตจนพร้อมอัตโนมัติ + เช็กราคาและยอดขายอาหารจากตลาดกลางแบบเรียลไทม์!',
      badge: 'NEW · AUTO-LEVEL & LIVE MARKET',
      features: [
        'เพิ่มโหมด "📈 ปั้นสกิลจนพร้อมอัตโนมัติ (ปลูก/ตกปลา/ทำอาหาร/อัปหม้อ)" (เปิดเป็นค่าเริ่มต้น): เมื่อเลือกเมนูที่สกิลปลูกผัก ตกปลา ทำอาหาร หรือขั้นหม้อยังไม่ถึง บอทจะไม่หยุดรออีกต่อไป แต่จะปั้นสกิลให้ทีละขั้นโดยอัตโนมัติ เช่น ปลูกแครอท 4 นาทีเพื่อปั้นเวลปลูกผัก ตกปลาในบ่อฟาร์มหิ่งห้อย ทำอาหารขั้นต้นไต่ระดับเวลครัว และหาแร่อัปเกรดหม้อจนทำเมนูเป้าหมายได้จริง',
        'เพิ่มตัวเลือก "🌾 ขยายแปลงผักอัตโนมัติ" (เปิดเป็นค่าเริ่มต้น) ให้บอทขยายจำนวนแปลงผักในฟาร์มหิ่งห้อยทันทีเมื่อเลเวลปลูกผักและเหรียญพร้อม เพื่อเร่งความเร็วในการปั้นสกิลและเก็บเกี่ยววัตถุดิบ',
        'แยกสถานะเมนูอาหารชัดเจนเป็น 3 สีอ่านง่ายในพริบตา: 🟢 พร้อมทำ (สีเขียว), 🟠 ปั้นสกิลอัตโนมัติ (สีส้ม — ชี้เมาส์เพื่อดูลำดับขั้นตอนที่บอทจะปั้นให้จนพร้อมครบทุกขั้น), และ 🔴 มอนเวลสูง / ไม่พร้อม (ชื่อเมนูสีแดงเข้ม — เฉพาะเมนูที่มอนสเตอร์ล่าวัตถุดิบเลเวลสูงเกินตัวละครเพื่อป้องกันตัวละครเดินไปตาย)',
        'เพิ่มแถบ "📊 ข้อมูลตลาดกลางอาหาร" ด้านบนหน้าต่าง Smart ปรุงอาหาร และแบบกะทัดรัดในแท็บ "🍳 ครัว/ฟาร์ม" ของแต่ละจอ แสดงป้ายไฮไลต์ "🔥 ขายดีที่สุด" และ "💰 ราคาแพง / กำไรดี" (คลิกที่ป้ายเพื่อเลือกเมนูนั้นได้ทันที) พร้อมปุ่ม "🔄 อัปเดตราคาตลาดกลาง" และแถบเรียงลำดับเมนูตาม ปกติ / ขายดี / ราคาแพง / กำไรสูง',
        'การ์ดเมนูอาหารทั้ง 8 เมนูและกล่องรายละเอียดเมื่อชี้เมาส์ แสดงราคากลาง ต้นทุนค่าปรุง กำไรสุทธิต่อจาน ยอดขายจริงในตลาดกลาง และป้ายเรืองแสง "🔥 ขายดี" / "💰 ราคาแพง" ช่วยตัดสินใจเลือกเมนูที่ทำขายคุ้มที่สุดได้ทันที'
      ],
      fixes: [],
      uiPreviews: [
        {
          title: 'แถบตลาดกลางอาหาร (ขายดีที่สุด / ราคาแพง-กำไรดี) + การ์ดเมนู 3 สถานะ (พร้อมทำ / ปั้นสกิลอัตโนมัติ / มอนเวลสูง) พร้อมแผนปั้นสกิลเมื่อชี้เมาส์',
          img: 'assets/updates/smart_cook_autolevel_market_v23259.svg',
          caption: 'เช็กราคาขายจริงและกำไรต่อจานของทั้ง 8 เมนูได้ทันทีในหน้า Smart ปรุงอาหาร กดปุ่มเรียงลำดับตามยอดขายหรือกำไร และดูขั้นตอนที่บอทจะปั้นสกิลให้จนพร้อมเมื่อชี้เมาส์บนเมนูสีส้ม',
          mockupHtml: `
            <div style="background:#090f1d;border:1px solid #1e293b;border-radius:10px;padding:12px;color:#e2e8f0;font-size:12px;">
              <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:6px;margin-bottom:8px;">
                <span style="font-weight:800;color:#fde68a;">📊 ข้อมูลตลาดกลางอาหาร</span>
                <div style="display:flex;gap:4px;flex-wrap:wrap;font-size:10px;">
                  <span style="padding:2px 7px;border-radius:5px;background:rgba(245,158,11,0.28);border:1px solid #fbbf24;color:#fef3c7;font-weight:800;">🔥 ขายดี</span>
                  <span style="padding:2px 7px;border-radius:5px;background:#0f172a;border:1px solid #334155;color:#cbd5e1;">💰 ราคาแพง</span>
                  <span style="padding:2px 7px;border-radius:5px;background:#0f172a;border:1px solid #334155;color:#cbd5e1;">📈 กำไรสูง</span>
                  <span style="padding:2px 8px;border-radius:6px;background:#0c4a6e;border:1px solid #38bdf8;color:#e0f2fe;font-weight:800;">🔄 อัปเดตราคาตลาดกลาง</span>
                </div>
              </div>
              <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:6px;margin-bottom:9px;">
                <div style="padding:6px 9px;border-radius:7px;background:rgba(124,45,18,0.28);border:1px solid rgba(251,146,60,0.5);font-size:10.5px;">
                  <b style="color:#fdba74;">🔥 ขายดีที่สุด:</b> <span style="color:#fef3c7;">🥕 สตูว์แครอท (84 ชิ้น · 1,450z)</span>
                </div>
                <div style="padding:6px 9px;border-radius:7px;background:rgba(113,63,18,0.28);border:1px solid rgba(250,204,21,0.5);font-size:10.5px;">
                  <b style="color:#fde047;">💰 ราคาแพง / กำไรดี:</b> <span style="color:#fef08a;">🍲 หม้อไฟรวมมิตร 12,500z (+8,500z)</span>
                </div>
              </div>
              <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(200px,1fr));gap:7px;margin-bottom:8px;">
                <div style="padding:8px 9px;border-radius:8px;background:rgba(16,185,129,0.10);border:1px solid rgba(52,211,153,0.48);">
                  <div style="display:flex;justify-content:space-between;align-items:center;">
                    <strong style="color:#f8fafc;">🥕 สตูว์แครอท</strong>
                    <span style="font-size:9.5px;color:#6ee7b7;font-weight:800;">🟢 พร้อมทำ</span>
                  </div>
                  <div style="font-size:10px;color:#fde047;margin-top:3px;">💰 1,450z <span style="color:#6ee7b7;">(กำไร +1,250z)</span> · 📦 ขาย 84 ชิ้น</div>
                </div>
                <div style="padding:8px 9px;border-radius:8px;background:rgba(146,64,14,0.24);border:1px solid rgba(251,191,36,0.62);">
                  <div style="display:flex;justify-content:space-between;align-items:center;">
                    <strong style="color:#fde68a;">🍲 หม้อไฟรวมมิตร</strong>
                    <span style="font-size:9.5px;color:#fde68a;font-weight:800;">🟠 ปั้นสกิลอัตโนมัติ</span>
                  </div>
                  <div style="font-size:10px;color:#fde047;margin-top:3px;">💰 12,500z <span style="color:#6ee7b7;">(กำไร +8,500z)</span> · 📦 ขาย 39 ชิ้น</div>
                  <div style="font-size:9.5px;color:#fcd34d;margin-top:2px;">🔄 ปั้นปลูกผัก Lv.1→3 · ปั้นทำอาหาร Lv.1→20 · อัปหม้อ T1→T3</div>
                </div>
                <div style="padding:8px 9px;border-radius:8px;background:rgba(127,29,29,0.28);border:1px solid rgba(248,113,113,0.6);">
                  <div style="display:flex;justify-content:space-between;align-items:center;">
                    <strong style="color:#f87171;">🌕 สตูว์จันทร์เพ็ญ</strong>
                    <span style="font-size:9.5px;color:#fca5a5;font-weight:800;">🔴 มอนเวลสูง</span>
                  </div>
                  <div style="font-size:10px;color:#fecaca;margin-top:3px;">⛔ มอนต้นไม้ยักษ์โบราณ Lv.72-92 สูงกว่าตัวละคร</div>
                </div>
              </div>
              <div style="padding:6px 9px;border-radius:7px;background:rgba(245,158,11,0.12);border:1px solid rgba(251,191,36,0.4);color:#fef3c7;font-size:10.5px;">
                ☑️ <b>📈 ปั้นสกิลจนพร้อมอัตโนมัติ (ปลูก/ตกปลา/ทำอาหาร/อัปหม้อ)</b> &nbsp;·&nbsp; ☑️ <b>🌾 ขยายแปลงผักอัตโนมัติ</b>
              </div>
            </div>
          `
        }
      ]
    },
    {
      version: 'v2.3.258',
      date: '2026-12-14 15:40',
      type: 'feature',
      title: 'เปิดระบบ Smart ปรุงอาหาร · ทำฟาร์ม · ตกปลา ให้ใช้งานได้ทันทีในโหมดปกติ (Stable) ไม่ต้องเปิดโหมดทดลองแล้ว!',
      badge: 'STABLE · SMART COOKING & FARMING',
      features: [
        'ยกระดับระบบ Smart ปรุงอาหาร · ทำฟาร์ม · ตกปลา · หาวัตถุดิบอัตโนมัติขึ้นสู่เวอร์ชันเสถียร (Stable) อย่างเป็นทางการ — ปุ่ม "🍳 Smart ปรุงอาหาร & ฟาร์ม" ด้านบน และแท็บ "🍳 ครัว/ฟาร์ม" ในหน้าต่างควบคุมบอทรายจอ/ส่วนกลางและในหน้าจอเกม แสดงพร้อมใช้งานทันทีโดยไม่ต้องเปิดโหมดทดลอง',
        'ตั้งค่าเลือกเมนูอาหารได้ครบทั้ง 8 เมนู กำหนดจำนวนจานต่อรอบ (1–100 จาน) และเวลาวนรอบ พร้อมระบบแจ้งเตือนสีแดงพร้อมรายละเอียดครบทุกข้อเมื่อชี้เมาส์ หากตัวละครเลเวลไม่ถึง หม้อขั้นไม่ถึง หรือมอนสเตอร์หาวัตถุดิบเลเวลสูงเกินไป เพื่อป้องกันตัวละครเดินไปตาย',
        'ทำงานครบวงจรอัตโนมัติในโหมดปกติ ทั้งปลูกผักรดน้ำเก็บเกี่ยวในฟาร์มหิ่งห้อย ตกปลา ตัดต้นซากุระหารังนก ออกล่าวัตถุดิบจากมอนสเตอร์ที่สู้ไหว กลับค่ายกลางป่าไปปรุงอาหาร กินบัพ และอัปเกรดหม้ออัตโนมัติ',
        'คงสวิตช์ "🧪 เปิดใช้งานเวอร์ชันทดลอง (Beta Mode)" ไว้ที่ด้านล่างสุดของเมนู ⚙️ ตั้งค่า สำหรับผู้ที่ต้องการเปิดทดลองระบบพรางพฤติกรรมและความเป็นธรรมชาติขั้นสูงเพิ่มเติม (เมื่อปิดโหมดทดลอง ระบบ Smart ปรุงอาหาร & ฟาร์มจะยังคงเปิดและทำงานได้ตามปกติ)'
      ],
      fixes: [],
      uiPreviews: [
        {
          title: 'ปุ่ม Smart ปรุงอาหาร & ฟาร์ม และแท็บ 🍳 ครัว/ฟาร์ม พร้อมใช้งานทันทีในโหมดปกติ + แจ้งเตือนเมนูสีแดงเมื่อติดเงื่อนไข',
          img: 'assets/updates/smart_cook_stable_v23258.svg',
          caption: 'เข้าใช้งานหน้าต่าง "🍳 Smart ปรุงอาหาร · ทำฟาร์ม · ตกปลา" ได้ทันทีจากปุ่มด้านบนหรือแท็บ "🍳 ครัว/ฟาร์ม" ของแต่ละจอ โดยสวิตช์ Beta Mode ด้านล่างสุดของเมนูตั้งค่ายังคงแยกไว้สำหรับฟีเจอร์ทดลองพรางพฤติกรรมขั้นสูง',
          mockupHtml: `
            <div style="background:#090f1d;border:1px solid #1e293b;border-radius:10px;padding:12px;color:#e2e8f0;font-size:12px;">
              <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:6px;margin-bottom:9px;">
                <span style="padding:4px 11px;border-radius:999px;background:linear-gradient(135deg,rgba(180,83,9,0.42),rgba(14,116,144,0.42));border:1px solid #fbbf24;color:#fef3c7;font-weight:800;font-size:11.5px;">🍳 Smart ปรุงอาหาร &amp; ฟาร์ม</span>
                <span style="padding:2px 9px;border-radius:999px;background:rgba(16,185,129,0.22);border:1px solid #34d399;color:#6ee7b7;font-size:10.5px;font-weight:800;">✅ พร้อมใช้ในโหมดปกติ (Stable)</span>
              </div>
              <div style="display:flex;flex-wrap:wrap;gap:5px;padding:5px 7px;border-radius:7px;background:#060c1a;border:1px solid #1e293b;margin-bottom:9px;font-size:10.5px;">
                <span style="color:#94a3b8;">🚀 บอท</span>
                <span style="color:#94a3b8;">⛏️ เก็บ</span>
                <span style="color:#94a3b8;">🧪 ยา</span>
                <span style="color:#94a3b8;">🏪 ตลาด</span>
                <span style="padding:1px 8px;border-radius:5px;background:#b45309;color:#ffffff;font-weight:800;">🍳 ครัว/ฟาร์ม</span>
              </div>
              <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(210px,1fr));gap:8px;margin-bottom:8px;">
                <div style="padding:8px 10px;border-radius:8px;background:rgba(14,165,233,0.12);border:1px solid rgba(56,189,248,0.45);">
                  <div style="display:flex;justify-content:space-between;align-items:center;">
                    <strong style="color:#f8fafc;">🥕 สตูว์แครอท</strong>
                    <span style="font-size:10px;color:#6ee7b7;font-weight:800;">✅ พร้อมทำ</span>
                  </div>
                  <div style="font-size:10.5px;color:#6ee7b7;margin-top:2px;">ATK &amp; MATK +5% · ทำอาหาร Lv.1 · หม้อขั้น 1</div>
                </div>
                <div style="padding:8px 10px;border-radius:8px;background:rgba(127,29,29,0.28);border:1px solid rgba(248,113,113,0.6);">
                  <div style="display:flex;justify-content:space-between;align-items:center;">
                    <strong style="color:#f87171;">🍲 หม้อไฟรวมมิตร</strong>
                    <span style="font-size:10px;color:#fca5a5;font-weight:800;">⚠️ ติดเงื่อนไข</span>
                  </div>
                  <div style="font-size:10px;color:#fecaca;margin-top:3px;line-height:1.45;">
                    • หมวกเห็ดแดงแข็ง: มอนด้วงแบกเห็ด Lv.36-46 สูงกว่าตัวละคร Lv.24<br>
                    • ต้องทำอาหาร Lv.20 (มี Lv.4) · ต้องหม้อขั้น 3 (มีขั้น 1)
                  </div>
                </div>
              </div>
              <div style="padding:6px 9px;border-radius:7px;background:rgba(139,92,246,0.12);border:1px solid rgba(167,139,250,0.38);color:#ddd6fe;font-size:11px;">
                🧪 สวิตช์ <b>ตั้งค่า → เปิดใช้งานเวอร์ชันทดลอง (Beta Mode)</b> ยังคงอยู่ด้านล่างสุดสำหรับฟีเจอร์ทดลองพรางพฤติกรรมขั้นสูง
              </div>
            </div>
          `
        }
      ]
    },
    {
      version: 'v2.3.257',
      date: '2026-12-14 11:55',
      type: 'feature',
      title: 'เพิ่มโหมดเวอร์ชันทดลอง (Beta Mode) ใต้เมนูตั้งค่า + ระบบ Smart ปรุงอาหาร · ปลูกผัก · ตกปลา · หาวัตถุดิบอัตโนมัติ (พร้อมแจ้งเตือนสีแดงเมื่อยังไม่ผ่านเงื่อนไข)',
      badge: 'NEW · BETA MODE & SMART COOKING',
      features: [
        'เพิ่มสวิตช์ "🧪 เปิดใช้งานเวอร์ชันทดลอง (Beta Mode)" ไว้ที่ตำแหน่งล่างสุดของเมนู ⚙️ ตั้งค่า (ค่าเริ่มต้นปิดไว้เพื่อใช้งานเวอร์ชันเสถียรตามปกติ 100% และซ่อนทุกเมนูทดลองอัตโนมัติเมื่อปิด)',
        'เมื่อเปิด Beta Mode จะปลดล็อกปุ่ม "🍳 Smart ปรุงอาหาร & ฟาร์ม (Beta)" ด้านบน และแท็บ "🍳 ครัว/ฟาร์ม (β)" ในหน้าต่างควบคุมบอทรายจอ/ส่วนกลาง รวมถึงแท็บครัวในเกม ให้ตั้งค่าเลือกเมนูอาหารที่ต้องการครบทั้ง 8 เมนูพร้อมกำหนดจำนวนจานต่อรอบ (1–100 จาน)',
        'ตรวจเช็คความพร้อมของแต่ละเมนูแบบเรียลไทม์: หากเมนูใดตัวละครยังไม่สามารถทำหรือฟาร์มวัตถุดิบได้ (เช่น มอนสเตอร์เลเวลสูงเกินตัวละคร, เลเวลทำอาหาร/ปลูกผัก/ตกปลาไม่ถึง หรือขั้นหม้อยังไม่ถึง) ชื่อเมนูจะแสดงเป็น "สีแดง" ชัดเจน พร้อมกล่องรายละเอียดเมื่อชี้เมาส์บอกสาเหตุครบทุกข้อ และไม่บังคับตัวละครไปฟาร์มแมพเกินเลเวลจนตาย',
        'ระบบ Smart ปรุงอาหารวางแผนหาวัตถุดิบให้ครบวงจรโดยอัตโนมัติ ทั้งปลูกผักรดน้ำเก็บเกี่ยวในฟาร์มหิ่งห้อย, ตกปลาในบ่อปลอดภัย, ตัดต้นซากุระหารังนก, สลับแมพไปล่าวัตถุดิบจากมอนสเตอร์ที่สู้ไหว แล้วพากลับค่ายกลางป่าไปปรุงอาหารและกินบัพให้ครบตามรอบ (รวมถึงอัปเกรดหม้ออัตโนมัติหากเปิดไว้)',
        'ยกระดับพฤติกรรมให้เป็นธรรมชาติยิ่งขึ้นเฉพาะใน Beta Mode: ลดความซ้ำซากของจังหวะกินยา/ฟาร์ม/ตั้งขายตลาด/อัปสเตตัส, ทยอยสลับแชนแนลและเปลี่ยนแมพในปาร์ตี้ไม่ให้เด้งพร้อมกัน, หยุดเดินชั่วครู่ตอนพิมพ์แชท, รักษาระบบ AUTO แท้เมื่อไอดีมี Premium และเพิ่มการป้องกันการรั่วไหลของเครือข่ายกับข้อมูลอุปกรณ์'
      ],
      fixes: [],
      uiPreviews: [
        {
          title: 'สวิตช์เปิดโหมดทดลอง (Beta Mode) ล่างสุดของตั้งค่า + หน้าต่างเลือกเมนูอาหารและแจ้งเตือนสีแดงเมื่อติดเงื่อนไข',
          img: 'assets/updates/beta_smart_cook_v23257.svg',
          caption: 'เปิดใช้งาน Beta Mode ได้ที่ล่างสุดของเมนู ⚙️ ตั้งค่า จากนั้นเปิดหน้าต่าง Smart ปรุงอาหาร & ฟาร์ม เพื่อเลือกเมนูทั้ง 8 แบบ เมนูที่ยังไม่ผ่านเงื่อนไขจะขึ้นชื่อสีแดงพร้อมเหตุผลครบทุกข้อเมื่อชี้เมาส์',
          mockupHtml: `
            <div style="background:#090f1d;border:1px solid #1e293b;border-radius:10px;padding:12px;color:#e2e8f0;font-size:12px;">
              <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:6px;margin-bottom:9px;">
                <span style="font-weight:800;color:#fde68a;">🍳 Smart ปรุงอาหาร &amp; ฟาร์มอัตโนมัติ (Beta Mode)</span>
                <span style="padding:2px 9px;border-radius:999px;background:rgba(139,92,246,0.28);border:1px solid #c4b5fd;color:#ede9fe;font-size:10.5px;font-weight:800;">🧪 Beta Mode: ON</span>
              </div>
              <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(210px,1fr));gap:8px;margin-bottom:8px;">
                <div style="padding:8px 10px;border-radius:8px;background:rgba(14,165,233,0.12);border:1px solid rgba(56,189,248,0.45);">
                  <div style="display:flex;justify-content:space-between;align-items:center;">
                    <strong style="color:#f8fafc;">🥕 สตูว์แครอท</strong>
                    <span style="font-size:10px;color:#6ee7b7;font-weight:800;">✅ พร้อมทำ</span>
                  </div>
                  <div style="font-size:10.5px;color:#6ee7b7;margin-top:2px;">ATK &amp; MATK +5% · ทำอาหาร Lv.1 · หม้อขั้น 1</div>
                </div>
                <div style="padding:8px 10px;border-radius:8px;background:rgba(127,29,29,0.28);border:1px solid rgba(248,113,113,0.6);">
                  <div style="display:flex;justify-content:space-between;align-items:center;">
                    <strong style="color:#f87171;">🍲 หม้อไฟรวมมิตร</strong>
                    <span style="font-size:10px;color:#fca5a5;font-weight:800;">⚠️ ติดเงื่อนไข</span>
                  </div>
                  <div style="font-size:10px;color:#fecaca;margin-top:3px;line-height:1.45;">
                    • หมวกเห็ดแดงแข็ง: มอนด้วงแบกเห็ด Lv.36-46 สูงกว่าตัวละคร Lv.24<br>
                    • ต้องทำอาหาร Lv.20 (มี Lv.4) · ต้องหม้อขั้น 3 (มีขั้น 1)
                  </div>
                </div>
              </div>
              <div style="padding:6px 9px;border-radius:7px;background:rgba(139,92,246,0.12);border:1px solid rgba(167,139,250,0.38);color:#ddd6fe;font-size:11px;">
                ⚙️ เปิด/ปิดได้ทุกเมื่อที่ล่างสุดของเมนู <b>ตั้งค่า → 🧪 เปิดใช้งานเวอร์ชันทดลอง (Beta Mode)</b>
              </div>
            </div>
          `
        }
      ]
    },
    {
      version: 'v2.3.256',
      date: '2026-12-13 09:27',
      type: 'fix',
      title: 'แก้บัคค่าตั้งปาร์ตี้ (กติกาของดรอป / EXP / ออโต้ในตี้) เด้งกลับเองตอนอัปเดตหรือรีสตาร์ท Manager',
      badge: 'FIX · PARTY SETTINGS PERSIST',
      features: [],
      fixes: [
        'แก้ปัญหาบอทหัวตี้ในเกมไปสั่งเปลี่ยนกติกาของดรอปและออโต้ในตี้กลับเป็นค่าเดิมเอง (เช่น เด้งกลับเป็น "ใครเจอคนนั้นได้" ทั้งที่ตั้งเป็น "ผลัดกันรับ" ไว้ในหน้า Manager)',
        'แก้ปัญหาเมื่ออัปเดตหรือปิดเปิด Manager ใหม่แล้วระบบดึงกติกาเก่าจากหน้าเกมย้อนกลับมาทับค่าที่บันทึกไว้ — ตอนนี้ค่าที่ตั้งในหน้าต่างปาร์ตี้จะถูกจำถาวรและส่งเข้าเกมให้ทันทีทุกครั้งที่เปลี่ยน'
      ]
    },
    {
      version: 'v2.3.255',
      date: '2026-12-13 09:15',
      type: 'fix',
      title: 'แก้บัคสมัครสมาชิกนำรหัส OTP เก่ามาวนกรอกซ้ำ + แก้ช่องรหัสผ่าน 2 ช่องไม่ถูกกรอกอัตโนมัติ',
      badge: 'FIX · SIGNUP OTP & PASSWORD',
      features: [],
      fixes: [
        'แก้ปัญหาตอนสมัครสมาชิกที่มีรหัส OTP เก่าค้างอยู่ในกล่องจดหมาย (เช่น กดส่งรหัสเองไว้ก่อนแล้วกลับมาสมัครซ้ำ) ไม่ให้บอทดึงรหัสเก่ามาวนกรอกซ้ำจนผิดรัวๆ โดยระบบจะจำรหัสที่ถูกปฏิเสธและกรองเฉพาะอีเมล OTP ฉบับใหม่ล่าสุดหลังเริ่มส่งรหัสเท่านั้น (รองรับทั้ง iCloud+ และ SmailPro)',
        'แก้ปัญหาหน้าสมัครสมาชิกบางจังหวะที่ช่องรหัสผ่านและยืนยันรหัสผ่านทั้ง 2 ช่องไม่ถูกกรอกอัตโนมัติ ให้บอทกรอกครบทั้ง 2 ช่องตรงกันเสมอก่อนกดยืนยัน'
      ]
    },
    {
      version: 'v2.3.254',
      date: '2026-12-12 16:45',
      type: 'feature',
      title: 'ตั้งค่า "ยกเลิกก่อนเวลา" ส่วนกลางให้คุมทุกจออัตโนมัติ (รวมจอใหม่) + รวบปุ่มเช็คตลาดเหลือปุ่มเดียว + แก้บัคไม่บวกจำนวนวัน',
      badge: 'IMPROVED · GLOBAL MARKET CONTROL',
      features: [
        'ยึดช่องตั้งค่า "ยกเลิกก่อนเวลา (อิงค่านี้เป็นหลักทุกจอ)" และเวลาที่กำหนด (เช่น 6 วัน 20 ชม.) เป็นค่าส่วนกลางหลัก — จอเดิมทั้งหมด, จอที่ปิดแล้วเปิดใหม่ และโปรไฟล์ที่สร้างใหม่ทุกจอ จะดึงค่านี้อัตโนมัติทันทีโดยไม่ต้องไล่เปิดทีละจอ',
        'รวบปุ่มคำสั่งตลาดกลางส่วนกลางให้เรียบง่ายขึ้น เหลือปุ่ม "⚡ บังคับเช็คตลาดทุกจอตอนนี้" เพียงปุ่มเดียวสำหรับสั่งตรวจสอบกระเป๋าพร้อมขาย Auto-Sell และยกเลิกของใกล้หมดเวลากลับมาตั้งราคาใหม่พร้อมกันทุกจอ (และนำปุ่ม "ยกเลิกของนอก Auto-Sell" ออกแล้ว)'
      ],
      fixes: [
        'แก้บัคปุ่มสั่งยกเลิกก่อนเวลาในหน้าภาพรวมตลาดกลางที่อ่านเฉพาะช่องชั่วโมงแล้วลืมบวกจำนวนวัน (เช่น กรอก 6 วัน 20 ชม. แต่ทำงานเป็น 20 ชม. และไปเขียนทับเวลาเดิม)'
      ],
      uiPreviews: [
        {
          title: 'แผงควบคุมตลาดกลางทุกจอแบบใหม่ (Global Master + ปุ่มเดียว)',
          img: 'assets/updates/global_market_master_v23254.svg',
          caption: 'คุมเปิด/ปิดและเวลายกเลิกก่อนเวลา (วัน + ชม.) จากจุดเดียวถึงทุกจอทั้งเก่าและใหม่ พร้อมปุ่ม "⚡ บังคับเช็คตลาดทุกจอตอนนี้" ปุ่มเดียว',
          mockupHtml: `
            <div style="background:#090f1d;border:1px solid #1e293b;border-radius:10px;padding:12px;color:#e2e8f0;font-size:12px;">
              <div style="font-weight:800;color:#fbbf24;margin-bottom:8px;">⚡ แผงควบคุมตลาดกลางทุกจอ (Global Market Control)</div>
              <div style="display:flex;flex-wrap:wrap;gap:6px;margin-bottom:10px;">
                <span style="padding:5px 10px;border-radius:7px;background:#b45309;color:#fff;font-weight:700;">📥 รับเงิน/ของคืนทุกจอ</span>
                <span style="padding:5px 10px;border-radius:7px;background:#047857;border:1px solid #34d399;color:#fff;font-weight:700;">⚡ บังคับเช็คตลาดทุกจอตอนนี้ (&lt; 6 วัน 20 ชม.)</span>
                <span style="padding:5px 10px;border-radius:7px;background:#0369a1;color:#fff;font-weight:700;">🔄 รีเฟรชตลาด</span>
              </div>
              <div style="padding:7px 10px;border-radius:7px;background:rgba(127,29,29,0.28);border:1px solid rgba(248,113,113,0.45);color:#fecaca;font-weight:700;">
                ☑️ 🚫 ยกเลิกก่อนเวลา (อิงค่านี้เป็นหลักทุกจอ) เมื่อเหลือ &lt; [6] วัน [20] ชม.
              </div>
            </div>
          `
        }
      ]
    },
    {
      version: 'v2.3.253',
      date: '2026-12-12 16:25',
      type: 'feature',
      title: 'เพิ่มระบบตั้งลำดับความสำคัญ (Priority 1–10) ใน List ตลาดกลาง — เลขสูงขายก่อน และถ้าเท่ากันขายของแพงสุดก่อนเสมอ',
      badge: 'NEW · MARKET SELL PRIORITY 1-10',
      features: [
        'เพิ่มช่องปรับลำดับความสำคัญ (Priority 1–10 · ค่าเริ่มต้น 5) ให้แต่ละไอเทมใน List ตลาดกลาง ทั้งในหน้าจัดการ List ตลาดกลาง (Local/Cloud), หน้าต่าง Auto-Sell ตลาดกลางของแต่ละจอ, หน้าต่างตั้งค่าลอย และเมนูในเกม',
        'ระบบจัดคิวลงขายตลาดกลางจะยึดลำดับความสำคัญสูงสุดก่อนเสมอ (10 → 1) และหากมีหลายไอเทมอยู่ลำดับเท่ากัน (เช่น Priority 10 สองชิ้น) ระบบจะเลือกขายชิ้นที่มูลค่าแพงที่สุดก่อนเสมอ',
        'รองรับการซิงก์ค่าลำดับความสำคัญครบทุกช่องทาง ทั้งการแชร์ Cloud List ตลาดกลาง, การแนบ List ตลาดกลางใน Plan, การคัดลอกข้ามจอ/ปาร์ตี้ และการสลับช่องวางขายเมื่อชั้นวางเต็ม'
      ],
      fixes: [],
      uiPreviews: [
        {
          title: 'ลำดับความสำคัญ Priority 1–10 ใน List ตลาดกลาง (เลขสูงขายก่อน · เท่ากันขายของแพงก่อน)',
          img: 'assets/updates/cmarket_rule_priority_v23253.svg',
          caption: 'ปรับเลขลำดับ 1–10 ได้ทุกไอเทม โดยรายการที่ Priority สูงกว่าจะได้คิวลงขายก่อน และในกลุ่ม Priority เดียวกันจะขายชิ้นที่แพงที่สุดก่อนเสมอ',
          mockupHtml: `
            <div style="background:#090f1d;border:1px solid #1e293b;border-radius:10px;padding:12px;color:#e2e8f0;font-size:12px;">
              <div style="font-weight:800;color:#fde047;margin-bottom:8px;">🏪 คิวลงขายตลาดกลางอัตโนมัติ (เรียงตาม Priority → ของแพง)</div>
              <div style="display:flex;justify-content:space-between;align-items:center;padding:6px 9px;border-radius:7px;background:rgba(245,158,11,0.12);border:1px solid rgba(250,204,21,0.45);margin-bottom:6px;">
                <span>1️⃣ การ์ดกวางไร้แสง <b style="color:#fde047;">[P10]</b></span>
                <strong style="color:#6ee7b7;">120,000 g (ขายก่อน)</strong>
              </div>
              <div style="display:flex;justify-content:space-between;align-items:center;padding:6px 9px;border-radius:7px;background:rgba(245,158,11,0.08);border:1px solid rgba(250,204,21,0.3);margin-bottom:6px;">
                <span>2️⃣ หินขัดเงา <b style="color:#fde047;">[P10]</b></span>
                <strong style="color:#fde68a;">50,000 g</strong>
              </div>
              <div style="display:flex;justify-content:space-between;align-items:center;padding:6px 9px;border-radius:7px;background:rgba(14,165,233,0.1);border:1px solid rgba(56,189,248,0.35);">
                <span>3️⃣ รูนก้อง <b style="color:#7dd3fc;">[P5]</b></span>
                <strong style="color:#94a3b8;">500,000 g (รอคิว P10 หมด)</strong>
              </div>
            </div>
          `
        }
      ]
    },
    {
      version: 'v2.3.252',
      date: '2026-12-12 14:20',
      type: 'fix',
      title: 'ซ่อนรายการฝากขายของเครื่องที่ออฟไลน์ออกจากหน้าตลาดฝากขายอัตโนมัติ',
      badge: 'UX · STOCK MARKET CLEANUP',
      features: [],
      fixes: [
        'ซ่อนตัวละครและแถบผู้ฝากขายจากเครื่องที่ออฟไลน์อยู่ออกจากหน้าตลาดฝากขาย (ทั้งหน้ารวมเซิร์ฟเวอร์และหน้ารายชื่อผู้ฝากขาย) โดยอัตโนมัติ แม้ผู้ฝากขายจะยังฝากรายการค้างไว้ก็ตาม ช่วยให้พ่อค้าเห็นเฉพาะเครื่องที่ออนไลน์พร้อมจัดการจริง',
        'คำนวณยอดเอมรวมและจำนวนตัวละครในหน้าตลาดฝากขายให้ตรงกับเฉพาะเครื่องที่ออนไลน์อยู่จริง และจะกลับมาแสดงรายการฝากขายเดิมให้อัตโนมัติทันทีที่เครื่องของผู้ฝากขายกลับมาออนไลน์ (ฝั่งผู้ฝากขายยังคงดูและจัดการรายการของตัวเองได้ตามปกติ)'
      ],
      uiPreviews: [
        {
          title: 'หน้าตลาดฝากขายแสดงเฉพาะเครื่องที่ออนไลน์และยอดพร้อมจัดการจริง',
          img: 'assets/updates/stock_hide_offline_machines_v23252.svg',
          caption: 'ผู้ฝากขายหรือตัวละครจากเครื่องที่ออฟไลน์ถูกซ่อนออกจากตลาดฝากขายอัตโนมัติ พร้อมคำนวณยอดรวมเฉพาะเครื่องออนไลน์',
          mockupHtml: `
            <div style="background:#0b1220;border:1px solid #1e293b;border-radius:10px;padding:12px;color:#e2e8f0;font-size:12px;">
              <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:10px;gap:8px;flex-wrap:wrap;">
                <strong style="color:#fef3c7;">🌐 S3 · Nightfall (เฉพาะเครื่องออนไลน์)</strong>
                <span style="padding:2px 8px;border-radius:999px;background:rgba(16,185,129,0.18);color:#6ee7b7;font-weight:700;">🟢 แสดงเฉพาะเครื่องที่ออนไลน์</span>
              </div>
              <div style="padding:8px 10px;border-radius:8px;border:1px dashed #334155;color:#94a3b8;margin-bottom:8px;">
                ⚫ เครื่องออฟไลน์ — ซ่อนออกจากตลาดฝากขายอัตโนมัติ (เมื่อผู้ฝากเปิดเครื่องกลับมาจะแสดงอีกครั้งทันที)
              </div>
              <div style="padding:8px 10px;border-radius:8px;background:#132038;display:flex;justify-content:space-between;align-items:center;">
                <span>👤 ผู้ฝากขายที่เครื่องออนไลน์อยู่</span>
                <strong style="color:#fde68a;">ยอดรวมตรงเฉพาะเครื่องออนไลน์</strong>
              </div>
            </div>
          `
        }
      ]
    },
    {
      version: 'v2.3.251',
      date: '2026-12-12 09:40',
      type: 'fix',
      title: 'แก้บัคไอเทมค้างหลอกเกลื่อนพื้นจนบอทไม่กดสกิล + คืนระยะสัตว์เก็บของแมวหมึก + สู้มอนให้จบกองก่อนเก็บของ',
      badge: 'HOTFIX · GHOST LOOT & FULL DPS SKILLS',
      features: [],
      fixes: [
        'กวาดล้างไอเทมค้างหลอก (ของที่ถูกเก็บไปแล้วแต่ยังโชว์ค้างเต็มพื้น) ออกจากหน้าจอให้อัตโนมัติ ไม่ให้ตัวละครยืนงงพยายามเก็บของลมจนไม่ยอมกดสกิลและทำดาเมจช้า',
        'คืนระยะเก็บของให้สัตว์เลี้ยงเก็บของ (เช่น แมวหมึก) ทำงานเต็มระยะตามจริง ตัวละครจึงไม่ต้องหยุดร่ายสกิลเพื่อเดินแย่งสัตว์เลี้ยงเก็บของใกล้ตัว ช่วยให้ปาร์ตี้กดสกิลต่อเนื่องเต็มดาเมจ',
        'ปรับจังหวะการเก็บของระหว่างสู้กับกองมอนให้เคลียร์มอนรอบตัวให้จบก่อนแล้วค่อยกวาดเก็บของทีเดียว แทนที่จะหยุดร่ายสกิลทุกครั้งที่มีมอนตายหนึ่งตัว (ยกเว้นกรณีของเก่าใกล้หาย ของแรร์/อุปกรณ์ หรือกองของจริงสะสมจำนวนมาก)'
      ]
    },
    {
      version: 'v2.3.250',
      date: '2026-12-12 09:05',
      type: 'fix',
      title: 'แก้บัคระบบหลบบอสไม่ทำงานตอนติดศึกชิงบอส + ปรับพระบิชอปร่ายบัฟแถบ 2 ครบทุกสกิลไม่โดนวงแสงเยียวยาแย่งคิว',
      badge: 'HOTFIX · BOSS DODGE & BISHOP BUFFS',
      features: [],
      fixes: [
        'แก้ไขอาการระบบหลบบอสอัตโนมัติไม่ยอมวาร์ปกลับค่ายหรือย้ายแชนแนลหนีบอส เมื่อบอสในรอบศึกชิงบอส (เช่น ราชาสุสาน) เดินเข้ามาโจมตีตัวละครหรือเพื่อนในปาร์ตี้โดยที่ไม่ได้เปิดโหมดล่าบอสไว้',
        'ปรับปรุงการตรวจจับระยะบอสของสมาชิกในปาร์ตี้ให้แม่นยำขึ้น ทั้งกรณีบอสเดินเข้าใกล้เพื่อนหรือกำลังล็อกเป้าตีเพื่อนในทีม รวมถึงการเดินหลบให้ไม่ติดกำแพงในดันเจี้ยน',
        'แก้ไขปัญหาพระบิชอปสายซัพ+ช่วยตีในแมพอันเดดถูกสกิลวงแสงเยียวยาแย่งจังหวะระหว่างรอบร่ายบัฟ จนบัฟสำคัญในแถบ 2 (เช่น เพลงสวดศึก, พรทะลวงเกราะ, ปีกแสงคุ้มกาย, ม่านแสงคุ้มภัย) ขาดช่วง ทำให้ตอนนี้ร่ายบัฟครบทุกสกิลต่อเนื่องแล้วค่อยช่วยยิงมอนทันที'
      ]
    },
    {
      version: 'v2.3.249',
      date: '2026-12-12 08:20',
      type: 'fix',
      title: 'แก้บัคของตกค้างทำให้บอทค้างไม่ตีมอนในปาร์ตี้ + แก้บัคพระบิชอปไม่ร่ายบัฟให้ทีมในแมพอันเดด',
      badge: 'HOTFIX · PARTY COMBAT & BISHOP BUFFS',
      features: [],
      fixes: [
        'แก้ไขอาการตัวละครสายโจมตีในปาร์ตี้ค้างอยู่ในสถานะเก็บของไม่ยอมตีมอนหรือกดบัฟ เมื่อมีไอเทมบนพื้นที่เพื่อนเก็บไปแล้วหรือหมดอายุค้างอยู่หลายชิ้น ทำให้ตอนนี้ทุกตัวในตี้ช่วยกันตีมอนเต็มกำลังและเก็บเลเวลได้เร็วขึ้นมาก',
        'แก้ไขปัญหาพระบิชอปไม่ยอมร่ายบัฟให้เพื่อนร่วมทีม (เช่น พรทั่วทัพ, บทเพลงเท้าไว, เพลงสวดศึก, พิธีเร่งเวท, พรทะลวงเกราะ, ปีกแสงคุ้มกาย) เมื่อฟาร์มในแมพมอนอันเดดหรือความมืด เพราะสกิลวงแสงเยียวยาแทรกจังหวะการร่ายบัฟ',
        'เพิ่มการกันสกิลแลกเลือดของวอร์ล็อกไม่ให้ถูกจัดขึ้นบาร์อัตโนมัติในทุกรอบบิลด์ และให้ระยะยืนของพระซัพพอร์ตทำงานสม่ำเสมอในทุกโหมดซัพพอร์ต'
      ]
    },
    {
      version: 'v2.3.248',
      date: '2026-12-12 07:40',
      type: 'fix',
      title: 'แก้ปัญหารีสกิลตามแผนวนซ้ำรัวๆ จนเหรียญหมด + เพิ่มกล่องตัวนับรอบรีสกิลในเกม (กด - / + ปรับเองได้) และจำประวัติแยกตามจอและชื่อตัวละคร',
      badge: 'HOTFIX · SKILL RESET GUARD & OVERLAY',
      features: [
        'เพิ่มกล่องลอยแสดงรอบรีสกิลในหน้าจอเกม (ลากย้ายตำแหน่งได้) แสดงตัวเลขเริ่มจาก 0 (ชุดสกิลเริ่มต้นก่อนรีสกิล) และ 1, 2... (ชุดสกิลหลังรีสกิลแต่ละรอบ) พร้อมปุ่ม [ - ] และ [ + ] ใต้กรอบตัวเลขให้กดปรับรอบเองได้ทันทีโดยสลับชุดสกิลและบาร์สกิลให้ตรงรอบที่เลือก',
        'เพิ่มระบบบันทึกประวัติการรีสกิลถาวรแยกตามแต่ละโปรไฟล์จอและชื่อตัวละคร แสดงป้าย "🔄 รีสกิลแล้ว X รอบ" ในหน้าจัดการแผน พร้อมปุ่ม "🧹 ล้างตัวนับ" เมื่อต้องการเริ่มนับใหม่หรือรีสกิลซ้ำโดยตั้งใจ และหากสร้างตัวละครใหม่ (Renew) จะเริ่มนับ 0 ใหม่แยกกันอัตโนมัติ',
        'อัปเดตตัวเลขรอบรีสกิลอัตโนมัติทันทีที่รีสกิลที่ลุงโกโก้สำเร็จ และซิงก์ข้อมูลระหว่างหน้าจอเกมกับหน้าจัดการตลอดเวลา แม้รีโหลดหน้าเกมหรือปิดเปิดจอใหม่ก็ไม่ลืมรอบเดิม'
      ],
      fixes: [
        'แก้ไขปัญหาเร่งด่วนเมื่อถึงขั้นตอนรีสกิลในแผนแล้วบอทวนกลับไปรีสกิลที่ลุงโกโก้ซ้ำๆ ทุกสิบกว่าวินาทีจนเหรียญหมดตัว',
        'เพิ่มเกราะป้องกันหลายชั้น: ไม่สั่งรีสกิลเมื่อยังไม่ได้อัปแต้มสกิล, รอให้เซิร์ฟเวอร์ซิงก์อาชีพหลังเปลี่ยนคลาสและรอให้อัปสกิลหลังรีเสร็จก่อน, จำกัดการรีสกิลแบบเสียเหรียญอัตโนมัติไม่เกิน 1 ครั้งต่อรอบ และใส่ช่วงเวลาคูลดาวน์ป้องกันการกดซ้ำ',
        'แก้ไขปัญหาเงื่อนไขรีสกิลที่ผูกกับการเปลี่ยนอาชีพและเงื่อนไขเหรียญไม่ให้เผลอรีสกิลก่อนเปลี่ยนคลาสเสร็จหรือเด้งกลับไปอัปชุดสกิลรอบเริ่มต้นหลังหักค่ารีสกิล'
      ],
      uiPreviews: [
        {
          title: '🔄 กล่องตัวนับรอบรีสกิลในเกม (กด - / + ได้) และป้ายสรุปรอบรีสกิลในหน้าแผน',
          desc: 'แสดงรอบรีสกิลปัจจุบันเริ่มจาก 0 (ชุดสกิลเริ่มต้น) ถึงรอบหลังรีสกิล พร้อมปุ่มลด/เพิ่มด้านล่างกล่องตัวเลข และบันทึกประวัติแยกตามจอและชื่อตัวละคร',
          img: 'assets/updates/skill_reset_overlay_v23248.svg',
          mockupHtml: '<div style="display:flex;align-items:center;gap:14px;flex-wrap:wrap;font-family:sans-serif;color:#f8fafc;">'
            + '<div style="width:74px;padding:6px;border-radius:10px;background:#0f172a;border:1px solid rgba(192,132,252,0.6);display:flex;flex-direction:column;align-items:center;gap:4px;">'
            + '<div style="font-size:9.5px;font-weight:800;color:#d8b4fe;">🔄 รีสกิล</div>'
            + '<div style="width:58px;height:46px;border-radius:8px;background:#1e1b4b;border:1px solid rgba(216,180,254,0.5);display:flex;flex-direction:column;align-items:center;justify-content:center;line-height:1;">'
            + '<span style="font-size:21px;font-weight:900;color:#fff;">0</span>'
            + '<span style="font-size:8.5px;font-weight:700;color:#93c5fd;margin-top:2px;">Build แรก</span>'
            + '</div>'
            + '<div style="display:flex;gap:4px;width:58px;">'
            + '<span style="flex:1;height:21px;line-height:21px;text-align:center;border-radius:6px;background:#1e293b;border:1px solid rgba(148,163,184,0.45);font-size:14px;font-weight:900;opacity:0.45;">-</span>'
            + '<span style="flex:1;height:21px;line-height:21px;text-align:center;border-radius:6px;background:#7e22ce;border:1px solid rgba(192,132,252,0.6);font-size:14px;font-weight:900;">+</span>'
            + '</div>'
            + '</div>'
            + '<span style="font-size:16px;font-weight:900;color:#a855f7;">➔</span>'
            + '<div style="width:74px;padding:6px;border-radius:10px;background:#0f172a;border:1px solid rgba(52,211,153,0.65);display:flex;flex-direction:column;align-items:center;gap:4px;">'
            + '<div style="font-size:9.5px;font-weight:800;color:#6ee7b7;">🔄 รีสกิล</div>'
            + '<div style="width:58px;height:46px;border-radius:8px;background:#1e1b4b;border:1px solid rgba(52,211,153,0.55);display:flex;flex-direction:column;align-items:center;justify-content:center;line-height:1;">'
            + '<span style="font-size:21px;font-weight:900;color:#fff;">1</span>'
            + '<span style="font-size:8.5px;font-weight:700;color:#6ee7b7;margin-top:2px;">หลังรี #1</span>'
            + '</div>'
            + '<div style="display:flex;gap:4px;width:58px;">'
            + '<span style="flex:1;height:21px;line-height:21px;text-align:center;border-radius:6px;background:#1e293b;border:1px solid rgba(148,163,184,0.55);font-size:14px;font-weight:900;">-</span>'
            + '<span style="flex:1;height:21px;line-height:21px;text-align:center;border-radius:6px;background:#7e22ce;border:1px solid rgba(192,132,252,0.6);font-size:14px;font-weight:900;">+</span>'
            + '</div>'
            + '</div>'
            + '<div style="flex:1;min-width:180px;display:flex;flex-direction:column;gap:6px;font-size:11px;">'
            + '<div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;">'
            + '<span style="padding:2px 8px;border-radius:999px;background:rgba(16,185,129,0.2);color:#6ee7b7;border:1px solid rgba(52,211,153,0.45);font-weight:800;">🔄 รีสกิลแล้ว 1 รอบ</span>'
            + '<span style="padding:2px 8px;border-radius:6px;background:rgba(239,68,68,0.16);color:#fca5a5;border:1px solid rgba(248,113,113,0.45);font-weight:700;">🧹 ล้างตัวนับ</span>'
            + '</div>'
            + '<div style="color:#cbd5e1;font-size:10.5px;">จำรอบรีสกิลแยกตามจอและชื่อตัวละคร ป้องกันการวนรีสกิลซ้ำจนเหรียญหมด</div>'
            + '</div>'
            + '</div>'
        }
      ]
    },
    {
      version: 'v2.3.247',
      date: '2026-12-12 00:50',
      type: 'improvement',
      title: 'ยกเครื่องแผนปาร์ตี้ 5 คน #4 (ศาลพิพากษาคำสาป-ชำระล้าง x2) + ปรับบาร์สกิลและเส้นทางแมพให้เคลียร์มอนไวและยืนชนอึดขึ้นมาก',
      badge: 'PARTY #4 OP META · CURSE-HOLY',
      features: [
        'ปรับลำดับสกิลและสเตตัสทั้ง 5 อาชีพในปาร์ตี้ 5 คน #4 ใหม่ทั้งหมด: นักดาบคู่เพิ่มเลือดและผิวเหล็กตั้งแต่ต้น, นักฆ่าคาทาร์จัดเต็มอุกกาบาตเงา + อาบพิษมรณะ + ระเบิดพิษหมู่โดยไม่เสียแต้มให้สกิลล่องหน, นักล่าหมาป่าปลดเหยี่ยวสายฟ้าทะลุเกราะตั้งแต่ต้น, วอร์ล็อกตะเกียงเร่งสกิลดูดเลือด/บาเรียและปิดออโต้สกิลแลกเลือด 30%, บิชอปจัดเต็มสกิลเจาะเกราะ/ลดร่าย/ลดดาเมจทั้งตี้',
        'ปรับเส้นทางแมพช่วงเลเวล 44–59 ของปาร์ตี้ #4 จากเกาะหินลอยลม (ที่มอนเกราะหนาและไม่ได้โบนัสธาตุแสง) เป็นสุสานใต้ดินชั้น 2 (Lv.44–54 มอนอันเดด/วิญญาณรับดาเมจธาตุแสง x2 เต็มๆ) แล้วต่อด้วยบ่อโคลนพิษเดือด (Lv.55–59) ก่อนขึ้นเส้นทางขึ้นเหนือ (Lv.60+) และตั้งค่าปาร์ตี้เป็น EXP แชร์กัน + ปักหลักเกาะกลุ่มให้อัตโนมัติ',
        'เพิ่มระบบจัดลำดับบาร์สกิลอัตโนมัติให้สายนักดาบคู่, วอร์ล็อกตะเกียง และนักฆ่า พร้อมกันสกิลแลกเลือดไม่ให้บอทเผลอกดออโต้เองระหว่างฟาร์ม'
      ],
      fixes: [
        'แก้ไขปัญหาแผนนักฆ่าในปาร์ตี้ #4 ที่เดิมเผลอเผาแต้มสกิล 11 แต้มลงสายล่องหนจนขาดสกิล AoE และพิษช่วงจ๊อบกลาง',
        'แก้ไขปัญหาวอร์ล็อกตะเกียงกดสกิลแลก HP 30% อัตโนมัติและยังไม่มีสกิลดูดเลือดจนทำให้ตายบ่อยในวงมอน'
      ]
    },
    {
      version: 'v2.3.246',
      date: '2026-12-11 22:40',
      type: 'improvement',
      title: 'เปิดใช้งานระบบแชทบอทอัตโนมัติ (กระซิบ / ปาร์ตี้ / กิลด์) เป็นค่าเริ่มต้นให้อัตโนมัติสำหรับทุกคน',
      badge: 'BOT SOCIAL CHAT · DEFAULT ON',
      features: [
        'ตั้งค่าเริ่มต้นเปิดระบบ "💬 แชทบอท (กระซิบ/ตี้/กิลด์)" ให้ทำงานอัตโนมัติทันทีสำหรับทุกคน (อิงตามสถานะ START BOT เท่านั้น) โดยผู้ใช้งานสามารถเข้าไปกดปิดหรือปรับความถี่เองได้ตลอดเวลาในเมนูตั้งค่า'
      ],
      fixes: []
    },
    {
      version: 'v2.3.245',
      date: '2026-12-11 22:18',
      type: 'improvement',
      title: 'ตั้งค่าเริ่มต้นเปิด "เริ่มทำงานบอทต่อทันที (Auto-Resume)" ให้อัตโนมัติเมื่อสร้างโปรไฟล์ใหม่',
      badge: 'NEW PROFILE DEFAULT · AUTO-RESUME ON',
      features: [
        'เมื่อสร้างโปรไฟล์จอใหม่ (ทั้งสร้างทีละจอและสร้างพร้อมกันหลายจอ) ระบบจะติ๊กเปิด "เริ่มทำงานบอทต่อทันที (Auto-Resume)" ให้อัตโนมัติทันที ไม่ต้องไล่กดเปิดทีละจออีกต่อไป (โปรไฟล์เดิมที่มีอยู่แล้วจะยังคงค่าเดิมที่ตั้งไว้ไม่ถูกเปลี่ยนแปลง)'
      ],
      fixes: []
    },
    {
      version: 'v2.3.244',
      date: '2026-12-11 19:55',
      type: 'fix',
      title: 'แก้ไขรายการบัญชี iCloud+ แสดงช่องเปล่าซ้ำ ๆ แทนที่จะแสดงบัญชี Apple ID จริงที่มีอยู่',
      badge: 'HOTFIX · ICLOUD+ ACCOUNT LIST DISPLAY',
      features: [],
      fixes: [
        'แก้ไขปัญหาการแสดงผลผิดพลาดที่หน้ารายการบัญชี iCloud+ นำรายการบัญชีที่สมัครไว้ไปแสดงซ้ำเป็น "บัญชี #1" จำนวนมาก จนบดบังบัญชี iCloud+ หลักของคุณ — ข้อมูลบัญชี iCloud+ และคลังเมลเดิมทั้งหมดยังอยู่ครบ 100%',
        'แสดงบัญชี iCloud+ ทั้งหมดที่มีอยู่ พร้อมตัวนับจำนวนและปุ่มลบ 🗑️ ที่บัญชี #1 อย่างถูกต้อง'
      ],
      uiPreviews: [
        {
          title: '✅ รายการบัญชี iCloud+ กลับมาแสดงถูกต้องครบทุกช่อง',
          desc: 'แสดงเฉพาะบัญชี iCloud+ จริงที่มีอยู่พร้อมปุ่มลบช่อง #1 โดยไม่ปนกับรายชื่อไอดีเกมในคลัง',
          img: 'assets/updates/ui_v23243_icloud_delete_slot1.svg',
          mockupHtml: '<div style="display:flex;flex-direction:column;gap:8px;font-family:sans-serif;font-size:11.5px;color:#e2e8f0;">'
            + '<div style="display:flex;justify-content:space-between;align-items:center;padding:8px 10px;border-radius:8px;background:#0b1329;border:1px solid rgba(52,211,153,0.4);">'
            + '<div><b>🍎 บัญชี #1</b> <span style="padding:1px 7px;border-radius:999px;background:rgba(16,185,129,0.22);color:#6ee7b7;font-size:10px;">✅ พร้อมใช้งาน</span> <span style="color:#93c5fd;font-size:10px;">📦 คลัง: 203</span></div>'
            + '<span style="padding:3px 7px;border-radius:6px;border:1px solid #f87171;color:#fca5a5;font-weight:700;">🗑️</span>'
            + '</div>'
            + '<div style="display:flex;justify-content:space-between;align-items:center;padding:8px 10px;border-radius:8px;background:#0b1329;border:1px solid rgba(52,211,153,0.4);">'
            + '<div><b>🍎 บัญชี #2</b> <span style="padding:1px 7px;border-radius:999px;background:rgba(16,185,129,0.22);color:#6ee7b7;font-size:10px;">✅ พร้อมใช้งาน</span> <span style="color:#93c5fd;font-size:10px;">📦 คลัง: 200</span></div>'
            + '<span style="padding:3px 7px;border-radius:6px;border:1px solid #f87171;color:#fca5a5;font-weight:700;">🗑️</span>'
            + '</div>'
            + '</div>'
        }
      ]
    },
    {
      version: 'v2.3.243',
      date: '2026-12-11 19:50',
      type: 'improvement',
      title: 'เปิดให้ลบช่องบัญชี iCloud+ ช่องแรก (บัญชี #1) ออกได้แล้ว พร้อมล้างเซสชันเก่าให้อัตโนมัติ',
      badge: 'ICLOUD+ SLOTS · DELETE SLOT #1 · CLEAN SESSION',
      features: [
        'เพิ่มปุ่มถังขยะ 🗑️ สำหรับลบบัญชี iCloud+ ช่อง #1 ได้เหมือนช่องอื่น ๆ ไม่บังคับล็อกไว้อีกต่อไป และลบครบทุกช่องได้โดยจะไม่เด้งกลับมาเองหลังรีเฟรช',
        'เมื่อกด "➕ เพิ่มบัญชี iCloud+" หลังจากลบช่อง #1 ออกไปแล้ว ระบบจะสร้างเป็นช่อง #1 ให้ใหม่โดยอัตโนมัติ พร้อมล้างเซสชันเก่าของช่อง #1 ออกให้สะอาดไม่ปะปนกับบัญชีใหม่'
      ],
      fixes: [
        'แสดงข้อความแนะนำเมื่อยังไม่มีบัญชี iCloud+ อยู่ในรายการ และปรับตัวนับจำนวนบัญชีพร้อมใช้ให้ตรงตามจำนวนช่องจริง'
      ],
      uiPreviews: [
        {
          title: '🗑️ ปุ่มลบบัญชี #1 ในรายการบัญชี iCloud+',
          desc: 'ลบช่องแรกออกได้ทันทีเหมือนบัญชี #2 และ #3 และเพิ่มกลับมาใหม่ได้ตลอดเวลา',
          img: 'assets/updates/ui_v23243_icloud_delete_slot1.svg',
          mockupHtml: '<div style="display:flex;flex-direction:column;gap:8px;font-family:sans-serif;font-size:11.5px;color:#e2e8f0;">'
            + '<div style="display:flex;justify-content:space-between;align-items:center;padding:8px 10px;border-radius:8px;background:#0b1329;border:1px solid rgba(148,163,184,0.3);">'
            + '<div><b>🍎 บัญชี #1</b> <span style="padding:1px 7px;border-radius:999px;background:rgba(148,163,184,0.2);color:#cbd5e1;font-size:10px;">⚪ ยังไม่ Login</span> <span style="color:#93c5fd;font-size:10px;">📦 คลัง: 0</span><div style="color:#94a3b8;font-size:10.5px;">Apple ID: <b style="color:#e2e8f0;">account1@gmail.com</b></div></div>'
            + '<div style="display:flex;gap:5px;align-items:center;"><span style="padding:3px 8px;border-radius:6px;background:linear-gradient(135deg,#4f46e5,#0284c7);color:#fff;font-size:10.5px;">🔑 Login</span><span style="padding:3px 7px;border-radius:6px;border:1px solid #f87171;background:rgba(248,113,113,0.18);color:#fca5a5;font-weight:700;">🗑️ ลบได้</span></div>'
            + '</div>'
            + '<div style="padding:7px 10px;border-radius:8px;background:rgba(15,23,42,0.55);border:1px dashed rgba(148,163,184,0.3);color:#94a3b8;font-size:10.5px;text-align:center;">ลบแล้วไม่เด้งกลับมาเอง · กด ➕ เพิ่มบัญชี iCloud+ เพื่อสร้างช่อง #1 ใหม่ได้ตลอด</div>'
            + '</div>'
        }
      ]
    },
    {
      version: 'v2.3.242',
      date: '2026-12-11 17:45',
      type: 'improvement',
      title: 'อัปเกรดรูปแบบชื่อตัวละครใหม่หลากหลายสไตล์ (รองรับเว้นวรรค & ไม่ใส่เลขต่อท้าย) + แก้ระบบใช้ตั๋วเช่าสัตว์เก็บของออโต้ไม่ทำงาน',
      badge: 'SMART CHAR NAMES · SPACED NAMES · PET RENTAL AUTO-USE FIX',
      features: [
        'ขยายคลังชื่อตัวละครและอัปเกรดรูปแบบการสุ่มชื่อใหม่ให้ดูเป็นธรรมชาติเหมือนผู้เล่นจริงมากขึ้น ทั้งชื่อภาษาไทยแบบเว้นวรรค 2 คำ (สายฮา ของกิน น่ารัก เท่ๆ), ชื่อมินิมอลตัวพิมพ์เล็ก, ชื่อสไตล์ญี่ปุ่น/เกาหลีสั้นๆ, ชื่อคาเฟ่น่ารัก และชื่อแฟนตาซีแบบเว้นวรรค',
        'รองรับการตั้งชื่อแบบมีเว้นวรรคตามกฎในเกม และตัดรูปแบบการสุ่มชื่อที่ใส่ตัวเลขเรียงหรือตัวเลขสุ่มต่อท้ายออกทั้งหมด'
      ],
      fixes: [
        'แก้ไขปัญหาเปิด "ใช้ตั๋วเช่าสัตว์เก็บของออโต้ (แมวหมึกเมื่อหมดเวลา)" แล้วไม่ยอมกดใช้ตั๋วในกระเป๋าเมื่อไม่ได้เปิดช่วยทำเควสหลัก พร้อมช่วยเรียกแมวหมึกออกมาเก็บของให้อัตโนมัติหากเวลาเช่ายังเหลืออยู่',
        'แก้ไขปัญหาตัวเลือกเปิดกล่องสุ่มในกระเป๋าอัตโนมัติให้ทำงานได้ทันทีแม้ไม่ได้เปิดช่วยทำเควสหลัก'
      ]
    },
    {
      version: 'v2.3.241',
      date: '2026-12-11 17:30',
      type: 'feature',
      title: 'เพิ่มระบบแชทบอทอัตโนมัติ (กระซิบ / ปาร์ตี้ / กิลด์) คุยโต้ตอบแบบคนจริง & ถามซื้อ/รับไอเทม อิงตามสถานะ START BOT',
      badge: 'BOT SOCIAL CHAT · WHISPER / PARTY / GUILD · TRADE TOPICS',
      features: [
        'เพิ่มเมนู "💬 แชทบอท (กระซิบ/ตี้/กิลด์)" ในเมนูตั้งค่า: ให้บอทส่งข้อความพูดคุยโต้ตอบกันเองได้ทั้งทางช่อง กระซิบ, แชทปาร์ตี้ และแชทกิลด์ อย่างเป็นธรรมชาติ (ฟรี 100% ไม่ต้องใช้ API Key และไม่ใช้โทรโข่ง)',
        'คลังบทสนทนาผสมคำ 18 หมวด พร้อมนิสัยการพิมพ์แยกตามตัวละครและระบบกันข้อความซ้ำ: รวมบทสนทนาถามรับ/ซื้อการ์ด รูน แร่ อุปกรณ์ ถามปล่อยของ เช็คราคาตลาดกลาง ชวนคุยเรื่องแมพที่อยู่จริง เลเวล อาชีพ ดัน 100 ชั้น บอส และทักทายตามช่วงเวลา',
        'อิงตามสถานะบอทอย่างเคร่งครัด: เลือกเฉพาะจอที่เปิดอยู่และกด START BOT ทำงานอยู่เท่านั้น หากกดหยุดบอทหรือตัวละครกำลังเทรด/ตรวจจับคนจริง ระบบจะงดหรือยกเลิกการพิมพ์ทันที',
        'เพิ่มปุ่มสุ่มดูตัวอย่างบทสนทนา, ปุ่มทดสอบคุยจริง 1 รอบ และประวัติการส่งข้อความล่าสุดในหน้าตั้งค่า'
      ],
      fixes: [],
      uiPreviews: [
        {
          title: '💬 หน้าตั้งค่าแชทบอทอัตโนมัติ (กระซิบ / ปาร์ตี้ / กิลด์)',
          desc: 'เลือกช่องทางการคุย ความถี่ หัวข้อถามซื้อ-ขายไอเทม และสุ่มดูตัวอย่างบทสนทนาได้ทันที',
          img: 'assets/updates/ui_v23241_social_chat_modal.svg',
          mockupHtml: '<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(240px,1fr));gap:10px;font-family:sans-serif;font-size:11.5px;color:#e2e8f0;">'
            + '<div style="background:#0b1329;border:1px solid rgba(244,114,182,0.55);border-radius:10px;padding:10px;">'
            + '<div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:6px;"><strong style="color:#f9a8d4;">💬 กระซิบ · ถามรับ/ขายของ</strong><span style="padding:2px 8px;border-radius:6px;background:rgba(16,185,129,0.2);color:#6ee7b7;font-weight:700;">▶ เฉพาะ START BOT</span></div>'
            + '<div style="color:#e2e8f0;">ทักคุยเรื่องการ์ด รูน แร่ เช็คราคาตลาดกลาง แมพฟาร์ม ดัน และบอส ดึงบริบทจริงในเกม</div>'
            + '</div>'
            + '<div style="background:#0b1329;border:1px solid rgba(96,165,250,0.55);border-radius:10px;padding:10px;">'
            + '<div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:6px;"><strong style="color:#93c5fd;">👥 ปาร์ตี้ &amp; 🏰 กิลด์</strong><span style="padding:2px 8px;border-radius:6px;background:rgba(96,165,250,0.2);color:#bfdbfe;font-weight:700;">18 หมวดผสมคำ</span></div>'
            + '<div style="color:#cbd5e1;">สลับคู่คุยอัตโนมัติ มีระบบกันข้อความซ้ำ พิมพ์แยกบรรทัด และกำหนดโควตาต่อวันได้</div>'
            + '</div>'
            + '</div>'
        }
      ]
    },
    {
      version: 'v2.3.240',
      date: '2026-12-11 17:05',
      type: 'improvement',
      title: 'ไม่คิดส่วนบุญจอที่โดนระงับในคืนนั้นๆ พร้อมคืนยอดอัตโนมัติ (และคิดแทนทันทีเมื่อสร้าง/เปิดจอใหม่)',
      badge: 'NO MERIT ON BANNED SCREENS · AUTO REFUND · RE-CHARGE ON RECREATE',
      features: [
        'ยกเว้นค่าส่วนบุญรายวันให้จอที่โดนระงับ: เมื่อตรวจพบจอใดโดนระงับภายในวัน/คืนนั้น ระบบจะงดคิดส่วนบุญให้ทันที และหากจอนั้นถูกหักส่วนบุญไปแล้วในวันเดียวกัน ระบบจะคืนยอดส่วนบุญของจอนั้นกลับเข้าบัญชีให้อัตโนมัติ (รวมทั้งเรทพื้นฐานและค่าแยก IP)',
        'สร้างใหม่แล้วเปิดจอเล่นต่อจะคิดส่วนบุญแทนทันที: หากมีการแก้ไขไอดี/สมัครใหม่ในจอเดิมหรือสร้างโปรไฟล์ใหม่ขึ้นมาแทนที่แล้วเปิดใช้งาน ระบบจะกลับมาคิดส่วนบุญรายวันตามปกติให้โดยไม่เสียซ้ำซ้อนกับจอที่โดนระงับไปแล้ว',
        'แสดงรายการ "🚫 คืนส่วนบุญจอโดนระงับ" และ "🔄 คิดส่วนบุญจอสร้าง/เปิดใหม่" แยกชัดเจนในหน้าใบสรุปส่วนบุญ'
      ],
      fixes: [
        'แก้ไขไม่ให้จอที่โดนระงับค้างอยู่ถูกนับรวมเป็นจอรอคิดค่าบริการในคืนนั้น หรือถูกคิดยอดเพิ่มย้อนหลังเมื่อมีการปรับเรทประจำวัน'
      ],
      uiPreviews: [
        {
          title: '🚫 ไม่คิดส่วนบุญจอที่โดนระงับ & 🔄 คิดส่วนบุญเมื่อสร้าง/เปิดจอใหม่',
          desc: 'คืนส่วนบุญของจอที่โดนระงับในคืนนั้นให้อัตโนมัติ และเริ่มคิดส่วนบุญใหม่ทันทีเมื่อสร้างหรือเปิดจอใหม่ขึ้นมาเล่นแทน',
          img: 'assets/updates/ui_v23240_ban_merit_waiver.svg',
          mockupHtml: '<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(240px,1fr));gap:10px;font-family:sans-serif;font-size:11.5px;color:#e2e8f0;">'
            + '<div style="background:#06221b;border:1px solid rgba(52,211,153,0.55);border-radius:10px;padding:10px;">'
            + '<div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:6px;"><strong style="color:#6ee7b7;">🚫 จอโดนระงับ (คืนนั้น)</strong><span style="padding:2px 8px;border-radius:6px;background:rgba(16,185,129,0.2);color:#34d399;font-weight:700;">+1.00 ส่วนบุญ</span></div>'
            + '<div style="color:#a7f3d0;">งดคิดส่วนบุญทันที และคืนยอดที่หักไปแล้วในวันเดียวกันเข้ากระเป๋าส่วนบุญอัตโนมัติ</div>'
            + '</div>'
            + '<div style="background:#172554;border:1px solid rgba(96,165,250,0.55);border-radius:10px;padding:10px;">'
            + '<div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:6px;"><strong style="color:#93c5fd;">🔄 สร้างใหม่ + เปิดจอ</strong><span style="padding:2px 8px;border-radius:6px;background:rgba(251,146,60,0.2);color:#fdba74;font-weight:700;">คิดแทนทันที</span></div>'
            + '<div style="color:#bfdbfe;">เมื่อสร้างไอดีใหม่หรือเปิดจอใหม่เข้ามาทำงาน ระบบจะเริ่มคิดค่าบริการของจอใหม่ให้อัตโนมัติ</div>'
            + '</div>'
            + '</div>'
        }
      ]
    },
    {
      version: 'v2.3.239',
      date: '2026-12-11 16:40',
      type: 'improvement',
      title: 'ปิดจอเฉพาะตัวที่โดนระงับจริง (เลิกปิดจอมะเร็งในวง) พร้อมปุ่ม "☣️ เคลียร์มะเร็ง" ด้านบนสุดล้างทั้งหมดในคลิกเดียว',
      badge: 'SINGLE BAN CLOSE · KEEP SIBLINGS · ONE-CLICK CLEAR CANCER',
      features: [
        'ปรับระบบจัดการเมื่อพบไอดีโดนระงับ: สั่งปิดหน้าต่างเกมเฉพาะจอที่โดนระงับจริงและบล็อค Proxy IP ที่มีปัญหาเท่านั้น ส่วนจออื่นที่อยู่ในวงเดียวกัน ("☣️ มะเร็ง") จะยังคงเปิดทำงานต่อเนื่องตามปกติพร้อมสลับ Proxy IP ใหม่ให้อัตโนมัติ ไม่โดนสั่งปิดตามไปด้วยแล้ว',
        'เพิ่มปุ่ม "☣️ เคลียร์มะเร็ง" พร้อมตัวเลขบอกจำนวนไว้บนแถบเมนูด้านบนสุดของหน้าจัดการ เพื่อกดล้างสถานะมะเร็งออกทั้งหมดในคลิกเดียว โดยไม่ไปล้างสถานะโดนระงับหรือสถานะติดคุกของจออื่น'
      ],
      fixes: [
        'ยกเลิกการปิดจอและยกเลิกการสุ่มเปลี่ยนเครื่องของจออื่นในวงเดียวกันเมื่อมีจอใดจอหนึ่งโดนระงับ เพื่อลดการรบกวนจอที่ยังฟาร์มอยู่ตามปกติ'
      ],
      uiPreviews: [
        {
          title: '☣️ ปุ่ม "เคลียร์มะเร็ง" ด้านบนสุด & ปิดจอเฉพาะตัวที่โดนระงับจริง',
          desc: 'จออื่นในวงจะไม่โดนปิดตามเมื่อมีตัวโดนระงับ และสามารถกดล้างป้ายมะเร็งทั้งหมดได้ทันทีจากแถบด้านบนสุด',
          img: 'assets/updates/ui_v23239_clear_cancer_top_btn.svg',
          mockupHtml: '<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(240px,1fr));gap:10px;font-family:sans-serif;font-size:11.5px;color:#e2e8f0;">'
            + '<div style="background:#0b1329;border:1px solid rgba(248,113,113,0.55);border-radius:10px;padding:10px;">'
            + '<div style="color:#fda4af;font-weight:800;margin-bottom:6px;">☣️ ปุ่มด้านบนสุด: เคลียร์มะเร็ง [จำนวน]</div>'
            + '<div style="color:#e2e8f0;line-height:1.5;">• อยู่ติดกับปุ่ม <b>เปิดทุกจอ / ปิดทุกจอ</b> และ <b>เพิ่มโปรไฟล์</b><br>• กดคลิกเดียวเพื่อล้างป้าย <b>☣️ มะเร็ง</b> ของทุกจอพร้อมกัน<br>• คงสถานะ <b>🚫 โดนระงับ</b> และ <b>🚨 ติดคุก</b> จริงไว้ตามเดิม</div>'
            + '</div>'
            + '<div style="background:#0b1329;border:1px solid rgba(52,211,153,0.55);border-radius:10px;padding:10px;">'
            + '<div style="color:#6ee7b7;font-weight:800;margin-bottom:6px;">🛡️ ปิดจอเฉพาะตัวที่โดน (ไม่ปิดจอมะเร็ง)</div>'
            + '<div style="color:#e2e8f0;line-height:1.5;">• จอที่โดนระงับ: ปิดจอนี้ + บล็อค IP เดิม<br>• จออื่นในวง: <b>เปิดทำงานต่อตามปกติ</b> และรับ Proxy IP ใหม่ให้เอง</div>'
            + '</div></div>'
        }
      ]
    },
    {
      version: 'v2.3.238',
      date: '2026-12-11 13:40',
      type: 'improvement',
      title: 'อัปเกรดระบบจัดการ Proxy: ลดอาการค้างโหลดจากการลองเชื่อมต่อซ้ำ + ประหยัดเน็ต Proxy เพิ่มจากแคชเสียงและไลบรารี Captcha',
      badge: 'PROXY TIMEOUT GUARD · RANGE CACHE · BANDWIDTH SAVER',
      features: [
        'แยกสคริปต์ประกอบหน้าตรวจบอทจากโครงข่ายภายนอกออกเป็นวิ่งตรงโดยไม่กระทบ IP หลักที่ใช้ยืนยันตัวตน ช่วยประหยัดแบนด์วิธ Proxy',
        'รองรับการเสิร์ฟไฟล์เสียงและไฟล์ที่เบราว์เซอร์ขอข้อมูลเป็นช่วงจากแคชในเครื่องโดยตรง ไม่ต้องโหลดผ่าน Proxy ซ้ำเมื่อเปิดหลายจอ'
      ],
      fixes: [
        'แก้ปัญหาเมื่อไอพี Proxy เกิดอาการหมดเวลาเชื่อมต่อ แล้วระบบเดิมลองยิงซ้ำถี่หลายรอบจนค้างสะสมและเกิดข้อผิดพลาดเชื่อมต่อพร้อมกันสูง: ปรับให้หยุดยิงซ้ำทันทีเมื่อปลายทางหมดเวลา ขยายเพดานเวลารอต่อรอบให้เหมาะสม และพักไอพีที่มีปัญหาชั่วคราวเพื่อลดอาการจอค้างโหลด'
      ],
      uiPreviews: []
    },
    {
      version: 'v2.3.237',
      date: '2026-12-11 12:55',
      type: 'feature',
      title: 'เพิ่มเมนูเลือกเงื่อนไขบนปุ่ม "ปิดทุกจอ ▾" — ปิดเฉพาะจอที่มีปัญหา/กำลังโหลดค้างได้ทันทีโดยไม่กระทบจออื่น',
      badge: 'SELECTIVE STOP MENU · PROBLEM SCREENS · QUICK BAR',
      features: [
        'อัปเกรดปุ่ม "⏹️ ปิดทุกจอ ▾" ด้านบนให้มีเมนูเลือกเงื่อนไขปิดจอคล้ายปุ่มเปิดจอ: กดสั่งปิดเฉพาะ "⚠️ จอที่มีปัญหา / ค้างนอกเกมทั้งหมด", "⏳ เฉพาะจอที่กำลังโหลด / เชื่อมต่อค้าง", "🚨 เฉพาะจอเออเร่อ / โดนแบน / ติดคุก", "⏸️ เฉพาะจอที่บอทหยุดทำงาน" หรือ "⏹️ ปิดทุกจอทั้งหมด" ได้ทันที',
        'รองรับตัวกรองแบบละเอียดตามสถานะจอและกลุ่ม (ทั้งหมด / ฟาร์มเดี่ยว / ปาร์ตี้) พร้อมรายการติ๊กเลือกรายจอด้วยตนเอง เพื่อปิดเฉพาะจอที่ต้องการโดยปล่อยให้จอปกติที่เหลือทำงานต่อเนื่อง',
        'เพิ่มปุ่มลัด "⏹️ ปิดแถบนี้" บนหัวกลุ่ม "⚠️ จอที่มีปัญหา / ไม่ได้อยู่ในเกม" ข้างปุ่ม "🔄 รีเฟรชแถบนี้" เพื่อกดปิดจอที่ค้างโหลดหรือค้างหน้าล็อกอินทั้งหมดในแถบนั้นได้ในคลิกเดียว'
      ],
      fixes: [],
      uiPreviews: [
        {
          title: '⏹️ เมนูเลือกปิดจอตามเงื่อนไข & ปุ่ม "ปิดแถบนี้" บนหัวกลุ่มจอที่มีปัญหา',
          desc: 'เลือกปิดเฉพาะจอที่กำลังโหลดค้างหรือค้างนอกเกมได้ทันทีจากปุ่ม ปิดทุกจอ ▾ หรือปุ่ม ⏹️ ปิดแถบนี้ โดยไม่กระทบจอที่ฟาร์มอยู่',
          img: 'assets/updates/ui_v23237_stop_all_menu.svg',
          mockupHtml: '<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(240px,1fr));gap:10px;font-family:sans-serif;font-size:11.5px;color:#e2e8f0;">'
            + '<div style="background:#0b1329;border:1px solid rgba(248,113,113,0.55);border-radius:10px;padding:10px;">'
            + '<div style="color:#fda4af;font-weight:800;margin-bottom:6px;">⏹️ ปิดทุกจอ ▾ (เมนูเลือกเงื่อนไขปิดจอ)</div>'
            + '<div style="background:rgba(245,158,11,0.16);border:1px solid rgba(251,191,36,0.48);border-radius:7px;padding:6px 8px;margin-bottom:5px;color:#fef3c7;">⚠️ ปิดจอที่มีปัญหา / ค้างนอกเกมทั้งหมด</div>'
            + '<div style="background:rgba(245,158,11,0.12);border:1px solid rgba(251,191,36,0.38);border-radius:7px;padding:6px 8px;margin-bottom:5px;color:#fde68a;">⏳ ปิดเฉพาะจอที่กำลังโหลด / เชื่อมต่อค้าง</div>'
            + '<div style="color:#94a3b8;font-size:10.8px;">+ กรองสถานะ/ปาร์ตี้ และติ๊กเลือกรายจอได้</div>'
            + '</div>'
            + '<div style="background:#0b1329;border:1px solid rgba(251,191,36,0.55);border-radius:10px;padding:10px;">'
            + '<div style="color:#fde68a;font-weight:800;margin-bottom:6px;">⚠️ หัวกลุ่มจอที่มีปัญหา / ไม่ได้อยู่ในเกม</div>'
            + '<div style="display:flex;gap:6px;flex-wrap:wrap;margin-bottom:6px;">'
            + '<span style="background:rgba(239,68,68,0.28);border:1px solid rgba(251,113,133,0.65);border-radius:6px;padding:4px 8px;color:#ffe4e6;font-weight:700;">⏹️ ปิดแถบนี้ (N จอ)</span>'
            + '<span style="background:rgba(245,158,11,0.28);border:1px solid rgba(251,191,36,0.65);border-radius:6px;padding:4px 8px;color:#fef08a;font-weight:700;">🔄 รีเฟรชแถบนี้ (N จอ)</span>'
            + '</div>'
            + '<div style="color:#cbd5e1;font-size:11px;">ปิดเฉพาะจอค้างโหลดหรือค้างนอกเกมยกแถบได้ในคลิกเดียว</div>'
            + '</div>'
            + '</div>'
        }
      ]
    },
    {
      version: 'v2.3.236',
      date: '2026-12-11 10:55',
      type: 'fix',
      title: 'แก้บั๊ก Plan Script ไม่รีสกิลตามแผนหลังเปลี่ยนคลาสและอัปสกิลตกหล่นหลังรีเซ็ตจนต้องวนกลับค่ายซ้ำ',
      badge: 'PLAN RESKILL FIX · INSTANT POST-RESET SKILL ALLOCATION',
      features: [],
      fixes: [
        'แก้บั๊กที่ระบบเผลอยืนยันว่า "รีสกิลเสร็จแล้ว" ระหว่างที่กำลังรอเซิร์ฟเวอร์ตอบกลับคำสั่งรีเซ็ต ทำให้หากเซิร์ฟเวอร์ยกเลิกหรือรีเซ็ตไม่ผ่าน ตัวละครจะถือสกิลคลาสเก่าค้างไว้โดยไม่กลับไปรีใหม่ พร้อมระบบตรวจจับและแก้สถานะอัตโนมัติสำหรับตัวละครคลาส 2+ ที่ยังมีสิทธิ์รีสกิลฟรีเหลืออยู่',
        'แก้ปัญหาหลังรีสกิลที่ลุงโกโก้แล้วระบบหน่วงการอัปสกิลจนตัวละครออกไปฟาร์มโดยมีแต้มสกิลค้างเต็มตัวหรือไม่มีสกิลใช้ แล้ววนกลับเข้าค่ายซ้ำ: ปรับให้หลังรีสกิล, หลังเปลี่ยนอาชีพ หรือหลังรีสเตตัส ระบบจะลงแต้มสกิลทั้งหมดตามแผนทันทีแบบครบชุดก่อนออกจากค่าย',
        'แก้จังหวะชนกันระหว่างคำสั่งเปลี่ยนอาชีพกับคำสั่งรีสกิล รวมถึงการหน่วงสั้น ๆ หลังรีสเตตัสฟรี (<Lv.40) เพื่อให้การเดินเข้าใกล้ลุงโกโก้และการส่งคำสั่งรีสกิลราบรื่น ไม่ล้มเหลวหรือเด้งกลับระหว่างทาง',
        'แก้ปัญหาที่ระบบเดิมเผลอปิดการรีสกิลถาวรเมื่อเกิดเหตุขัดข้องชั่วคราวครบ 3 ครั้ง (เช่น ตายระหว่างทางหรือลุงโกโก้ตอบกลับช้า): ปรับเป็นการพักรอชั่วคราวแล้วกลับมาลองรีสกิลใหม่อัตโนมัติ โดยจะข้ามเฉพาะกรณีที่ไม่มีสิทธิ์รีสกิลจริง ๆ เท่านั้น'
      ],
      uiPreviews: []
    },
    {
      version: 'v2.3.235',
      date: '2026-12-11 09:30',
      type: 'feature',
      title: 'ย้อนแมพฟาร์มในแพลนเมื่อตายบ่อยจนเงินต่ำกว่า 1,000 เหรียญ + หลบบอส 100 ชั้นเลี่ยงกำแพง & กันวนเกินรอบ + ค้นหากล่องรูนข้ามไอดี',
      badge: 'PLAN STEP-DOWN · 100F DODGE & ANTI-LOOP · RUNE BOX SCAN',
      features: [
        'ระบบย้อนแมพฟาร์มในแพลนอัตโนมัติ: หากตัวละครย้ายไปแมพแพลนระดับสูงขึ้น (เช่น แมพ Lv.64) แล้วตายบ่อยจนเงินเหลือไม่ถึง 1,000 เหรียญ บอทจะถอยกลับไปฟาร์มแมพก่อนหน้าในแพลน 1 ขั้น (เช่น แมพ Lv.48) เพื่อสะสมเงินและเติมยาให้พร้อมก่อนค่อยกลับขึ้นแมพเดิม (หากยังตายซ้ำในแมพที่ถอยลงมา ก็จะถอยลดหลั่นลงอีกขั้นให้อัตโนมัติ)',
        'อัปเกรดระบบค้นหารูนก้อง / กัดกร่อนทองข้ามไอดี: เพิ่มการตรวจหา "📦 กล่องรูน" พร้อมกันในรอบเดียว ทั้งในคลังร่วมไอดี กระเป๋าและคลังค่ายของตัวหลัก รวมถึงกระเป๋า คลังค่าย และตลาดกลางของตัวรอง Lv>1 ทุกตัว พร้อมแสดงจำนวนและตำแหน่งที่พบชัดเจนบนแถบแจ้งเตือนและหน้าต่างค้นหา'
      ],
      fixes: [
        'แก้ปัญหาบอทในดันเจี้ยนรากต้นไม้มืด 100 ชั้นหลบสกิลบอสแล้วโดนต้อนเข้ามุมกำแพงจนติดแหง็กตาย: ปรับให้สแกน 16 ทิศทางรอบตัวเพื่อหาจุดหลบที่เป็นพื้นที่โล่ง หลีกเลี่ยงทางตันและกำแพง ห้ามพุ่งแดชอัดกำแพง และขยับตัวออกจากขอบห้องเข้าหากลางห้องระหว่างสู้บอส',
        'แก้บั๊กบางตัวละครวนลงดันเจี้ยน 100 ชั้นซ้ำเกิน 16 รอบไม่ยอมหยุด: แก้การจำยอดพรแห่งรากก่อนเข้าดันเจี้ยนให้แม่นยำ ป้องกันไม่ให้ตัวละครหรือปาร์ตี้ที่ถูกพัก 60 นาทีถูกปลุกขึ้นมาวิ่งซ้ำ ขยายเวลาพักแบบขั้นบันได (60 นาที ➔ 4 ชม. ➔ 12 ชม.) และเพิ่มเพดานความปลอดภัยสูงสุด 15 รอบต่อสัปดาห์'
      ],
      uiPreviews: [
        {
          title: '✨ เช็ครูนก้อง/กัดกร่อนทอง + 📦 กล่องรูน ข้ามไอดี + ย้อนแพลน & หลบบอส 100 ชั้น',
          desc: 'ตรวจหากล่องรูนในคลังร่วม ตัวหลัก และตัวรอง Lv>1 พร้อมกันในรอบเดียว แสดงชิปจำนวนและตำแหน่งที่พบชัดเจน',
          img: 'assets/updates/ui_v23235_runebox_scanner.svg',
          mockupHtml: '<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(230px,1fr));gap:10px;font-family:sans-serif;font-size:11.5px;color:#e2e8f0;">'
            + '<div style="background:#0b1329;border:1px solid rgba(56,189,248,0.55);border-radius:10px;padding:10px;">'
            + '<div style="color:#7dd3fc;font-weight:700;margin-bottom:5px;">📦 กล่องรูน + ✨ รูนก้อง/กัดกร่อนทอง</div>'
            + '<div style="color:#cbd5e1;">ค้นหาทั้งรูนทอง (+5%+) และกล่องรูนในคลังร่วม ตัวหลัก และตัวรองทุกตัวพร้อมระบุจำนวน ×N และจุดที่พบทันที</div>'
            + '</div>'
            + '<div style="background:#0b1329;border:1px solid rgba(251,191,36,0.58);border-radius:10px;padding:10px;">'
            + '<div style="color:#fde047;font-weight:700;margin-bottom:5px;">🛡️ ย้อนแมพแพลน 1 ขั้น + 🏰 100 ชั้นเลี่ยงกำแพง</div>'
            + '<div style="color:#cbd5e1;">ตายจนเงิน &lt; 1,000z ถอยแมพแพลน 1 ขั้นอัตโนมัติ ส่วน 100 ชั้นหลบสกิลออกพื้นที่โล่งและหยุดวนซ้ำ</div>'
            + '</div></div>'
        }
      ]
    },
    {
      version: 'v2.3.234',
      date: '2026-12-11 09:05',
      type: 'fix',
      title: 'แก้บั๊กแพลนเปลี่ยนอาชีพคลาส 2 (เช่น อาร์คเมจ / วอร์ล็อก) ลูปวาร์ปกลับค่ายหาลุงโกโก้ซ้ำจนเงินหมด + ป้องกันรีสเตตัสชนกับรีสกิล',
      badge: 'CLASS 2 RESKILL LOOP FIX · CIRCUIT BREAKER',
      features: [
        'ปรับลำดับการทำงานเมื่อตั้งรีสเตตัสและรีสกิลพร้อมกันหลังเปลี่ยนอาชีพ: บอทจะรอให้การซิงค์อาชีพและรีเซ็ตสเตตัสเสร็จสมบูรณ์ รวมถึงยืนอยู่ในระยะคุยกับลุงโกโก้ให้เรียบร้อยก่อนส่งคำสั่งรีสกิล และรอให้เซิร์ฟเวอร์ยืนยันผลรีสกิลจริงก่อนอัปสกิลชุดใหม่และกลับแมพฟาร์ม',
        'เพิ่มระบบป้องกันการวนลูปอัปเกรดไม่จบ: หากส่งคำสั่งรีสกิลที่ลุงโกโก้แล้วยังไม่สำเร็จหรือถูกปฏิเสธ บอทจะเว้นระยะพักอัตโนมัติ (5 นาที ➔ 15 นาที) และหากลองครบ 3 ครั้งแล้วยังไม่สำเร็จจะข้ามไปอัปสกิลตามแผนต่อทันทีโดยไม่วนวาร์ปไปกลับจนเงินหมด'
      ],
      fixes: [
        'แก้บั๊กตัวละครที่เพิ่งเปลี่ยนเป็นคลาส 2 (เช่น อาร์คเมจ หรือ วอร์ล็อก) วนวาร์ปไปกลับระหว่างค่ายกับแมพฟาร์มทุกไม่กี่วินาทีโดยไม่ยอมรีสกิลจนเหรียญหมดตัว',
        'แก้ปัญหาระบบแยกตัวกันยืนซ้อนในค่ายเผลอพากันเดินออกนอกระยะลุงโกโก้ระหว่างกำลังรอรีสกิล รวมถึงป้องกันไม่ให้ทริปกลับค่ายซ้ำซ้อนหลังเปลี่ยนอาชีพ'
      ],
      uiPreviews: []
    },
    {
      version: 'v2.3.233',
      date: '2026-12-11 05:30',
      type: 'fix',
      title: 'แก้บอทติดวนตาย 0 ขวดในแมพใกล้ค่าย (เช่น เหมืองมด ชั้น B1) จนเลเวลไม่ขยับ + ต้ม/ซื้อยาเริ่มต้นอัตโนมัติ',
      badge: 'NEAR-MAP DEATH LOOP · POTION RESCUE',
      features: [
        'เมื่อตัวละครเงินเหลือน้อยและยาแดงหรือยาฟ้าหมดเป็น 0 ขวดจนตายซ้ำในแมพใกล้ค่าย ระบบจะพาสลับไปฟาร์มฟื้นตัวแมพปลอดภัยใกล้ค่ายชั่วคราวโดยอัตโนมัติ จนกว่าจะเก็บเงินและต้ม/ซื้อยาแดงกับยาฟ้าเริ่มต้นได้ครบพร้อมใช้งานแล้วจึงกลับไปฟาร์มแมพเดิม',
        'เมื่อแวะค่ายแล้วยาแดงหรือยาฟ้าเหลือ 0 ขวดโดยที่อุปกรณ์ยังสมบูรณ์ดี ระบบจะอนุญาตให้ใช้เงินติดตัวที่เหลือต้มยาจากขยะมอนหรือซื้อยาเริ่มต้นที่ลุงโกโก้ได้ทันทีทั้งยาแดงและยาฟ้า ไม่ปล่อยให้เดินตัวเปล่ากลับออกไปตายซ้ำอีก'
      ],
      fixes: [
        'แก้ปัญหาตัวละครในแมพใกล้ค่าย (เช่น เหมืองมด ชั้น B1) ที่ไม่มียาแดงและยาฟ้าติดตัวแต่ติดเกณฑ์กันเงินขั้นต่ำในค่าย ทำให้ไม่ยอมต้มหรือซื้อยาแล้ววาร์ปออกไปตายวนทุกนาทีจนเลเวลไม่ขึ้น'
      ],
      uiPreviews: []
    },
    {
      version: 'v2.3.232',
      date: '2026-12-11 04:10',
      type: 'fix',
      title: 'แก้ปัญหาจอค้างหน้าโหลดเกมกินเน็ตพร็อกซีสูงผิดปกติ + ระบบบล็อกปลายทางที่เชื่อมต่อไม่ได้ซ้ำๆ อัตโนมัติ',
      badge: 'PROXY BANDWIDTH GUARD · LOADING RECOVERY',
      features: [
        'เพิ่มระบบจดจำและบล็อกปลายทางที่เชื่อมต่อไม่ได้ซ้ำๆ อัตโนมัติ เมื่อเปิดใช้งานพร้อมกันหลายสิบถึงร้อยจอ เพื่อลดคำขอที่เสียเปล่าและประหยัดการใช้งานพร็อกซีมากขึ้น',
        'ปรับระบบกู้จออัตโนมัติให้สั่งรีเฟรชและสลับ IP ใหม่ทันทีเมื่อพบจอที่ค้างหน้าโหลดเกมซ้ำๆ หรือมียอดใช้เน็ตระหว่างโหลดสูงผิดปกติ โดยยังคงปกป้องจอที่เข้าเกมแล้วและกลุ่ม IP แบบกำหนดเองเหมือนเดิม',
        'ปรับการทดสอบความพร้อมของพร็อกซีให้ตรวจสอบเชื่อมต่อไปยังเซิร์ฟเวอร์เกมจริงโดยตรงเพื่อความแม่นยำยิ่งขึ้น'
      ],
      fixes: [
        'แก้ปัญหาจอบางจอที่ค้างอยู่หน้าโหลดเกมแล้วระบบกู้จออัตโนมัติเผลอข้ามไป ทำให้ค้างดูดเน็ตพร็อกซีต่อเนื่องสูงผิดปกติ (ปรับการตรวจสอบสถานะให้เช็กการเข้าเกมจริงอย่างแม่นยำ และไม่บันทึกประวัติหรือตัดสิทธิ์โควตากู้จอเมื่อมีการข้าม)'
      ],
      uiPreviews: []
    },
    {
      version: 'v2.3.231',
      date: '2026-12-11 03:25',
      type: 'fix',
      title: 'แก้บั๊กตี้ลงดันรากต้นไม้มืดวนไม่หยุดเมื่อมีสมาชิกใหม่เลเวลห่างเกินช่วงแชร์ EXP + ระบบหยุดพักอัตโนมัติหากลงซ้ำแต่พรไม่ลด',
      badge: 'DARK ROOT PARTY GUARD · LOOP BREAKER',
      features: [
        'เพิ่มระบบป้องกันการลงดันวนซ้ำไม่รู้จบ: หากลงดันรากต้นไม้มืดต่อเนื่อง 3 รอบแต่พรแห่งรากไม่ลดลงเลย ระบบจะหยุดพักอัตโนมัติ 60 นาทีและพากลับไปฟาร์มปกติทันที (กดเริ่มใหม่ได้ตลอดเวลา)'
      ],
      fixes: [
        'แก้บั๊กตี้ลงดันรากต้นไม้มืดวนไม่หยุดเมื่อมีสมาชิกใหม่ที่กำลังรอปั้นเลเวลเข้าช่วงแชร์ EXP (เลเวลห่างเกิน 15 เวล) หรือยังไม่ได้เข้าตี้ในเกมจริง โดยระบบจะข้ามสมาชิกคนนั้นไม่ดึงมารอลงดันด้วยกัน ทำให้ตัวใหม่ฟาร์มปั้นเวลต่อได้ตามปกติ และตี้หลักหยุดลงดันทันทีเมื่อพรของสมาชิกในตี้จริงหมด 0/6'
      ],
      uiPreviews: []
    },
    {
      version: 'v2.3.230',
      date: '2026-12-10 21:00',
      type: 'improvement',
      title: 'ระบบรอเลเวลเข้าช่วงแชร์ EXP อัตโนมัติสำหรับสมาชิกใหม่ในตี้ (ไม่ชวนตัดแชร์ EXP ขณะปั้นตัว)',
      badge: 'PARTY EVEN-SHARE GUARD',
      features: [
        'เมื่อเพิ่มตัวละครเลเวลต่ำกว่าสมาชิกในตี้เกิน 15 เวลเข้าตี้ที่เปิดโหมด "แบ่ง EXP เท่ากัน" ระบบจะปล่อยให้ตัวละครนั้นฟาร์ม/ทำเควสเดี่ยวตามแผนไปก่อนโดยไม่ดึงแมพหรือชวนเข้าตี้จนทำให้ตี้หลุดโหมดแบ่ง EXP เท่ากัน และจะชวนเข้าตี้ให้อัตโนมัติทันทีที่เลเวลไล่ทันช่วงแชร์ EXP (ห่างไม่เกิน 15 เวล)'
      ],
      fixes: [],
      uiPreviews: []
    },
    {
      version: 'v2.3.229',
      date: '2026-12-10 20:30',
      type: 'fix',
      title: 'แก้บอทฟื้นตัวหาเงินวาร์ปวนตาย 0 ขวด + กันตลาดกลางถอนของซ้ำจนเสียมัดจำ 2% หมดตัว',
      badge: 'BROKE RECOVERY · MARKET DEPOSIT GUARD',
      features: [
        'ปรับระบบฟื้นตัวหาเงินวาร์ปให้เก็บเงินเผื่อค่ายาแดงเริ่มต้น (อย่างน้อย 30 ขวด) ก่อนออกค่าย พร้อมต้มยาฉุกเฉินระหว่างฟื้นตัวและสลับดื่มยาแดงขนาดที่มีอยู่ในตัวอัตโนมัติ',
        'ปรับระบบเลือกขนาดยาอัตโนมัติให้เลือกใช้ยาแดงกลางสำหรับอาชีพที่เลือดสูงสุดน้อยกว่า 1,100 HP เพื่อประหยัดค่ายาได้กว่า 2.4 เท่า'
      ],
      fixes: [
        'แก้บั๊กเกณฑ์กันเงินหลังฟื้นตัวสูงเกินยอดเป้าหมาย จนบอทไม่ยอมต้ม/ซื้อยาแดงแล้ววาร์ปออกแมพโหดทั้งที่ยาแดง 0 ขวด ทำให้ตายวนจนเงินหมด',
        'แก้บั๊กระบบสลับช่องขายของแพงในตลาดกลางถอนของบนชั้นออกก่อนเช็คราคาตลาดจริงหรือถอนของชนิดเดิมซ้ำ ๆ จนเสียค่ามัดจำ 2% ต่อเนื่อง (เพิ่มเงื่อนไขเช็คราคาจริงก่อนถอน, งดถอนของที่เพิ่งลงไม่ถึง 2 ชม., และงดถอน/ยกเลิกก่อนเวลาเมื่อเงินเหลือน้อยหรือกำลังฟื้นตัวหาเงิน)'
      ],
      uiPreviews: []
    },
    {
      version: 'v2.3.228',
      date: '2026-12-10 20:00',
      type: 'improvement',
      title: 'สำรองแมพฟาร์มเดิมของลูกตี้อัตโนมัติเมื่อสลับเป็น "แยกตีอิสระ" + กดปุ่ม "ไป" ล่าบอสที่หัวตี้พาลูกตี้ไปช่วยครบทุกตัว',
      badge: 'SPLIT FARM BACKUP · BOSS ASSIST',
      features: [
        'จดจำแมพฟาร์มประจำเดิมของลูกตี้แต่ละคนไว้สำรองอัตโนมัติก่อนจะถูกปรับไปตามแมพหัวตี้ เมื่อสลับโหมดตี้เป็น "แยกตีอิสระ" ปิดตามแมพหัวตี้ หรือออกจากตี้ ตัวละครลูกตี้จะคืนค่าแล้วกลับไปฟาร์มแมพเดิมของตัวเองให้อัตโนมัติทันที (ไม่ค้างอยู่แมพหัวตี้)',
        'ในโหมด "แยกตีอิสระ" แม้ไม่ได้เปิดระบบล่าบอสอัตโนมัติหรือไม่ได้ติ๊กชื่อบอสไว้ หากหัวตี้กดปุ่ม "ไป" ล่าบอส ลูกตี้ทุกตัวจะวิ่ง/วาร์ปไปช่วยหัวตี้ตีบอสด้วยกันทันที และเมื่อตีบอสเก็บของเสร็จแต่ละตัวจะแยกย้ายกลับไปฟาร์มแมพของตัวเองอัตโนมัติ'
      ],
      fixes: [
        'แก้ปัญหาสลับเป็นโหมด "แยกตีอิสระ" แล้วต้องรอซิงค์ในเกมก่อนหรือแมพฟาร์มของลูกตี้ยังคงค้างเป็นแมพหัวตี้'
      ],
      uiPreviews: []
    },
    {
      version: 'v2.3.227',
      date: '2026-12-10 19:40',
      type: 'improvement',
      title: 'ระบบรวมตี้กลับกองไฟแล้วเดินไปแมพใหม่/บอสพร้อมกัน + แก้บั๊กแมพเป้าหมายเปลี่ยนเองระหว่างเดินและหลุดช่วยล่าบอส',
      badge: 'PARTY CONVOY · BOSS & MAP SYNC',
      features: [
        'เมื่อปาร์ตี้จะย้ายไปฟาร์มแมพใหม่หรือไปล่าบอส แล้วมีเพื่อนในตี้อย่างน้อย 1 คนยังไม่เคยเปิดวาร์ปแมพนั้น ทั้งตี้จะวาร์ปกลับกองไฟพร้อมกัน ปรับแชนแนลให้ตรงกัน แล้วเดินข้ามทีละแมพไปด้วยกันเป็นกลุ่มจนถึงเป้าหมาย (เปิดวาร์ปให้ครบทุกคนในรอบเดียว)',
        'ระหว่างเดินข้ามแมพ แทงค์/หัวตี้จะชะลอรอให้ทีมเกาะกลุ่มอยู่ในระยะฮีลและด้ายเชิด และคนที่เข้าแมพถัดไปถึงก่อนจะเดินถอยออกจากจุดวาร์ปแล้วช่วยกันเคลียร์มอนรอเพื่อนจนครบก่อนเดินต่อ'
      ],
      fixes: [
        'แก้บั๊กแมพเป้าหมายฟาร์มประจำเปลี่ยนเป็นแมพทางผ่านเองโดยอัตโนมัติระหว่างที่ตัวละครกำลังเดินข้ามแมพหรือกำลังออกไปล่าบอส',
        'แก้บั๊กระบบช่วยตี้ล่าบอสหลุดกลางคันทำให้หัวตี้สู้บอสคนเดียวขณะที่เพื่อนกลับไปฟาร์มต่อ (หากผู้เรียกคนแรกหลุดหรือตาย ระบบจะส่งต่อให้หัวตี้หรือเพื่อนที่กำลังสู้บอสอยู่เป็นคนนำแทนทันที)',
        'แก้บั๊กตัวละครที่เดินไปจุดบอสไม่ทันในครั้งแรกถูกตัดสิทธิ์ไม่ยอมกลับไปช่วยตีบอสรอบเดิมทั้งที่เพื่อนยังสู้อยู่'
      ],
      uiPreviews: []
    },
    {
      version: 'v2.3.226',
      date: '2026-12-10 18:20',
      type: 'improvement',
      title: 'อัปเกรดระบบแทงค์วิ่งลากแบบฉลาด — วิ่งพุ่งลากกองมอนรอบข้างจริง ไม่วนวงเปล่าและไม่ลากซ้ำตัวที่ตามอยู่',
      badge: 'SMART PACK PULL · TANK AI',
      features: [
        'เปลี่ยนจากเดินวนรอบตัวเป็นวงกลมตายตัว เป็นระบบสแกนหากองมอนที่ยังว่างอยู่รอบๆ ตี้แล้ววิ่งเข้าไปลากตรงกลางกองต่อเนื่องได้สูงสุด 3 กองต่อรอบ',
        'ข้ามมอนสเตอร์ที่กำลังวิ่งตามหรือตีกับเพื่อนในตี้อยู่แล้วทันที เพื่อพุ่งไปลากเฉพาะกองมอนใหม่ที่ยังยืนอยู่ด้านข้าง',
        'ปรับให้แทงค์เน้นใช้สกิลยั่วยุหมู่และสกิลชิ่งระยะไกลกลางกองมอนเพื่อให้ลากติดทั้งฝูง พร้อมคำนวณจุดดึงกลับไม่ให้มอนหลุดระยะวิ่งหนีกลับจุดเกิด และรองรับแผนที่ขนาดใหญ่ได้เต็มพื้นที่'
      ],
      fixes: [
        'แก้ปัญหาแทงค์เดินวนเป็นวงกลมรอบตี้โดยไม่ยอมวิ่งไปลากกองมอนที่รวมอยู่ด้านข้าง'
      ],
      uiPreviews: []
    },
    {
      version: 'v2.3.225',
      date: '2026-12-10 18:05',
      type: 'improvement',
      title: 'อัปเกรดระบบค้นหาบอสสุ่มย่าน — ไล่ตรวจให้ครบทุกแมพก่อนกลับฟาร์ม ไม่ตัดจบกลางทาง',
      badge: 'ALL-MAPS ROOT SWEEP · AUTO-CHECK',
      features: [
        'รับประกันไล่ตรวจสอบบอสสุ่มย่านให้ครบทุกแมพที่เป็นไปได้ (ทั้ง 4, 8 หรือ 12 แมพ) ก่อนจะสรุปว่าไม่พบแล้วกลับไปฟาร์มต่อ ไม่ตัดจบหลังเดินได้แค่ 1–2 แมพเพราะหมดเวลารอบอสอีกต่อไป',
        'ปรับเส้นทางลาดตระเวนในแต่ละแมพให้กวาดครบทั้งแผนที่เร็วขึ้น (4 มุมหลักครอบคลุมระยะมองเห็นทั้งหมด) และแสดงความคืบหน้าชัดเจนว่ากำลังตรวจแมพที่เท่าไหร่จากทั้งหมดกี่แมพ',
        'เช็กสถานะบอสของ CH ปัจจุบันระหว่างไล่หา หากบอสใน CH นี้ถูกกำจัดไปแล้วจะหยุดค้นหาและกลับไปฟาร์มต่อทันทีโดยไม่เสียเวลาวิ่งครบทุกแมพ',
        'หากมีแมพใดเดินเข้าไม่ได้เกิน 45 วินาที ระบบจะข้ามไปตรวจแมพถัดไปอัตโนมัติไม่ค้าง'
      ],
      fixes: [
        'แก้ปัญหาล่าบอสสุ่มย่านเดินหาได้แค่ 1–2 แมพแล้วหมดเวลากลับไปฟาร์มทั้งที่ยังเช็กไม่ครบทุกแมพในย่าน'
      ],
      uiPreviews: []
    },
    {
      version: 'v2.3.224',
      date: '2026-12-10 17:25',
      type: 'fix',
      title: 'แก้บอทยืนเฝ้าห้องบอสหลังฆ่าบอสเสร็จแล้ว — จำรอบที่ฆ่าข้ามการรีโหลดและกลับแมพฟาร์มทันที',
      badge: 'BOSS POST-KILL EXIT · CHANNEL CHECK',
      features: [
        'จดจำรอบบอสที่กำจัดไปแล้วไว้ถาวร แม้มีการอัปเดตหรือรีโหลดหน้าเกม บอทจะไม่วนกลับเข้าห้องบอสเดิมในรอบที่เพิ่งฆ่าเสร็จแล้ว',
        'ตรวจสอบสถานะบอสของ CH ปัจจุบันจากเซิร์ฟเวอร์อัตโนมัติ หากบอสใน CH นี้ถูกกำจัดไปแล้ว หรือถึงจุดเกิดหลังบอสเกิดแล้วไม่พบตัวภายใน 18 วินาที จะออกจากห้องบอสกลับไปฟาร์มต่อทันทีโดยไม่ยืนรอจนครบ 180 วินาที',
        'ปรับให้กลับไปยังแมพฟาร์มเป้าหมายจริงทันทีหลังจบรอบบอส ไม่เดินวนค้างอยู่ในดันเจี้ยนบอส'
      ],
      fixes: [
        'แก้ปัญหาฆ่าบอสเสร็จหรือรีโหลดเกมกลางคันแล้วบอทกลับมาเฝ้าจุดบอสซ้ำในห้องเดิม'
      ],
      uiPreviews: []
    },
    {
      version: 'v2.3.223',
      date: '2026-12-10 17:15',
      type: 'fix',
      title: 'ปรับปรุงระบบล่าบอสปาร์ตี้ — แทงค์และทั้งทีมโฟกัสบอสเต็มที่ ไม่วิ่งลากมอนหนีบอส',
      badge: 'PARTY BOSS FOCUS · TANK FIX',
      features: [
        'ปรับให้ระหว่างล่าบอสหรือกำลังปะทะบอส ระบบแผนทีมแทงค์วิ่งลากและระบบต้อนมอนหยุดพักอัตโนมัติ เพื่อให้แทงค์เข้าประชิดชนบอสและทั้งปาร์ตี้รุมโฟกัสบอสทันที (ไม่หลุดไปตีลูกน้องหรือวิ่งวนลากมอนรอบห้อง)',
        'ปรับให้พระ/สายซัพพอร์ตคอยฮีลแทงค์และทีมอย่างต่อเนื่องระหว่างสู้บอส และไม่แวะเดินเก็บของกลางวงสู้บอส (รอเก็บรวดเดียวหลังบอสตาย)',
        'กลับมาใช้แผนแทงค์วิ่งลากฟาร์มปกติอัตโนมัติทันทีเมื่อล่าบอสและเก็บของเสร็จ'
      ],
      fixes: [
        'แก้ปัญหาแทงค์ในปาร์ตี้หลุดไปวิ่งลากมอนรอบห้องระหว่างล่าบอสหรือปะทะบอสอยู่'
      ],
      uiPreviews: []
    },
    {
      version: 'v2.3.222',
      date: '2026-12-10 14:00',
      type: 'improvement',
      title: 'อัปเกรดระบบลงดันรากต้นไม้มืดเป็นตี้ 100% + ซื้อยา/ซ่อมชุดตรงก่อนเข้ารอบ (ไม่หลุดไปฟาร์มเดี่ยว)',
      badge: 'FULL PARTY DUNGEON · DIRECT RESUPPLY',
      features: [
        'บังคับลงดันพร้อมกันครบทั้งปาร์ตี้เสมอ: ขอเพียงตัวละครใดในปาร์ตี้ออนไลน์และมีพร หรือถูกดึงเข้าคิวลงดัน ระบบจะดึงเพื่อนร่วมตี้ที่ออนไลน์ทั้งหมด (รวมถึงเพื่อนที่พรหมดแล้วหรือคิวเกินจำนวนจอพร้อมกัน) เข้าไปช่วยกันลงดันด้วยกันจนจบ ไม่แยกหัวหน้าหรือลูกตี้ออกไปลงเดี่ยวอีกต่อไป',
        'เตรียมยาแดง/ยาฟ้าและซ่อมอุปกรณ์อัตโนมัติในค่ายก่อนเข้ารอบ: เมื่อจบรอบหรือกำลังจะเข้าดัน หากยาหมดหรือชุดใกล้พัง ตัวละครจะเดินไปต้มยา/ซื้อยาที่ลุงโกโก้ (เบิกเงินจากคลังร่วมให้อัตโนมัติเมื่อเงินติดตัวไม่พอ) และซ่อมชุดที่ป๋าหมูหริ่งทันทีโดยไม่วาร์ปหนีกลับแมพฟาร์ม',
        'ซิงค์ขนาดยาแดง/ยาฟ้า (เล็ก/กลาง/ใหญ่) ให้อัตโนมัติระหว่างไต่ชั้น หากขวดขนาดที่ตั้งค่าไว้หมดจะสลับดื่มขวดที่มีอยู่ในกระเป๋าทันที',
        'จัดลำดับคิวอัปสกิลคลาส 3 สำหรับแผนปาร์ตี้ 5 คน (จ้าวโรงหุ่น / วาทยกร / ผู้พิทักษ์รุ่งสาง) ใหม่: ทันทีที่เปลี่ยนคลาส 3 ระบบจะอัปสกิลปลุกพลังคลาส 3 และร่างตื่นตั้งแต่แต้มแรกก่อนสกิลทั่วไปโดยไม่ต้องเสียตั๋วรีสกิลเพิ่ม'
      ],
      fixes: [
        'แก้ปัญหาปาร์ตี้เข้าดันแล้วเด้งออกตั้งแต่ชั้น 1 หรือตายก่อนถึงบอสโดยไม่เสียพร แล้วนับจำนวนรอบพุ่งสะสมผิดพลาด'
      ],
      uiPreviews: []
    },
    {
      version: 'v2.3.221',
      date: '2026-12-10 13:45',
      type: 'feature',
      title: 'ระบบช่วยกันล่าบอสทั้งตี้ — หัวตี้หรือใครในตี้ตั้งล่าบอส ทั้งตี้จะย้ายไปช่วยตีด้วยกันอัตโนมัติ',
      badge: 'PARTY BOSS RALLY · AUTO CO-OP',
      features: [
        'เมื่อหัวตี้หรือสมาชิกคนใดคนหนึ่งในปาร์ตี้เปิดระบบล่าบอสอัตโนมัติ (ตารางบอสเซิร์ฟ / บาโฟเม็ต / จุดตั้งเอง) หรือกดปุ่ม "🚀 ไป" ล่าบอส ระบบจะเรียกสมาชิกทุกคนในตี้ให้ย้ายแมพและ CH ตามไปช่วยตีบอสที่พิกัดเดียวกันทันที',
        'รองรับทั้งปาร์ตี้ที่จัดผ่านระบบตี้บนหน้าจัดการ (เปิดเป็นค่าเริ่มต้น และมีปุ่มเปิด/ปิด "👑 ช่วยกันล่าบอสทั้งตี้" แยกแต่ละตี้ได้) และปาร์ตี้ที่ชวนกันเองในเกม',
        'พระและสายซัพพอร์ตจะเดินเข้ามาระยะชิดเพื่อฮีลและเลี้ยงบัฟให้เพื่อนในตี้ระหว่างตีบอส พร้อมปิดการหลบบอสชั่วคราวให้ทั้งตี้ไม่หนีออกจากแนลบอส',
        'เมื่อกำจัดบอสและเก็บของเสร็จ หรือหัวตี้/ผู้เรียกกดยกเลิกรอบล่าบอส ทั้งตี้จะทยอยกลับไปฟาร์มต่อพร้อมกันอัตโนมัติ'
      ],
      fixes: [],
      uiPreviews: [
        {
          title: 'รวมตี้ช่วยกันล่าบอสอัตโนมัติ (หัวตี้หรือเพื่อนในตี้เรียกได้ทุกคน)',
          caption: 'การ์ดตี้เพิ่มสวิตช์ "👑 ช่วยกันล่าบอสทั้งตี้" และแบนเนอร์แจ้งเมื่อมีการรวมตี้ไปตีบอสด้วยกัน',
          img: 'assets/updates/ui_v23221_party_boss_hunt.svg',
          mockupHtml: `
            <div style="background:#0f172a;border:1px solid rgba(251,191,36,0.45);border-radius:10px;padding:12px;display:grid;grid-template-columns:repeat(auto-fit,minmax(230px,1fr));gap:10px;font-family:'IBM Plex Sans Thai',sans-serif;">
              <div style="padding:10px;border-radius:8px;background:rgba(120,53,15,0.28);border:1px solid rgba(251,191,36,0.5);display:flex;flex-direction:column;gap:6px;">
                <span style="font-size:12px;font-weight:700;color:#fde68a;">👑 กำลังรวมตี้ล่าบอส: ราชาเห็ดเรืองแสง</span>
                <span style="font-size:11px;color:#e2e8f0;">เรียกโดย: หัวตี้หรือเพื่อนในตี้ · แมพ + CH เดียวกันอัตโนมัติ</span>
              </div>
              <div style="padding:10px;border-radius:8px;background:rgba(30,41,59,0.6);border:1px solid rgba(52,211,153,0.45);display:flex;flex-direction:column;gap:6px;">
                <span style="font-size:12px;font-weight:700;color:#6ee7b7;">☑️ 👑 ช่วยกันล่าบอสทั้งตี้</span>
                <span style="font-size:11px;color:#cbd5e1;">เปิดเป็นค่าเริ่มต้น — จบบอสแล้วทั้งตี้กลับฟาร์มต่อพร้อมกัน</span>
              </div>
            </div>`
        }
      ]
    },
    {
      version: 'v2.3.220',
      date: '2026-12-10 13:20',
      type: 'fix',
      title: 'แก้ปัญหาเชื่อมต่อ Pool API Key แล้วค้างหน้ากำลังพิมพ์เมล Outlook + สลับโหมด iCloud+ อัตโนมัติทันที',
      badge: 'POOL API KEY AUTO-MODE · SIGNUP FIX',
      features: [
        'เมื่อวาง Pool API Key แล้วกด "+ เพิ่มคีย์" หรือกดเปิดใช้งานคีย์ ระบบจะเปิดใช้งานโหมด iCloud+ และอัปเดตสถานะบนหน้าจอให้ทันทีโดยไม่ต้องเลื่อนลงไปกดปุ่มบันทึกด้านล่างซ้ำ',
        'การคลิกสลับโหมดระบบสมัครเมล (Outlook / SmailPro / iCloud+) บันทึกให้อัตโนมัติทันทีที่เลือก'
      ],
      fixes: [
        'แก้ปัญหาผู้ใช้งานที่เชื่อม Pool API Key ไว้แล้วแต่หน้าต่างสมัครค้างข้อความ "กำลังพิมพ์อีเมล ... ในแท็บสมัคร Outlook..." และไม่กรอกช่องสมัครสมาชิก โดยเครื่องที่ติดปัญหาอยู่เดิมจะสลับกลับมาดึงอีเมลจาก Pool API Key ให้อัตโนมัติทันทีหลังอัปเดต',
        'แก้ปัญหาผู้ใช้งานที่กรอก API Key ของ SmailPro โดยไม่ได้ล็อกอินหน้าเว็บ ให้ระบบสามารถเรียกใช้ API Key ได้ถูกต้อง'
      ],
      uiPreviews: [
        {
          title: 'เพิ่มคีย์ Pool API Key แล้วสลับเข้าโหมด iCloud+ อัตโนมัติ',
          caption: 'กด "+ เพิ่มคีย์" หรือคลิกเลือกโหมด จะบันทึกและเปิดใช้งาน iCloud+ ให้ทันที ลดปัญหาหน้าสมัครค้างแถบ Outlook',
          img: 'assets/updates/ui_v23220_pool_apikey_auto_mode.svg',
          mockupHtml: `
            <div style="background:#0f172a;border:1px solid rgba(129,140,248,0.45);border-radius:10px;padding:12px;display:grid;grid-template-columns:repeat(auto-fit,minmax(230px,1fr));gap:10px;font-family:'IBM Plex Sans Thai',sans-serif;">
              <div style="padding:10px;border-radius:8px;background:rgba(6,78,59,0.28);border:1px solid rgba(52,211,153,0.45);display:flex;flex-direction:column;gap:6px;">
                <div style="display:flex;justify-content:space-between;align-items:center;gap:6px;">
                  <span style="font-size:12px;font-weight:700;color:#6ee7b7;">🔗 Pool API Key (ncic_...)</span>
                  <span style="font-size:10.5px;padding:2px 8px;border-radius:999px;background:rgba(16,185,129,0.25);color:#a7f3d0;font-weight:700;">🟢 เปิดใช้งาน (iCloud+)</span>
                </div>
                <span style="font-size:11px;color:#cbd5e1;">กด "+ เพิ่มคีย์" หรือเปิดคีย์ ➜ สลับโหมดเป็น iCloud+ และบันทึกให้อัตโนมัติทันที</span>
              </div>
              <div style="padding:10px;border-radius:8px;background:rgba(30,41,59,0.6);border:1px solid rgba(56,189,248,0.4);display:flex;flex-direction:column;gap:6px;">
                <span style="font-size:12px;font-weight:700;color:#7dd3fc;">📧 หน้าสมัครสมาชิกในเกม</span>
                <span style="font-size:11px;color:#86efac;">✅ ดึงอีเมล @icloud.com จากคลัง + กรอกช่องสมัคร และรับรหัส 6 หลักอัตโนมัติ (ไม่ค้างแท็บ Outlook)</span>
              </div>
            </div>`
        }
      ]
    },
    {
      version: 'v2.3.219',
      date: '2026-12-10 12:55',
      type: 'feature',
      title: 'อัปเกรดแผนสกิลเมต้าคลาส 3 ยกชุดทุกสายอาชีพ + พระนักบุญแสงดาวสายคัมภีร์โอเวอร์ฮีล OP',
      badge: 'OP META BUILDS · CLASS 3 UPGRADE',
      features: [
        'อัปเกรดแผนสกิลและสเตตัสสายเมต้าใหม่ยกชุดครบทั้ง 16 สายอาชีพคลาส 3 และแผนปาร์ตี้ 5 คนทุกชุด ผ่านการจำลองดาเมจจริง ปรับแต้มครบ 156 แต้มเต็ม ดันเรโซแนนซ์ขั้น 3 แบบไม่เสียแต้มฟรี',
        'พระคลาส 3 (นักบุญแสงดาว) สายคัมภีร์โอเวอร์ฮีล: สแปมวงแสงเยียวยา + เยียวยาแสงดาว + ศรัทธาแสงดาว + พิธีเร่งเวท + พรทะลวงเกราะ + เพลงสวดศึก + มือเมตตา ดาเมจพุ่งหลายเท่าพร้อมบัฟทีมครบทุกสกิล (ปิดสกิลที่ทับจังหวะออกจาก Auto ให้อัตโนมัติ)',
        'ปรับใหญ่สายดาเมจและซัพพอร์ตคลาส 3 ทั้งระบบ: เจ้าโรงหุ่นราตรีสายด้ายเหล็กเรโซแนนซ์ขั้น 3, แอสทรัลสายฟ้า+ลูกแก้วครบ 3 ธาตุ, วาทยกรสายโน้ตขั้น 3 (ตัดสกิลแส้ที่ไม่ได้ใช้ออก), มือปืนลูกซองขั้น 3 คู่, จันทราโลหิตขวานใหญ่, ซุ่มยิงจันทรา, พันธะมังกร, แก่นดาวฤกษ์, จ้าวเหมันต์, จ้าวเก็บเกี่ยว, ประภาคาร, ผู้ต้อนดวงดาว, เจ้าแห่งเงา, หมัดดาวตก และผู้พิทักษ์รุ่งสาง',
        'ปรับปรุงให้บอทเลี้ยงบัฟอัตโนมัติครบทุกสกิลแม้ไม่ได้วางบนแถบสกิลหน้าแรก พร้อมปรับพระโหมดซัพ+ตีให้เกาะระยะชิดเพื่อให้วงแสงเยียวยาโดนมอนสเตอร์ครบทั้งฝูง',
        'เพิ่มความแม่นยำระบบจำลองบิวด์ (Build Simulate) ให้คำนวณคอมโบศรัทธาแสงดาวและสมดุลคลาส 3 ตรงกับในเกมจริง'
      ],
      fixes: []
    },
    {
      version: 'v2.3.218',
      date: '2026-12-10 12:15',
      type: 'feature',
      title: 'ตั้งหยุดใช้ Auto สกิลตามเลเวลตัวละคร + เพิ่มปุ่มใช้ตั๋วเช่าสัตว์เก็บของออโต้',
      badge: 'SKILL AUTO MAX LV · AUTO PET RENTAL',
      features: [
        'ในหน้าจัดแผน (Plan) บนการ์ดแต่ละสกิล เพิ่มช่องใส่เลเวลสูงสุดใต้ปุ่ม "ใช้ใน AUTO" (ค่าเริ่มต้นคือ 0 = เปิดใช้ตลอด): หากระบุตัวเลขไว้ เช่น 30 เมื่อตัวละครมีเลเวลมากกว่า 30 (ตั้งแต่ Lv.31 ขึ้นไป) ระบบจะปิด Auto สกิลนั้นให้อัตโนมัติ ช่วยลดสกิลที่ไม่จำเป็นเมื่อโตขึ้น',
        'ในหัวข้อ Upgrade BOT AI เพิ่มตัวเลือก "ใช้ตั๋วเช่าสัตว์เก็บของออโต้" (เปิดเป็นค่าเริ่มต้น): เมื่อเวลาเช่าแมวหมึกเก็บของหมดลงและยังไม่มีสัตว์เลี้ยงถาวรระดับ Rare ขึ้นไป ระบบจะกดใช้ตั๋วเช่าในกระเป๋าให้อัตโนมัติทีละ 1 ใบ (ใช้ตั๋วผูกตัวและเวลาน้อยก่อน) ทั้งจากเมนูตัวเกมและเมนูกลาง'
      ],
      fixes: [],
      uiPreviews: [
        {
          title: 'ปิด Auto สกิลตามเลเวล & ใช้ตั๋วเช่าสัตว์เก็บของออโต้',
          caption: 'กำหนดเลเวลสูงสุดให้แต่ละสกิลบนการ์ดในแผน (0 = ใช้ตลอด) และเปิดใช้ตั๋วเช่าแมวหมึกอัตโนมัติใน Upgrade BOT AI',
          img: 'assets/updates/ui_v23218_skill_maxlv_pet_rent.svg',
          mockupHtml: `
            <div style="background:#0f172a;border:1px solid rgba(251,146,60,0.4);border-radius:10px;padding:12px;display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:10px;font-family:'IBM Plex Sans Thai',sans-serif;">
              <div style="padding:10px;border-radius:8px;background:rgba(30,41,59,0.55);border:1px solid rgba(34,197,94,0.35);display:flex;flex-direction:column;gap:6px;">
                <span style="font-size:11.5px;font-weight:700;color:#86efac;">● ใช้ใน AUTO (ตั้งเลเวลหยุดใช้ได้)</span>
                <div style="display:flex;align-items:center;gap:6px;padding:4px 7px;border-radius:6px;background:rgba(120,53,15,0.25);border:1px solid rgba(245,158,11,0.55);font-size:10.5px;color:#fde68a;">
                  <span>🛑 หยุดใช้เมื่อ Lv &gt;</span>
                  <span style="padding:1px 9px;border-radius:4px;background:#090d16;border:1px solid rgba(251,191,36,0.6);color:#fde047;font-weight:700;">30</span>
                  <span style="color:#fcd34d;font-weight:700;">ปิดที่ Lv.31+</span>
                </div>
              </div>
              <div style="padding:10px;border-radius:8px;background:rgba(124,45,18,0.24);border:1px solid rgba(251,146,60,0.5);display:flex;flex-direction:column;gap:5px;">
                <span style="font-size:11.5px;font-weight:700;color:#fed7aa;">☑️ ใช้ตั๋วเช่าสัตว์เก็บของออโต้</span>
                <span style="font-size:10px;color:#fdba74;">กดใช้ตั๋วแมวหมึกในกระเป๋าอัตโนมัติทีละ 1 ใบเมื่อเวลาเช่าหมด (ค่าเริ่มต้น: เปิด)</span>
              </div>
            </div>
          `
        }
      ]
    },
    {
      version: 'v2.3.217',
      date: '2026-12-10 11:55',
      type: 'feature',
      title: 'เพิ่มระบบสุ่มหน่วงเวลากดเกิดใหม่เมื่อตัวละครตาย (ค่าเริ่มต้น 10 - 20 วินาที) ให้ดูเนียนเหมือนคนเล่น',
      badge: 'AUTO-RESPAWN · RANDOM DELAY 10-20s',
      features: [
        'เมื่อตัวละครตาย ระบบจะไม่กดกลับค่ายเกิดใหม่ทันทีภายในเสี้ยววินาทีอีกต่อไป แต่จะสุ่มหน่วงเวลาระหว่าง 10 - 20 วินาทีก่อนกดเกิดให้อัตโนมัติ พร้อมแสดงเวลานับถอยหลังที่แถบสถานะของตัวละคร',
        'สามารถปรับช่วงเวลาสุ่มต่ำสุด - สูงสุด (0 - 60 วินาที) ได้เองทั้งในหน้าต่างควบคุมบนตัวเกมและในหน้าต่างจัดการบอท (รองรับการสั่งปรับพร้อมกันทุกจอผ่านเมนูกลาง และการบันทึก Export / Import การตั้งค่า)',
        'ใช้กติกาหน่วงเวลากดเกิดเดียวกันทั้งโหมดฟาร์มปกติและโหมดเควสอัตโนมัติ เพื่อไม่ให้ตัวละครกดฟื้นทันทีผิดสังเกต'
      ],
      fixes: [],
      uiPreviews: [
        {
          title: 'ตั้งค่าช่วงสุ่มหน่วงเวลากดเกิด (Auto-Respawn Delay)',
          caption: 'สุ่มหน่วงเวลากดเกิด 10 - 20 วินาทีเป็นค่าเริ่มต้น และปรับช่วงวินาทีได้ตามต้องการ',
          img: 'assets/updates/ui_v23217_respawn_delay.svg',
          mockupHtml: `
            <div style="background:#0f172a;border:1px solid rgba(244,63,94,0.4);border-radius:10px;padding:12px;display:flex;flex-direction:column;gap:8px;font-family:'IBM Plex Sans Thai',sans-serif;">
              <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;">
                <span style="font-size:12px;font-weight:700;color:#fda4af;">⚰️ เปิด Auto-Respawn (สุ่มหน่วงเวลากดเกิด + ลุยต่อ)</span>
                <span style="padding:2px 9px;border-radius:999px;font-size:10px;font-weight:700;background:rgba(244,63,94,0.2);border:1px solid rgba(251,113,133,0.5);color:#fecdd3;">สุ่ม 10 - 20 วินาที</span>
              </div>
              <div style="display:flex;align-items:center;gap:6px;font-size:11px;color:#e2e8f0;padding-left:16px;">
                <span>⏳ สุ่มหน่วงเวลากดเกิด:</span>
                <span style="padding:2px 10px;border-radius:5px;background:#090d16;border:1px solid rgba(244,63,94,0.5);color:#fda4af;font-weight:700;">10</span>
                <span>-</span>
                <span style="padding:2px 10px;border-radius:5px;background:#090d16;border:1px solid rgba(244,63,94,0.5);color:#fda4af;font-weight:700;">20</span>
                <span style="color:#94a3b8;">วินาที</span>
              </div>
              <div style="padding:6px 10px;border-radius:6px;background:rgba(15,23,42,0.85);border:1px solid rgba(56,189,248,0.35);font-size:11px;color:#7dd3fc;font-weight:600;">
                สถานะ: ⚰️ รอกดเกิดแบบเนียนๆ อีก 14 วิ (สุ่ม 10-20 วิ)...
              </div>
            </div>
          `
        }
      ]
    },
    {
      version: 'v2.3.216',
      date: '2026-12-10 11:30',
      type: 'fix',
      title: 'แก้หน้าต่างยืนยันตัวตนที่ขึ้นว่า "โหลดตัวตรวจบอทไม่ได้" แล้วระบบไม่ยอมกดปุ่ม "ลองใหม่" ให้',
      badge: 'AUTO HUMAN VERIFY · กด "ลองใหม่" ให้เอง',
      features: [],
      fixes: [
        'แก้ปัญหาจอที่ค้างอยู่ที่หน้าต่าง "ยืนยันว่าคุณไม่ใช่บอท" พร้อมข้อความแจ้งว่าโหลดตัวตรวจบอทไม่ได้ แล้วไม่มีอะไรเกิดขึ้นต่อจนกว่าจะมีคนไปกดเอง ตอนนี้ระบบจะกดปุ่ม "ลองใหม่" ให้เองอัตโนมัติ โดยไม่ไปแตะปุ่ม "ดำเนินการต่อ" หรือ "ยกเลิก" ทั้งตอนบอทกำลังทำงาน ตอนพักอยู่ และตอนอยู่หน้าสมัครสมาชิก',
        'เพิ่มความทนทานของการอ่านข้อความแจ้งเตือนในหน้าต่างยืนยันตัวตน ให้ยังตรวจเจอและกดให้ได้แม้ทางเกมจะปรับรูปแบบหน้าต่างใหม่',
        'เว้นจังหวะการกด "ลองใหม่" ให้ห่างพอเหมาะและจำกัดจำนวนครั้งต่อช่วงเวลา เพื่อไม่ให้ถูกมองว่าเป็นพฤติกรรมผิดปกติ หากกดจนครบแล้วยังไม่ผ่าน แปลว่าควรไปสลับ IP ของ Proxy แทนการกดซ้ำ',
        'เพิ่มการบันทึกผลการตรวจหน้าต่างยืนยันตัวตนไว้ในหน้าจอเกม เพื่อให้ตรวจสอบย้อนหลังได้ว่าระบบมองเห็นหน้าต่างนั้นและลงมือกดให้จริงหรือไม่'
      ]
    },
    {
      version: 'v2.3.215',
      date: '2026-12-10 10:45',
      type: 'fix',
      title: 'ลดการกินเน็ต Proxy มหาศาล + แก้รับ OTP จาก Pool API Key และกันสมัครอีเมลซ้ำเมื่อเปิดหลายเครื่อง',
      badge: 'BANDWIDTH SAVER · ICLOUD API KEY OTP · MULTI-PC SYNC',
      features: [],
      fixes: [
        'แยกทราฟฟิกไฟล์หน้าเว็บ รูปภาพ แพตช์ และเสียงเกมออกจาก Proxy ให้โหลดตรงผ่านเน็ตบ้าน (และปิดเสียงเพลงแผนที่เป็นค่าเริ่มต้นเพื่อลดโหลดไฟล์เพลงเวลาเปลี่ยนแมพ) โดยยังรักษาการเชื่อมต่อเซิร์ฟเวอร์เกมและหน้ายืนยันตัวตนให้ผ่าน Proxy 100% เหมือนเดิม',
        'เพิ่มระบบติดตามปริมาณการใช้งานรายปลายทางของ Proxy เพื่อช่วยตรวจจับและป้องกันการกินแบนด์วิธผิดปกติ',
        'แก้ปัญหาระบบแจ้งว่ายังไม่ได้ตั้งค่ารหัสผ่านหรือ Login iCloud+ ทั้งที่เชื่อมต่อ Pool API Key อยู่: ระบบจะคัดเฉพาะคลังที่เจ้าของเปิดรับ OTP ออนไลน์อยู่จริงมาให้ก่อน และส่งต่อการเช็กรหัส OTP ผ่าน API Key อย่างถูกต้อง',
        'ขยายเวลาจองอีเมลระหว่างสมัครพร้อมป้องกันการหยิบอีเมลที่เคยสมัครไปแล้วจากคลังหรือหลายเครื่องพร้อมกัน พร้อมเปลี่ยนเป็นอีเมลใหม่ทันทีเมื่อเซิร์ฟเวอร์แจ้งว่าอีเมลซ้ำโดยไม่วนยิงอีเมลเดิมซ้ำ'
      ]
    },
    {
      version: 'v2.3.214',
      date: '2026-12-10 09:50',
      type: 'fix',
      title: 'แก้ปัญหาจอหลุดจากเซิร์ฟเวอร์ ยิงเชื่อมต่อซ้ำ และติดลูปสลับ IP / กักกัน Proxy ยกชุด',
      badge: 'PROXY STABILITY · ANTI-429 · CLEAN SOCKET',
      features: [],
      fixes: [
        'อัปเดตที่อยู่เซิร์ฟเวอร์เกมทุกเซิร์ฟเวอร์ให้เป็นโดเมนหลักปัจจุบัน พร้อมล้างประวัติที่อยู่เซิร์ฟเวอร์เก่าที่ปิดไปแล้วออกอัตโนมัติ ไม่ให้หน้าจอค้างโหลดหรือเชื่อมต่อไม่ได้',
        'ปิดช่องทางการค้างของท่อเชื่อมต่อเมื่อหน้าต่างเกมปิดหรือสลับท่อ ลดจำนวนการเชื่อมต่อที่ค้างสะสมลงอย่างมาก เพื่อไม่ให้ชนเพดานการเชื่อมต่อพร้อมกันของบริการ Proxy',
        'หยุดยิงเชื่อมต่อซ้ำทันทีเมื่อพบปลายทางที่ปิดให้บริการหรือไม่มีอยู่จริง และไม่นำความผิดพลาดจากปลายทางหรือเพดานการเชื่อมต่อพร้อมกันไปนับเป็น IP เสียหรือกักกันยกชุด',
        'เมื่อ Proxy ติดเพดานการเชื่อมต่อพร้อมกัน ระบบจะชะลอจังหวะอย่างนุ่มนวลโดยไม่แย่งกันสลับ IP พร้อมกันทั้งเครื่อง ทำให้จออื่นที่กำลังออนไลน์อยู่ไม่ถูกลูกหลง'
      ]
    },
    {
      version: 'v2.3.213',
      date: '2026-12-10 09:25',
      type: 'fix',
      title: 'แก้จอที่ถูกพับหรือพักอยู่แล้วติดหน้าต่างยืนยันตัวตน ระบบไม่ยอมกดให้ — ตอนนี้กดให้โดยไม่เด้งหน้าต่างขึ้นมากวน',
      badge: 'AUTO HUMAN VERIFY · จอพับ/พักก็กดให้',
      features: [],
      fixes: [
        'แก้ปัญหาหลัก: จอที่ถูกพับเก็บหรือกำลังพักอยู่ แล้วเด้งหน้าต่างยืนยันตัวตนขึ้นมาทีหลัง ระบบจะมองข้ามจอนั้นและไม่กดให้ ทำให้จอค้างตายอยู่เงียบๆ จนกว่าจะมีคนไปเปิดดูเอง ตอนนี้ระบบจะจัดให้จอที่ติดหน้าต่างยืนยันตัวตนเป็นงานด่วนและเข้าไปกดให้ทันที',
        'จอที่ติดหน้าต่างยืนยันตัวตนจะถูกกดให้ทั้งที่ยังพับอยู่ ไม่มีหน้าต่างเด้งขึ้นมาบังงานที่ทำอยู่ และจอยังคงพับเก็บเหมือนเดิมตลอด',
        'แก้อาการจอที่ติดหน้าต่างยืนยันตัวตนถูกข้ามเพราะระบบกำลังยุ่งกับการตรวจสอบจออื่นอยู่ โดยเฉพาะเครื่องที่เปิดหลายจอพร้อมกัน',
        'แก้อาการตัวตรวจในหน้าเกมทำงานไม่ครบขณะจอถูกพับ เพราะหน้าจอนั้นถูกนับว่าไม่ได้ถูกใช้งานอยู่'
      ]
    },
    {
      version: 'v2.3.212',
      date: '2026-12-10 09:05',
      type: 'fix',
      title: 'ป้องกันหน้าจอที่กำลังรอ OTP สมัครสมาชิกไม่ให้ถูกดึงกลับเข้าคิวรอสมัคร',
      badge: 'OTP QUEUE PROTECTION',
      fixes: [
        'แก้ปัญหาเวลาหน้าจอกำลังรอรับรหัส OTP 6 หลักจากอีเมลเพื่อยืนยันสมัครสมาชิก แล้วจู่ๆ มีหน้าต่าง "⏳ กำลังรอคิวสมัครไอดีอัตโนมัติ" เด้งขึ้นมาบังและสลับสถานะเป็นติดคิว (เช่น หลังรอรับรหัสเกิน 4 นาที หรือหลังรีสตาร์ทตัวจัดการ)',
        'ตอนนี้หน้าจอที่เข้าสู่ขั้นตอนกรอก OTP แล้วจะถูกยกเว้นไม่ให้เข้าคิวรอสมัครใหม่ และระบบจะล้างป้ายบังรอคิวออกให้อัตโนมัติเพื่อให้รับและส่ง OTP สมัครต่อจนจบได้ทันที'
      ]
    },
    {
      version: 'v2.3.211',
      date: '2026-12-10 08:50',
      type: 'fix',
      title: 'แก้ระบบลงดันเจี้ยนรากต้นไม้มืดหยุดคิวเองทั้งที่ยังเหลือพร — กู้คิวลองใหม่อัตโนมัติ + เคลียร์รอบค้าง + โหมดลงจนพรหมดจริง',
      badge: 'DARK ROOT AUTO-RECOVER & BLESS MODE',
      fixes: [
        'แก้สาเหตุที่โหมด "เมื่อมีพรเหลือ (≥ 1/6 · ลงจนพรหมด)" หยุดเมื่อครบ 6 รอบทั้งที่ยังมีพรเหลือ 1–3/6: ตอนนี้เมื่อเปิดโหมดลงจนพรหมด ระบบจะลงต่อเนื่องจนกว่าพรจะเหลือ 0/6 จริงๆ ไม่โดนเพดาน 6 รอบมาค้างหยุดก่อนพรหมด (และรอบที่ตายโดยไม่เสียพรจะไม่ถูกนับตัดโควต้าฟรี)',
        'แก้ปัญหาคิวหยุดเองกลางทางเมื่อจอสะดุดชั่วคราวหรือย้ายแมพ/เน็ตกระตุก: เปลี่ยนจากเดิมที่ขึ้น "⚠️ สะดุด/ตาย" ค้างถาวรและสั่งหยุดคิวทั้งหมด เป็นสถานะ "🔄 รอลองใหม่" พร้อมลองกลับเข้าดันเจี้ยนใหม่อัตโนมัติตามลำดับเวลา (สูงสุด 5 ครั้ง) และระบบปลุกอัตโนมัติจะกู้ตัวที่ค้างกลับมาลงต่อให้ทันที',
        'แก้ปัญหาปาร์ตี้ค้างเข้าดันเจี้ยนไม่ได้เมื่อมีสมาชิกพบรอบ Dark Root ค้างอยู่บนเซิร์ฟเวอร์ (เช่น หน้าต่างแจ้งให้กดต่อรอบเดิมหรือออกจากรอบนั้นก่อน): ตอนนี้ระบบจะสั่งออกจากรอบค้างให้อัตโนมัติแล้วรวมปาร์ตี้เข้าต่อทันที'
      ],
      uiPreviews: [
        {
          title: 'สถานะรอลองใหม่ & โหมดลงต่อเนื่องจนพรหมดในหน้าต่าง รากต้นไม้มืด 100 ชั้น',
          caption: 'แสดงป้าย 🔄 รอลองใหม่ แทนการค้างหยุด และแสดงข้อความลงต่อเนื่องจนพรหมด (0/6)',
          img: 'assets/updates/ui_v23211_dark_root_bless_auto_recover.svg',
          mockupHtml: `
            <div style="background:#0f172a;border:1px solid rgba(52,211,153,0.35);border-radius:10px;padding:10px;display:flex;flex-direction:column;gap:8px;font-family:'IBM Plex Sans Thai',sans-serif;">
              <div style="display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:6px;padding:6px 10px;border-radius:8px;background:rgba(16,185,129,0.14);border:1px solid rgba(52,211,153,0.35);font-size:11px;">
                <span style="font-weight:700;color:#6ee7b7;">⏰ โหมดลงจนพรหมด (≥ 1/6)</span>
                <span style="color:#7dd3fc;font-weight:700;">ลงต่อเนื่องจนพรหมด (0/6)</span>
              </div>
              <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;padding:6px 10px;border-radius:8px;background:#0b1220;border:1px solid rgba(245,158,11,0.38);font-size:11px;">
                <span style="color:#f8fafc;font-weight:700;">IronFang (พร 2/6)</span>
                <span style="padding:2px 9px;border-radius:999px;background:rgba(245,158,11,0.16);border:1px solid rgba(245,158,11,0.5);color:#fde047;font-weight:700;">🔄 รอลองใหม่</span>
              </div>
              <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;padding:6px 10px;border-radius:8px;background:#0b1220;border:1px solid rgba(56,189,248,0.38);font-size:11px;">
                <span style="color:#f8fafc;font-weight:700;">ปาร์ตี้ #1 (5 จอ · พร 1–2/6)</span>
                <span style="padding:2px 9px;border-radius:999px;background:rgba(56,189,248,0.16);border:1px solid rgba(56,189,248,0.45);color:#7dd3fc;font-weight:700;">🧹 เคลียร์รอบค้างอัตโนมัติ</span>
              </div>
            </div>
          `
        }
      ]
    },
    {
      version: 'v2.3.210',
      date: '2026-12-10 08:40',
      type: 'fix',
      title: 'กดปุ่ม "ตกลง" อัตโนมัติเมื่อขึ้นหน้าต่าง "ปิดรับสมัครอยู่ / ตรวจสถานะการสมัครไม่ได้" เพื่อให้สมัครสมาชิกต่อได้ทันที',
      badge: 'AUTO-SIGNUP POPUP FIX',
      fixes: [
        'แก้ปัญหาเวลาเปิดหน้าจอล็อกอิน/สมัครสมาชิกแล้วเกมเด้งหน้าต่างแจ้งว่า "ปิดรับสมัครอยู่ · ตรวจสถานะการสมัครไม่ได้ ลองใหม่อีกครั้ง" แล้วบอทค้างอยู่หน้าเดิม — ตอนนี้ระบบจะกดปุ่ม "ตกลง" ให้อัตโนมัติเพื่อกระตุ้นให้เกมตรวจสถานะการสมัครจากเซิร์ฟเวอร์ใหม่อีกครั้ง',
        'เพิ่มช่วงรอสั้นๆ ระหว่างที่เกมกำลังตรวจสอบสถานะใหม่ ก่อนเปิดฟอร์มสมัครสมาชิกต่อให้อัตโนมัติ เพื่อไม่ให้เปิดฟอร์มชนกับหน้าต่างแจ้งเตือนซ้ำซ้อน'
      ]
    },
    {
      version: 'v2.3.209',
      date: '2026-12-10 03:25',
      type: 'improvement',
      title: 'ตั้งค่าเริ่มต้นการคัดลอก List ตลาดกลาง (Copy to...) เป็น "เขียนทับทั้งหมด" ทุกช่องทาง',
      badge: 'COPY-TO REPLACE DEFAULT',
      features: [
        'เมื่อกดเปิด "คัดลอกไปจออื่น (Copy to...)" ในหน้าจัดการ List ตลาดกลาง, หน้าคัดลอกการตั้งค่าบอทไปจออื่น และหน้าคัดลอก Preset ระบบจะเลือกตัวเลือก "🔄 เขียนทับทั้งหมด" ให้อัตโนมัติเป็นค่าเริ่มต้นทันที เพื่อให้จอปลายทางได้รายการขายตรงตามจอต้นทางครบถ้วนโดยไม่ต้องคอยกดเปลี่ยนเองทุกรอบ',
        'ยังคงสามารถสลับไปเลือก "➕ เพิ่มเฉพาะที่ยังไม่มี (ไม่ทับ/ไม่ซ้ำ)" ได้ตลอดเวลาเมื่อต้องการเพิ่มเฉพาะรายการใหม่เข้าไปโดยคงรายการเดิมไว้'
      ],
      uiPreviews: [
        {
          title: 'ค่าเริ่มต้นใหม่ในหน้า คัดลอกไปจออื่น (Copy to...)',
          caption: 'ระบบติ๊ก "🔄 เขียนทับทั้งหมด" ให้อัตโนมัติทันทีเมื่อเปิดแผงคัดลอก List ตลาดกลาง',
          img: 'assets/updates/ui_v23209_copyto_replace_default.svg',
          mockupHtml: `
            <div style="background:#0f172a;border:1px solid rgba(168,85,247,0.35);border-radius:10px;padding:10px;display:flex;flex-direction:column;gap:8px;font-family:'IBM Plex Sans Thai',sans-serif;">
              <div style="display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:8px;padding:7px 10px;border-radius:8px;background:rgba(13,148,136,0.16);border:1px solid rgba(45,212,191,0.35);font-size:11px;">
                <span style="font-weight:700;color:#5eead4;">🏪 วิธีคัดลอก List ตลาดกลาง:</span>
                <div style="display:flex;align-items:center;gap:12px;flex-wrap:wrap;">
                  <span style="color:#86efac;font-weight:600;opacity:0.85;">⚪ ➕ เพิ่มเฉพาะที่ยังไม่มี (ไม่ทับ/ไม่ซ้ำ)</span>
                  <span style="padding:2px 8px;border-radius:6px;background:rgba(245,158,11,0.2);border:1px solid rgba(245,158,11,0.65);color:#fde047;font-weight:700;">◉ 🔄 เขียนทับทั้งหมด</span>
                </div>
              </div>
              <div style="display:flex;justify-content:space-between;align-items:center;font-size:10.5px;color:#cbd5e1;padding:0 2px;">
                <span>จอที่ 9 · จอที่ 10 · จอที่ 28 จะได้รับรายการตรงตามจอต้นทางทันที</span>
                <span style="padding:3px 9px;border-radius:6px;background:linear-gradient(90deg,#0ea5e9,#06b6d4);color:#fff;font-weight:700;">🚀 คัดลอกและซิงค์ทันที</span>
              </div>
            </div>
          `
        }
      ]
    },
    {
      version: 'v2.3.208',
      date: '2026-12-10 03:15',
      type: 'improvement',
      title: 'โหมดการ์ด Eco เมื่อย่อแถบกลุ่ม (แสดงไอคอน/เลเวล/เงิน, สถานะ, และปุ่มสั่งงาน 3 แถวกะทัดรัด) + จำแถบที่ย่อไว้ข้ามรีเฟรช',
      badge: 'ECO MINI-CARDS ON GROUP COLLAPSE',
      features: [
        'เมื่อกดย่อหัวแถบกลุ่มใดๆ (ทั้งกลุ่มปาร์ตี้, ฟาร์มเดี่ยว, เซิร์ฟเวอร์, จอที่หยุด หรือจอที่มีปัญหา) การ์ดด้านในจะสลับเป็น "โหมด Eco" แบบ 3 แถวกะทัดรัดทันที: แถว 1 แสดงไอคอนตัวละคร + เลเวล + จำนวนเงิน, แถว 2 แสดงสถานะการทำงาน, แถว 3 แสดงปุ่ม เริ่ม/หยุด, เมนู, Plan และ Renew ครบถ้วน',
        'ประหยัดพื้นที่หน้าจอและลดภาระการเรนเดอร์เมื่อเปิดหลายสิบจอ แต่ยังตรวจสอบสถานะสำคัญและกดสั่งงานรายจอได้ทันทีโดยไม่ต้องกางแถบซ้ำ',
        'บันทึกสถานะแถบที่ย่อไว้ลงฝั่งตัวจัดการด้วย ทำให้หลังรีเฟรชหน้าหรืออัปเดตตัวจัดการ แถบที่ย่อเป็น Eco ไว้ยังคงอยู่เหมือนเดิม'
      ],
      uiPreviews: [
        {
          title: 'ตัวอย่างหน้าตาโหมด Eco 3 แถว เมื่อกดย่อแถบกลุ่มปาร์ตี้/เซิร์ฟเวอร์',
          caption: 'แถว 1: ไอคอน + ชื่อ + Lv + เงิน · แถว 2: สถานะปัจจุบัน · แถว 3: ปุ่มหยุดบอท/เมนู/Plan/Renew',
          img: 'assets/updates/ui_v23208_eco_collapsed_group_cards.svg',
          mockupHtml: `
            <div style="background:#0b1120;border:1px solid rgba(250,204,21,0.38);border-radius:12px;padding:10px;display:flex;flex-direction:column;gap:8px;font-family:'IBM Plex Sans Thai',sans-serif;">
              <div style="display:flex;align-items:center;gap:8px;background:#0f172a;padding:7px 10px;border-radius:9px;border:1px solid rgba(255,255,255,0.08);">
                <span style="display:inline-flex;width:20px;height:20px;align-items:center;justify-content:center;border-radius:6px;background:#1e293b;color:#cbd5e1;font-size:10px;">▶</span>
                <span style="padding:2px 8px;border-radius:7px;background:rgba(245,158,11,0.22);border:1px solid rgba(250,204,21,0.5);color:#fef08a;font-size:11px;font-weight:800;">👑 ปาร์ตี้ #1</span>
                <span style="padding:2px 8px;border-radius:999px;background:rgba(16,185,129,0.16);border:1px solid rgba(52,211,153,0.4);color:#6ee7b7;font-size:10px;font-weight:800;">🍃 Eco</span>
                <span style="color:#94a3b8;font-size:11px;">หัวตี้: MrNet · สมาชิก 5/5 · เกาะหินลอยลม</span>
              </div>
              <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(200px,1fr));gap:8px;">
                <div style="background:linear-gradient(180deg,#131c2e,#0b1220);border:1px solid rgba(52,211,153,0.45);border-radius:10px;padding:8px;display:flex;flex-direction:column;gap:6px;">
                  <div style="display:flex;align-items:center;justify-content:space-between;gap:6px;">
                    <div style="display:flex;align-items:center;gap:6px;">
                      <span style="width:28px;height:28px;border-radius:8px;background:#1e293b;border:1px solid rgba(96,165,250,0.6);display:inline-flex;align-items:center;justify-content:center;font-size:14px;">⚔️</span>
                      <div><div style="color:#f8fafc;font-size:11.5px;font-weight:800;">MrNet</div><span style="font-size:9.5px;color:#bae6fd;background:rgba(56,189,248,0.15);padding:0 4px;border-radius:4px;">Lv.45</span></div>
                    </div>
                    <span style="color:#fde047;font-size:11px;font-weight:800;background:rgba(250,204,21,0.12);padding:2px 6px;border-radius:5px;">💰 9,495 z</span>
                  </div>
                  <div style="background:rgba(16,185,129,0.14);border:1px solid rgba(52,211,153,0.32);color:#a7f3d0;font-size:10.5px;padding:3px 7px;border-radius:999px;font-weight:700;">● Plan: เกาะหินลอยลม (wind2)</div>
                  <div style="display:grid;grid-template-columns:repeat(4,1fr);gap:4px;">
                    <span style="text-align:center;font-size:10px;padding:3px;border-radius:6px;background:rgba(217,119,6,0.22);color:#fde68a;border:1px solid rgba(245,158,11,0.45);">⏸️ หยุด</span>
                    <span style="text-align:center;font-size:10px;padding:3px;border-radius:6px;background:#1e293b;color:#e2e8f0;border:1px solid rgba(148,163,184,0.3);">🎮 เมนู</span>
                    <span style="text-align:center;font-size:10px;padding:3px;border-radius:6px;background:rgba(2,132,199,0.2);color:#7dd3fc;border:1px solid rgba(56,189,248,0.4);">📜 Plan</span>
                    <span style="text-align:center;font-size:10px;padding:3px;border-radius:6px;background:#1e293b;color:#e2e8f0;border:1px solid rgba(148,163,184,0.3);">🕊️ Renew</span>
                  </div>
                </div>
                <div style="background:linear-gradient(180deg,#131c2e,#0b1220);border:1px solid rgba(250,204,21,0.45);border-radius:10px;padding:8px;display:flex;flex-direction:column;gap:6px;">
                  <div style="display:flex;align-items:center;justify-content:space-between;gap:6px;">
                    <div style="display:flex;align-items:center;gap:6px;">
                      <span style="width:28px;height:28px;border-radius:8px;background:#2e2107;border:1px solid rgba(251,191,36,0.6);display:inline-flex;align-items:center;justify-content:center;font-size:14px;">✨</span>
                      <div><div style="color:#f8fafc;font-size:11.5px;font-weight:800;">ToeySama</div><span style="font-size:9.5px;color:#bae6fd;background:rgba(56,189,248,0.15);padding:0 4px;border-radius:4px;">Lv.45</span></div>
                    </div>
                    <span style="color:#fde047;font-size:11px;font-weight:800;background:rgba(250,204,21,0.12);padding:2px 6px;border-radius:5px;">💰 10,214 z</span>
                  </div>
                  <div style="background:rgba(16,185,129,0.14);border:1px solid rgba(52,211,153,0.32);color:#a7f3d0;font-size:10.5px;padding:3px 7px;border-radius:999px;font-weight:700;">● Plan + ปาร์ตี้ (ตามหัวตี้)</div>
                  <div style="display:grid;grid-template-columns:repeat(4,1fr);gap:4px;">
                    <span style="text-align:center;font-size:10px;padding:3px;border-radius:6px;background:rgba(217,119,6,0.22);color:#fde68a;border:1px solid rgba(245,158,11,0.45);">⏸️ หยุด</span>
                    <span style="text-align:center;font-size:10px;padding:3px;border-radius:6px;background:#1e293b;color:#e2e8f0;border:1px solid rgba(148,163,184,0.3);">🎮 เมนู</span>
                    <span style="text-align:center;font-size:10px;padding:3px;border-radius:6px;background:rgba(2,132,199,0.2);color:#7dd3fc;border:1px solid rgba(56,189,248,0.4);">📜 Plan</span>
                    <span style="text-align:center;font-size:10px;padding:3px;border-radius:6px;background:#1e293b;color:#e2e8f0;border:1px solid rgba(148,163,184,0.3);">🕊️ Renew</span>
                  </div>
                </div>
              </div>
            </div>
          `
        }
      ]
    },
    {
      version: 'v2.3.207',
      date: '2026-12-10 03:10',
      type: 'fix',
      title: 'หน้าหลักตัวจัดการ: จำสถานะการจัดกลุ่มการ์ด ("จัดกลุ่มตามตี้" / "เรียงปกติ" / "แคมป์จำลอง") รูปแบบการเรียง และมุมมองการ์ดข้ามการรีเฟรชและการอัปเดตได้ถาวร',
      badge: 'PERSISTENT VIEW & SORT PREFERENCES',
      fixes: [
        'แก้ปัญหาเมื่อเลือก "จัดกลุ่มตามตี้" หรือปรับลำดับการเรียง/ความหนาแน่นการ์ด แล้วพอรีเฟรชหน้าหรือตัวจัดการรีสตาร์ทหลังอัปเดต ระบบกลับไปเป็น "เรียงปกติ" ทุกครั้ง',
        'บันทึกการตั้งค่ามุมมองและการเรียงหน้าจอหลักไว้ฝั่งตัวจัดการโดยตรง พร้อมป้องกันแคชรูปภาพโปรไฟล์จำนวนมากจนพื้นที่จัดเก็บบราวเซอร์เต็ม และโหลดค่าที่เลือกไว้กลับมาแสดงทันทีตั้งแต่เปิดหน้า'
      ]
    },
    {
      version: 'v2.3.206',
      date: '2026-12-10 03:00',
      type: 'fix',
      title: 'รากต้นไม้มืด 100 ชั้น: ยืนยันสถานะพร้อมจริงจากฝั่งเซิร์ฟเวอร์ครบทุกสมาชิกก่อนหัวตี้กดเข้า & ลองใหม่อัตโนมัติเมื่อสมาชิกยังกดพร้อมไม่ทัน',
      badge: 'DARK ROOT PARTY READY CONFIRMATION',
      fixes: [
        'แก้บั๊กหัวหน้าปาร์ตี้กดเปิดห้องรากต้นไม้มืดเร็วเกินไปจนเซิร์ฟเวอร์แจ้ง "ยังไม่กดพร้อม" — ระบบจะตรวจสอบรายชื่อสมาชิกที่เซิร์ฟเวอร์ยืนยันพร้อมแล้วจากหน้าจอหัวตี้จนครบทุกคนก่อนเปิดห้องทุกครั้ง',
        'ป้องกันการส่งคำสั่งกดพร้อมขณะสมาชิกยังวาร์ปกลับแคมป์ไม่ถึง และไม่ให้กดสลับสถานะพร้อมกลายเป็นยกเลิกพร้อมโดยไม่ตั้งใจ',
        'หากพบอาการสมาชิกยังกดพร้อมไม่ทันชั่วคราว ระบบจะรีเซ็ตและลองรวมปาร์ตี้เข้าใหม่อัตโนมัติ (ไม่ค้างสถานะผิดพลาด)'
      ]
    },
    {
      version: 'v2.3.205',
      date: '2026-12-10 02:45',
      type: 'fix',
      title: 'รากต้นไม้มืด 100 ชั้น: ดึงสมาชิกปาร์ตี้ออนไลน์ทุกคนเข้าแคมป์ช่องเดียวกันก่อนเปิดห้อง + ออกจากห้องที่จบแล้วอัตโนมัติ & ให้พระนั่งฟื้น SP',
      badge: 'DARK ROOT PARTY CHANNEL · SP REST FIX',
      features: [
        'ก่อนหัวตี้เปิดห้องรากต้นไม้มืดแบบปาร์ตี้ ระบบจะรวมสมาชิกปาร์ตี้ที่ออนไลน์ทุกจอ (รวมถึงสมาชิกที่ครบโควต้าแล้วเพื่อไม่ให้ติดค้างอยู่นอกแคมป์) พร้อมปรับแชนแนลให้ตรงกับหัวตี้และรอเซิร์ฟเวอร์ยืนยันความพร้อมครบทุกจอก่อนกดเข้า',
        'เมื่อบิชอป/พระอยู่ใกล้หัวตี้ ปลอดภัย และยังไม่มีเพื่อนเจ็บหรือมอนใกล้ตัว หาก SP ต่ำกว่า 45% จะนั่งพักฟื้น SP อัตโนมัติ และลุกขึ้นช่วยฮีล/ชุบ/เดินตามทันทีเมื่อมีเหตุการณ์'
      ],
      fixes: [
        'แก้บั๊กเซิร์ฟเวอร์ปฏิเสธการเข้าดันแบบปาร์ตี้ด้วยข้อความ "ไม่ได้อยู่ในแคมป์ช่องนี้" เมื่อมีสมาชิกในตี้ครบโควต้า 6/6 รอบไปแล้วหรืออยู่คนละแชนแนลกับหัวตี้',
        'แก้ปัญหาตัวละครติดค้างในห้องรากต้นไม้มืดที่ฝั่งเซิร์ฟเวอร์จบลงไปแล้วโดยไม่ยอมออกจากห้อง ทำให้ออกกลับแคมป์และดำเนินการต่อทันที',
        'ปรับการอ่านตำแหน่งและ HP/สถานะของเพื่อนร่วมตี้ในดันเจี้ยนให้แม่นยำขึ้นเพื่อไม่ให้พระยืนนิ่งตอนหัวตี้อยู่ใกล้'
      ]
    },
    {
      version: 'v2.3.204',
      date: '2026-12-10 02:20',
      type: 'improvement',
      title: 'รากต้นไม้มืด 100 ชั้น: ตรวจจับและลงเป็นปาร์ตี้อัตโนมัติพร้อม AI พระซัพพอร์ตเต็มรูปแบบ + แก้ปัญหาขายวัสดุตลาดกลางตั้งขายทีละชิ้น',
      badge: 'DARK ROOT AUTO PARTY · CMARKET SELL-ALL FIX',
      features: [
        'รากต้นไม้มืด 100 ชั้นเพิ่มโหมด "อัตโนมัติ (มีตี้ลงตี้ · เดี่ยวลงเดี่ยว)" เป็นค่าเริ่มต้น: ระบบตรวจจับปาร์ตี้จากตัวจัดการปาร์ตี้และปาร์ตี้ในเกมให้อัตโนมัติ ไม่ต้องคอยสลับโหมดเอง — สามารถลงหลายปาร์ตี้พร้อมกันและปล่อยจอที่ไม่มีตี้ลงเดี่ยวควบคู่กันได้ทันที',
        'เพิ่มระบบซัพพอร์ตสำหรับสายพระ / บิชอป และตัวช่วยในดันเจี้ยนรากต้นไม้มืด 100 ชั้น: เดินตามหัวตี้, ใช้วงชุบชีวิต / ชุบชีวิตสมาชิกที่ล้มกลางทาง, ฮีลและกางบาเรียเมื่อสมาชิกเลือดลด, แจกบัฟปาร์ตี้ (ออมานา 25% ไว้ชุบ/ฮีลเมื่อไม่มียาฟ้า), และดูแลจังหวะร้องเพลงของกวี/นักกวีไม่ให้ถูกขัดจังหวะกลางเพลง',
        'ในตารางรายชื่อผู้ลงดันเจี้ยนรากต้นไม้มืด แสดงป้ายปาร์ตี้และบทบาท (เช่น หัวตี้ / ซัพพอร์ต / เดี่ยว) ช่วยแยกดูได้ทันทีว่าใครจับคู่ลงห้องเดียวกัน'
      ],
      fixes: [
        'แก้บั๊กตั้งค่า List ตลาดกลางไว้แบบ "ขั้นต่ำ 100 ชิ้น · ขายหมดในตัว" (เช่น หินขัดเกรด) แล้วระบบยังเผลอตั้งขายทีละ 1 ชิ้นซ้ำๆ โดยซิงค์กฎใหม่เข้าทุกหน้าจอเกมให้ตรงกับหน้าต่างตั้งค่าทันทีและล้างค่าเก่าที่ค้างอยู่บนจอเกมออกอัตโนมัติ',
        'ปรับค่าเริ่มต้นของวัสดุและแร่ที่ซ้อนรวมได้ใน List ตลาดกลางให้ตั้งเป็นโหมด "ขายหมดในตัว" สอดคล้องกันทั้งระบบ ไม่รีเซ็ตกลับเป็นขายทีละชิ้นเมื่อบันทึกหรือรับค่าจาก Cloud List',
        'แก้ปัญหาระหว่างเข้าดันเจี้ยนรากต้นไม้มืดของสมาชิกปาร์ตี้: หากสมาชิกเคยอยู่ในดันเดี่ยวหรือหลุดกลับค่ายก่อน ระบบจะพาออกจากดันเดี่ยว, กดพร้อมครบทุกจอก่อนหัวตี้เปิดห้องเดียวกัน และดึงตามหัวตี้เข้าห้องเดิมทันทีหากตามไม่ทัน',
        'ทำให้ปาร์ตี้ลงต่อเนื่องครบทุกรอบตราบใดที่ยังมีสมาชิกเหลือพรอยู่ และช่วยรอเก็บของบอส/เปิดหีบสั้นๆ ก่อนพาทั้งปาร์ตี้ออกไปฝากของ'
      ],
      uiPreviews: [
        {
          badge: 'NEW · v2.3.204',
          label: 'รากต้นไม้มืดอัตโนมัติ (มีตี้ลงตี้ · เดี่ยวลงเดี่ยว) & แก้ขายตลาดกลางทีละชิ้น',
          title: 'จับคู่ปาร์ตี้อัตโนมัติพร้อมพระซัพพอร์ตในดัน + แสดงป้ายตี้ในหน้าต่างจัดการ',
          caption: 'ตัวละครที่มีปาร์ตี้เข้าห้องดันเจี้ยนเดียวกันพร้อมบทบาทซัพพอร์ตของพระ/กวี ส่วนจอไม่มีตี้ลงเดี่ยวคู่ขนาน และตั้งขายของสะสมในตลาดกลางครบขั้นต่ำได้ตรงค่าจริงทุกจอ',
          img: 'assets/updates/ui_v23204_dark_root_auto_party_and_cmarket_fix.svg',
          mockupHtml: `
            <div style="background:#0b1222;border:1px solid rgba(56,189,248,0.45);border-radius:10px;padding:11px;color:#e2e8f0;font-size:11.5px;display:flex;flex-direction:column;gap:8px;">
              <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;">
                <span style="font-weight:800;color:#f8fafc;">🏰 รากต้นไม้มืด 100 ชั้น · โหมดอัตโนมัติ</span>
                <span style="background:rgba(56,189,248,0.18);color:#7dd3fc;border:1px solid rgba(56,189,248,0.45);padding:2px 8px;border-radius:999px;font-weight:700;font-size:10.5px;">🤖 มีตี้ลงตี้ · เดี่ยวลงเดี่ยว</span>
              </div>
              <div style="display:flex;flex-wrap:wrap;gap:6px;">
                <span style="background:rgba(59,130,246,0.16);border:1px solid rgba(96,165,250,0.45);color:#93c5fd;padding:3px 8px;border-radius:999px;font-size:10.5px;font-weight:700;">👥 ปาร์ตี้ #1 · หัวตี้</span>
                <span style="background:rgba(16,185,129,0.16);border:1px solid rgba(52,211,153,0.45);color:#6ee7b7;padding:3px 8px;border-radius:999px;font-size:10.5px;font-weight:700;">🙏 พระ/บิชอป · ฮีล/ชุบ/บัฟ/ตามหัวตี้</span>
                <span style="background:rgba(251,191,36,0.16);border:1px solid rgba(251,191,36,0.45);color:#fcd34d;padding:3px 8px;border-radius:999px;font-size:10.5px;font-weight:700;">🏪 หินขัดเกรด ≥ 100 · ขายหมดในตัว เป๊ะทุกจอ</span>
              </div>
            </div>
          `
        }
      ]
    },
    {
      version: 'v2.3.203',
      date: '2026-12-10 01:51',
      type: 'fix',
      title: 'หน้าต่างยืนยันตัวตน: กดปุ่ม "ลองใหม่" ให้อัตโนมัติเมื่อขึ้นว่าโหลดตัวตรวจบอทไม่ได้ ไม่ต้องนั่งเฝ้ากดเอง',
      badge: 'AUTO HUMAN VERIFY · กดลองใหม่อัตโนมัติ',
      features: [
        'เมื่อหน้าต่าง "ยืนยันว่าคุณไม่ใช่บอท" ขึ้นข้อความว่าโหลดตัวตรวจบอทไม่ได้ ระบบจะกดปุ่ม "ลองใหม่" ให้เองอัตโนมัติ จากเดิมที่ค้างรอจนกว่าจะมีคนมากดเอง — ใช้ได้ทั้งตอนสมัครสมาชิก ตอนเข้าเล่น และตอนตัวละครตายแล้วเข้าเกมใหม่',
        'ระบบจะกดเฉพาะปุ่ม "ลองใหม่" เท่านั้น ไม่แตะปุ่ม "ดำเนินการต่อ" หรือ "ยกเลิก" และเว้นระยะการกดอัตโนมัติ พร้อมจำกัดจำนวนครั้งไม่ให้รัวจนผิดสังเกต'
      ],
      fixes: [
        'แก้อาการหน้าต่างยืนยันตัวตนค้างคาหน้าจอยาวเมื่อตัวตรวจโหลดไม่สำเร็จ ทำให้จอนั้นหยุดทำงานทิ้งไว้โดยไม่มีใครรู้',
        'ปรับให้ระบบตรวจหาหน้าต่างยืนยันตัวตนจากหน้าจอเกมโดยตรง จึงทำงานได้แม้เครื่องที่ยังไม่ได้รับสคริปต์เกมเวอร์ชันล่าสุด'
      ]
    },
    {
      version: 'v2.3.202',
      date: '2026-12-10 01:45',
      type: 'improvement',
      title: 'รากต้นไม้มืด 100 ชั้น: เว้นเก็บของที่อยู่ใน List ตลาดกลางไว้ขายอัตโนมัติ + Plan Script ตรวจจับรอบรีสกิลจากสกิลจริง & ปุ่มสลับรอบรายจอ',
      badge: 'DARK ROOT MARKET KEEP · RESKILL AUTO-DETECT',
      features: [
        'รากต้นไม้มืด 100 ชั้น: ของรางวัลที่ดรอปได้ (อุปกรณ์, การ์ด, วัสดุ และรูนตามระดับที่ตั้งขาย) หากมีรายการเปิดขายอยู่ใน List ตลาดกลางของตัวละครนั้นและขายได้ไม่ผูกมัด บอทจะถือติดตัวไว้ในกระเป๋า ไม่นำไปเก็บเข้าคลังกลางหรือคลังค่าย และไม่ล็อกติดตัว เพื่อให้ระบบขายตลาดกลางตั้งขายได้ทันทีหลังจบรอบกลับไปฟาร์มปกติ (ส่วนของผูกมัดและของนอก List ยังเก็บเข้าคลังปลอดภัยเหมือนเดิม)',
        'Plan Script เพิ่มระบบตรวจจับรอบรีสกิลอัตโนมัติจากสกิลที่อัปอยู่จริงในตัวละคร — หากลบ Plan เดิมแล้วสร้าง Plan ใหม่มาใช้กับตัวละครที่เคยรีสกิลไปแล้ว ระบบจะเทียบสายสกิลในตัวแล้วข้ามมาใช้ชุดสกิลหลังรีสกิล (#1, #2...) ให้อัตโนมัติ ไม่หลงกลับไปใช้ชุดรอบเริ่มต้นและไม่เสียตั๋วรีสกิลซ้ำ',
        'เพิ่มแถบแสดงรอบชุดสกิลปัจจุบันและปุ่มสลับรอบชุดสกิลเฉพาะรายจอในหน้าต่างจัดการ Plan (เลือกได้ทั้ง ตรวจจับอัตโนมัติจากสกิลจริง, รอบเริ่มต้น หรือ รีสกิล #1/#2... แยกอิสระแต่ละจอโดยไม่กระทบจออื่นที่ใช้ Plan เดียวกัน)'
      ],
      fixes: [
        'แก้จังหวะเคลียร์น้ำหนักกระเป๋าก่อนเข้าดันเจี้ยนรากต้นไม้มืด ให้ข้ามไอเทมที่ตั้งขายใน List ตลาดกลางไว้ในกระเป๋า ไม่เผลอฝากลงคลังระหว่างพักรอบ',
        'ป้องกันหน้าจัดการรางวัลในหน้าต่างรากต้นไม้มืดสับสนระหว่างของที่ฝากคลังกับของที่ถือไว้ขาย โดยเพิ่มป้าย 🏪 ถือไว้ขายตลาด ให้ดูแยกชัดเจนในสรุปผลและประวัติแต่ละรอบ',
        'ป้องกันบอทเผลอเอาแต้มสกิลที่ค้างอยู่ไปอัปใส่ชุดรอบเริ่มต้นระหว่างรอข้อมูลสิทธิ์รีสกิลจากเซิร์ฟเวอร์ หรือเมื่อสร้าง Plan ใหม่แทนแผนเดิม'
      ],
      uiPreviews: [
        {
          badge: 'NEW · v2.3.202',
          label: 'รากต้นไม้มืด: ถือของที่อยู่ใน List ตลาดกลางไว้ขายหลังกลับฟาร์ม',
          title: 'แยกของใน List ตลาดกลางถือติดตัว · ของผูกมัดและของนอก List เก็บเข้าคลัง',
          caption: 'ของรางวัลที่เปิดขายใน List ตลาดกลางจะไม่ถูกเก็บเข้าคลังหรือล็อกติดตัว ทำให้กลับฟาร์มหลังครบ 6 รอบแล้วตั้งขายตลาดกลางอัตโนมัติได้ทันที',
          img: 'assets/updates/ui_v23202_dark_root_cmarket_keep.svg',
          mockupHtml: `
            <div style="background:#0b1222;border:1px solid rgba(16,185,129,0.45);border-radius:10px;padding:11px;color:#e2e8f0;font-size:11.5px;display:flex;flex-direction:column;gap:8px;">
              <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;">
                <span style="font-weight:800;color:#f8fafc;">🏰 รากต้นไม้มืด 100 ชั้น · แยกจัดการของรางวัล</span>
                <span style="background:rgba(16,185,129,0.18);color:#6ee7b7;border:1px solid rgba(16,185,129,0.45);padding:2px 8px;border-radius:999px;font-weight:700;font-size:10.5px;">🏪 ถือไว้ขายตลาด (3)</span>
              </div>
              <div style="display:flex;flex-wrap:wrap;gap:6px;">
                <span style="background:rgba(16,185,129,0.16);border:1px solid rgba(52,211,153,0.45);color:#6ee7b7;padding:3px 8px;border-radius:999px;font-size:10.5px;font-weight:700;">🏪 การ์ดบอสรากไม้ x1 (ตรง List ตลาด ➔ ถือติดตัว)</span>
                <span style="background:rgba(56,189,248,0.14);border:1px solid rgba(56,189,248,0.4);color:#7dd3fc;padding:3px 8px;border-radius:999px;font-size:10.5px;font-weight:700;">✅ รูน/ของผูกมัด x4 (เก็บเข้าคลังปลอดภัย)</span>
              </div>
            </div>
          `
        },
        {
          badge: 'NEW · v2.3.202',
          label: 'Plan Script: ตรวจจับรอบรีสกิลอัตโนมัติ & ปุ่มสลับรอบรายจอ',
          title: 'แถบสถานะรอบสกิลและตัวสลับรอบเฉพาะรายจอในหน้าต่าง Plan',
          caption: 'ตรวจจับจากสกิลจริงในตัวให้อัตโนมัติแม้สร้าง Plan ใหม่มาแทนของเดิม พร้อมปุ่มสลับรอบชุดสกิลเฉพาะจอได้ทันที',
          img: 'assets/updates/ui_v23202_skill_reset_round_autodetect.svg',
          mockupHtml: `
            <div style="background:#111327;border:1px solid rgba(168,85,247,0.45);border-radius:10px;padding:11px;color:#e2e8f0;font-size:11.5px;display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;">
              <div style="display:flex;align-items:center;gap:7px;flex-wrap:wrap;">
                <span style="font-weight:700;color:#d8b4fe;">🔄 ชุดสกิลที่จอนี้อัปอยู่:</span>
                <span style="font-weight:800;color:#f8fafc;">🔄 รีสกิล #1</span>
                <span style="background:rgba(16,185,129,0.2);border:1px solid rgba(52,211,153,0.45);color:#6ee7b7;padding:2px 8px;border-radius:999px;font-size:10.5px;font-weight:700;">🤖 ตรวจจับอัตโนมัติ (96%)</span>
              </div>
              <span style="background:#0f172a;border:1px solid rgba(192,132,252,0.5);color:#f8fafc;padding:4px 9px;border-radius:6px;font-size:10.5px;font-weight:700;">🤖 อัตโนมัติ (ตรวจจับจากสกิลจริง) ▾</span>
            </div>
          `
        }
      ]
    },
    {
      version: 'v2.3.201',
      date: '2026-12-10 01:05',
      type: 'improvement',
      title: 'รากต้นไม้มืด 100 ชั้น: ครองช่องลงดันต่อเนื่องจนครบพร ไม่เด้งไปกลุ่มหยุดทำงาน + ดึงตัวถัดไปเข้าคิวทันทีไม่ค้าง 10/12',
      badge: 'DARK ROOT QUEUE · CONTINUOUS SLOT',
      features: [
        'ปรับการแสดงผลกล่องสรุป "กำลังลงดัน" ให้แสดงครบทั้งจำนวนจอในคิว, จอที่กำลังรอคิว และจอที่ลงครบเงื่อนไขแล้ว (เช่น คิว 50 จอ · รอคิว 36 · ครบแล้ว 2)',
        'ตัวละครที่ลงครบเงื่อนไขจริงแล้ว (เช่น พร 0/6 หรือครบโควต้าสัปดาห์) จะคืนช่องว่างและกลับไปฟาร์มตามปกติ พร้อมดึงตัวถัดไปที่รอคิวอยู่เข้ามาลงดันต่อทันที'
      ],
      fixes: [
        'แก้ปัญหาตัวละครที่ลงจบรอบ 1 แล้วค้างสถานะ "ยืนรอ / แสตนบาย" ในกลุ่ม "บอทที่หยุดทำงาน (Stopped)" ระหว่างรอต่อรอบ 2 — ตอนนี้ตัวละครที่มีพร/รอบเหลือจะครองช่องลงดันต่อเนื่องจนครบทุกเงื่อนไขโดยไม่เด้งไปกลุ่มหยุดทำงาน',
        'แก้ปัญหาคิวใหญ่ (เช่น 50 จอ เปิดรันพร้อมกัน 12 ช่อง) ทำงานค้างไม่เต็ม 12/12 เมื่อตัวละครช่วงต้นคิวลงจนพรหมด 0/6 แล้วขวางคิว — ระบบจะข้ามตัวที่ลงครบแล้วและเติมตัวถัดไปจนเต็มจำนวนที่ตั้งไว้ทันที',
        'แก้ปัญหาตัวละครที่ยังติดอยู่ข้างในรากต้นไม้มืดแล้วบอทฟาร์มเปิดทำงานขึ้นมาพยายามวาร์ปไปแมพฟาร์มซ้ำๆ พร้อมข้อความ "หาทางไป...ไม่เจอ" (และคิวลงดันแสดง 0/12) — ตอนนี้บอทจะพาออกจากรากต้นไม้มืดกลับค่ายให้ก่อนเสมอ และระบบคิวจะดึงตัวละครที่ยังค้างอยู่ในดันเจี้ยนกลับมาดูแลต่อจนจบอัตโนมัติ',
        'แก้ปัญหาระบบเทียบอีเมลแบบย่อ (เช่น xx•••@icloud.com) จับคู่พลาดไปทับอีเมลเดิมของโปรไฟล์ — ตอนนี้จะยึดอีเมลเดิมของตัวละครนั้นก่อนเสมอและไม่ดึงรายชื่ออีเมลของบัญชีอื่นมาจับคู่'
      ],
      uiPreviews: [
        {
          badge: 'IMPROVED · v2.3.201',
          label: 'รันเต็มช่องต่อเนื่องจนครบพร + ดึงตัวถัดไปเสียบคิวทันที',
          title: 'รันเต็มช่องต่อเนื่องจนครบพร + ดึงตัวถัดไปเสียบคิวทันที',
          caption: 'ตัวละครที่ยังมีพรเหลือจะครองช่องเดิมลงต่อเนื่องไม่เด้งไปกลุ่มหยุดทำงาน และเมื่อครบพร 0/6 จะคืนตัวกลับไปฟาร์มพร้อมดึงตัวถัดไปในคิวเข้ารันต่อทันที',
          img: 'assets/updates/ui_v23201_dark_root_slot_refill.svg',
          mockupHtml: `
            <div style="background:#0b1222;border:1px solid rgba(16,185,129,0.45);border-radius:10px;padding:11px;color:#e2e8f0;font-size:11.5px;display:flex;flex-direction:column;gap:8px;">
              <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;">
                <span style="font-weight:800;color:#f8fafc;">🏰 รากต้นไม้มืด 100 ชั้น · สถานะคิวสด</span>
                <span style="background:rgba(16,185,129,0.18);color:#6ee7b7;border:1px solid rgba(16,185,129,0.45);padding:2px 8px;border-radius:999px;font-weight:700;font-size:10.5px;">รันเต็ม 12 / 12</span>
              </div>
              <div style="display:grid;grid-template-columns:1fr 1.6fr;gap:8px;">
                <div style="background:#0d2329;border:1px solid #10b981;border-radius:8px;padding:8px;">
                  <div style="color:#94a3b8;font-size:10.5px;">กำลังลงดัน</div>
                  <div style="font-size:20px;font-weight:800;color:#f8fafc;line-height:1.15;margin:3px 0;">12 / 12</div>
                  <div style="color:#6ee7b7;font-size:10.5px;font-weight:700;">คิว 50 จอ · รอคิว 36 · ครบแล้ว 2</div>
                </div>
                <div style="background:#0f172a;border:1px solid #334155;border-radius:8px;padding:8px;display:flex;flex-direction:column;justify-content:center;gap:5px;">
                  <div style="color:#bae6fd;font-size:11px;">• มีพรเหลือ: <b>ครองช่องลงต่อทันที</b> (ไม่เด้งไปกลุ่ม Stopped)</div>
                  <div style="color:#fde68a;font-size:11px;">• พรหมด 0/6: <b>กลับฟาร์มปกติ + ดึงตัวถัดไป</b> เสียบคิวทันที</div>
                </div>
              </div>
            </div>
          `
        }
      ]
    },
    {
      version: 'v2.3.200',
      date: '2026-12-10 00:30',
      type: 'fix',
      title: 'แก้ปัญหา Plan Script ทำเงื่อนไข Job ซ้ำ, ขวดยาไม่เปลี่ยนขนาดตามเลเวล และค้างแมพเมื่อใส่คำสั่งย้ายแมพในเงื่อนไข Job',
      badge: 'PLAN TRIGGER · POTION · JOB FIX',
      features: [],
      fixes: [
        'แก้ปัญหาเงื่อนไข Job ใน Plan Script ทำงานซ้ำ (รวมถึงไม่กลับค่ายไปรีสกิลที่ลุงโกโก้ซ้ำ 2 รอบหลังเปลี่ยนคลาส และจัดลำดับเงื่อนไข Job ตามขั้นอาชีพ Class 1 → Class 2 → Class 3 อย่างถูกต้อง)',
        'แก้ปัญหาคำสั่งปรับขนาดขวดยาแดง/ยาฟ้า (ขวดเล็ก/ขวดกลาง/ขวดใหญ่) ในเงื่อนไข Base Lv. ที่สูงกว่าถูกเงื่อนไข Job ด้านล่างทับ — ตอนนี้บอทเปลี่ยนขนาดขวดยาตามลำดับการเติบโตจริงและบันทึกลงหน้าจอเกมให้อัตโนมัติทันที',
        'แก้ปัญหาเมื่อใส่คำสั่งย้ายแมพฟาร์มไว้ในเงื่อนไข Job แล้วบอทค้างอยู่แมพของเงื่อนไข Job ไม่ยอมย้ายไปแมพของ Base Lv. ถัดไป — ตอนนี้เมื่อเลเวลถึงเงื่อนไข Base Lv. ถัดไป บอทจะย้ายแมพต่อตามแผนอัตโนมัติทันที'
      ]
    },
    {
      version: 'v2.3.199',
      date: '2026-12-10 00:05',
      type: 'fix',
      title: 'แก้ปัญหาตัวละครตายในดันเจี้ยนรากต้นไม้มืด 100 ชั้นแล้วค้างอยู่สถานะ "กำลังออกจากดันเจี้ยน" พร้อมข้อความ "ออกจากรากไม่ได้ · ไม่ได้อยู่ในราก"',
      badge: 'DARK ROOT DEATH EXIT FIX',
      features: [],
      fixes: [
        'แก้ปัญหาตัวละครตายในดันเจี้ยนรากต้นไม้มืด 100 ชั้นแล้วค้างอยู่สถานะ "กำลังออกจากดันเจี้ยน" พร้อมข้อความแจ้งเตือน "ออกจากรากไม่ได้ · ไม่ได้อยู่ในราก" — ปรับลำดับการออกจากรากและการคืนชีพให้ถูกต้องตามจังหวะที่เกมปิดรอบดันเจี้ยน',
        'ไม่ส่งคำสั่งออกจากรากซ้ำเมื่อตัวละครออกมาอยู่ค่ายแล้ว หรือเมื่อเกมแจ้งเตือนว่าไม่ได้อยู่ในราก รวมถึงปาร์ตี้จะสั่งออกจากรากเฉพาะตัวละครที่ยังอยู่ในดันเจี้ยนเท่านั้น',
        'หากเกมปิดรอบดันเจี้ยนไปแล้วหลังตัวละครตายหรือออกจากรากค้างเกินเวลาที่กำหนด ระบบจะสลับกลับเข้าค่ายและเดินไปหาลุงโกโก้เพื่อฝากของรางวัลและฟาร์มต่อให้อัตโนมัติทันที'
      ]
    },
    {
      version: 'v2.3.198',
      date: '2026-12-09 23:55',
      type: 'improvement',
      title: 'จัดเซ็ตอุปกรณ์กรองสกิลเป้าหมายตามสายอาชีพที่เลือก + แก้ช่องค้นหาพิมพ์ต่อเนื่องไม่หลุดโฟกัสทุกหน้าต่าง',
      badge: 'SET GEAR SKILL FILTER · SEARCH INPUT FOCUS',
      features: [
        'จัดเซ็ตอุปกรณ์อัตโนมัติ (หน้าเพิ่มรูนสกิล และรูนตีปกติสายเฉพาะทาง): ช่อง "สกิลเป้าหมาย" จะแสดงเฉพาะสกิลของสายอาชีพที่เลือกในช่อง "เริ่มทำงานเมื่อ" พร้อมจัดกลุ่มตามขั้นอาชีพอย่างเป็นระเบียบ ไม่ปนสกิลอาชีพอื่นหรือรายการระบบเข้ามาให้สับสน',
        'ปรับปรุงช่องพิมพ์ค้นหาทั่วทั้งโปรแกรมให้พิมพ์ค้นหายาวต่อเนื่องได้ลื่นไหล ไม่มีอาการเด้งหลุดโฟกัสระหว่างพิมพ์อีกต่อไป'
      ],
      fixes: [
        'แก้ปัญหาช่องค้นหาในหน้าข้อมูลตัวละคร (ช่องค้นหากระเป๋า, ค้นหารายการ Auto-Sell, ค้นหาจอปลายทางคัดลอก) และหน้าต่างเลือกอาวุธ/บอส/ตลาด/จำลองบิลด์/คลังรวม ที่เดิมพิมพ์ได้ทีละ 1 ตัวแล้วเคอร์เซอร์หลุด — ตอนนี้พิมพ์ค้นหาได้ต่อเนื่องเต็มคำและคงตำแหน่งเคอร์เซอร์ไว้ตลอด',
        'ตัดสกิลต่างอาชีพและรายการ "(ทั่วไป)" ออกจากตัวเลือกสกิลเป้าหมายในหน้าจัดเซ็ตอุปกรณ์ เพื่อให้เลือกสกิลประจำสายอาชีพได้แม่นยำและรวดเร็วยิ่งขึ้น'
      ],
      uiPreviews: [
        {
          badge: 'IMPROVED · v2.3.198',
          label: 'จัดเซ็ตอุปกรณ์กรองสกิลตามคลาส · ช่องค้นหาพิมพ์ลื่นไม่หลุดโฟกัส',
          title: 'จัดเซ็ตอุปกรณ์กรองสกิลตามคลาส · ช่องค้นหาพิมพ์ลื่นไม่หลุดโฟกัส',
          caption: 'เลือกสกิลเป้าหมายเฉพาะสายอาชีพที่ตั้งไว้พร้อมจัดกลุ่มตามขั้นอาชีพ และพิมพ์ค้นหาได้ต่อเนื่องทุกหน้าต่างโดยเคอร์เซอร์ไม่เด้งหลุด',
          img: 'assets/updates/ui_v23198_gear_skill_and_search_focus.svg',
          mockupHtml: `
            <div style="background:#0b1222;border:1px solid rgba(56,189,248,0.42);border-radius:10px;padding:11px;color:#e2e8f0;font-size:11.5px;display:flex;flex-direction:column;gap:8px;">
              <div style="display:flex;justify-content:space-between;align-items:center;gap:6px;flex-wrap:wrap;">
                <strong style="color:#7dd3fc;">🛡️ จัดเซ็ตอุปกรณ์กรองสกิลตามคลาส + 🔍 พิมพ์ค้นหาต่อเนื่องไม่หลุดโฟกัส</strong>
                <span style="background:rgba(16,185,129,0.2);border:1px solid rgba(52,211,153,0.5);color:#6ee7b7;padding:1px 8px;border-radius:999px;font-size:10px;font-weight:700;">v2.3.198</span>
              </div>
              <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(210px,1fr));gap:8px;">
                <div style="background:rgba(15,23,42,0.88);border:1px solid rgba(56,189,248,0.35);border-radius:8px;padding:8px;display:flex;flex-direction:column;gap:5px;">
                  <div style="color:#7dd3fc;font-weight:700;">✨ สกิลเป้าหมายเรียงกลุ่มตามอาชีพ</div>
                  <div style="background:#091020;border:1px solid #334155;border-radius:6px;padding:5px 7px;font-size:10.5px;">
                    <div style="color:#94a3b8;">เริ่มทำงานเมื่อ: <b style="color:#f8fafc;">คลาส 1 พระ</b></div>
                    <div style="color:#6ee7b7;margin-top:3px;">📂 พระ: แสงศักดิ์สิทธิ์, ฟื้นฟูพลัง</div>
                    <div style="color:#cbd5e1;">📂 นักเดินทาง: ปฐมพยาบาล</div>
                  </div>
                </div>
                <div style="background:rgba(15,23,42,0.88);border:1px solid rgba(52,211,153,0.35);border-radius:8px;padding:8px;display:flex;flex-direction:column;gap:5px;">
                  <div style="color:#6ee7b7;font-weight:700;">⌨️ ช่องค้นหาพิมพ์ต่อเนื่องลื่นไหล</div>
                  <div style="background:#091020;border:1px solid #34d399;border-radius:6px;padding:5px 7px;font-size:10.5px;">
                    <div>🔍 <b style="color:#f8fafc;">หินตีบวกขั้นสูง</b><span style="color:#38bdf8;">|</span></div>
                    <div style="color:#94a3b8;margin-top:3px;">กระเป๋า · Auto-Sell · คัดลอกจอ · อาวุธ/บอส · ตลาด · จำลองบิลด์ · คลังรวม</div>
                  </div>
                </div>
              </div>
            </div>
          `
        }
      ]
    },
    {
      version: 'v2.3.197',
      date: '2026-12-09 23:30',
      type: 'feature',
      title: 'ยกเครื่องระบบ Cloud List ตลาดกลางเป็น Mirror 100% (เพิ่มช่องสำรอง + โหมดขาย + ปุ่มถอด List) + แนบ List ตลาดกลางใน Plan Script (เดี่ยว & ปาร์ตี้) + ซิงก์อัปเดตอัตโนมัติ + แก้หยุดชั้นดัน 100 ชั้น & แถบเลื่อนรายชื่อ',
      badge: 'CLOUD MARKET MIRROR · PLAN MARKET LIST · DARK ROOT 100F',
      features: [
        'อัปเกรด Cloud List ตลาดกลางเป็นโหมดแทนที่ตรงเป๊ะ 100% (Mirror): เมื่อนำ List ไปใช้หรือสลับ List ใหม่ ระบบจะปรับรายการขายและทุกเงื่อนไขให้ตรงกับต้นฉบับทันทีโดยไม่เหลือของเก่าค้าง พร้อมสำรองรายการเดิมของแต่ละจอก่อนผูกไว้ให้อัตโนมัติ',
        'เพิ่มคอลัมน์ "สำรอง" (เก็บไว้ในตัวไม่ขาย) และ "โหมดขาย" (ขายหมดในตัว / เป็นชุด / ทีละ 1 ชิ้น — ล็อกทีละ 1 ชิ้นอัตโนมัติสำหรับอุปกรณ์และรูน) ในหน้าแก้ไข Cloud List ตลาดกลาง พร้อมเพิ่มปุ่ม "🔌 ถอด List" สำหรับคืนรายการเดิมของจอได้ทันที',
        'เพิ่มฟีเจอร์แนบ "🏪 List ตลาดกลาง" เข้ากับ Plan Script ทั้งแผนเดี่ยว (ปุ่มใหม่ข้างเซ็ตอุปกรณ์) และแผนกลุ่มปาร์ตี้ (แถบ List ตลาดกลางของกลุ่มตี้) โดยเลือกได้ 4 แบบ: ผูกกับ Cloud List ตลาดกลาง, ใช้ List ในเครื่อง, Copy สดจากจอเกม หรือไม่แนบ พร้อมหน้าตัวอย่างไอเทมและป้ายแจ้งเตือนชัดเจนทุกหน้าต่างตั้งแผน',
        'ระบบซิงก์อัปเดตแผนจาก Cloud อัตโนมัติทำงานเบื้องหลังตลอดเวลาแม้ไม่ได้เปิดหน้าเว็บจัดการค้างไว้ รองรับทั้งแผนเดี่ยว แผนปาร์ตี้ครบทุกตำแหน่ง และ List ตลาดกลางที่ผูกไว้กับแผน (อัปเดตให้ทั้งผู้ติดตามและเครื่องอื่นที่ใช้บัญชีเดียวกัน พร้อมระบบป้องกันการหักแต้มส่วนบุญซ้ำในแผนแบบมีค่าใช้จ่าย)'
      ],
      fixes: [
        'แก้ปัญหาเมื่อใช้ Cloud List ตลาดกลางแล้วเงื่อนไขเดิมในจอ (เช่น ขั้นต่ำก่อนขาย, จำนวนสำรอง, โหมดขาย, ราคาตั้งขาย, เกรดรูน หรือสถานะเปิด/ปิด) ไม่ถูกอัปเดตทับตามต้นฉบับ รวมถึงแก้ปัญหาสลับ List หรือถอด List แล้วยังมีไอเทมเก่าตกค้างอยู่ในจอ',
        'แก้ปัญหาจอเกมที่ปิดอยู่ (ออฟไลน์) ตอนกดถอด List หรือตอนมีการอัปเดต List/Plan ให้จดจำคิวไว้แล้วล้างของเก่าหรือส่งรายการใหม่ให้ทันทีเมื่อเปิดจอเกมขึ้นมาอีกครั้ง',
        'แก้ปัญหาแชร์และดาวน์โหลดแผนกลุ่มปาร์ตี้บน Cloud ที่เดิมมาไม่ครบทุกตำแหน่ง รวมถึงแก้ปัญหาซิงก์อัปเดตแผนอัตโนมัติที่เคยทำค่าตั้งบางส่วนหล่นหาย — ตอนนี้พกพาแผนย่อยทุกช่องและ List ตลาดกลางไปครบชุด 100% และถ้าเจ้าของแผนปาร์ตี้แก้ไขแล้วบันทึกจะอัปเดตขึ้น Cloud ให้อัตโนมัติทันที',
        'แก้ปัญหาระบบลงดัน 100 ชั้นที่ตั้งช่วงชั้นเอง (เช่น 1–10) แล้วตัวละครยังไต่เลยชั้น 10 — อัปเดตชั้นเป้าหมายทันทีเมื่อบันทึกการตั้งค่า ป้องกันวาร์ปลงบันไดโดยไม่ตั้งใจระหว่างเก็บของบอสชั้น 10 และรอเก็บรางวัลบอสครบก่อนออกกลับค่ายเริ่มชั้น 1 ใหม่',
        'เพิ่มแถบเลื่อน (Scrollbar) ในหน้าต่างดันเจี้ยน 100 ชั้น เพื่อให้เลื่อนดูรายชื่อตัวละครได้ครบทุกจอเมื่อมีจำนวนมาก ไม่ถูกตัดขอบด้านล่าง'
      ],
      uiPreviews: [
        {
          badge: 'NEW · v2.3.197',
          label: 'Cloud List ตลาดกลาง Mirror 100% · แนบ List ใน Plan (เดี่ยว/ปาร์ตี้) · ซิงก์อัตโนมัติเบื้องหลัง',
          title: 'Cloud List ตลาดกลาง Mirror 100% · แนบ List ใน Plan (เดี่ยว/ปาร์ตี้) · ซิงก์อัตโนมัติเบื้องหลัง',
          caption: 'แก้เงื่อนไขได้ครบทั้งขั้นต่ำ สำรอง โหมดขาย ราคา พร้อมปุ่มถอด List คืนค่าเดิม แนบ List ตลาดกลางไปพร้อม Plan ได้ทั้งเดี่ยวและปาร์ตี้ และซิงก์อัปเดตอัตโนมัติทุกเครื่อง',
          img: 'assets/updates/ui_v23197_cloud_market_and_plan_sync.svg',
          mockupHtml: `
            <div style="background:#0b1222;border:1px solid rgba(45,212,191,0.45);border-radius:10px;padding:11px;color:#e2e8f0;font-size:11.5px;display:flex;flex-direction:column;gap:8px;">
              <div style="display:flex;justify-content:space-between;align-items:center;gap:6px;flex-wrap:wrap;">
                <strong style="color:#5eead4;">🏪 Cloud List ตลาดกลาง Mirror 100% + แนบใน Plan Script</strong>
                <span style="background:rgba(20,184,166,0.2);border:1px solid rgba(45,212,191,0.5);color:#5eead4;padding:1px 8px;border-radius:999px;font-size:10px;font-weight:700;">☁️ ซิงก์อัตโนมัติเบื้องหลัง · ข้ามเครื่อง</span>
              </div>
              <div style="display:flex;flex-wrap:wrap;gap:6px;background:rgba(15,23,42,0.88);border:1px solid rgba(56,189,248,0.35);border-radius:8px;padding:8px 10px;align-items:center;">
                <span style="padding:3px 9px;border-radius:6px;background:#0d9488;color:#fff;font-weight:700;">ขั้นต่ำ ≥ · สำรอง · โหมดขาย</span>
                <span style="padding:3px 9px;border-radius:6px;background:#be123c;color:#fff;font-weight:700;">🔌 ถอด List (คืนรายการเดิม)</span>
                <span style="padding:3px 9px;border-radius:6px;background:#0f766e;border:1px solid #5eead4;color:#ccfbf1;font-weight:700;">🏪 แนบ List ตลาดกลางในแผนเดี่ยว &amp; ปาร์ตี้</span>
              </div>
              <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(175px,1fr));gap:6px;background:rgba(15,23,42,0.86);border:1px solid rgba(148,163,184,0.2);border-radius:8px;padding:8px;">
                <div>☁️ <b>ผูก Cloud List:</b> อัปเดตตามเจ้าของ List และเจ้าของแผนอัตโนมัติ</div>
                <div>⚡ <b>ใช้ Plan แทนที่ทั้งชุด:</b> แจ้งเตือนชัดเจนก่อนยืนยันทุกหน้าต่างตั้งแผน</div>
                <div>👑 <b>Cloud ปาร์ตี้ครบชุด:</b> แชร์ โหลด และซิงก์ครบทั้ง 5 ตำแหน่ง + List ตลาดกลาง</div>
              </div>
            </div>
          `
        },
        {
          badge: 'FIX · v2.3.197',
          label: 'ดันเจี้ยน 100 ชั้น: หยุดตรงชั้นเป้าหมาย (เช่น 1–10 ไม่เลยชั้น 11) + แถบเลื่อนดูรายชื่อครบทุกจอ',
          title: 'ดันเจี้ยน 100 ชั้น: หยุดตรงชั้นเป้าหมาย (เช่น 1–10 ไม่เลยชั้น 11) + แถบเลื่อนดูรายชื่อครบทุกจอ',
          caption: 'บันทึกช่วงชั้นแล้วอัปเดตให้จอที่ลงดันอยู่ทันที ล็อกไม่ให้วาร์ปลงชั้นถัดไประหว่างเก็บของบอสชั้น 10 และเพิ่มแถบเลื่อนในหน้ารายชื่อตัวละครให้ดูได้ครบทุกจอ',
          img: 'assets/updates/ui_v23197_dungeon_stopfloor_scroll.svg',
          mockupHtml: `
            <div style="background:#0b1222;border:1px solid rgba(167,139,250,0.45);border-radius:10px;padding:11px;color:#e2e8f0;font-size:11.5px;display:flex;flex-direction:column;gap:8px;">
              <div style="display:flex;justify-content:space-between;align-items:center;gap:6px;flex-wrap:wrap;">
                <strong style="color:#fde68a;">🏰 ดันเจี้ยนรากต้นไม้มืด 100 ชั้น: หยุดชั้นบอสเป๊ะ &amp; แถบเลื่อนรายชื่อ</strong>
                <span style="background:rgba(245,158,11,0.2);border:1px solid rgba(251,191,36,0.5);color:#fde68a;padding:1px 8px;border-radius:999px;font-size:10px;font-weight:700;">🎯 ช่วงชั้น 1 → 10</span>
              </div>
              <div style="display:flex;flex-wrap:wrap;gap:6px;background:rgba(15,23,42,0.88);border:1px solid rgba(251,191,36,0.35);border-radius:8px;padding:8px 10px;align-items:center;">
                <span style="padding:3px 9px;border-radius:6px;background:#059669;color:#fff;font-weight:700;">ชั้น 1 เริ่มรอบใหม่</span>
                <span style="color:#94a3b8;">➔</span>
                <span style="padding:3px 9px;border-radius:6px;background:#d97706;color:#fff;font-weight:700;">👑 ชั้น 10 หยุด + เก็บของบอสครบ</span>
                <span style="padding:3px 9px;border-radius:6px;background:rgba(225,29,72,0.25);border:1px solid rgba(251,113,133,0.55);color:#fda4af;font-weight:700;">⛔ กันวาร์ปเลยชั้น 11</span>
              </div>
              <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(175px,1fr));gap:6px;background:rgba(15,23,42,0.86);border:1px solid rgba(56,189,248,0.28);border-radius:8px;padding:8px;">
                <div>⚡ <b>บันทึกแล้วมีผลทันที:</b> จอที่ลงดันอยู่รับชั้นหยุดใหม่ทันทีไม่ต้องรีรอบ</div>
                <div>🎁 <b>เก็บของบอสครบก่อนออก:</b> รอของดรอปตกครบแล้วกลับค่ายวนชั้น 1 ใหม่</div>
                <div>🖱️ <b>แถบเลื่อนรายชื่อ:</b> เลื่อนดูรายชื่อตัวละครได้ครบทุกจอไม่โดนตัดขอบ</div>
              </div>
            </div>
          `
        }
      ]
    },
    {
      version: 'v2.3.196',
      date: '2026-12-09 22:40',
      type: 'fix',
      title: 'แก้ปัญหาพับหน้าจอและพักการ์ดจอครบชุด (ไม่เด้งโผล่เอง · ไม่จอม่วงว่างเปล่า · ไม่ตัดพักหน้าล็อกอิน · ลื่นไหลบน Remote Desktop) + เพิ่มปุ่มล้างพักจอครบทุกจุด',
      badge: 'WINDOW SLEEP · WAKE BAR · REMOTE DESKTOP',
      features: [
        'เพิ่มแถบปุ่มคืนหน้าจอที่มองเห็นและกดได้เสมอเมื่อหน้าต่างเกมอยู่ในโหมดพักจอ ได้แก่ปุ่ม "🧹 ล้างพักจอ / คืนหน้าจอ" และ "📌 ค้างภาพจอนี้" เพื่อให้คืนภาพเกมกลับมาได้ทันทีโดยไม่เจอหน้าจอสีม่วงว่างเปล่าที่ไร้ปุ่มกด',
        'เพิ่มคำสั่ง "🧹 ล้างพักจอ / คืนภาพทุกจอ" ในเมนูจัดหน้าต่าง และ "🧹 ล้างพักจอ / คืนหน้าจอ" ในเมนู ☰ ของการ์ดแต่ละจอ พร้อมปรับป้ายสถานะ ⚡ บนหัวการ์ดให้สะท้อนทั้งโหมดพับจอประหยัด CPU และโหมดพักการ์ดจออย่างชัดเจน',
        'เพิ่มตัวเลือก "🪟 ดึงหน้าต่างเกมเด้งขึ้นมาอัตโนมัติเมื่อติดแคปช่า" ในหน้าตั้งค่าแคปช่า (ปิดเป็นค่าเริ่มต้น) เพื่อป้องกันไม่ให้หน้าต่างเกมที่พับไว้อยู่เด้งโผล่ขึ้นมาแย่งโฟกัสเอง พร้อมจดจำค่าโหมดพักการ์ดจออัตโนมัติข้ามการรีสตาร์ทโปรแกรม',
        'เพิ่มระยะหน่วงปลอดภัย 10 วินาทีหลังขยับเมาส์หรือกดคีย์บอร์ด (รองรับการใช้งานผ่าน Remote Desktop) และยกเว้นไม่ตัดเข้าโหมดพักจออัตโนมัติขณะอยู่หน้าล็อกอิน หน้าต่อคิว หน้าเลือกเซิร์ฟเวอร์ หน้าเลือกตัวละคร หรือหน้าแคปช่า'
      ],
      fixes: [
        'แก้ปัญหาหน้าต่างเกมที่พับเก็บไว้เด้งโผล่ขึ้นมาเองระหว่างทำงานเบื้องหลัง (เช่น ตอนระบบเปลี่ยน Proxy อัตโนมัติ เปิดจอกู้คืนเมื่อหลุดเกม สลับปิดโหมดพักการ์ดจอ หรือตอนมีแคปช่าเข้า)',
        'แก้ปัญหาคลิกเปิดดูจอเกมแล้วขึ้นจอสีม่วงว่างเปล่าโดยไม่มีปุ่มคืนหน้าจอ รวมถึงปัญหาจอที่กางหรือขยายเต็มจอไว้ถูกสั่งพับกลับหรือตัดพักภาพเองโดยไม่ตั้งใจ',
        'แก้ปัญหาปุ่มสลับพักกราฟิกทุกจอในเมนูบอทส่วนกลาง และปุ่มแสดงภาพ / พักกราฟิกในหน้า Auto Farm ที่เดิมกดแล้วไม่ทำงาน ให้ตอบสนองถูกต้องครบทุกปุ่ม'
      ],
      uiPreviews: [
        {
          badge: 'FIX · v2.3.196',
          label: 'แถบคืนหน้าจอแสดงเสมอ · ล้างพักจอทุกจอ/รายจอ · ป้องกันหน้าล็อกอิน & Remote Desktop',
          title: 'แถบคืนหน้าจอแสดงเสมอ · ล้างพักจอทุกจอ/รายจอ · ป้องกันหน้าล็อกอิน & Remote Desktop',
          caption: 'กดคืนหน้าจอได้ทันทีจากทั้งบนตัวหน้าต่างเกม เมนูจัดหน้าต่าง และเมนูรายการ์ด พร้อมกันจอพับเด้งเองเมื่อติดแคปช่าหรือทำงานเบื้องหลัง',
          img: 'assets/updates/ui_v23196_minimize_and_wake_fix.svg',
          mockupHtml: `
            <div style="background:#0b1222;border:1px solid rgba(56,189,248,0.38);border-radius:10px;padding:11px;color:#e2e8f0;font-size:11.5px;display:flex;flex-direction:column;gap:8px;">
              <div style="display:flex;justify-content:space-between;align-items:center;gap:6px;flex-wrap:wrap;">
                <strong style="color:#6ee7b7;">🧹 แถบคืนหน้าจอบนหน้าต่างเกมที่พักภาพไว้ (แสดงเสมอ ไม่จอม่วงเปล่า)</strong>
                <span style="background:rgba(16,185,129,0.18);border:1px solid rgba(52,211,153,0.45);color:#6ee7b7;padding:1px 8px;border-radius:999px;font-size:10px;font-weight:700;">⏱️ หน่วง 10 วิ · Remote Desktop</span>
              </div>
              <div style="display:flex;flex-wrap:wrap;gap:6px;background:rgba(30,27,75,0.72);border:1px solid rgba(99,102,241,0.45);border-radius:8px;padding:8px 10px;align-items:center;">
                <span style="padding:4px 11px;border-radius:999px;background:#059669;color:#fff;font-weight:700;">🧹 ล้างพักจอ / คืนหน้าจอ</span>
                <span style="padding:4px 11px;border-radius:999px;background:#0284c7;color:#fff;font-weight:700;">📌 ค้างภาพจอนี้</span>
                <span style="color:#c7d2fe;font-size:10.5px;">🛡️ หน้าล็อกอิน / เลือกตัว / แคปช่า ไม่ตัดพักอัตโนมัติ</span>
              </div>
              <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(175px,1fr));gap:6px;background:rgba(15,23,42,0.86);border:1px solid rgba(148,163,184,0.2);border-radius:8px;padding:8px;">
                <div>📐 <b>เมนูจัดหน้าต่าง:</b> 🧹 ล้างพักจอ / คืนภาพทุกจอ</div>
                <div>☰ <b>เมนูรายการ์ด:</b> 🧹 ล้างพักจอ / คืนหน้าจอ</div>
                <div>🪟 <b>ตั้งค่าแคปช่า:</b> ปิดเด้งจออัตโนมัติเป็นค่าเริ่มต้น</div>
              </div>
            </div>
          `
        }
      ]
    },
    {
      version: 'v2.3.195',
      date: '2026-12-09 22:10',
      type: 'fix',
      title: 'แก้ระบบเลือกหลายจอ (Select Profile) ให้ปุ่ม Renew, ตั้ง Plan, ตั้ง Server และลบที่เลือก จดจำจอที่ติ๊กไว้ครบทุกปุ่ม',
      badge: 'MULTI-SELECT BAR · RENEW · PLAN',
      features: [
        'เมื่อติ๊กเลือกหลายจอแล้วกดปุ่มบนแถบด้านล่างหรือเปิดหน้าต่างจัดการหลายจอจากเมนูด้านบน (Renew, ตั้ง Server, ลบหลายจอ) ระบบจะติ๊กจอที่คุณเลือกไว้ให้อัตโนมัติทันที พร้อมแจ้งสรุปหากมีบางจอที่ออฟไลน์หรือกำลัง Renew อยู่',
        'ปุ่ม "ตั้ง Plan" จากแถบเลือกหลายจอรองรับทั้งแผนเดี่ยว (ส่งให้ครบทุกจอในครั้งเดียวไม่ตกหล่น พร้อมซ่อนแผนย่อยของปาร์ตี้) และแผนปาร์ตี้ (ส่งรายชื่อจอที่ติ๊กไว้เข้าไปจัดตำแหน่งต่อทันที) รวมถึงเพิ่มปุ่ม "ใช้จอที่เลือกไว้" ในหน้าต่างแจกแผน',
        'ปุ่ม "Start Bot" จากแถบเลือกหลายจอจะช่วยข้ามจอที่กำลังทำภารกิจระบบอัตโนมัติ (เช่น ลงดัน 100 ชั้น, รวมเงิน หรือ Renew) ให้โดยไม่เผลอไปเปิดบอทแทรกกลางคัน'
      ],
      fixes: [
        'แก้บั๊กเมื่อติ๊กเลือกหลายจอแล้วกด "Renew" หน้าต่าง Renew ไม่ได้ติ๊กจอที่เลือกไว้ให้ ทำให้จำนวนที่เลือกเป็น 0 หรือต้องมานั่งติ๊กใหม่',
        'แก้บั๊กเมื่อติ๊กเลือกหลายจอแล้วกด "ตั้ง Plan" หรือ "ลบที่เลือก" ที่ส่งคำสั่งแยกกันจนข้อมูลบันทึกทับกันเอง ทำให้ตั้ง Plan หรือลบได้ไม่ครบทุกจอที่เลือกไว้ — ตอนนี้รวมส่งคำสั่งชุดเดียวครบทุกจออย่างปลอดภัย'
      ],
      uiPreviews: [
        {
          badge: 'FIX · v2.3.195',
          label: 'แถบเลือกหลายจอเชื่อมต่อครบทุกปุ่ม (Renew · ตั้ง Plan · ตั้ง Server · ลบที่เลือก)',
          title: 'แถบเลือกหลายจอเชื่อมต่อครบทุกปุ่ม (Renew · ตั้ง Plan · ตั้ง Server · ลบที่เลือก)',
          caption: 'ติ๊กเลือกกี่จอก็ส่งต่อเข้าหน้า Renew, ตั้ง Plan เดี่ยว/ปาร์ตี้, ตั้ง Server, Start/Stop และลบหลายจอได้ตรงเป๊ะครบทุกจอ',
          img: 'assets/updates/ui_v23195_bulk_select_actions_fix.svg',
          mockupHtml: `
            <div style="background:#0b1222;border:1px solid rgba(56,189,248,0.35);border-radius:10px;padding:11px;color:#e2e8f0;font-size:11.5px;display:flex;flex-direction:column;gap:8px;">
              <div style="display:flex;justify-content:space-between;align-items:center;gap:6px;flex-wrap:wrap;">
                <strong style="color:#7dd3fc;">☑️ แถบจัดการหลายจอ (Select Profile)</strong>
                <span style="background:rgba(14,165,233,0.2);border:1px solid rgba(56,189,248,0.45);color:#bae6fd;padding:1px 8px;border-radius:999px;font-size:10px;font-weight:700;">เลือกแล้ว 10 จอ</span>
              </div>
              <div style="display:flex;flex-wrap:wrap;gap:5px;">
                <span style="padding:3px 9px;border-radius:6px;background:#059669;color:#fff;font-weight:700;">▶️ Start Bot (ข้ามจอติดภารกิจ)</span>
                <span style="padding:3px 9px;border-radius:6px;background:#d97706;color:#fff;font-weight:700;">⏹️ Stop Bot</span>
                <span style="padding:3px 9px;border-radius:6px;background:#2563eb;color:#fff;font-weight:700;">📜 ตั้ง Plan (ครบทุกจอ)</span>
                <span style="padding:3px 9px;border-radius:6px;background:#1e293b;border:1px solid #fbbf24;color:#fde68a;font-weight:700;">🕊️ Renew (ติ๊กให้ทันที)</span>
                <span style="padding:3px 9px;border-radius:6px;background:#dc2626;color:#fff;font-weight:700;">🗑️ ลบที่เลือก (ชุดเดียวจบ)</span>
              </div>
            </div>
          `
        }
      ]
    },
    {
      version: 'v2.3.194',
      date: '2026-12-09 21:30',
      type: 'update',
      title: 'อัปเกรดดันรากต้นไม้มืด 100 ชั้น (เก็บของบอส/คราฟต์ครบ + เคลียร์น้ำหนัก + กดหยุดแล้วหยุดจริง) + ป้ายสถานะแยกภารกิจชัดเจน + เร่งความเร็วทั้งโปรแกรม',
      badge: 'DARK ROOT 100F · STATUS BADGES · SPEED BOOST',
      features: [
        'แยกป้ายสถานะภารกิจระบบให้เห็นชัดเจนทั่วทั้งโปรแกรม (การ์ดโปรไฟล์, มุมมองตาราง, แคมป์สด, หน้าจอบอท และหน้า Fleet ทุกเครื่อง) เช่น "🏰 ลงดันอยู่ (ชั้น 26)", "💰 กำลังรวมเงิน", "💸 กำลังรวมเงินฝากขาย", "🕶️ กำลังรวมเงินตลาด", "💎 กำลังฟาร์มเพชร" และ "📦 กำลังเบิกคลัง" แทนที่จะขึ้นว่า "⏸️ ยืนรอ / แสตนด์บาย" พร้อมซ่อนออกจากกลุ่ม "บอทที่หยุดทำงาน" เพื่อไม่ให้เผลอกดเริ่มบอทแทรกกลางงาน',
        'อัปเกรดระบบเก็บของในดันรากต้นไม้มืด 100 ชั้น: ให้ความสำคัญสูงสุดกับของดรอปบอส อุปกรณ์หายาก หินออปชั่น หินเจาะรู แก่นราก เมล็ดราก วัตถุดิบคราฟต์จากบอสและหีบสมบัติ การ์ด และรูน โดยไม่ถูกตัวกรองขยะทิ้ง เก็บของใกล้ตัวทันทีระหว่างเคลียร์ห้อง และขยายเวลากวาดเก็บของหลังเปิดหีบสมบัติให้ครบทุกชิ้น',
        'เพิ่มระบบเคลียร์น้ำหนักกระเป๋าอัตโนมัติก่อนเข้าดันเจี้ยน (เมื่อน้ำหนักเกิน 75% จะนำของไปฝากคลังให้โล่งก่อน) และเมื่ออยู่ในดันแล้วน้ำหนักใกล้เต็ม (85% ขึ้นไป) จะคัดเก็บเฉพาะของสำคัญเพื่อกันน้ำหนักเกิน 90%'
      ],
      fixes: [
        'แก้ปัญหาปุ่มหยุดดันเจี้ยน 100 ชั้นกดแล้วไม่หยุดหรือเด้งกลับไปเริ่มใหม่เอง — ตอนนี้การกดหยุดรายจอจะจำสถานะหยุดของผู้ใช้ไว้จนกว่าจะกดเริ่มใหม่ ส่วนการกดหยุดทั้งหมดจะพักระบบตั้งเวลาอัตโนมัติไว้ด้วย พร้อมติดตามดึงตัวละครที่ค้างอยู่ในดันกลับเข้าค่ายให้ครบ และปุ่มลบโปรไฟล์ออกจากคิวจะสั่งหยุดให้อัตโนมัติก่อนลบ',
        'เร่งความเร็วหน้าต่างดันเจี้ยน 100 ชั้นและหน้าต่าง "+ เพิ่มโปรไฟล์": เปิดปุ๊บแสดงข้อมูลทันที ติ๊กเลือกหลายจอและค้นหาชื่อได้ลื่นไม่กระตุกหรือหลุดคลิก แก้ข้อความสรุปฝากคลังที่เคยแสดงผิดพลาด และลดเอฟเฟกต์เบลอหนักที่กินการ์ดจอ',
        'แก้ปัญหาหน้าต่างข้อมูลตัวละคร/กระเป๋าและทั้งโปรแกรมค้างหน่วงเป็นช่วงๆ จากการอ่านข้อมูลเบื้องหลังและคำขอซ้ำซ้อน ทำให้เปิดดูข้อมูลตัวละคร กดจัดการไอเทม และคลิกสลับเมนูต่างๆ ตอบสนองได้เร็วขึ้นชัดเจน'
      ],
      uiPreviews: [
        {
          badge: 'NEW UI · v2.3.194',
          label: 'ป้ายสถานะแยกภารกิจ · ดัน 100 ชั้นเก็บของครบ & หยุดทันที · เปิดหน้าต่างไว',
          title: 'ป้ายสถานะแยกภารกิจ · ดัน 100 ชั้นเก็บของครบ & หยุดทันที · เปิดหน้าต่างไว',
          caption: 'แยกป้ายสถานะ "ลงดันอยู่" และ "กำลังรวมเงิน" ชัดเจนไม่ปนกับบอทหยุดพัก พร้อมระบบเก็บของบอส/คราฟต์ เคลียร์น้ำหนัก และเปิดหน้าต่างไวขึ้นทั่วทั้งโปรแกรม',
          img: 'assets/updates/ui_v23194_dungeon_loot_status_perf.svg',
          mockupHtml: `
            <div style="background:#0b1222;border:1px solid rgba(148,163,184,0.28);border-radius:10px;padding:11px;color:#e2e8f0;font-size:11.5px;display:flex;flex-direction:column;gap:8px;">
              <div style="display:flex;justify-content:space-between;align-items:center;gap:6px;flex-wrap:wrap;">
                <strong style="color:#e9d5ff;">🏷️ ตัวอย่างป้ายสถานะภารกิจใหม่ (การ์ด · ตาราง · Fleet)</strong>
                <span style="background:rgba(16,185,129,0.18);border:1px solid rgba(52,211,153,0.45);color:#6ee7b7;padding:1px 8px;border-radius:999px;font-size:10px;font-weight:700;">⚡ เปิดหน้าต่างทันใจ</span>
              </div>
              <div style="display:flex;flex-wrap:wrap;gap:6px;">
                <span style="display:inline-flex;align-items:center;gap:5px;padding:3px 9px;border-radius:999px;background:rgba(147,51,234,0.25);border:1px solid rgba(192,132,252,0.58);color:#f3e8ff;font-weight:700;">🏰 ลงดันอยู่ (ชั้น 26)</span>
                <span style="display:inline-flex;align-items:center;gap:5px;padding:3px 9px;border-radius:999px;background:rgba(6,182,212,0.2);border:1px solid rgba(34,211,238,0.52);color:#cffafe;font-weight:700;">💰 กำลังรวมเงิน</span>
                <span style="display:inline-flex;align-items:center;gap:5px;padding:3px 9px;border-radius:999px;background:rgba(14,165,233,0.2);border:1px solid rgba(56,189,248,0.52);color:#e0f2fe;font-weight:700;">💸 กำลังรวมเงินฝากขาย</span>
                <span style="display:inline-flex;align-items:center;gap:5px;padding:3px 9px;border-radius:999px;background:rgba(245,158,11,0.14);border:1px solid rgba(251,191,36,0.45);color:#fde68a;font-weight:700;">⏸️ ยืนรอ / แสตนด์บาย (หยุดจริงเท่านั้น)</span>
              </div>
              <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(170px,1fr));gap:6px;background:rgba(15,23,42,0.85);border:1px solid rgba(148,163,184,0.18);border-radius:8px;padding:8px;">
                <div>💎 <b>เก็บของบอส/คราฟต์ครบ:</b> หินออป, แก่นราก, การ์ด, รูน ไม่โดนกรองทิ้ง</div>
                <div>🎒 <b>เคลียร์น้ำหนักก่อนลงดัน:</b> น้ำหนัก ≥ 75% ฝากคลังอัตโนมัติ</div>
                <div>⏹️ <b>หยุดแล้วหยุดจริง:</b> ขึ้นสถานะกำลังหยุดและดึงกลับค่ายครบทุกจอ</div>
              </div>
            </div>
          `
        }
      ]
    },
    {
      version: 'v2.3.193',
      date: '2026-12-09 20:38',
      type: 'fix',
      title: 'แก้บั๊กตัวละครยืนนิ่งหลังพ่อค้าดึงเงินฝากขาย + แก้บอทหยุดค้างหลังแบ่งเงินค่า Warp และวาร์ปสลับแมพในตี้',
      badge: 'STOCK MONEY · PARTY FIX',
      features: [
        'เพิ่มระบบกู้คืนสถานะบอทอัตโนมัติสำหรับตัวละครในปาร์ตี้ที่ถูกหยุดค้างจากรอบแบ่งเงินค่า Warp หากโปรแกรมรีสตาร์ทหรืออัปเดตระหว่างเทรด รวมถึงรอให้การแบ่งเงินในตี้เสร็จก่อนรีสตาร์ทอัปเดต'
      ],
      fixes: [
        'แก้ปัญหาเมื่อพ่อค้าดึงเงินจากตัวละครที่ฝากขายไว้ (รวมเงินเข้าพ่อค้า) แล้วเทรดเสร็จ ตัวละครไม่กลับไปบอทต่อแต่ยืนค้างเฉยๆ ในค่าย — ตอนนี้ระบบจดจำสถานะบอทเดิมทั้งก่อนเทรด ระหว่างอยู่หน้าล็อบบี้ และกรณียกเลิกกลางคัน เพื่อให้กลับไปฟาร์มต่ออัตโนมัติทุกครั้ง',
        'แก้ปัญหาตี้ที่ตั้งโหมด "แยกตีอิสระ" แต่เปิดซิงค์แมพไว้ ทำให้ลูกตี้วาร์ปสลับแมพไป-กลับกับหัวตี้จนผลาญค่าวาร์ปและเงินหมดตัว'
      ]
    },
    {
      version: 'v2.3.192',
      date: '2026-12-09 20:06',
      type: 'update',
      title: 'ปรับเมนูตั้งเวลาลงดันอัตโนมัติให้เหลือเฉพาะ "เมื่อมีพรเหลือ (≥ 1/6 · ลงจนพรหมด)"',
      badge: 'DARK ROOT 100F · AUTO-SCHEDULE',
      features: [
        'ตัดตัวเลือกตั้งเวลาอัตโนมัติแบบแยกเงื่อนไขออกทั้งหมด ให้เหลือใช้งานเฉพาะ "ปิดตั้งเวลาอัตโนมัติ" และ "เมื่อมีพรเหลือ (≥ 1/6 · ลงจนพรหมด)" เพื่อความชัดเจนและตรงกับการใช้งานจริง',
        'เมื่อเปิดตั้งเวลาอัตโนมัติ ระบบจะเช็กทุก 5 นาที หากมีตัวละครในคิวที่เหลือพรอย่างน้อย 1/6 และยังไม่ครบรอบสัปดาห์ จะเริ่มคิวลงดันให้อัตโนมัติจนกว่าพรจะหมด 0/6 แล้วกลับไปฟาร์มตามปกติ'
      ],
      fixes: [
        'ย้ายการตั้งค่าที่เคยเลือกเงื่อนไขตั้งเวลาแบบเดิมให้เปลี่ยนมาเป็นโหมดมีพรเหลือ ≥ 1/6 ให้อัตโนมัติ พร้อมให้เริ่มตรวจจับทันทีเมื่อเปิดใช้งานและเว้นพัก 5 นาทีหลังผู้ใช้กดหยุดด้วยตัวเอง'
      ],
      uiPreviews: [
        {
          title: 'ตัวเลือกตั้งเวลาลงอัตโนมัติแบบใหม่ (มีพร ≥ 1/6 ลงจนหมด)',
          img: 'assets/updates/dungeon_autoschedule_bless_any_v23192.svg',
          mockupHtml: `
            <div style="background:#0f172a;border:1px solid #334155;border-radius:10px;padding:12px;color:#e2e8f0;font-size:12px;">
              <div style="font-weight:700;color:#fbbf24;margin-bottom:8px;">⏰ ตั้งเวลาลงอัตโนมัติ</div>
              <div style="background:#1e293b;border:1px solid #38bdf8;border-radius:6px;padding:6px 10px;margin-bottom:6px;">ปิดตั้งเวลาอัตโนมัติ</div>
              <div style="background:#172554;border:1px solid #3b82f6;border-radius:6px;padding:6px 10px;color:#93c5fd;font-weight:700;">✓ เมื่อมีพรเหลือ (≥ 1/6 · ลงจนพรหมด)</div>
            </div>
          `
        }
      ]
    },
    {
      version: 'v2.3.191',
      date: '2026-12-09 19:55',
      type: 'fix',
      title: 'แก้ไขการวนรอบลงดันต่อเนื่องจนพรหมด & ปรับค่าเริ่มต้นหน้าต่างดันรากต้นไม้มืด',
      badge: 'DARK ROOT 100F · AUTO-LOOP FIX',
      features: [
        'ปรับค่าเริ่มต้นของหน้าต่างดันรากต้นไม้มืด 100 ชั้น ให้เป็นโหมดกำหนดช่วงชั้นเอง (1–100), สูงสุด 6 รอบ, ติ๊กหยุดเมื่อพรหมด (0/6) และจบแล้วกลับไปฟาร์มต่อตั้งแต่แรกโดยไม่ต้องตั้งค่าซ้ำ',
        'เมื่อยังมีรอบถัดไปในคิวและพรยังไม่หมด ระบบจะส่งตัวละครกลับเข้าดันรอบถัดไปต่อเนื่องจากค่ายทันทีหลังฝากของเสร็จ โดยไม่แวะวาร์ปกลับแมพฟาร์มให้เสียเงินฟรี แล้วค่อยกลับไปฟาร์มปกติเมื่อพรหมด 0/6 หรือครบโควต้า'
      ],
      fixes: [
        'แก้บั๊กคิวลงดันหยุดทำงานเองทันทีหลังจบรอบแรกทั้งที่ตัวละครยังเหลือพรและยังไม่ครบรอบสัปดาห์ (เกิดจากช่วงพักสั้น ๆ หลังฝากของทำให้ระบบเข้าใจผิดว่าไม่มีงานค้างในคิว)',
        'บังคับตรวจเงื่อนไขหยุดเมื่อพรหมด (0/6) ให้ครอบคลุมทุกกลยุทธ์การลงดันทั้งโหมดกำหนดช่วงชั้นเอง ดันชั้นสูงสุด และวนฟาร์มบอส รวมถึงรีเซ็ตสถานะผิดพลาดของจออัตโนมัติเมื่อกดเริ่มใหม่'
      ],
      uiPreviews: [
        {
          title: 'ค่าเริ่มต้นใหม่ & ระบบวนรอบต่อเนื่องจนพรหมด (0/6)',
          img: 'assets/updates/dungeon_default_bless_loop_v23191.svg',
          mockupHtml: `
            <div style="background:#0f172a;border:1px solid #334155;border-radius:10px;padding:12px;color:#e2e8f0;font-size:12px;">
              <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px;">
                <strong style="color:#fbbf24;">🏰 รากต้นไม้มืด 100 ชั้น · ค่าเริ่มต้นใหม่</strong>
                <span style="background:#172554;color:#93c5fd;padding:2px 8px;border-radius:999px;font-size:11px;">1 → 100 · หยุดเมื่อพร 0/6</span>
              </div>
              <div style="display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:6px;margin-bottom:8px;">
                <div style="background:#1e293b;padding:6px 8px;border-radius:6px;">🎯 กลยุทธ์: <b>กำหนดช่วงชั้นเอง (1–100)</b></div>
                <div style="background:#1e293b;padding:6px 8px;border-radius:6px;">🔁 เพดานรอบ: <b>6 รอบ/สัปดาห์</b></div>
                <div style="background:#14532d55;border:1px solid #22c55e66;padding:6px 8px;border-radius:6px;color:#86efac;">☑ หยุดเมื่อพรหมด (0/6)</div>
                <div style="background:#14532d55;border:1px solid #22c55e66;padding:6px 8px;border-radius:6px;color:#86efac;">☑ จบแล้วกลับไปฟาร์มต่อ</div>
              </div>
              <div style="background:#1e293b;border-radius:6px;padding:6px 8px;color:#cbd5e1;">
                จบรอบที่ 1 (ฝากของ) → ยังเหลือพร → <b>เข้ารอบถัดไปทันที</b> → พรหมด 0/6 → <b>กลับแมพฟาร์มปกติ</b>
              </div>
            </div>
          `
        }
      ]
    },
    {
      version: 'v2.3.190',
      date: '2026-12-09 19:45',
      type: 'fix',
      title: 'แก้ไขตัวละครติดขอบกำแพงจากตำแหน่งหน้าจอกับเซิร์ฟเวอร์ไม่ตรงกันในดันรากต้นไม้มืด',
      badge: 'DARK ROOT 100F · DESYNC & STAIRS FIX',
      fixes: [
        'เพิ่มระบบตรวจจับและดึงตำแหน่งตัวละครให้ตรงกับเซิร์ฟเวอร์อัตโนมัติเมื่อหน้าจอเดินนำเข้าไปในทางเดินแต่ฝั่งเซิร์ฟเวอร์ติดมุมกำแพง ทำให้ไม่ค้างอยู่กลางทางเดินและคำนวณเส้นทางอ้อมขอบใหม่ได้ทันที',
        'ขยายระบบตรวจจับอาการค้างและปลดค้างอัตโนมัติให้ทำงานครอบคลุมทุกจังหวะเดินในดันเจี้ยน ทั้งตอนเดินไปลงบันได จุดกองไฟ เก็บของ และเปิดหีบสมบัติ'
      ]
    },
    {
      version: 'v2.3.189',
      date: '2026-12-09 19:25',
      type: 'fix',
      title: 'แก้ไขอาการวาร์ปออกและยืนค้างหน้าประตูในดันรากต้นไม้มืด 100 ชั้น',
      badge: 'DARK ROOT 100F · EXIT WARP FIX',
      fixes: [
        'ป้องกันตัวละครที่กำลังร่ายสกิลหรือสู้มอนใกล้จุดเกิดในดันเจี้ยนรากต้นไม้มืดถูกวาร์ปออกกลับแคมป์โดยไม่ตั้งใจ',
        'แก้ไขอาการเมื่อตัวละครหลุดออกจากดันเจี้ยนกลับแคมป์ (เช่น ตายหรือถูกส่งออก) แล้วสถานะค้างอยู่ที่กำลังลุยดันและยืนนิ่งอยู่หน้าประตู ให้ระบบรับรู้ทันทีเพื่อไปฝากของรางวัลเข้าคลังและกลับไปฟาร์มต่ออัตโนมัติ (รองรับทั้งโหมดเดี่ยวและโหมดปาร์ตี้)'
      ]
    },
    {
      version: 'v2.3.188',
      date: '2026-12-09 19:05',
      type: 'fix',
      title: 'ปรับปรุงการเดินหลบขอบกำแพงและมุมทางเดินในดันเจี้ยน 100 ชั้น (รากต้นไม้มืด)',
      badge: 'DARK ROOT 100F · WALL NAVIGATION FIX',
      features: [
        'เพิ่มระบบไถลเลียบขอบกำแพงและถอยออกสู่มุมโล่งอัตโนมัติเมื่อตัวละครเบียดมุมห้องหรือขอบทางเดินในดันเจี้ยนรากต้นไม้มืด 100 ชั้น',
        'ปรับระยะถอยหลุดมุมอับให้ตัวละครถอยออกมาตั้งหลักในพื้นที่เปิดก่อนคำนวณเส้นทางใหม่สู่บันไดหรือเป้าหมายถัดไปอย่างต่อเนื่อง'
      ],
      fixes: [
        'แก้ปัญหาตัวละครเดินเบียดขอบกำแพงหรือมุมโค้งในดันเจี้ยนแล้วค้างไม่ยอมเลี้ยวตามจุดหักมุมแรกเมื่อด้านหน้าติดสิ่งกีดขวาง',
        'ปรับช่วงเวลาส่งคำสั่งปลดค้างอัตโนมัติในดันเจี้ยนให้เหมาะสม ลดการแจ้งเตือนกดเร็วเกินไปขณะหลุดจากมุมอับ'
      ]
    },
    {
      version: 'v2.3.187',
      date: '2026-12-09 14:15',
      type: 'feature',
      title: 'ระบบลงดันเจี้ยน 100 ชั้นอัตโนมัติ (รากต้นไม้มืด) พร้อมหน้าต่างติดตามสด ดันชั้นสูงสุด-วนฟาร์มบอสอัตโนมัติ และฝากของรางวัลเข้าคลังทันที',
      badge: 'DARK ROOT 100F · AUTO DUNGEON · SMART PUSH & BOSS FARM · AUTO VAULT',
      features: [
        'ปุ่มทางลัดดันเจี้ยน 100 ชั้นบนแถบเครื่องมือด้านขวา พร้อมหน้าต่างติดตามสด: ดูจำนวนจอที่กำลังลงดัน รอบสัปดาห์นี้ ชั้นสูงสุดที่ผ่าน และยอดของรางวัลที่เข้าคลังแล้วได้จากจุดเดียว',
        'รองรับทั้งลงเดี่ยวหลายจอพร้อมกัน (จำกัดคิวพร้อมกันได้สูงสุด 12 จอ) และลงแบบปาร์ตี้ที่รอสมาชิกกดพร้อมและเดินตามหัวตี้เข้าดันด้วยกันอัตโนมัติ',
        'เลือกกลยุทธ์ได้ 3 แบบ: ดันชั้นสูงสุดแล้ววนฟาร์มบอสซ้ำ (Smart Push + Boss Farm) เพื่อเก็บพรให้คุ้มสุด, ดันทะลุชั้นสูงสุดอย่างเดียว, หรือกำหนดช่วงชั้นเริ่มต้น-สิ้นสุดเอง พร้อมระบบตั้งเวลาทำงานอัตโนมัติเมื่อพรเต็มหรือหลังรีเซ็ตวันจันทร์ 07:00 น.',
        'เล่นครบทั้ง 7 รูปแบบภารกิจในรากต้นไม้มืด: กวาดมอนสเตอร์, ปราบบอสพร้อมหลบวงเวท-เส้นทางพุ่ง-กับดักหนาม, จุดคบเพลิง 3.5 วินาที, ทำลายคริสตัล, ช่วยผู้รอดชีวิต, เอาตัวรอด, เปิดกล่องสมบัติ และกดยา-บัฟอัตโนมัติ',
        'สรุปของรางวัลที่ได้ทุกรอบ (แก่นเงา เมล็ดราก แก่นราตรี และไอเทมดรอป) พร้อมฝากเข้าคลังกลางหรือคลังค่ายอัตโนมัติหลังจบรอบ และกลับไปฟาร์มแมพเดิมต่อให้ทันที'
      ],
      fixes: [
        'ป้องกันระบบปาร์ตี้ รวมเงิน หรือดึงของมาขัดจังหวะตัวละครที่กำลังลงดันเจี้ยน 100 ชั้นอยู่จนจบและฝากคลังเรียบร้อย',
        'ปรับปรุงระบบรีเซ็ตรอบสัปดาห์และตรวจจับพรของดันเจี้ยนให้แม่นยำตามรอบวันจันทร์ 07:00 น. โดยไม่ทำลายสถิติชั้นสูงสุดและจุดเซฟที่เคยผ่าน'
      ],
      uiPreviews: [
        {
          title: 'หน้าต่างติดตามดันเจี้ยน 100 ชั้น (รากต้นไม้มืด) บนแถบเครื่องมือขวา',
          img: 'assets/updates/ui_v23187_dark_root_dungeon.svg',
          caption: 'เปิดใช้งานจากไอคอนปราสาทบนแถบเครื่องมือขวา · สแกนโควต้าพรทุกจอ · คุมลงเดี่ยวหรือปาร์ตี้ · แสดงชั้นปัจจุบัน ความคืบหน้าภารกิจ และของรางวัลที่ฝากคลังแล้วแบบเรียลไทม์',
          mockupHtml: `
            <div style="background:#0b1220;border:1px solid rgba(245,158,11,0.48);border-radius:10px;padding:12px;font-family:system-ui,-apple-system,sans-serif;color:#e2e8f0;display:flex;flex-direction:column;gap:9px;">
              <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;">
                <span style="font-size:12px;font-weight:800;color:#fde68a;">🏰 รากต้นไม้มืด 100 ชั้น · หน้าต่างติดตาม &amp; สั่งลงดันอัตโนมัติ</span>
                <span style="padding:2px 9px;border-radius:999px;font-size:10px;font-weight:800;background:rgba(16,185,129,0.2);border:1px solid rgba(52,211,153,0.58);color:#6ee7b7;">📦 ฝากคลังอัตโนมัติ</span>
              </div>
              <div style="display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:6px;font-size:9.2px;">
                <div style="background:#0f172a;border:1px solid rgba(52,211,153,0.42);border-radius:7px;padding:6px 8px;">
                  <div style="color:#94a3b8;">กำลังลงดัน</div>
                  <div style="font-weight:800;color:#6ee7b7;font-size:11px;">4 / 4 จอ</div>
                </div>
                <div style="background:#0f172a;border:1px solid rgba(245,158,11,0.42);border-radius:7px;padding:6px 8px;">
                  <div style="color:#94a3b8;">รอบสัปดาห์นี้</div>
                  <div style="font-weight:800;color:#fde68a;font-size:11px;">18 รอบ</div>
                </div>
                <div style="background:#0f172a;border:1px solid rgba(56,189,248,0.42);border-radius:7px;padding:6px 8px;">
                  <div style="color:#94a3b8;">ชั้นสูงสุดที่ผ่าน</div>
                  <div style="font-weight:800;color:#7dd3fc;font-size:11px;">ชั้น 64</div>
                </div>
                <div style="background:#0f172a;border:1px solid rgba(168,85,247,0.42);border-radius:7px;padding:6px 8px;">
                  <div style="color:#94a3b8;">เข้าคลังแล้ว</div>
                  <div style="font-weight:800;color:#d8b4fe;font-size:11px;">แก่นเงา 42 · เมล็ด 14</div>
                </div>
              </div>
              <div style="background:#0f172a;border:1px solid rgba(51,65,85,0.85);border-radius:8px;padding:8px 10px;display:flex;flex-direction:column;gap:5px;font-size:9.4px;">
                <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;background:#0b1324;border:1px solid rgba(245,158,11,0.3);border-radius:6px;padding:5px 8px;">
                  <span><b>Kaelen</b> · 4/6 รอบ · พร 2/6 · สูงสุดชั้น 64</span>
                  <span style="color:#6ee7b7;font-weight:700;">⚔️ ชั้น 60 ปราบบอส · ✅ ฝากคลังแล้ว</span>
                </div>
                <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;background:#0b1324;border:1px solid rgba(56,189,248,0.3);border-radius:6px;padding:5px 8px;">
                  <span><b>Lyra</b> · 3/6 รอบ · พร 3/6 · จุดเซฟชั้น 51</span>
                  <span style="color:#fde68a;font-weight:700;">🔥 ชั้น 47 จุดคบเพลิง (2/3)</span>
                </div>
              </div>
            </div>
          `
        }
      ]
    },
    {
      version: 'v2.3.186',
      date: '2026-12-09 12:45',
      type: 'fix',
      title: 'ระบบเชื่อม iCloud+ ทำงานเงียบแบบย่อหน้าต่างเบื้องหลัง ไม่เด้งกวนหน้าจอ พร้อมคุม 1 บัญชีต่อ 1 หน้าต่างถาวรและป้องกันหน้าต่างที่กำลัง Login',
      badge: 'ICLOUD SILENT BACKGROUND · 1 ACCOUNT = 1 WINDOW · ACTIVE LOGIN GUARD',
      features: [
        'ทำงานเบื้องหลังแบบย่อหน้าต่างเงียบสนิทหลังปิดหน้าต่าง Login: เมื่อเชื่อมต่อบัญชี iCloud+ เสร็จแล้ว ระบบจะยังคงทำงานรับส่งข้อมูลและสร้างเมลใหม่อยู่เบื้องหลังโดยย่อหน้าต่างไว้ ไม่เด้งป๊อปอัปทับหน้าจอหรือแย่งการใช้งานระหว่างเปิดเกม',
        'คุม 1 บัญชี = 1 หน้าต่างถาวรข้ามการรีสตาร์ต: จดจำหน้าต่างประจำของแต่ละบัญชีไว้อย่างต่อเนื่อง แม้ปิดแล้วเปิดโปรแกรมจัดการใหม่ก็ยังกลับมาใช้หน้าต่างเดิมต่อได้ทันที พร้อมกวาดปิดหน้าต่างหรือแท็บซ้ำที่หลุดค้างให้อัตโนมัติ',
        'ปกป้องหน้าต่างที่ผู้ใช้กำลัง Login อยู่: หากคุณกำลังเปิดหน้าต่างเพื่อกรอกรหัสผ่านหรือยืนยันตัวตนบัญชี iCloud+ ระบบเบื้องหลังจะคุ้มครองหน้าต่างนั้นไม่ให้ถูกสั่งปิดหรือย่อทับกลางคันจนกว่าจะ Login เสร็จสมบูรณ์'
      ],
      fixes: [
        'แก้ปัญหาปิดหน้าต่าง iCloud+ แล้วระบบเปิดหน้าต่างใหม่เด้งขึ้นมาขัดจังหวะกลางหน้าจอ: เปลี่ยนมาเปิดและประสานงานแบบย่อพับเงียบเบื้องหลังทั้งหมด',
        'แก้ปัญหาเปิดใช้งานหลายบัญชีหรือรีสตาร์ตโปรแกรมแล้วเกิดหน้าต่างซ้ำซ้อนค้างกินหน่วยความจำ: จำกัด 1 บัญชีต่อ 1 หน้าต่างถาวรและทำความสะอาดแท็บที่หลุดค้างให้อัตโนมัติ',
        'แก้ปัญหาหน้าต่างที่กำลังกด Login ค้างอยู่ถูกระบบเบื้องหลังเผลอปิดทับระหว่างทำงาน: เพิ่มเกราะป้องกันหน้าต่างที่ผู้ใช้กำลังใช้งาน Login อยู่ให้ปลอดภัย'
      ],
      uiPreviews: [
        {
          title: 'iCloud+ ทำงานเงียบเบื้องหลัง · 1 บัญชี = 1 หน้าต่างถาวร & คุ้มครองหน้าต่าง Login',
          img: 'assets/updates/ui_v23186_icloud_silent_background.svg',
          caption: '1. ปิดหน้าต่างแล้วทำงานต่อแบบย่อเงียบเบื้องหลังไม่เด้งกวน · 2. จำกัด 1 บัญชี = 1 หน้าต่างถาวรข้ามการรีสตาร์ตและกวาดแท็บซ้ำ · 3. ล็อกคุ้มครองหน้าต่างที่กำลัง Login (เช่น บัญชี #3) ไม่ให้ถูกปิดกลางคัน',
          mockupHtml: `
            <div style="background:#0b1220;border:1px solid rgba(56,189,248,0.45);border-radius:10px;padding:12px;font-family:system-ui,-apple-system,sans-serif;color:#e2e8f0;display:flex;flex-direction:column;gap:9px;">
              <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;">
                <span style="font-size:12px;font-weight:800;color:#bae6fd;">🍎 iCloud+ ย่อทำงานเงียบเบื้องหลัง &amp; 1 บัญชี = 1 หน้าต่างถาวร</span>
                <span style="padding:2px 9px;border-radius:999px;font-size:10px;font-weight:800;background:rgba(16,185,129,0.2);border:1px solid rgba(52,211,153,0.58);color:#6ee7b7;">🛡️ คุ้มครองหน้าต่าง Login</span>
              </div>
              <div style="display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:6px;font-size:9.3px;">
                <div style="background:#071426;border:1px solid rgba(56,189,248,0.45);border-radius:7px;padding:6px 8px;">
                  <div style="font-weight:800;color:#7dd3fc;">🔇 ย่อเงียบเบื้องหลัง</div>
                  <div style="color:#cbd5e1;margin-top:2px;">ปิดหน้าต่างแล้วไม่เด้งป๊อปอัปกวนหน้าจอเดสก์ท็อป</div>
                </div>
                <div style="background:#11142d;border:1px solid rgba(129,140,248,0.48);border-radius:7px;padding:6px 8px;">
                  <div style="font-weight:800;color:#c7d2fe;">🪟 1 บัญชี = 1 หน้าต่าง</div>
                  <div style="color:#e0e7ff;margin-top:2px;">จำหน้าต่างเดิมข้ามรีสตาร์ต + กวาดแท็บซ้ำที่ค้าง</div>
                </div>
                <div style="background:#06221b;border:1px solid rgba(52,211,153,0.55);border-radius:7px;padding:6px 8px;">
                  <div style="font-weight:800;color:#6ee7b7;">🛡️ ปกป้องหน้าต่าง Login</div>
                  <div style="color:#a7f3d0;margin-top:2px;">หน้าต่างที่กำลัง Login อยู่จะไม่โดนเบื้องหลังปิดทับ</div>
                </div>
              </div>
              <div style="background:#0f172a;border:1px solid rgba(51,65,85,0.85);border-radius:8px;padding:8px 10px;display:flex;flex-direction:column;gap:5px;font-size:9.5px;">
                <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;background:#0b1324;border:1px solid rgba(56,189,248,0.28);border-radius:6px;padding:4px 8px;">
                  <span><b>บัญชี #1</b> · 🔇 ย่อทำงานเงียบเบื้องหลัง</span>
                  <span style="color:#7dd3fc;font-weight:700;">1/1 หน้าต่างถาวร ✓</span>
                </div>
                <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;background:#0b1324;border:1px solid rgba(129,140,248,0.3);border-radius:6px;padding:4px 8px;">
                  <span><b>บัญชี #2</b> · 🧹 กวาดแท็บซ้ำแล้ว · ย่อเงียบเบื้องหลัง</span>
                  <span style="color:#c7d2fe;font-weight:700;">1/1 หน้าต่างถาวร ✓</span>
                </div>
                <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;background:#052e16;border:1px solid rgba(52,211,153,0.65);border-radius:6px;padding:4px 8px;">
                  <span style="color:#ecfdf5;"><b>บัญชี #3</b> · 🖥️ กำลัง Login บนหน้าจอ</span>
                  <span style="color:#6ee7b7;font-weight:800;">🔒 ล็อกคุ้มครองไม่ให้ถูกปิด</span>
                </div>
              </div>
            </div>
          `
        }
      ]
    },
    {
      version: 'v2.3.185',
      date: '2026-12-09 12:30',
      type: 'feature',
      title: 'ระบบแบ่งค่าวาร์ป & ค่ายาอัตโนมัติในปาร์ตี้ เรียกตัวที่เงินเยอะสุดในตี้กลับมาค่ายเพื่อเทรดช่วยเพื่อนที่ถังแตกพร้อมปุ่มเช็คเทรดทันที',
      badge: 'PARTY WARP-ZENY BAILOUT · AUTO CAMP TRADE · ONE-CLICK RESCUE',
      features: [
        'เปิดใช้งาน "💸 แบ่งค่าวาร์ปอัตโนมัติ (ตัวรวยสุดในตี้มาเทรดให้)" บนการ์ดปาร์ตี้ (เปิดเป็นค่าเริ่มต้น): เมื่อสมาชิกในตี้ โดยเฉพาะสายพระหรือซัพพอร์ต มีเงินไม่พอค่าวาร์ปหรือติดโหมดฟื้นตัวหาเงิน ระบบจะช่วยประสานงานให้เพื่อนในตี้ช่วยเหลือกันเองอัตโนมัติ',
        'เรียกตัวที่รวยสุดในตี้กลับมาค่ายเพื่อเทรดเงินช่วยเหลือ: ระบบจะคัดเลือกสมาชิกในปาร์ตี้ที่มีเงินมากที่สุดและผ่านเกณฑ์การเทรดในเกม กลับมาเจอกันที่ค่ายชั่วคราวเพื่อโอนเงินค่าวาร์ปและค่ายาให้เพื่อนที่ขาดแคลน แล้ววาร์ปกลับเข้าแมพฟาร์มต่อด้วยกันทันที',
        'เพิ่มปุ่ม "💸 เช็ค & เทรดค่าวาร์ปให้เพื่อนในตี้ตอนนี้" พร้อมแถบแสดงสถานะล่าสุด: กดสั่งตรวจสอบและเทรดช่วยเหลือเพื่อนในปาร์ตี้ได้ทันทีทุกเวลา พร้อมแสดงผลลัพธ์และสถานะระหว่างกำลังเทรดชัดเจนบนการ์ดปาร์ตี้'
      ],
      fixes: [
        'ลดปัญหาพระหรือสายซัพพอร์ตเงินหมดค้างอยู่ที่ค่ายหรือติดลูปฟื้นตัวหาเงินนานเกินไปจนปล่อยเพื่อนในปาร์ตี้สู้แบบไร้บัฟ',
        'ปกป้องเงินสำรองของตัวช่วยไม่ให้ถูกดึงไปเกินจำเป็น โดยตรวจสอบสิทธิ์การเทรดในเกมและเว้นระยะการเทรดอย่างเหมาะสมก่อนเรียกกลับค่าย'
      ],
      uiPreviews: [
        {
          title: 'แบ่งค่าวาร์ปอัตโนมัติ & ปุ่มเช็คเทรดค่าวาร์ปบนการ์ดปาร์ตี้',
          img: 'assets/updates/ui_v23185_party_warp_zeny_bailout.svg',
          caption: '1. พระ/สมาชิกที่เงินไม่พอวาร์ปรอที่ค่าย · 2. เรียกตัวที่เงินเยอะสุดในตี้กลับมาค่ายชั่วคราว · 3. เทรดเงินค่าวาร์ปและค่ายาให้ทันที · 4. ทั้งคู่วาร์ปกลับแมพฟาร์มต่อด้วยกัน พร้อมตัวเลือกเปิด/ปิดและปุ่มสั่งเทรดทันทีบนการ์ดปาร์ตี้',
          mockupHtml: `
            <div style="background:#0b1220;border:1px solid rgba(52,211,153,0.45);border-radius:10px;padding:12px;font-family:system-ui,-apple-system,sans-serif;color:#e2e8f0;display:flex;flex-direction:column;gap:9px;">
              <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;">
                <span style="font-size:12px;font-weight:800;color:#6ee7b7;">💸 แบ่งค่าวาร์ปอัตโนมัติในปาร์ตี้</span>
                <span style="padding:2px 9px;border-radius:999px;font-size:10px;font-weight:800;background:rgba(16,185,129,0.2);border:1px solid rgba(52,211,153,0.58);color:#6ee7b7;">✅ เปิดใช้งานอัตโนมัติ</span>
              </div>
              <div style="display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:6px;font-size:9.3px;">
                <div style="background:#1a0f17;border:1px solid rgba(251,113,133,0.45);border-radius:7px;padding:6px 8px;">
                  <div style="font-weight:800;color:#fda4af;">1. เพื่อนถังแตก</div>
                  <div style="color:#fecdd3;margin-top:2px;">พระ/ซัพเงินไม่พอวาร์ป หรือติดฟื้นตัวหาเงิน</div>
                </div>
                <div style="background:#1a1507;border:1px solid rgba(251,191,36,0.5);border-radius:7px;padding:6px 8px;">
                  <div style="font-weight:800;color:#fde68a;">2. ตัวรวยสุดมาช่วย</div>
                  <div style="color:#fef3c7;margin-top:2px;">เรียกกลับค่ายเพื่อเทรดค่าวาร์ป &amp; ค่ายา</div>
                </div>
                <div style="background:#071f1a;border:1px solid rgba(52,211,153,0.55);border-radius:7px;padding:6px 8px;">
                  <div style="font-weight:800;color:#6ee7b7;">3. วาร์ปฟาร์มต่อ</div>
                  <div style="color:#a7f3d0;margin-top:2px;">ได้รับเงินครบ แล้ววาร์ปกลับแมพตี้ทันที</div>
                </div>
              </div>
              <div style="background:#0f172a;border:1px solid rgba(52,211,153,0.35);border-radius:8px;padding:8px 10px;display:flex;flex-direction:column;gap:6px;">
                <div style="font-size:10px;color:#ecfdf5;font-weight:700;">☑️ 💸 แบ่งค่าวาร์ปอัตโนมัติ (ตัวรวยสุดในตี้มาเทรดให้)</div>
                <div style="background:rgba(16,185,129,0.16);border:1px solid rgba(52,211,153,0.45);border-radius:7px;padding:6px 8px;text-align:center;font-size:10px;font-weight:800;color:#a7f3d0;">💸 เช็ค &amp; เทรดค่าวาร์ปให้เพื่อนในตี้ตอนนี้</div>
                <div style="background:rgba(6,78,59,0.32);border:1px solid rgba(45,212,191,0.28);border-radius:6px;padding:4px 8px;font-size:9.2px;color:#99f6e4;">โอนค่าวาร์ปให้เพื่อนในปาร์ตี้เรียบร้อยแล้ว</div>
              </div>
            </div>
          `
        }
      ]
    },
    {
      version: 'v2.3.184',
      date: '2026-12-09 12:15',
      type: 'fix',
      title: 'กวาดสมาชิกผีออกจากปาร์ตี้อัตโนมัติหลังลบโปรไฟล์ เลื่อนสมาชิกที่เหลือขึ้นเป็นหัวหน้าแทน ลบปาร์ตี้ว่างทิ้ง พร้อมรีเฟรชหน้าปาร์ตี้ทันทีทุกช่องทางการลบ',
      badge: 'PARTY GHOST PRUNE · AUTO LEADER PROMOTION · INSTANT PANEL SYNC',
      features: [
        'กวาดรายชื่อโปรไฟล์ที่ถูกลบออกจากปาร์ตี้อัตโนมัติ: เมื่อลบโปรไฟล์แล้ว ระบบจะคัดชื่อที่ไม่มีตัวตนออกจากกลุ่มปาร์ตี้ให้สะอาด ไม่ค้างเป็นสมาชิกผีในรายการอีกต่อไป',
        'เลื่อนหัวหน้าปาร์ตี้อัตโนมัติและลบปาร์ตี้ว่าง: หากโปรไฟล์หัวหน้าปาร์ตี้ถูกลบ สมาชิกคนถัดไปที่ยังมีตัวตนจะได้รับตำแหน่งหัวหน้าแทนโดยอัตโนมัติ และหากปาร์ตี้ไม่มีสมาชิกเหลืออยู่เลย ระบบจะลบทิ้งให้ทันทีไม่ปล่อยค้างหน้าจอ',
        'หน้าจัดการปาร์ตี้อัปเดตตรงตามจริงทันทีหลังลบโปรไฟล์: รองรับครบทุกจุด ทั้งการลบรายจอ ลบหลายจอที่เลือก ลบทั้งหมด และลบจากแถบจัดการด้านล่าง โดยไม่ต้องกดรีเฟรชหน้าเว็บเอง'
      ],
      fixes: [
        'แก้ปัญหาลบโปรไฟล์ออกไปแล้วแต่รายชื่อยังค้างอยู่ในหน้าจัดการปาร์ตี้: ปรับให้หน้าจัดการปาร์ตี้รีเฟรชข้อมูลใหม่ทันทีหลังจากลบโปรไฟล์เสร็จสมบูรณ์ในทุกช่องทาง',
        'แก้ปัญหาปาร์ตี้ค้างสถานะหัวหน้าหายหรือปาร์ตี้ว่างค้างหน้าจอ: ตรวจสอบและทำความสะอาดสมาชิกที่ไม่มีโปรไฟล์จริงออกจากกลุ่ม พร้อมโอนสิทธิ์หัวหน้าและเคลียร์กลุ่มว่างให้อัตโนมัติ'
      ],
      uiPreviews: [
        {
          title: 'กวาดสมาชิกผีออกจากปาร์ตี้ & รีเฟรชหน้าปาร์ตี้ทันทีหลังลบโปรไฟล์',
          img: 'assets/updates/ui_v23184_party_ghost_prune.svg',
          caption: '1. ตัดโปรไฟล์ที่ถูกลบออกจากรายชื่อปาร์ตี้อัตโนมัติ · 2. เลื่อนสมาชิกที่เหลือขึ้นเป็นหัวหน้าปาร์ตี้แทน · 3. ลบปาร์ตี้ว่างที่ไม่มีสมาชิกเหลือ และรีเฟรชหน้าปาร์ตี้ทันทีหลังลบโปรไฟล์ทุกช่องทาง',
          mockupHtml: `
            <div style="background:#0b1220;border:1px solid rgba(52,211,153,0.45);border-radius:10px;padding:12px;font-family:system-ui,-apple-system,sans-serif;color:#e2e8f0;display:flex;flex-direction:column;gap:9px;">
              <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;">
                <span style="font-size:12px;font-weight:800;color:#6ee7b7;">🧹 กวาดสมาชิกผีในปาร์ตี้ &amp; ซิงก์หน้าปาร์ตี้ทันที</span>
                <span style="padding:2px 9px;border-radius:999px;font-size:10px;font-weight:800;background:rgba(16,185,129,0.2);border:1px solid rgba(52,211,153,0.58);color:#6ee7b7;">⚡ รีเฟรชทันทีทุกช่องทางลบโปรไฟล์</span>
              </div>
              <div style="display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px;">
                <div style="background:#1a0f17;border:1px solid rgba(251,113,133,0.45);border-radius:8px;padding:8px 10px;display:flex;flex-direction:column;gap:5px;">
                  <div style="font-size:10.2px;font-weight:800;color:#fda4af;">❌ เดิม: สมาชิกผี &amp; ปาร์ตี้ว่างค้างหน้าจอ</div>
                  <div style="font-size:9.3px;color:#fecdd3;background:rgba(190,18,60,0.2);border:1px dashed rgba(244,63,94,0.5);border-radius:6px;padding:4px 7px;">👑 จอ #01 (ถูกลบแล้ว · ยังค้างเป็นหัวหน้า)</div>
                  <div style="font-size:9.3px;color:#fde68a;background:rgba(120,53,15,0.28);border:1px solid rgba(245,158,11,0.38);border-radius:6px;padding:4px 7px;">👻 ปาร์ตี้ว่าง (ไม่มีสมาชิกเหลือ) ค้างในรายการ</div>
                </div>
                <div style="background:#071f1a;border:1px solid rgba(52,211,153,0.55);border-radius:8px;padding:8px 10px;display:flex;flex-direction:column;gap:5px;">
                  <div style="font-size:10.2px;font-weight:800;color:#6ee7b7;">✅ ใหม่: กวาดสะอาด &amp; เลื่อนหัวหน้าอัตโนมัติ</div>
                  <div style="font-size:9.3px;color:#ecfdf5;background:rgba(16,185,129,0.22);border:1px solid rgba(52,211,153,0.55);border-radius:6px;padding:4px 7px;">👑 จอ #02 เลื่อนขึ้นเป็นหัวหน้าปาร์ตี้แทนอัตโนมัติ</div>
                  <div style="font-size:9.3px;color:#a7f3d0;background:rgba(6,78,59,0.45);border:1px solid rgba(52,211,153,0.4);border-radius:6px;padding:4px 7px;">🗑️ ตัดสมาชิกผี + ลบปาร์ตี้ว่างออกทันที</div>
                </div>
              </div>
              <div style="display:flex;gap:6px;flex-wrap:wrap;font-size:9.2px;">
                <span style="padding:2px 8px;border-radius:999px;background:#0f172a;border:1px solid rgba(56,189,248,0.45);color:#7dd3fc;">✓ ลบโปรไฟล์เดี่ยว</span>
                <span style="padding:2px 8px;border-radius:999px;background:#0f172a;border:1px solid rgba(56,189,248,0.45);color:#7dd3fc;">✓ ลบหลายจอที่เลือก</span>
                <span style="padding:2px 8px;border-radius:999px;background:#0f172a;border:1px solid rgba(56,189,248,0.45);color:#7dd3fc;">✓ ลบโปรไฟล์ทั้งหมด</span>
                <span style="padding:2px 8px;border-radius:999px;background:#0f172a;border:1px solid rgba(56,189,248,0.45);color:#7dd3fc;">✓ ลบจากแถบจัดการด้านล่าง</span>
              </div>
            </div>
          `
        }
      ]
    },
    {
      version: 'v2.3.183',
      date: '2026-12-09 10:35',
      type: 'feature',
      title: 'ระบบเฝ้าระวังสุขภาพ Proxy อัจฉริยะ พัก Subnet ที่ช้าชั่วคราว พร้อมกู้จอค้างและสลับหนีเฉพาะจอที่มีปัญหาโดยไม่แตะจอที่กำลังเล่นอยู่ในเกม',
      badge: 'PROXY HEALTH GUARD · SUBNET QUARANTINE · SAFE AUTO-RECOVERY',
      features: [
        'หน้าต่างตั้งค่าคิวแยก IP เพิ่มแผงสุขภาพ Proxy แบบเรียลไทม์: แสดงสถานะท่อเชื่อมต่อและโหมดกู้จอค้างอัตโนมัติ (ไม่แตะจอที่อยู่ในเกม), ป้ายแจ้งเตือน Subnet หรือ IP ที่ถูกพักชั่วคราวพร้อมเวลานับถอยหลัง และประวัติการสลับหนี Proxy ช้าล่าสุด 5 รายการ',
        'ป้ายเตือน Proxy ช้าบนการ์ดจอหลักและในรายการคิว IP รายจอ: เมื่อ IP หรือ Subnet ที่จอใช้งานอยู่เริ่มตอบสนองช้าหรือเชื่อมต่อติดขัด ระบบจะแสดงสัญลักษณ์เตือนสีเหลืองอำพันพร้อมคำแนะนำชัดเจนโดยไม่ทำให้การ์ดล้น',
        'ระบบกู้จอค้างจากการเชื่อมต่อ Proxy อัตโนมัติอย่างปลอดภัย: หากจอค้างหน้าโหลดเว็บไม่ขึ้น หรือตัวตรวจบอทโหลดไม่ผ่านเพราะ Proxy ติดขัด ระบบจะสลับหนีเฉพาะจอที่ค้างไปใช้ IP ใหม่ที่เสถียรกว่าและรีเฟรชให้โดยไม่กระทบจออื่นที่ใช้ IP เดียวกัน และไม่แตะจอที่เข้าเกมแล้วเด็ดขาด',
        'พักกลุ่ม Subnet ที่ช้าชั่วคราวและปลดพักอัตโนมัติ: จัดอันดับจ่าย IP ที่ตอบสนองไวให้ก่อนเสมอ ลดโอกาสเข้าหน้าล็อกอินค้าง และจะปลดพักทันทีเมื่อตรวจสอบพบว่าสัญญาณกลับมาเร็วตามปกติ'
      ],
      fixes: [
        'แก้ปัญหา Proxy ตอบสนองช้าในช่วงพีกแล้วถูกตัดการเชื่อมต่อเร็วเกินไป: ปรับระยะเวลารอเชื่อมต่อแบบไต่ระดับและจังหวะหน่วงรอเมื่อโดนจำกัดคำขอ ให้ทนทานต่อความหน่วงชั่วขณะได้ดีขึ้นโดยยังคงสลับหนีเมื่อเสียจริง',
        'แก้ปัญหาสลับหนี IP แล้วพาจอเพื่อนร่วม IP เดียวกันหลุดตามไปด้วย: สลับย้ายเฉพาะจอที่มีปัญหาจริงเท่านั้น และคุ้มครองกลุ่มแยก IP พิเศษไม่ให้แตกกลุ่มเว้นแต่ทุกจอในกลุ่มจะค้างพร้อมกันทั้งหมด'
      ],
      uiPreviews: [
        {
          title: 'แผงสุขภาพ Proxy · พัก Subnet ชั่วคราว & กู้จอค้างอัตโนมัติอย่างปลอดภัย',
          img: 'assets/updates/ui_v23183_proxy_health_auto_recover.svg',
          caption: '1. แสดงสถานะท่อเชื่อมต่อและโหมดกู้จอค้างอัตโนมัติ (ไม่แตะจอที่อยู่ในเกม) · 2. ป้ายพัก Subnet และ IP ที่ช้าชั่วคราวพร้อมนับถอยหลัง · 3. ประวัติการสลับหนีเฉพาะจอที่ค้างและป้ายเตือนสีเหลืองอำพันบนการ์ดจอหลัก',
          mockupHtml: `
            <div style="background:#0b1220;border:1px solid rgba(52,211,153,0.45);border-radius:10px;padding:12px;font-family:system-ui,-apple-system,sans-serif;color:#e2e8f0;display:flex;flex-direction:column;gap:9px;">
              <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;">
                <span style="font-size:12px;font-weight:800;color:#6ee7b7;">🩺 สุขภาพ Proxy &amp; กู้จอค้างอัตโนมัติ</span>
                <span style="padding:2px 9px;border-radius:999px;font-size:10px;font-weight:800;background:rgba(16,185,129,0.2);border:1px solid rgba(52,211,153,0.58);color:#6ee7b7;">✅ Tunnel v15 · กู้จอค้างอัตโนมัติ (ไม่แตะจอในเกม)</span>
              </div>
              <div style="display:flex;gap:6px;flex-wrap:wrap;">
                <span style="padding:2px 9px;border-radius:999px;font-size:10px;font-weight:700;background:rgba(239,68,68,0.18);border:1px solid rgba(248,113,113,0.5);color:#fca5a5;">🛑 Subnet 198.51.100.x · เหลือ 14 นาที 20 วิ</span>
                <span style="padding:2px 9px;border-radius:999px;font-size:10px;font-weight:700;background:rgba(245,158,11,0.18);border:1px solid rgba(251,191,36,0.5);color:#fde68a;">⚠️ 198.51.100.12 · เหลือ 11 นาที 05 วิ</span>
                <span style="padding:2px 9px;border-radius:999px;font-size:10px;font-weight:700;background:rgba(16,185,129,0.16);border:1px solid rgba(52,211,153,0.48);color:#6ee7b7;">✅ Subnet อื่นๆ ปกติ</span>
              </div>
              <div style="background:#0f172a;border:1px solid rgba(56,189,248,0.42);border-radius:8px;padding:7px 9px;display:flex;flex-direction:column;gap:5px;">
                <div style="font-size:10px;font-weight:800;color:#7dd3fc;">🔄 ประวัติสลับหนีอัตโนมัติล่าสุด (สลับเฉพาะจอที่ค้างจริง)</div>
                <div style="display:flex;justify-content:space-between;align-items:center;gap:6px;flex-wrap:wrap;font-size:9.6px;background:rgba(2,6,23,0.55);border-radius:6px;padding:4px 8px;">
                  <span><b style="color:#f8fafc;">จอ #04</b> <span style="font-family:monospace;color:#fca5a5;">198.51.100.12</span> <span style="color:#34d399;font-weight:800;">➔</span> <span style="font-family:monospace;color:#6ee7b7;">203.0.113.45</span></span>
                  <span style="color:#fde68a;">โหลดหน้าเกมไม่ขึ้นเกินกำหนด</span>
                </div>
                <div style="display:flex;justify-content:space-between;align-items:center;gap:6px;flex-wrap:wrap;font-size:9.6px;background:rgba(2,6,23,0.55);border-radius:6px;padding:4px 8px;">
                  <span><b style="color:#f8fafc;">จอ #11</b> <span style="font-family:monospace;color:#fca5a5;">198.51.100.18</span> <span style="color:#34d399;font-weight:800;">➔</span> <span style="font-family:monospace;color:#6ee7b7;">203.0.113.52</span></span>
                  <span style="color:#fde68a;">ตัวตรวจบอทติดขัดจาก Proxy</span>
                </div>
              </div>
              <div style="background:rgba(69,26,3,0.5);border:1px solid rgba(251,191,36,0.45);border-radius:7px;padding:6px 9px;display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;font-size:9.5px;">
                <span style="color:#fde68a;font-weight:800;">⚠️ ป้ายเตือนบนการ์ดจอหลัก: 198.51.100.12 (2/6)</span>
                <span style="color:#a7f3d0;font-weight:700;">🛡️ จอที่กำลังเล่นในเกมปลอดภัย 100%</span>
              </div>
            </div>
          `
        }
      ]
    },
    {
      version: 'v2.3.182',
      date: '2026-12-09 02:50',
      type: 'fix',
      title: 'กันเงินค่าซ่อมอุปกรณ์ครบ 100% ก่อนซื้อยาและวางมัดจำตลาดกลาง ปิดช่องโหว่ลูปวาร์ปซ่อมเก้อ พร้อมคงเงินสำรองหลังออกจากโหมดฟื้นตัวไม่ให้กลับแมพเหลือ 0g',
      badge: 'REPAIR COIN SHIELD · ANTI-WARP LOOP · POST-RECOVERY RESERVE',
      features: [
        'เกราะกันเงินค่าซ่อมอุปกรณ์ครบ 100% ไม่ให้ถูกนำไปซื้อยาหรือวางมัดจำตลาดกลาง: แม้ระบบเช็กราคาซ่อมของเกมจะโหลดช้า บอทจะประเมินค่าซ่อมเผื่อไว้ก่อนเสมอ เพื่อไม่ให้เอาเงินค่าซ่อมไปต้ม/ซื้อยา หรือจ่ายค่ามัดจำตลาดกลาง 2% จนเงินไม่พอซ่อม',
        'คงเงินสำรองหลังออกจากโหมดฟื้นตัว (พร้อมทั้งยาและเงินติดกระเป๋า): เมื่อตัวละครสะสมเงินในทุ่งหญ้าครบเป้าหมายและกลับมาเติมยาในค่าย บอทจะกันเงินสำรองอย่างน้อย 2× ค่าวาร์ป + ค่าซ่อม + เงินติดกระเป๋าไว้เสมอ ทำให้กลับเข้าแมพฟาร์มได้อย่างมั่นคง ไม่เด้งกลับเข้าลูปถังแตกซ้ำทันที'
      ],
      fixes: [
        'แก้ปัญหาเงินค่าซ่อมถูกนำไปซื้อยาหรือจ่ายค่ามัดจำตลาดกลาง 2% จนซ่อมอุปกรณ์ไม่ได้: ล็อกกันเงินค่าซ่อมและประเมินเผื่อไว้ทันทีแม้ว่าราคาซ่อมในเกมจะยังโหลดไม่เสร็จ',
        'ปิดช่องโหว่ลูปวาร์ปกลับเมืองไปซ่อมเก้อ: หยุดอาการตัวละครที่ยังไม่เคยเปิดคลังเก็บเงินเผลอเข้าใจว่ามีเงินในคลังพอซ่อมแล้ววาร์ปกลับค่ายวน, รวมค่าวาร์ปกลับค่าย (20g) เข้าในเงื่อนไขตรวจเงินซ่อม, และพักคูลดาวน์อัตโนมัติหากซ่อมไม่สำเร็จครบ 3 ครั้งเพื่อไม่ให้วาร์ปวนทุก 5 วินาที',
        'แก้ปัญหาตัวละครออกจากโหมดฟื้นตัวกลับแมพแล้วเงินเหลือ 0g: กันเงินสำรองอย่างน้อย 2× ค่าวาร์ป + ค่าซ่อม + เงินติดกระเป๋าไว้ก่อนซื้อยา ไม่เด้งกลับเข้าลูปถังแตกซ้ำทันที และลดการวิ่งกลับค่ายขายของกระจุกกระจิกทีละ 8g–16g'
      ],
      uiPreviews: [
        {
          title: 'เกราะกันเงินค่าซ่อม & คงเงินสำรองหลังฟื้นตัว (Repair + Broke-Exit Coin Shield)',
          img: 'assets/updates/ui_v23182_repair_and_broke_guard.svg',
          caption: '1. กันค่าซ่อม + ค่าวาร์ป 2× ก่อนซื้อยาและวางมัดจำตลาดกลาง 2% · 2. ปิดลูปวาร์ปซ่อมเก้อ (เช็กคลังจริง + รวมค่าวาร์ป 20g + พักคูลดาวน์เมื่อซ่อมไม่ผ่าน 3 ครั้ง) · 3. ออกจากโหมดฟื้นตัวพร้อมทั้งยาและเงินติดกระเป๋า ไม่เหลือ 0g',
          mockupHtml: `
            <div style="background:#0b1220;border:1px solid rgba(245,158,11,0.48);border-radius:10px;padding:12px;font-family:system-ui,-apple-system,sans-serif;color:#e2e8f0;display:flex;flex-direction:column;gap:9px;">
              <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;">
                <span style="font-size:12px;font-weight:800;color:#fde68a;">🛡️ เกราะกันเงินค่าซ่อม &amp; คงเงินสำรองหลังฟื้นตัว (Repair + Broke-Exit Coin Shield)</span>
                <span style="padding:2px 9px;border-radius:999px;font-size:10px;font-weight:800;background:rgba(16,185,129,0.2);border:1px solid rgba(52,211,153,0.58);color:#6ee7b7;">✅ กันค่าซ่อม 100% · ไม่เหลือ 0g</span>
              </div>
              <div style="display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:7px;">
                <div style="background:#0f172a;border:1px solid rgba(245,158,11,0.58);border-radius:8px;padding:8px 9px;display:flex;flex-direction:column;gap:4px;">
                  <div style="font-size:10.3px;font-weight:800;color:#fde68a;">1. กันค่าซ่อม + ค่าวาร์ป 2× ก่อนซื้อยา</div>
                  <div style="font-size:9.2px;color:#cbd5e1;line-height:1.45;">ประเมินค่าซ่อมเผื่อไว้แม้เกมโหลดราคาซ่อมช้า ไม่ดึงไปซื้อ/ต้มยา หรือจ่ายมัดจำตลาดกลาง 2%</div>
                </div>
                <div style="background:#0f172a;border:1px solid rgba(56,189,248,0.58);border-radius:8px;padding:8px 9px;display:flex;flex-direction:column;gap:4px;">
                  <div style="font-size:10.3px;font-weight:800;color:#7dd3fc;">2. ปิดลูปวาร์ปซ่อมเก้อ</div>
                  <div style="font-size:9.2px;color:#cbd5e1;line-height:1.45;">ไม่เดาเงินคลังที่ยังไม่เคยเปิด รวมค่าวาร์ปกลับค่าย (20g) และพักคูลดาวน์เมื่อซ่อมไม่ผ่านครบ 3 ครั้ง</div>
                </div>
                <div style="background:#0f172a;border:1px solid rgba(52,211,153,0.62);border-radius:8px;padding:8px 9px;display:flex;flex-direction:column;gap:4px;">
                  <div style="font-size:10.3px;font-weight:800;color:#6ee7b7;">3. ออกจากโหมดฟื้นตัวพร้อมยา + เงินติดกระเป๋า</div>
                  <div style="font-size:9.2px;color:#cbd5e1;line-height:1.45;">กัน 2× ค่าวาร์ป + ค่าซ่อม + เงินติดกระเป๋าไว้ก่อนซื้อยา ไม่เหลือ 0g และไม่เด้งลูปถังแตกซ้ำทันที</div>
                </div>
              </div>
              <div style="background:linear-gradient(135deg,rgba(6,78,59,0.72),rgba(12,74,110,0.62));border:1px solid rgba(52,211,153,0.55);border-radius:7px;padding:7px 10px;display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;">
                <span style="font-size:9.8px;font-weight:800;color:#ecfdf5;">🔒 ลำดับกันเงินก่อนซื้อยา: ค่าซ่อมครบ 100% + 2× ค่าวาร์ป + เงินติดกระเป๋า</span>
                <span style="padding:2px 8px;border-radius:999px;font-size:9.2px;font-weight:800;background:rgba(15,23,42,0.75);border:1px solid rgba(167,139,250,0.5);color:#ddd6fe;">🎒 ลดวิ่งขายของทีละ 8g–16g</span>
              </div>
            </div>
          `
        }
      ]
    },
    {
      version: 'v2.3.181',
      date: '2026-12-09 01:50',
      type: 'fix',
      title: 'ซิงก์คีย์คลังเมลภายนอก (Pool API Key) ข้ามเครื่องอัตโนมัติในบัญชี User เดียวกัน เห็นยอดคลังรวมตรงกันทุกเครื่อง พร้อมลบคีย์ถาวรข้ามเครื่องและแยกสิทธิ์ปลอดภัยเมื่อสลับบัญชี',
      badge: 'CROSS-MACHINE POOL API KEY SYNC · PERMANENT DELETE · ACCOUNT ISOLATION',
      features: [
        'ซิงก์คีย์คลังเมลภายนอก (Pool API Key) ข้ามเครื่องอัตโนมัติในบัญชี User เดียวกัน: เพียงเพิ่ม เปิด/ปิด หรือลบ Pool API Key ภายนอกบนเครื่องเดียว ทุกเครื่องที่ล็อกอินบัญชี Manager เดียวกันจะได้รับคีย์และอัปเดตยอดคลังรวมพร้อมเบิกเมลและรับ OTP ให้ตรงกันทันทีโดยไม่ต้องวางคีย์ซ้ำทุกเครื่อง',
        'รองรับการลบคีย์แบบถาวรข้ามเครื่องและแยกสิทธิ์ปลอดภัยเมื่อสลับบัญชี Manager: ลบคีย์ที่เครื่องหลักแล้วเครื่องรองจะตัดออกตามทันทีไม่เด้งกลับมา และเมื่อสลับไปล็อกอินบัญชี Manager อื่น ระบบจะไม่นำคีย์คลังเมลของบัญชีเก่าไปปะปนกับบัญชีใหม่'
      ],
      fixes: [
        'แก้ปัญหาเครื่องหนึ่งเห็นยอดเมลจากคีย์คลังภายนอก (เช่น 32 เมล) แต่อีกเครื่องในบัญชี User เดียวกันแสดงเป็น 0 เมล: ตอนนี้ทุกเครื่องในบัญชีเดียวกันซิงก์รายการ Pool API Key ภายนอกและดึงยอดคงเหลือล่าสุดให้ตรงกันทันทีตั้งแต่รอบซิงก์แรก พร้อมเบิกเมลและรับ OTP ได้ทันทีทุกเครื่อง',
        'แก้ปัญหาคีย์ภายนอกที่ลบไปแล้วเด้งกลับมาซ้ำจากอีกเครื่อง: บันทึกการลบคีย์ข้ามเครื่องแบบถาวร ทำให้ลบคีย์บนเครื่องหนึ่งแล้วเครื่องอื่นในบัญชีเดียวกันจะลบตามทันทีไม่ถูกซิงก์ย้อนกลับมา'
      ],
      uiPreviews: [
        {
          title: 'ซิงก์คีย์คลังเมลภายนอก (Pool API Key) ข้ามเครื่องอัตโนมัติ · PC-หลัก และ PC-รอง เห็นยอดคลังรวม 32 เมลตรงกันทันที',
          img: 'assets/updates/ui_v23181_extkey_sync.svg',
          caption: 'วางคีย์คลังภายนอก (เช่น ncic_a1b2••••9f0e) แค่ที่ PC-หลัก ➔ PC-รอง ในบัญชี Manager เดียวกันรับคีย์และแสดงยอดคลังรวม 32 เมลตรงกันทันที พร้อมรองรับการลบคีย์ถาวรข้ามเครื่องและแยกสิทธิ์ปลอดภัยเมื่อสลับบัญชี',
          mockupHtml: `
            <div style="background:#0b1220;border:1px solid rgba(52,211,153,0.48);border-radius:10px;padding:12px;font-family:system-ui,-apple-system,sans-serif;color:#e2e8f0;display:flex;flex-direction:column;gap:9px;">
              <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;">
                <span style="font-size:12px;font-weight:800;color:#6ee7b7;">🔗🔄 ซิงก์คีย์คลังเมลภายนอก (Pool API Key) ข้ามเครื่องอัตโนมัติ</span>
                <span style="padding:2px 9px;border-radius:999px;font-size:10px;font-weight:800;background:rgba(16,185,129,0.2);border:1px solid rgba(52,211,153,0.58);color:#6ee7b7;">👤 บัญชี Manager เดียวกัน · ซิงก์อัตโนมัติ</span>
              </div>
              <div style="display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px;">
                <div style="background:#0f172a;border:1px solid rgba(56,189,248,0.58);border-radius:8px;padding:8px 10px;display:flex;flex-direction:column;gap:6px;">
                  <div style="display:flex;justify-content:space-between;align-items:center;gap:6px;">
                    <span style="font-size:11px;font-weight:800;color:#7dd3fc;">🖥️ PC-หลัก</span>
                    <span style="padding:1px 7px;border-radius:999px;font-size:9px;font-weight:700;background:rgba(14,165,233,0.2);border:1px solid rgba(56,189,248,0.5);color:#bae6fd;">เครื่องที่เพิ่มคีย์</span>
                  </div>
                  <div style="background:#071224;border:1px solid rgba(52,211,153,0.4);border-radius:6px;padding:5px 8px;display:flex;justify-content:space-between;align-items:center;gap:6px;flex-wrap:wrap;">
                    <span style="font-size:9.6px;font-family:monospace;color:#cbd5e1;">🔗 ncic_a1b2••••9f0e</span>
                    <span style="font-size:9.6px;font-weight:800;color:#6ee7b7;">🟢 เปิด · 32 เมล</span>
                  </div>
                  <div style="background:rgba(6,78,59,0.72);border:1px solid rgba(52,211,153,0.65);border-radius:6px;padding:6px 8px;font-size:9.8px;font-weight:800;color:#a7f3d0;">📦 คลังรวมพร้อมใช้: 32 เมล (คลังตัวเอง 0 + คีย์ภายนอก 32)</div>
                </div>
                <div style="background:#0f172a;border:1px solid rgba(52,211,153,0.62);border-radius:8px;padding:8px 10px;display:flex;flex-direction:column;gap:6px;">
                  <div style="display:flex;justify-content:space-between;align-items:center;gap:6px;">
                    <span style="font-size:11px;font-weight:800;color:#6ee7b7;">🖥️ PC-รอง</span>
                    <span style="padding:1px 7px;border-radius:999px;font-size:9px;font-weight:700;background:rgba(99,102,241,0.22);border:1px solid rgba(129,140,248,0.55);color:#c7d2fe;">☁️ ซิงก์อัตโนมัติ</span>
                  </div>
                  <div style="background:#071224;border:1px solid rgba(52,211,153,0.4);border-radius:6px;padding:5px 8px;display:flex;justify-content:space-between;align-items:center;gap:6px;flex-wrap:wrap;">
                    <span style="font-size:9.6px;font-family:monospace;color:#cbd5e1;">🔗 ncic_a1b2••••9f0e</span>
                    <span style="font-size:9.6px;font-weight:800;color:#6ee7b7;">☁️ ซิงก์แล้ว · 32 เมล</span>
                  </div>
                  <div style="background:rgba(6,78,59,0.72);border:1px solid rgba(52,211,153,0.65);border-radius:6px;padding:6px 8px;font-size:9.8px;font-weight:800;color:#a7f3d0;">📦 คลังรวมพร้อมใช้: 32 เมล (คลังตัวเอง 0 + คีย์ภายนอก 32)</div>
                </div>
              </div>
              <div style="display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px;">
                <div style="background:#0f172a;border:1px solid rgba(251,191,36,0.45);border-radius:7px;padding:6px 9px;font-size:9.4px;color:#e2e8f0;line-height:1.45;">
                  <span style="font-weight:800;color:#fde68a;">🗑️ ลบคีย์ถาวรข้ามเครื่อง:</span> ลบหรือปิดคีย์ที่ PC-หลัก แล้ว PC-รอง จะตัดออกตามทันทีไม่เด้งกลับมา
                </div>
                <div style="background:#0f172a;border:1px solid rgba(167,139,250,0.45);border-radius:7px;padding:6px 9px;font-size:9.4px;color:#e2e8f0;line-height:1.45;">
                  <span style="font-weight:800;color:#ddd6fe;">🛡️ แยกสิทธิ์สลับบัญชีปลอดภัย:</span> ไม่นำคีย์คลังเมลของบัญชีเก่าไปปะปนเมื่อสลับบัญชี Manager
                </div>
              </div>
            </div>
          `
        }
      ]
    },
    {
      version: 'v2.3.180',
      date: '2026-12-08 23:35',
      type: 'feature',
      title: 'ระบบซิงก์โปรไฟล์ Plan อัตโนมัติข้ามเครื่องทันที (ภายในบัญชี Manager เดียวกัน) ส่งอัปเดตเข้าจอบอทสดแบบไม่สะดุด พร้อมป้องกันแผนที่คัดลอกจาก Cloud ถูกผูกกลับเป็นอ่านอย่างเดียว',
      badge: 'INSTANT CROSS-MACHINE PLAN SYNC · LIVE BOT PUSH · SAFE CLOUD COPY',
      features: [
        'ระบบซิงก์โปรไฟล์ Plan อัตโนมัติข้ามเครื่องทันที (ภายใน User เว็บ Manager เดียวกัน): เมื่อสร้าง แก้ไข หรือลบโปรไฟล์ Plan บนเครื่องหนึ่ง อีกเครื่องที่ล็อกอินบัญชีเว็บ Manager เดียวกันจะได้รับอัปเดตทันทีภายในไม่กี่วินาทีโดยไม่ต้องกดอัปโหลด/ดาวน์โหลดหรือส่งออกไฟล์เอง',
        'อัปเดตแผนไปยังหน้าจอบอทที่กำลังเปิดใช้งานแผนนั้นอยู่บนอีกเครื่องให้อัตโนมัติทันทีโดยไม่สะดุด: จอเกมที่เปิดใช้แผนนั้นอยู่จะรับการตั้งค่าแผนเวอร์ชันใหม่ทันทีโดยไม่ต้องรีสตาร์ทจอ และหากคุณกำลังแก้ไขแผนเดียวกันค้างไว้ในหน้าต่างแก้ไขแผน ระบบจะไม่ทับค่าที่ยังไม่บันทึกพร้อมแจ้งเตือนอย่างชัดเจน',
        'แถบสถานะซิงก์ข้ามเครื่องแบบใหม่ในหน้าต่างจัดการ Plan: มาพร้อมสวิตช์เปิด/ปิดซิงก์อัตโนมัติ แถบแสดงเวลาซิงก์ล่าสุด จำนวนแผนที่ซิงก์ ชื่อเครื่องที่อัปเดตล่าสุด และปุ่ม "🔄 ซิงก์ตอนนี้" สำหรับกดอัปเดตทันทีเมื่อต้องการ',
        'ซิงก์เฉพาะตัวโปรไฟล์แผนอย่างปลอดภัยตามบัญชีผู้ใช้: แต่ละเครื่องยังคงการเลือกใช้แผนและสวิตช์เปิด/ปิดของแต่ละหน้าจอแยกเป็นอิสระ และไม่นำแผนส่วนตัวไปปะปนข้ามบัญชีเมื่อสลับผู้ใช้งาน'
      ],
      fixes: [
        'คัดลอกแผนจาก Cloud Plan มาแก้ไขเองได้อย่างปลอดภัย: ป้องกันไม่ให้แผนที่คุณกดคัดลอกมาจากคลัง Cloud มาปรับแต่งเองถูกระบบผูกกลับไปเป็นแผนอ่านอย่างเดียวหรือถูกอัปเดตทับโดยอัตโนมัติ ให้แก้ไขและซิงก์ข้ามเครื่องในบัญชีของคุณได้อย่างอิสระ'
      ],
      uiPreviews: [
        {
          title: 'ซิงก์โปรไฟล์ Plan อัตโนมัติข้ามเครื่องทันที (< 2 วิ) · แถบสถานะซิงก์ในหน้าจัดการ Plan · ป้องกันแผนคัดลอกจาก Cloud ถูกผูกกลับ',
          img: 'assets/updates/ui_v23180_cross_machine_plan_sync.svg',
          caption: 'PC-หลัก แก้ไขแผน ➔ ส่งสัญญาณทันที < 2 วิ ➔ PC-รอง อัปเดตแผนและส่งเข้าจอบอทที่กำลังรันอยู่ทันทีแบบไม่สะดุด พร้อมแถบสถานะซิงก์และปุ่มซิงก์ทันที รวมถึงระบบป้องกันทับงานที่กำลังแก้ไขค้างไว้',
          mockupHtml: `
            <div style="background:#0b1220;border:1px solid rgba(56,189,248,0.48);border-radius:10px;padding:12px;font-family:system-ui,-apple-system,sans-serif;color:#e2e8f0;display:flex;flex-direction:column;gap:9px;">
              <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;">
                <span style="font-size:12px;font-weight:800;color:#7dd3fc;">☁️🔄 ซิงก์โปรไฟล์ Plan อัตโนมัติข้ามเครื่องทันที (บัญชี Manager เดียวกัน)</span>
                <span style="padding:2px 9px;border-radius:999px;font-size:10px;font-weight:800;background:rgba(16,185,129,0.2);border:1px solid rgba(52,211,153,0.58);color:#6ee7b7;">⚡ ทันที &lt; 2 วิ · ไม่สะดุดจอบอท</span>
              </div>
              <div style="display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:6px;">
                <div style="background:#0f172a;border:1px solid rgba(56,189,248,0.55);border-radius:8px;padding:7px 9px;display:flex;flex-direction:column;gap:3px;">
                  <div style="font-size:10.3px;font-weight:800;color:#7dd3fc;">1. 🖥️ PC-หลัก แก้ไขแผน</div>
                  <div style="font-size:9.3px;color:#cbd5e1;">สร้าง / แก้ไข / ลบโปรไฟล์ Plan แล้วบันทึกตามปกติ</div>
                </div>
                <div style="background:#0f172a;border:1px solid rgba(167,139,250,0.55);border-radius:8px;padding:7px 9px;display:flex;flex-direction:column;gap:3px;">
                  <div style="font-size:10.3px;font-weight:800;color:#ddd6fe;">2. ☁️ ส่งสัญญาณทันที &lt; 2 วิ</div>
                  <div style="font-size:9.3px;color:#cbd5e1;">ซิงก์ส่วนตัวเฉพาะเครื่องในบัญชี Manager เดียวกัน</div>
                </div>
                <div style="background:#0f172a;border:1px solid rgba(52,211,153,0.55);border-radius:8px;padding:7px 9px;display:flex;flex-direction:column;gap:3px;">
                  <div style="font-size:10.3px;font-weight:800;color:#6ee7b7;">3. 🖥️ PC-รอง อัปเดตอัตโนมัติ</div>
                  <div style="font-size:9.3px;color:#cbd5e1;">อัปเดตรายการแผนและส่งเข้าจอบอทที่เปิดใช้อยู่ทันที</div>
                </div>
              </div>
              <div style="background:linear-gradient(135deg,rgba(14,165,233,0.14),rgba(15,23,42,0.88));border:1px solid rgba(56,189,248,0.36);border-radius:8px;padding:7px 10px;display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;">
                <span style="font-size:10.5px;font-weight:700;color:#f1f5f9;">☑️ 🔄 ซิงก์โปรไฟล์ Plan อัตโนมัติข้ามเครื่อง (User เดียวกัน)</span>
                <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;">
                  <span style="padding:2px 9px;border-radius:999px;font-size:9.6px;font-weight:700;background:rgba(16,185,129,0.18);border:1px solid rgba(52,211,153,0.5);color:#6ee7b7;">☁️ ซิงก์แล้ว 23:35 · 12 แผน · อัปเดตจาก PC-หลัก</span>
                  <span style="padding:2px 9px;border-radius:6px;font-size:9.6px;font-weight:800;background:rgba(14,165,233,0.22);border:1px solid rgba(56,189,248,0.55);color:#7dd3fc;">🔄 ซิงก์ตอนนี้</span>
                </div>
              </div>
              <div style="display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px;">
                <div style="background:#0f172a;border:1px solid rgba(251,191,36,0.45);border-radius:8px;padding:7px 9px;display:flex;flex-direction:column;gap:3px;">
                  <div style="font-size:10.3px;font-weight:800;color:#fde68a;">🛡️ ป้องกันทับงานที่กำลังแก้ไขค้างไว้</div>
                  <div style="font-size:9.4px;color:#e2e8f0;line-height:1.45;">หากกำลังแก้แผนเดียวกันค้างอยู่ จะไม่ลบค่าที่พิมพ์ไว้และแจ้งเตือนให้บันทึกหรือโหลดใหม่</div>
                </div>
                <div style="background:#0f172a;border:1px solid rgba(52,211,153,0.45);border-radius:8px;padding:7px 9px;display:flex;flex-direction:column;gap:3px;">
                  <div style="font-size:10.3px;font-weight:800;color:#6ee7b7;">📋 คัดลอกแผน Cloud มาแต่งเองได้อิสระ</div>
                  <div style="font-size:9.4px;color:#e2e8f0;line-height:1.45;">แผนที่คัดลอกจากคลัง Cloud เป็นแผนส่วนตัวถาวร ไม่ถูกผูกกลับเป็นอ่านอย่างเดียวอัตโนมัติ</div>
                </div>
              </div>
            </div>
          `
        }
      ]
    },
    {
      version: 'v2.3.179',
      date: '2026-12-08 22:45',
      type: 'fix',
      title: 'แก้ปาร์ตี้วาร์ปเด้งไปมาระหว่างแมพฟื้นตัวกับแมพฟาร์ม, เดินฟรี 0g ค่าย ↔ ทุ่งหญ้า, กันขยะคราฟท์ยาลดค่ายา 50%, ปลดล็อกค้าง 20 นาทีไม่กลับขายของ และคำนวณงบคราฟท์ตามขนาดยาจริง',
      badge: 'ZERO-WARP RECOVERY · SMART BREW RESERVE · FAST VALUE SELL · PARTY SYNC',
      features: [
        'เดินฟรี 0g ระหว่างค่ายกับทุ่งหญ้าขณะอยู่ในโหมดฟื้นตัว: งดเสียค่าวาร์ปไป-กลับรอบละ 50g เปลี่ยนเป็นเดินสั้นๆ ข้าม 1 แมพฟรี เก็บเงินเข้ากระเป๋าได้เต็มเม็ดเต็มหน่วย',
        'เกณฑ์กลับขายของในโหมดฟื้นตัวแบบใหม่ที่ไวขึ้นหลายเท่า: พิจารณาจากมูลค่าของรวมและจำนวนชิ้นในกระเป๋า (เช่น มูลค่าถึง 80g หรือครบ 25 ชิ้น) กลับไปขายทำเงินได้ต่อเนื่องไม่ติดค้าง',
        'โหมดฟื้นตัวร่วมกันทั้งปาร์ตี้: เมื่อหัวตี้หรือเพื่อนในตี้เงินไม่พอค่าวาร์ปไกล ทั้งทีมจะช่วยกันฟาร์มฟื้นตัวในทุ่งหญ้าอย่างเป็นระบบพร้อมแท๊งค์และพระ แล้วค่อยกลับแมพฟาร์มหลักพร้อมกัน'
      ],
      fixes: [
        'แก้ปาร์ตี้วาร์ปสลับไปมาระหว่างแมพฟื้นตัวกับแมพฟาร์ม (ประหยัดค่าวาร์ป 30g–69g ต่อรอบ): เมื่อหัวตี้กำลังฟื้นตัวหาเงินในทุ่งหญ้า ทั้งตี้จะตามมาฟาร์มช่วยกันในทุ่งหญ้าพร้อมแท๊งค์และพระอย่างเป็นระบบ ไม่เด้งวาร์ปกลับแมพเดิมไปตายเดี่ยวแล้วเสียค่าวาร์ปซ้ำ',
        'เก็บขยะสำหรับคราฟท์ยาไว้ก่อนขายทั้งหมด (ลดค่ายาลง 50%): แก้ปัญหาตอนเงินน้อยแล้วระบบกดขายขยะทั้งหมดทิ้งจนไม่เหลือขยะไว้คราฟท์ยา ต้องไปซื้อยาร้าน NPC แพงขึ้น 2 เท่า — ตอนนี้จะกันขยะสำหรับคราฟท์ยาไว้ก่อนเสมอ',
        'ปลดล็อกอาการค้างในแมพฟื้นตัว 20 นาทีไม่ยอมกลับขายของ: เปลี่ยนเงื่อนไขกลับขายของในโหมดฟื้นตัวให้ดูจากมูลค่าของและจำนวนชิ้นในกระเป๋า (เช่น มูลค่าถึง 80g หรือครบ 25 ชิ้น) แทนการนับจำนวนชนิดไอเทม ทำให้ขายของทำเงินได้ไวขึ้นหลายเท่า',
        'เดินฟรี 1 แมพระหว่างค่ายกับทุ่งหญ้าตอนฟื้นตัว (ประหยัด 50g ทุกรอบ): งดเสียค่าวาร์ปไป-กลับระหว่างค่ายกับทุ่งหญ้าขณะอยู่ในโหมดหาเงินฟื้นตัว เปลี่ยนเป็นเดินสั้นๆ ฟรี 0g เก็บเงินเต็มเม็ดเต็มหน่วย',
        'คำนวณค่าคราฟท์ยาตามขนาดยาจริงและเติมยาก่อนออกแมพ: ตรวจสอบงบคราฟท์ตามราคาจริงของยาแดงกลาง/ใหญ่และยาฟ้ากลาง ป้องกันการวิ่งกลับค่ายเก้อแล้วออกแมพมาแบบไม่มียา',
        'ให้เพื่อนในตี้ที่เงินไม่พอค่าวาร์ปไกลเข้าโหมดฟื้นตัวพร้อมกันแทนการเดินเดี่ยวข้าม 4 แมพ: เลิกปล่อยให้ตัวละครเดินเดี่ยวเสี่ยงตายข้ามหลายแมพ เปลี่ยนมาฟาร์มหาเงินฟื้นตัวร่วมกันอย่างปลอดภัยแล้วค่อยวาร์ปกลับแมพหลักพร้อมทีม',
        'ล้างสถานะปิดเก็บของ (No-Loot) อัตโนมัติเมื่อตัวละครออกจากปาร์ตี้มาฟาร์มเดี่ยว: ป้องกันอาการตัวละครฟาร์มเดี่ยวติดสถานะปิดเก็บของค้างจากปาร์ตี้เก่าจนเก็บขยะและไอเทมไม่ได้',
        'ปรับตัวละครระยะประชิดที่เลือดน้อยให้เกาะแท๊งค์ตอนแท๊งค์กำลังลากมอน และเข้าโหมดฟื้นตัวสะสมเงินให้พอเมื่อตายบ่อยขณะเงินเหลือน้อย: ลดการวิ่งนำหน้าไปรับดาเมจแทนแท๊งค์และตัดลูปค่ายาหมดเงินซ้ำ',
        'ขยายเวลาคงสถานะซิงก์แผนที่ปาร์ตี้ให้ทนต่อการพับหน้าจอ: ลดอาการลูกตี้หลุดซิงก์แยกแมพกลับไปวาร์ปซ้ำโดยไม่จำเป็น'
      ],
      uiPreviews: [
        {
          title: 'วงจรฟื้นตัวหาเงินทั้งปาร์ตี้แบบใหม่ · เดินฟรี 0g ค่าย ↔ ทุ่งหญ้า · กันขยะคราฟท์ยา 50% · ขายของไวตามมูลค่า',
          img: 'assets/updates/ui_v23179_broke_recovery_and_brew.svg',
          caption: 'ทั้งตี้ฟาร์มรวมกันไม่วาร์ปเด้งไปมา (ประหยัด 30g–69g/รอบ) · เดินฟรี 0g ค่าย ↔ ทุ่งหญ้า (ประหยัด 50g/รอบ) · กันขยะคราฟท์ยาลดค่ายา 50% · กลับขายของไวเมื่อมูลค่าถึง 80g หรือครบ 25 ชิ้น',
          mockupHtml: `
            <div style="background:#0b1220;border:1px solid rgba(56,189,248,0.48);border-radius:10px;padding:12px;font-family:system-ui,-apple-system,sans-serif;color:#e2e8f0;display:flex;flex-direction:column;gap:9px;">
              <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;">
                <span style="font-size:12px;font-weight:800;color:#7dd3fc;">🔄 วงจรฟื้นตัวหาเงินทั้งปาร์ตี้แบบใหม่ (ประหยัดค่าวาร์ป &amp; ค่ายาสูงสุด)</span>
                <span style="padding:2px 9px;border-radius:999px;font-size:10px;font-weight:800;background:rgba(16,185,129,0.2);border:1px solid rgba(52,211,153,0.58);color:#6ee7b7;">🚶 เดินฟรี 0g · ⚗️ ลดค่ายา 50%</span>
              </div>
              <div style="display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:6px;">
                <div style="background:#0f172a;border:1px solid rgba(52,211,153,0.55);border-radius:8px;padding:7px 8px;display:flex;flex-direction:column;gap:3px;">
                  <div style="font-size:10.2px;font-weight:800;color:#6ee7b7;">1. 🚶 เดินฟรี 0g</div>
                  <div style="font-size:9.3px;color:#cbd5e1;">ค่าย ↔ ทุ่งหญ้า 1 แมพ ประหยัด 50g ทุกรอบ</div>
                </div>
                <div style="background:#0f172a;border:1px solid rgba(56,189,248,0.55);border-radius:8px;padding:7px 8px;display:flex;flex-direction:column;gap:3px;">
                  <div style="font-size:10.2px;font-weight:800;color:#7dd3fc;">2. 🤝 ทั้งตี้ฟาร์มรวมกัน</div>
                  <div style="font-size:9.3px;color:#cbd5e1;">ไม่วาร์ปเด้งไปมา ประหยัด 30g–69g/รอบ</div>
                </div>
                <div style="background:#0f172a;border:1px solid rgba(251,191,36,0.55);border-radius:8px;padding:7px 8px;display:flex;flex-direction:column;gap:3px;">
                  <div style="font-size:10.2px;font-weight:800;color:#fde68a;">3. 💰 ขายไวตามมูลค่า</div>
                  <div style="font-size:9.3px;color:#cbd5e1;">ถึง 80g หรือ 25 ชิ้น กลับขายทันที</div>
                </div>
                <div style="background:#0f172a;border:1px solid rgba(167,139,250,0.55);border-radius:8px;padding:7px 8px;display:flex;flex-direction:column;gap:3px;">
                  <div style="font-size:10.2px;font-weight:800;color:#ddd6fe;">4. ⚗️ กันขยะคราฟท์ยา</div>
                  <div style="font-size:9.3px;color:#cbd5e1;">เก็บไว้ต้มยาก่อนขาย ลดค่ายา 50%</div>
                </div>
              </div>
              <div style="display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px;">
                <div style="background:#0f172a;border:1px solid rgba(52,211,153,0.42);border-radius:8px;padding:8px 10px;display:flex;flex-direction:column;gap:4px;">
                  <div style="font-size:10.5px;font-weight:800;color:#6ee7b7;">⚗️ ระบบขายของ &amp; คราฟท์ยาคุ้มเงิน</div>
                  <div style="font-size:9.7px;color:#e2e8f0;line-height:1.45;">
                    <div>✔ กันขยะสำหรับคราฟท์ยาไว้ก่อนกดขายทั้งหมดเสมอ</div>
                    <div>✔ ปลดล็อกค้างทุ่งหญ้า 20 นาที ขายของไวขึ้นหลายเท่า</div>
                    <div>✔ คำนวณงบตามราคาจริงของยาแดงกลาง/ใหญ่ และยาฟ้ากลาง</div>
                  </div>
                </div>
                <div style="background:#0f172a;border:1px solid rgba(251,191,36,0.45);border-radius:8px;padding:8px 10px;display:flex;flex-direction:column;gap:4px;">
                  <div style="font-size:10.5px;font-weight:800;color:#fde68a;">🗺️ ปาร์ตี้เกาะกลุ่ม &amp; ประหยัดค่าวาร์ป</div>
                  <div style="font-size:9.7px;color:#e2e8f0;line-height:1.45;">
                    <div>✔ หัวตี้ฟื้นตัว ➔ แท๊งค์ + พระ + เพื่อนตามฟาร์มช่วยกันครบทีม</div>
                    <div>✔ เพื่อนเงินไม่พอวาร์ปไกล ➔ ฟื้นตัวร่วมกันแทนเดินเดี่ยว 4 แมพ</div>
                    <div>✔ เติมยาให้เรียบร้อยก่อนออกแมพ ไม่วิ่งกลับค่ายเก้อ</div>
                  </div>
                </div>
              </div>
            </div>
          `
        }
      ]
    },
    {
      version: 'v2.3.178',
      date: '2026-12-08 21:15',
      type: 'feature',
      title: 'ระบบเติมยา 3 ขั้นตอนอัจฉริยะ (คราฟท์ ➔ เช็กตลาดกลางถูกกว่า NPC ➔ ร้าน NPC), แก้บัคเงินหมดตัวกะทันหัน & ลูปถังแตก, ปรับสมดุลแผนปาร์ตี้ 5 คนใหม่ทั้งหมด และแก้ชื่ออาชีพค้างเป็น Traveler',
      badge: 'SMART 3-STEP POTION · ZERO GOLD DRAIN SHIELD · PARTY PLAN REBALANCE',
      features: [
        'ระบบเติมยา 3 ขั้นตอนอัจฉริยะพร้อมตัวเลือกเปิด/ปิดในแท็บ "🧪 ยา" และตัวแก้ไขแผนอัตโนมัติ: คราฟท์ยาจากขยะมอนกับลุงโกโก้ก่อนเสมอ (ประหยัดกว่าซื้อร้าน 50%) ➔ หากขยะคราฟท์หมดจะเช็กซื้อยาจากตลาดกลางที่ตั้งราคาถูกกว่า NPC อัตโนมัติ (มีระบบกันยาตั้งราคาหลอกอย่าง 2,099g หรือ 100,000g) ➔ จากนั้นค่อยซื้อส่วนที่ขาดจากร้าน NPC ลุงโกโก้ให้ครบจำนวน',
        'ปรับโหมดเลือกขนาดยาอัตโนมัติตามเลเวลให้คุ้มค่าต่อเงินที่สุด: แสดงตัวเลือก "⚡ อัตโนมัติตามเลเวล (คุ้มค่าสุด)" ทั้งในหน้าจอบอทและหน้าจอควบคุม Manager โดยอัปขนาดยาแดงตามช่วงเลเวล (ยาแดงเล็ก ➔ ยาแดงกลาง ➔ ยาแดงใหญ่) และเลือกใช้ยาฟ้าเล็ก/ยาฟ้ากลางที่คุ้มค่าต่อมานาที่สุดโดยไม่เปลืองเงินกับยาฟ้าใหญ่เกินจำเป็น',
        'ปรับสมดุลแผนปาร์ตี้ 5 คนใหม่ทั้งหมด: เพิ่มการอัปเกรดขนาดยาอัตโนมัติตามช่วงเลเวลครบทุกแผน (Lv.1 / Lv.25 / Lv.35 / Lv.60+) ปรับเส้นทางเก็บเลเวลช่วงก่อนเปลี่ยนคลาส 2 ให้เน้นแมพปลอดภัยใกล้ค่ายอย่างสุสานและทุ่งพวงหรีด เลี่ยงแมพมอนระเบิดและแมพเดินไกล 7 ต่อ รวมถึงให้พระสายม้องก์เก็บเลเวลช่วงแรกเป็นสายฮีลช่วยทีมก่อนแล้วค่อยรีเซ็ตเป็นสายม้องก์เมื่อถึง Job 50'
      ],
      fixes: [
        'แก้บัคเงินหมดตัวกะทันหัน (เกราะป้องกันเงินไหลหาย): แก้ปัญหาระบบใส่รูนสกิลพื้นฐานสลับไปมาระหว่างช่อง 2 กับช่อง 3 จนเสียค่าถอดรูนครั้งละ 500g ซ้ำไม่หยุด และแก้ระบบอัปเกรดช่องตลาดกลางที่ถอนสินค้าออกมาก่อนตรวจสอบว่ามีเงินพอจ่ายค่ามัดจำหรือไม่',
        'แก้ลูปถังแตกและเปลืองค่าวาร์ปสะสม: กันเงินค่าวาร์ปกลับแมพเป้าหมายจริงไว้ก่อนคราฟท์หรือซื้อยาทุกครั้ง, ไม่บังคับกลับค่ายไปเติมยาเมื่อตายหากยาคงเหลือยังมีเพียงพอ, ลดการวาร์ปย้ายแชนแนลเมื่อเงินเหลือน้อย และแก้ลูปเดินชนบอสแล้ววาร์ปกลับค่ายวนซ้ำไม่รู้จบ',
        'แก้ปัญหาชื่ออาชีพแสดงค้างเป็น Traveler ขณะหน้าจอกำลังโหลดเข้าโลก: ให้ระบบจดจำและแสดงชื่ออาชีพล่าสุดของตัวละครอย่างถูกต้องทั้งบนการ์ดจอเกม ตารางสรุป เมนูควบคุม และหน้าต่างคัดลอกการตั้งค่า'
      ],
      uiPreviews: [
        {
          title: 'ระบบเติมยา 3 ขั้นตอนอัจฉริยะ · เกราะป้องกันเงินหมดตัว · เส้นทางแผนปาร์ตี้ 5 คนที่ปลอดภัยกว่าเดิม',
          img: 'assets/updates/ui_v23178_economy_and_party_plans.svg',
          caption: 'คราฟท์ลุงโกโก้ก่อน (19g) ➔ เช็กซื้อยาตลาดกลางที่ถูกกว่า NPC พร้อมกันราคาหลอก ➔ ค่อยซื้อร้าน NPC (38g) ควบคู่เกราะกันเงินหมดตัวและเส้นทางปาร์ตี้ใหม่ที่อัปขนาดยาตามเลเวลทุกช่วง',
          mockupHtml: `
            <div style="background:#0b1220;border:1px solid rgba(56,189,248,0.48);border-radius:10px;padding:12px;font-family:system-ui,-apple-system,sans-serif;color:#e2e8f0;display:flex;flex-direction:column;gap:9px;">
              <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;">
                <span style="font-size:12px;font-weight:800;color:#7dd3fc;">🧪 ระบบเติมยา 3 ขั้นตอนอัจฉริยะ (ตัวอย่าง: ยาแดงใหญ่ 900 HP)</span>
                <span style="padding:2px 9px;border-radius:999px;font-size:10px;font-weight:800;background:rgba(16,185,129,0.2);border:1px solid rgba(52,211,153,0.58);color:#6ee7b7;">🛡️ กันราคาหลอก · กันเงินค่าวาร์ป</span>
              </div>
              <div style="display:grid;grid-template-columns:minmax(0,1fr) auto minmax(0,1fr) auto minmax(0,1fr);align-items:center;gap:6px;">
                <div style="background:#0f172a;border:1px solid rgba(52,211,153,0.55);border-radius:8px;padding:7px 9px;display:flex;flex-direction:column;gap:3px;">
                  <div style="font-size:10.5px;font-weight:800;color:#6ee7b7;">1. ⚗️ คราฟท์ 19g</div>
                  <div style="font-size:9.5px;color:#cbd5e1;">ต้มยาลุงโกโก้ก่อน (ประหยัด 50%)</div>
                </div>
                <div style="font-size:12px;font-weight:900;color:#38bdf8;">➔</div>
                <div style="background:#0f172a;border:1px solid rgba(56,189,248,0.55);border-radius:8px;padding:7px 9px;display:flex;flex-direction:column;gap:3px;">
                  <div style="font-size:10.5px;font-weight:800;color:#7dd3fc;">2. 🏪 ตลาดกลาง &lt; 38g</div>
                  <div style="font-size:9.5px;color:#fda4af;">เช็กถูกกว่า NPC · กันราคาหลอก</div>
                </div>
                <div style="font-size:12px;font-weight:900;color:#f59e0b;">➔</div>
                <div style="background:#0f172a;border:1px solid rgba(251,191,36,0.55);border-radius:8px;padding:7px 9px;display:flex;flex-direction:column;gap:3px;">
                  <div style="font-size:10.5px;font-weight:800;color:#fde68a;">3. 🛒 NPC 38g</div>
                  <div style="font-size:9.5px;color:#cbd5e1;">ซื้อส่วนที่ขาดพร้อมกันค่าวาร์ป</div>
                </div>
              </div>
              <div style="display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px;">
                <div style="background:#0f172a;border:1px solid rgba(52,211,153,0.42);border-radius:8px;padding:8px 10px;display:flex;flex-direction:column;gap:4px;">
                  <div style="font-size:10.5px;font-weight:800;color:#6ee7b7;">🗺️ เส้นทางปาร์ตี้ 5 คนสมดุลใหม่</div>
                  <div style="font-size:9.8px;color:#e2e8f0;line-height:1.45;">
                    <div>• <b>Lv.18–26</b> สุสาน (ใกล้ค่าย 2 ต่อ · ไร้มอนระเบิด)</div>
                    <div>• <b>Lv.26–33</b> ทุ่งพวงหรีด + อัปยาแดงกลาง</div>
                    <div>• <b>Lv.33+</b> คลาส 2 ครบตี้ · พระสายม้องก์ฮีลช่วยทีมถึง J50</div>
                  </div>
                </div>
                <div style="background:#0f172a;border:1px solid rgba(251,191,36,0.45);border-radius:8px;padding:8px 10px;display:flex;flex-direction:column;gap:4px;">
                  <div style="font-size:10.5px;font-weight:800;color:#fde68a;">🛡️ เกราะป้องกันเงินหมดตัว</div>
                  <div style="font-size:9.8px;color:#e2e8f0;line-height:1.45;">
                    <div>✔ หยุดลูปรูนสกิลพื้นฐานสลับช่อง 2↔3 (500g)</div>
                    <div>✔ เช็กเงินมัดจำตลาดก่อนถอนของอัปเกรดช่อง</div>
                    <div>✔ ลดย้ายแชนแนลตอนจน · แก้ชื่ออาชีพค้าง Traveler</div>
                  </div>
                </div>
              </div>
            </div>
          `
        }
      ]
    },
    {
      version: 'v2.3.177',
      date: '2026-12-08 20:15',
      type: 'feature',
      title: 'เพิ่มระบบกดใช้ไอเทมบัพช่องลัด [9] และ [0] อัตโนมัติ (อาหารกินช่อง 9 หมดก่อน · ไม่กินทับซ้อน) และแก้ปัญหาคลังเมล iCloud+ ข้ามเครื่องแสดงยอดไม่ตรงกัน',
      badge: 'AUTO HOTBAR [9]/[0] BUFF · NON-OVERLAPPING FOOD ORDER · ICLOUD+ POOL SYNC FIX',
      features: [
        'ระบบกดใช้ไอเทมบัพจากช่องลัด [9] และ [0] อัตโนมัติ: รองรับอาหาร เครื่องดื่ม น้ำยาบัพพระ น้ำยาเร่งความเร็ว น้ำมันเคลือบธาตุ กระสุนธาตุ และใบคูณบัพต่างๆ โดยไม่ยุ่งกับยาเลือด ยามานา หรือใบวาร์ปแม้จะวางไว้ในช่องเดียวกัน',
        'ลำดับการกินอาหารแบบไม่ทับซ้อน: ถ้าใส่อาหารบัพไว้ทั้งช่อง [9] และช่อง [0] บอทจะรอให้บัพอาหารเดิมหมดก่อนแล้วค่อยกินจากช่อง [9] ทีละชิ้นจนหมดก่อน จึงสลับไปกินช่อง [0] ต่ออัตโนมัติ (ไม่กดทับให้เสียเวลาบัพ) แต่ถ้าช่อง [9] เป็นอาหารและช่อง [0] เป็นเครื่องดื่มหรือบัพคนละประเภท ระบบจะดูแลแยกให้ทั้งสองช่องพร้อมกัน',
        'เปิด/ปิดง่ายที่แท็บ "ยา" ทั้งในหน้าจอบอทและหน้าจอควบคุม Manager (เปิดเป็นค่าเริ่มต้น): ทำงานเฉพาะตอนบอทฟาร์มในแมพ และพักอัตโนมัติเมื่ออยู่ในค่ายหรือกำลังกลับไปขายของ ไม่กินบัพทิ้งให้เสียของ',
        'ยึดยอดคงเหลือและคิวเมลถัดไปจากคลังกลางเป็นมาตรฐานเดียวกันทุกเครื่อง: ทุกเครื่องในบัญชีเดียวกันจะเห็นจำนวนอีเมลคงเหลือ จำนวนที่ใช้งานแล้ว และรายชื่อคิวถัดไปชุดเดียวกันแบบเรียลไทม์ ไม่มีปัญหาเครื่องหนึ่งเห็น 3 เมลแต่อีกเครื่องยังค้าง 5 เมล',
        'อัปเดตตัวเลขทุกจุดในหน้าตั้งค่าอีเมลทันที: เมื่อเปิดหน้าตั้งค่าอีเมล กดปุ่มซิงก์คลังกลาง หรือจัดการคีย์แชร์ ระบบจะดึงข้อมูลล่าสุดจากคลังกลางทันทีพร้อมอัปเดตตัวเลขคงเหลือ คิวเมลถัดไป การ์ดแต่ละบัญชี และแถบยอดสะสมของระบบตุนอัตโนมัติให้ตรงกันทั้งหมด'
      ],
      fixes: [
        'แก้ปัญหาจำนวนเมลในคลัง iCloud+ ข้ามเครื่องแสดงไม่ตรงกัน (เช่น เครื่องหลักเห็น 5 เมล ขณะที่เครื่องรองเห็น 3 เมล) ให้ทุกเครื่องในบัญชีเดียวกันยึดยอดและคิวจากคลังกลางชุดเดียวกันแบบเรียลไทม์',
        'แก้ปัญหาอีเมลที่ถูกนำไปสมัครใช้งานแล้วจากเครื่องอื่นยังคงค้างอยู่ในคลังหรือเด้งกลับเข้ามาหลังกดดึงรายชื่อเมลใหม่ — ระบบตัดเมลที่ใช้งานแล้วออกจากคลังทุกเครื่องอัตโนมัติและตรวจสอบเทียบกับบัญชีที่สมัครไว้บนคลังกลางทุกครั้ง เพื่อป้องกันไม่ให้เมลเก่าโผล่ซ้ำในคิว',
        'ปรับปรุงปุ่มซิงก์คลังกลาง ปุ่มรีเฟรชรายการ และการเปิดหน้าตั้งค่าอีเมลให้ดึงยอดคลังล่าสุดทันทีโดยไม่ต้องรอครบรอบซิงก์ พร้อมปรับตัวเลขคงเหลือ คิวเมลถัดไป และความคืบหน้าระบบตุนอัตโนมัติให้ตรงกันทุกจุด'
      ],
      uiPreviews: [
        {
          title: 'ยอดคลังเมล iCloud+ และคิวถัดไปตรงกัน 100% ทุกเครื่อง พร้อมตัดเมลที่ใช้แล้วออกอัตโนมัติ',
          img: 'assets/updates/ui_v23177_icloud_pool_sync_fix.svg',
          caption: 'ทั้ง PC-หลัก และ PC-รอง แสดงยอดคงเหลือ 3 เมลและคิวถัดไปชุดเดียวกันทันที ส่วนอีเมลที่สมัครใช้งานแล้วถูกตัดออกจากคลังทุกเครื่องอัตโนมัติ',
          mockupHtml: `
            <div style="background:#0b1220;border:1px solid rgba(56,189,248,0.45);border-radius:10px;padding:12px;font-family:system-ui,-apple-system,sans-serif;color:#e2e8f0;display:flex;flex-direction:column;gap:9px;">
              <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;">
                <span style="font-size:12px;font-weight:800;color:#7dd3fc;">🔄 ซิงก์คลังเมล iCloud+ ข้ามเครื่องตรงกัน 100%</span>
                <span style="padding:2px 9px;border-radius:999px;font-size:10.5px;font-weight:800;background:rgba(16,185,129,0.2);border:1px solid rgba(52,211,153,0.58);color:#6ee7b7;">📦 คงเหลือในคลังกลาง: 3 เมล · ใช้แล้ว: 2 เมล</span>
              </div>
              <div style="display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px;">
                <div style="background:#0f172a;border:1px solid rgba(56,189,248,0.48);border-radius:8px;padding:8px 10px;display:flex;flex-direction:column;gap:5px;">
                  <div style="display:flex;justify-content:space-between;align-items:center;">
                    <b style="font-size:11.5px;">🟢 PC-หลัก <span style="font-size:9.5px;color:#7dd3fc;background:rgba(56,189,248,0.18);padding:1px 6px;border-radius:999px;">เครื่องนี้</span></b>
                    <span style="font-size:10.5px;color:#6ee7b7;font-weight:800;">📦 คงเหลือ 3 เมล</span>
                  </div>
                  <div style="font-size:10px;color:#93c5fd;background:rgba(2,6,23,0.65);border:1px solid rgba(56,189,248,0.28);border-radius:6px;padding:5px 7px;line-height:1.5;">
                    <div>คิวถัดไป: <span style="font-family:monospace;color:#e2e8f0;">alias3@example.com, alias4@example.com, alias5@example.com</span></div>
                  </div>
                  <div style="font-size:10px;color:#6ee7b7;">🔋 ตุนอัตโนมัติ: 3 / 50 · 🍎 คลังช่อง #1: 3</div>
                </div>
                <div style="background:#0f172a;border:1px solid rgba(52,211,153,0.48);border-radius:8px;padding:8px 10px;display:flex;flex-direction:column;gap:5px;">
                  <div style="display:flex;justify-content:space-between;align-items:center;">
                    <b style="font-size:11.5px;">🟢 PC-รอง <span style="font-size:9.5px;color:#6ee7b7;background:rgba(16,185,129,0.2);padding:1px 6px;border-radius:999px;">ออนไลน์</span></b>
                    <span style="font-size:10.5px;color:#6ee7b7;font-weight:800;">📦 คงเหลือ 3 เมล</span>
                  </div>
                  <div style="font-size:10px;color:#93c5fd;background:rgba(2,6,23,0.65);border:1px solid rgba(52,211,153,0.28);border-radius:6px;padding:5px 7px;line-height:1.5;">
                    <div>คิวถัดไป: <span style="font-family:monospace;color:#e2e8f0;">alias3@example.com, alias4@example.com, alias5@example.com</span></div>
                  </div>
                  <div style="font-size:10px;color:#6ee7b7;">🔋 ตุนอัตโนมัติ: 3 / 50 · 🌐 ตรงกันทุกเครื่อง</div>
                </div>
              </div>
              <div style="background:#0f172a;border:1px solid rgba(52,211,153,0.4);border-radius:8px;padding:7px 10px;display:flex;flex-direction:column;gap:5px;">
                <div style="font-size:10.5px;font-weight:800;color:#6ee7b7;">🧹 อีเมลที่สมัครใช้งานแล้วถูกตัดออกจากคลังทุกเครื่องอัตโนมัติ</div>
                <div style="display:flex;gap:8px;flex-wrap:wrap;font-size:10px;">
                  <span style="display:inline-flex;align-items:center;gap:5px;padding:2px 8px;border-radius:6px;background:rgba(16,185,129,0.14);border:1px solid rgba(52,211,153,0.38);"><span style="font-family:monospace;color:#94a3b8;text-decoration:line-through;">alias1@example.com</span><b style="color:#6ee7b7;">✓ ตัดออกแล้ว</b></span>
                  <span style="display:inline-flex;align-items:center;gap:5px;padding:2px 8px;border-radius:6px;background:rgba(16,185,129,0.14);border:1px solid rgba(52,211,153,0.38);"><span style="font-family:monospace;color:#94a3b8;text-decoration:line-through;">alias2@example.com</span><b style="color:#6ee7b7;">✓ ตัดออกแล้ว</b></span>
                </div>
              </div>
            </div>
          `
        },
        {
          title: 'ระบบกดใช้ไอเทมบัพช่อง [9] และ [0] อัตโนมัติ (กินช่อง 9 หมดก่อน · ไม่กินทับซ้อน) ในแท็บ "🧪 ยา"',
          img: 'assets/updates/ui_v23177_hotbar_quickbuff90.svg',
          caption: 'ถ้าใส่อาหารไว้ทั้งช่อง [9] และ [0] บอทจะรอให้บัพอาหารเดิมหมดก่อนแล้วกินช่อง [9] ทีละชิ้นจนหมดค่อยสลับไปช่อง [0] อัตโนมัติ ส่วนบัพคนละประเภทจะดูแลแยกพร้อมกัน เปิด/ปิดได้ที่แท็บ ยา',
          mockupHtml: `
            <div style="background:#0b1220;border:1px solid rgba(251,191,36,0.48);border-radius:10px;padding:12px;font-family:system-ui,-apple-system,sans-serif;color:#e2e8f0;display:flex;flex-direction:column;gap:9px;">
              <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;">
                <span style="font-size:12px;font-weight:800;color:#fde68a;">🍖 กดใช้ไอเทมบัพช่องลัด [9] &amp; [0] อัตโนมัติ</span>
                <span style="padding:2px 9px;border-radius:999px;font-size:10.5px;font-weight:800;background:rgba(16,185,129,0.2);border:1px solid rgba(52,211,153,0.58);color:#6ee7b7;">⏳ บัพอาหารทำงานอยู่ · ไม่กินทับซ้อน</span>
              </div>
              <div style="display:grid;grid-template-columns:minmax(0,1fr) auto minmax(0,1fr);align-items:center;gap:8px;">
                <div style="background:#0f172a;border:1px solid rgba(251,191,36,0.58);border-radius:8px;padding:8px 10px;display:flex;flex-direction:column;gap:4px;">
                  <div style="display:flex;justify-content:space-between;align-items:center;gap:6px;">
                    <b style="font-size:11.5px;color:#fef3c7;"><span style="display:inline-block;padding:1px 6px;border-radius:5px;background:#f59e0b;color:#0f172a;font-family:monospace;font-weight:900;margin-right:4px;">9</span>🍲 สตูว์จันทร์เพ็ญ</b>
                    <span style="font-size:10.5px;font-weight:800;color:#fde68a;background:rgba(245,158,11,0.2);padding:1px 7px;border-radius:999px;">x3</span>
                  </div>
                  <div style="font-size:10px;color:#6ee7b7;font-weight:700;">🥇 กินก่อน (ทีละชิ้นจนหมด)</div>
                </div>
                <div style="font-size:13px;font-weight:900;color:#7dd3fc;">➔</div>
                <div style="background:#0f172a;border:1px solid rgba(56,189,248,0.45);border-radius:8px;padding:8px 10px;display:flex;flex-direction:column;gap:4px;">
                  <div style="display:flex;justify-content:space-between;align-items:center;gap:6px;">
                    <b style="font-size:11.5px;color:#e2e8f0;"><span style="display:inline-block;padding:1px 6px;border-radius:5px;background:#1e293b;border:1px solid #38bdf8;color:#7dd3fc;font-family:monospace;font-weight:900;margin-right:4px;">0</span>🥘 หม้อไฟรวมมิตร</b>
                    <span style="font-size:10.5px;font-weight:800;color:#bae6fd;background:rgba(56,189,248,0.18);padding:1px 7px;border-radius:999px;">x5</span>
                  </div>
                  <div style="font-size:10px;color:#94a3b8;font-weight:700;">⏳ รอช่อง 9 หมดก่อนค่อยสลับ</div>
                </div>
              </div>
              <div style="background:#0f172a;border:1px solid rgba(52,211,153,0.42);border-radius:8px;padding:7px 10px;display:flex;flex-direction:column;gap:4px;">
                <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;">
                  <span style="padding:1px 7px;border-radius:5px;font-size:10px;font-weight:800;background:#059669;color:#ffffff;">🧪 ยา</span>
                  <span style="font-size:10.5px;font-weight:800;color:#fde68a;">☑ 🍖 กดใช้ไอเทมบัพช่อง [9] และ [0] อัตโนมัติ (อาหารกินช่อง 9 หมดก่อน · ไม่กินทับซ้อน)</span>
                </div>
                <div style="font-size:9.8px;color:#93c5fd;">⚡ บัพคนละประเภท (เช่น อาหาร + เครื่องดื่ม / บัพพระ / น้ำมันธาตุ) ดูแลแยกพร้อมกัน · ไม่ยุ่งกับยาเลือด/ยามานา/ใบวาร์ป · ไม่กินทิ้งในค่าย</div>
              </div>
            </div>
          `
        }
      ]
    },
    {
      version: 'v2.3.176',
      date: '2026-12-08 15:30',
      type: 'feature',
      title: 'ซิงก์คลังเมล iCloud+ และรับ OTP ข้ามเครื่องอัตโนมัติ พร้อมระบบสร้าง/เชื่อม Pool API Key ได้หลายคีย์ควบคู่คลังตัวเอง และแก้บั๊กเควสอัตโนมัติในปาร์ตี้',
      badge: 'CROSS-MACHINE ICLOUD+ POOL · MULTI API KEY HYBRID · AUTO-QUEST PARTY FIX',
      features: [
        'ซิงก์คลังอีเมล iCloud+ และรหัส OTP 6 หลักข้ามเครื่องอัตโนมัติในบัญชีผู้ใช้งานเดียวกัน: เพียงเข้าสู่ระบบ iCloud+ ไว้บนเครื่องหลัก เครื่องรองทุกเครื่องในบัญชีเดียวกันจะสามารถเบิกอีเมลจากคลังกลางและรับรหัสยืนยัน 6 หลักแบบเรียลไทม์ได้ทันทีโดยไม่ต้องเข้าสู่ระบบ iCloud+ ซ้ำ',
        'หน้าแสดงสถานะเครื่องในเครือข่ายแบบเรียลไทม์: ดูได้ทันทีว่ามีเครื่องไหนออนไลน์อยู่บ้าง แต่ละเครื่องผูก Apple ID ไหนไว้ และมีอีเมลคงเหลือในคลังเท่าไร พร้อมแถบเตือนอัตโนมัติหากมีการเข้าสู่ระบบ Apple ID เดียวกันซ้ำหลายเครื่อง และระบบจองเมลแบบไม่ชนกัน 100%',
        'ระบบสร้างและแชร์ Pool API Key ให้ผู้ใช้อื่น: สามารถสร้างคีย์แยกชื่อสำหรับแชร์ให้เพื่อนหรือทีมใช้งานคลังเมลและรับรหัส OTP ข้ามเครื่องได้โดยไม่ต้องให้รหัสผ่าน Apple ID เลือกเปิด/ปิดสิทธิ์การสร้างเมลเพิ่มเมื่อคลังหมด ดูยอดเบิกใช้งาน และกดพักหรือยกเลิกคีย์ได้ทุกเมื่อ',
        'เชื่อมต่อ Pool API Key จากผู้ใช้อื่นได้หลายคีย์พร้อมกันและใช้ควบคู่กับคลังตัวเองได้ทันที: แสดงจำนวนอีเมลคงเหลือและจำนวนบัญชีออนไลน์พร้อมรับ OTP ของแต่ละคีย์แบบสดๆ ระบบจะดึงจากคลังตัวเองก่อนและสลับไปเบิกจากคีย์ภายนอกที่พร้อมใช้งานให้อัตโนมัติ'
      ],
      fixes: [
        'แก้ปัญหาเควสอัตโนมัติค้างในปาร์ตี้ที่เปิดโหมดแทงค์ลากหรือโหมดเดินเกาะกลุ่ม: ระหว่างที่ตัวละครกำลังทำเควสอัตโนมัติ ระบบจะพักแรงดึงกลับหาปาร์ตี้และโหมดแทงค์ลากให้ชั่วคราว เพื่อให้สมาชิกสามารถออกไปตีมอนสเตอร์เควสและเก็บไอเทมเควสคนละโซนได้อย่างราบรื่น แล้วกลับเข้าโหมดปาร์ตี้เดิมให้อัตโนมัติทันทีที่ทำเควสเสร็จ',
        'ปรับปรุงป้ายสถานะการยืนยันอีเมลบนการ์ดจอเกมให้รองรับอีเมลจากระบบ iCloud+ อย่างถูกต้อง ไม่แสดงผิดเป็นเมลส่วนตัวที่ต้องยืนยันเอง'
      ],
      uiPreviews: [
        {
          title: 'หน้าจัดการคลังเมล iCloud+ ข้ามเครื่อง & เชื่อมต่อ Pool API Key หลายคีย์พร้อมแสดงจำนวนเมลคงเหลือแบบสดๆ',
          img: 'assets/updates/ui_v23176_icloud_network_sync.svg',
          caption: 'เห็นทุกเครื่องในบัญชีเดียวกันพร้อมสถานะ Apple ID, สร้างคีย์แชร์ให้เพื่อน และวาง Pool API Key ของผู้ใช้อื่นได้หลายคีย์พร้อมดูจำนวนอีเมลคงเหลือได้ทันที',
          mockupHtml: `
            <div style="background:#0b1220;border:1px solid rgba(56,189,248,0.45);border-radius:10px;padding:12px;font-family:system-ui,-apple-system,sans-serif;color:#e2e8f0;display:flex;flex-direction:column;gap:9px;">
              <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;">
                <span style="font-size:12px;font-weight:800;color:#7dd3fc;">🌐 คลังเมล iCloud+ ข้ามเครื่อง &amp; แชร์ API Key</span>
                <div style="display:flex;gap:6px;flex-wrap:wrap;">
                  <span style="padding:2px 9px;border-radius:999px;font-size:10.5px;font-weight:800;background:rgba(16,185,129,0.2);border:1px solid rgba(52,211,153,0.55);color:#6ee7b7;">📦 คลังรวมพร้อมใช้: 75 เมล (ตัวเอง 32 + ภายนอก 43)</span>
                  <span style="padding:2px 9px;border-radius:999px;font-size:10px;font-weight:700;background:rgba(99,102,241,0.22);border:1px solid rgba(129,140,248,0.5);color:#c7d2fe;">🖥️ ออนไลน์: 4 เครื่อง · 5 บัญชี</span>
                </div>
              </div>
              <div style="display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px;">
                <div style="background:#0f172a;border:1px solid rgba(56,189,248,0.48);border-radius:8px;padding:8px 10px;">
                  <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:5px;">
                    <b style="font-size:11.5px;">🟢 PC-หลัก <span style="font-size:9.5px;color:#7dd3fc;background:rgba(56,189,248,0.18);padding:1px 6px;border-radius:999px;">เครื่องนี้</span></b>
                    <span style="font-size:10px;color:#6ee7b7;font-weight:700;">📦 32 เมล</span>
                  </div>
                  <div style="display:flex;flex-direction:column;gap:4px;font-size:10px;font-family:monospace;color:#a7f3d0;">
                    <div style="background:rgba(16,185,129,0.12);border:1px solid rgba(52,211,153,0.32);border-radius:5px;padding:3px 6px;">🍎 apple1@example.com ✅ · 18</div>
                    <div style="background:rgba(16,185,129,0.12);border:1px solid rgba(52,211,153,0.32);border-radius:5px;padding:3px 6px;">🍎 apple2@example.com ✅ · 14</div>
                  </div>
                </div>
                <div style="background:#0f172a;border:1px solid rgba(52,211,153,0.48);border-radius:8px;padding:8px 10px;">
                  <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:5px;">
                    <b style="font-size:11.5px;">🟢 PC-รอง</b>
                    <span style="font-size:10px;color:#6ee7b7;">0 บัญชีในเครื่อง</span>
                  </div>
                  <div style="font-size:10px;color:#a7f3d0;background:rgba(16,185,129,0.14);border:1px solid rgba(52,211,153,0.38);border-radius:6px;padding:6px 8px;line-height:1.45;">
                    🌐 <b>พร้อมใช้ผ่านคลังกลางข้ามเครื่อง</b> — เบิกเมลและรับรหัส OTP 6 หลักอัตโนมัติโดยไม่ต้องเข้าสู่ระบบ iCloud+ เพิ่ม
                  </div>
                </div>
              </div>
              <div style="display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px;">
                <div style="background:#0f172a;border:1px solid rgba(129,140,248,0.42);border-radius:8px;padding:8px 10px;">
                  <div style="font-size:11px;font-weight:800;color:#c7d2fe;margin-bottom:4px;">🔑 คีย์แชร์ของเรา · คีย์แชร์ให้เพื่อน</div>
                  <div style="display:flex;align-items:center;justify-content:space-between;gap:6px;margin-bottom:4px;">
                    <code style="font-size:10px;background:#020617;padding:2px 6px;border-radius:5px;color:#c7d2fe;">ncic_9f3a••••c812</code>
                    <span style="font-size:9.5px;padding:2px 7px;border-radius:5px;background:rgba(99,102,241,0.22);border:1px solid rgba(129,140,248,0.45);color:#c7d2fe;font-weight:700;">📋 คัดลอก</span>
                  </div>
                  <div style="font-size:10px;color:#94a3b8;">เบิกไปแล้ว <b style="color:#e2e8f0;">4</b> · ใช้จริง <b style="color:#6ee7b7;">3</b> · ⚡ สร้างเพิ่มได้</div>
                </div>
                <div style="background:#0f172a;border:1px solid rgba(52,211,153,0.45);border-radius:8px;padding:8px 10px;">
                  <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:4px;">
                    <span style="font-size:11px;font-weight:800;color:#6ee7b7;">🔗 คลังเพื่อน A</span>
                    <span style="font-size:9.5px;color:#6ee7b7;background:rgba(16,185,129,0.2);padding:1px 6px;border-radius:999px;">✅ เชื่อมต่อแล้ว</span>
                  </div>
                  <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;margin-bottom:3px;">
                    <span style="padding:2px 8px;border-radius:999px;font-size:10.5px;font-weight:800;background:rgba(16,185,129,0.22);border:1px solid rgba(52,211,153,0.55);color:#6ee7b7;">📦 คงเหลือ 25 อีเมล</span>
                    <span style="font-size:10px;color:#7dd3fc;">🖥️ พร้อมรับ OTP: 2 บัญชี</span>
                  </div>
                  <div style="font-size:9.5px;color:#94a3b8;">+ คลังสำรองทีม: 📦 คงเหลือ 18 อีเมล (ใส่ได้หลายคีย์)</div>
                </div>
              </div>
            </div>
          `
        }
      ]
    },
    {
      version: 'v2.3.175',
      date: '2026-12-08 14:25',
      type: 'feature',
      title: 'ยกเครื่องความลื่นไหล 30 จอ: กดพับหน้าจอทุกจอไม่เด้งค้าง "กำลังโหลดหน้าเกม..." ลดอาการหน่วงกระตุกทั้งระบบ พร้อมรับรหัส OTP iCloud+ แบบเรียลไทม์และปุ่มสลับปลายทาง @icloud.com ใน 1 คลิก',
      badge: 'SMOOTH 30-SCREEN ENGINE · ZERO MINIMIZE FLASH · REAL-TIME ICLOUD+ OTP',
      features: [
        'ยกระดับความลื่นไหลของการสื่อสารระหว่างหน้าควบคุมกับจอเกมทั้ง 30 จอ: ลดขนาดข้อมูลที่รับส่งต่อรอบลงกว่า 95% ตัดงานตรวจสอบตลาดกลางซ้ำซ้อนขณะฟาร์มในแมพ และเร่งการตอบสนองหน้าควบคุมให้ลื่นไหลไม่ค้างหรือกระตุก',
        'โหมดพับหน้าจอทุกจอแบบนุ่มนวล: เมื่อกด "พับหน้าจอทุกจอ (ประหยัด CPU)" การ์ดทุกใบจะคงค่าเลือด น้ำหนัก แมพ และสถานะกำลังฟาร์มไว้อย่างต่อเนื่อง ไม่กระพริบเด้งเป็น "⏳ กำลังโหลดหน้าเกม..." หรือดีดกลับเป็นปุ่ม "▶️ เริ่มบอท" และจะแสดงไอคอนหมุนเล็กๆ เฉพาะเมื่อจอใดรอซิงก์นานเกิน 15 วินาทีเท่านั้น',
        'อัปเกรดระบบอ่านรหัส OTP จากกล่องจดหมาย iCloud+ เป็นแบบเรียลไทม์: อ่านรหัสยืนยัน 6 หลักได้ทันทีทั้งจากกล่อง Inbox และ Junk ภายในไม่กี่วินาที แก้ปัญหารอเมลเข้าช้ากว่า 10 นาทีจนหมดเวลาสมัคร',
        'เพิ่มระบบสลับอีเมลปลายทางของ iCloud+ Hide My Email เป็น @icloud.com ให้อัตโนมัติ พร้อมปุ่มกด "🔁 สลับเป็น @icloud.com" ใน 1 คลิกบนการ์ดแต่ละบัญชี และป้องกันไม่ให้ระบบเบิกหรือตุนเมลจากบัญชีที่ยังส่งต่อไปอีเมลภายนอกจนกว่าจะสลับเรียบร้อย'
      ],
      fixes: [
        'แก้ปัญหาจอที่บอทกำลังฟาร์มอยู่ปกติ (เช่น จอที่ 9) เด้งขึ้นว่า "⏳ กำลังโหลดหน้าเกม..." แสดงเลือด/น้ำหนักเป็น -- และปุ่มเปลี่ยนเป็น "▶️ เริ่มบอท" รวมถึงปัญหากดพับหน้าจอทุกจอแล้วทั้ง 30 จอเด้งเข้าหมวด "แจ้งเตือน/ปัญหา 30" พร้อมกัน',
        'แก้ปัญหาน้ำหนักกระเป๋าบนการ์ดหน้าควบคุมค้างเป็นค่าเก่าขณะเปิดโหมดพักการ์ดจอ ตอนนี้อ่านค่าตรงกับในเกม 100%',
        'แก้ปัญหาระบบสมัครรับรหัส OTP ติดบ้างไม่ติดบ้าง โดยหยุดการรบกวนจากจอที่เข้าเกมและยืนยันเมลเสร็จแล้วไม่ให้ไปแย่งเช็กกล่องจดหมาย และรีเฟรชอ่านรหัสล่าสุดทันทีเมื่อมีการกดส่งรหัสใหม่'
      ],
      uiPreviews: [
        {
          title: 'หน้าควบคุม 30 จอลื่นไหลไม่กระพริบตอนพับทุกจอ + รับ OTP iCloud+ เรียลไทม์พร้อมปุ่ม 1-Click สลับเป็น @icloud.com',
          img: 'assets/updates/ui_v23175_smooth_engine_and_realtime_otp.svg',
          caption: 'การ์ดทุกจอยังคงแสดงเลือด น้ำหนัก และสถานะบอททำงานต่อเนื่องแม้กดพับทุกจอ พร้อมปุ่มสลับปลายทาง @icloud.com ได้ทันทีในคลิกเดียว',
          mockupHtml: `
            <div style="background:#0b1220;border:1px solid rgba(56,189,248,0.45);border-radius:10px;padding:12px;font-family:system-ui,-apple-system,sans-serif;color:#e2e8f0;display:flex;flex-direction:column;gap:9px;">
              <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;">
                <span style="font-size:12px;font-weight:800;color:#7dd3fc;">⚡ พับหน้าจอ 30/30 จอแบบลื่นไหล · แจ้งเตือน/ปัญหา 0</span>
                <span style="padding:2px 9px;border-radius:999px;font-size:10.5px;font-weight:800;background:rgba(16,185,129,0.2);border:1px solid rgba(52,211,153,0.5);color:#6ee7b7;">⚔️ กำลังฟาร์มต่อเนื่อง 30/30 จอ</span>
              </div>
              <div style="display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px;">
                <div style="background:#0f172a;border:1px solid rgba(16,185,129,0.48);border-radius:8px;padding:8px 10px;">
                  <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:5px;">
                    <b style="font-size:11.5px;">จอที่ 9 · IronMage</b>
                    <span style="font-size:10px;color:#6ee7b7;background:rgba(16,185,129,0.18);padding:1px 6px;border-radius:999px;">⚡ พักภาพ</span>
                  </div>
                  <div style="font-size:10.5px;color:#cbd5e1;margin-bottom:4px;">❤️ HP <b>540/540</b> · ⚖️ น้ำหนัก <b style="color:#fde68a;">65%</b></div>
                  <div style="font-size:10px;color:#86efac;background:rgba(22,163,74,0.16);border:1px solid rgba(34,197,94,0.35);border-radius:5px;padding:3px 6px;">⚔️ บอทกำลังฟาร์ม · ไม่เด้งค้างโหลด</div>
                </div>
                <div style="background:#0f172a;border:1px solid rgba(245,158,11,0.55);border-radius:8px;padding:8px 10px;">
                  <div style="display:flex;justify-content:space-between;align-items:center;gap:4px;flex-wrap:wrap;margin-bottom:5px;">
                    <b style="font-size:11.5px;">🍎 บัญชี #2</b>
                    <span style="font-size:9.5px;color:#fcd34d;background:rgba(245,158,11,0.2);padding:1px 6px;border-radius:999px;">⚠️ ปลายทางไม่ใช่ @icloud.com</span>
                  </div>
                  <div style="font-size:10px;color:#94a3b8;margin-bottom:5px;">Apple ID: <b style="color:#e2e8f0;">user2@example.com</b></div>
                  <div style="display:inline-block;padding:3px 9px;border-radius:6px;background:linear-gradient(135deg,#d97706,#ea580c);color:#fff;font-size:10.5px;font-weight:800;">🔁 สลับเป็น @icloud.com</div>
                </div>
              </div>
              <div style="background:rgba(16,185,129,0.12);border:1px solid rgba(52,211,153,0.4);border-radius:7px;padding:6px 9px;font-size:10.5px;color:#a7f3d0;">
                📬 บัญชี #1 (user1@example.com → user1@icloud.com): อ่านรหัส OTP 6 หลักแบบเรียลไทม์ทั้ง Inbox &amp; Junk ภายใน 1–3 วินาที
              </div>
            </div>
          `
        }
      ]
    },
    {
      version: 'v2.3.174',
      date: '2026-12-08 13:40',
      type: 'fix',
      title: 'แก้บั๊กลูกตี้ (เช่น บิชอป) ที่เงินหมดติดยืนรอหัวตี้หนีบอสในค่ายไม่ยอมออกฟาร์ม พร้อมสลับแมพหาเงินวาร์ปที่ไม่มีบอสและขายของในค่ายทันที',
      badge: 'BROKE RECOVERY BOSS-DODGE FIX · AUTO SAFE-MAP ROTATION · IN-CAMP SELL',
      features: [
        'ปรับโหมดฟื้นตัวหาเงินวาร์ปให้สลับไปแมพปลอดภัยใกล้ค่ายที่ไม่มีบอสบนแชนแนลนั้นให้อัตโนมัติ (เช่น หากป่าเห็ดเรืองแสงมีบอส จะสลับไปทุ่งหญ้าแสงแรกหรือทุ่งกังหันทันที ไม่ยืนรอเก้อ)',
        'หากตัวละครกำลังหาเงินวาร์ปและอยู่ในค่ายพร้อมของขายได้ในกระเป๋า ระบบจะขายของในค่ายทันทีเพื่อให้ได้เงินค่าวาร์ปกลับไปสมทบปาร์ตี้เร็วขึ้น'
      ],
      fixes: [
        'แก้ปัญหาลูกตี้ติดยืนนิ่งในค่ายขึ้นสถานะ "รอหัวตี้ย้ายแชนแนลหนีบอส" ตลอดกาลเมื่อแมพหาเงินวาร์ปใกล้ค่ายมีบอส ทั้งที่หัวตี้กำลังฟาร์มอยู่อีกแมพหนึ่งตามปกติและไม่ได้ย้ายแชนแนล'
      ]
    },
    {
      version: 'v2.3.173',
      date: '2026-12-08 13:25',
      type: 'fix',
      title: 'แก้ปัญหาใหญ่: หน้าต่าง "ยืนยันว่าคุณไม่ใช่บอท" ไม่ยอมติ๊กให้อัตโนมัติ โดยเฉพาะตอนตัวละครตายระหว่างบอทกำลังรัน',
      badge: 'AUTO HUMAN VERIFY · แก้จุดตายตอนบอทรันอยู่',
      features: [],
      fixes: [
        'แก้ปัญหาหลัก: หน้าต่างยืนยันตัวตนไม่ถูกติ๊กให้อัตโนมัติ ต้องนั่งกดเอง — ตอนนี้ระบบจะติ๊กให้เองทุกครั้งที่หน้าต่างเด้งขึ้นมาแล้ว',
        'แก้เคสที่เจอบ่อยที่สุด: ตัวละครหมดแรง/ตายขณะบอทกำลังทำงาน แล้วเข้าเกมใหม่เจอหน้าต่างยืนยัน ระบบเคยมองไม่เห็นหน้าต่างนี้และปล่อยค้างไว้จนบอทหยุดเดินยาว ตอนนี้ตรวจเจอและติ๊กให้ทันที',
        'แก้อาการระบบอ่านสถานะหน้าจอค้างจากข้อมูลเก่า ทำให้ไม่รู้ว่ามีหน้าต่างยืนยันเปิดอยู่ โดยเฉพาะตอนเปิดโหมดประหยัดเครื่อง (พักการติด) ที่ข้อมูลสถานะถูกอัปเดตช้าลง',
        'แก้ปัญหาโหมดย่อหน้าต่างอัตโนมัติเผลอย่อหน้าต่างเกมทิ้งทั้งที่หน้าต่างยืนยันตัวตนยังเปิดค้างอยู่ จนระบบกดติ๊กไม่ได้'
      ]
    },
    {
      version: 'v2.3.172',
      date: '2026-12-08 11:25',
      type: 'fix',
      title: 'แก้ปัญหาสถานะล็อกอิน iCloud+ ชอบหลุดกลับเป็น "ยังไม่ Login" พร้อมระบบตรวจวินิจฉัยบัญชีลูก Family Sharing / Web-Only และแจ้งวิธีแก้ HTTP 403 ชัดเจน',
      badge: 'ICLOUD+ SESSION STABILITY · FAMILY SHARING / WEB-ONLY GUARD · HTTP 403 DIAGNOSTICS',
      features: [
        'เพิ่มระบบตรวจสิทธิ์บัญชีลูก Family Sharing และบัญชีแบบ Web-Only อัตโนมัติ: แสดงป้ายเตือนสีเหลืองชัดเจนว่าเป็น "⚠️ Web-Only (ต้องเข้าเครื่อง Apple 1 ครั้ง)" หรือ "⚠️ ไม่มีสิทธิ์ iCloud+ / Family" พร้อมคำแนะนำวิธีตั้งค่าตรงจุด แทนการขึ้นแถบเขียวว่าพร้อมใช้ทั้งที่ Apple ยังล็อกฟีเจอร์อยู่',
        'เพิ่มคำแนะนำขั้นตอนปลดล็อกบัญชีลูก Family Sharing ในหน้าตั้งค่าสมัครเมล (แชร์ iCloud+ ใน Family, เคย Sign in บน iPhone/iPad/Mac อย่างน้อย 1 ครั้ง, เปิด iCloud Mail และเปิดเข้าถึงข้อมูล iCloud บนเว็บ) พร้อมแปลข้อความแจ้งเตือนเมื่อ Apple ตอบกลับรหัส 403 ให้เข้าใจง่าย',
        'ระบบตุนเมลอัตโนมัติและการเบิกเมลสมัครไอดีจะคัดกรองเฉพาะบัญชีที่พร้อมใช้จริงและข้ามบัญชีที่ติดสถานะ Web-Only หรือยังไม่ได้รับสิทธิ์ Family ให้อัตโนมัติ ไม่รบกวนการทำงานของบัญชีหลักที่ใช้งานได้ปกติ'
      ],
      fixes: [
        'แก้ปัญหาสถานะบัญชี iCloud+ ชอบหลุดกลับเป็น "⚪ ยังไม่ Login" หลังปิดหน้าต่างล็อกอิน รีสตาร์ทโปรแกรม หรือเมื่อระบบเผลอนำบัญชีที่ยังไม่ผ่านการเปิดใช้งานเครื่อง Apple ไปลองสร้างเมลจนโดน Apple ปฏิเสธ',
        'ปรับปรุงการกู้คืนและบันทึกคุกกี้ของทุกช่องบัญชีให้เสถียรขึ้น พร้อมลองรีเฟรชเซสชันซ้ำอัตโนมัติ 1 รอบก่อนรายงานข้อผิดพลาดชั่วคราว'
      ],
      uiPreviews: [
        {
          title: 'ตัวตรวจสถานะบัญชีลูก Family Sharing / Web-Only และคำแนะนำในหน้าตั้งค่า iCloud+',
          img: 'assets/updates/ui_v23172_icloud_family_guard.svg',
          caption: 'แยกแสดงสถานะพร้อมใช้จริงกับบัญชีลูก Family ที่ยังติด Web-Only หรือยังไม่ได้รับสิทธิ์ Hide My Email อย่างชัดเจน ไม่เด้งหลุดกลับเป็นยังไม่ล็อกอิน',
          mockupHtml: `
            <div style="background:#0f172a;border:1px solid rgba(129,140,248,0.4);border-radius:10px;padding:12px;font-family:system-ui,-apple-system,sans-serif;color:#e2e8f0;">
              <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;margin-bottom:8px;">
                <span style="font-size:12px;font-weight:800;color:#c7d2fe;">👥 บัญชี iCloud+ หลายบัญชี (รองรับ Family Sharing)</span>
                <span style="padding:2px 9px;border-radius:999px;font-size:10.5px;font-weight:800;background:rgba(16,185,129,0.16);border:1px solid rgba(245,158,11,0.5);color:#6ee7b7;">พร้อมใช้ 1/2 บัญชี · พบปัญหา 1 · ~4–5 เมล/ชม.</span>
              </div>
              <div style="font-size:10.5px;color:#fde68a;background:rgba(245,158,11,0.1);border:1px solid rgba(251,191,36,0.3);border-radius:7px;padding:6px 9px;margin-bottom:8px;">
                💡 เงื่อนไขบัญชีลูก Family Sharing: แชร์ iCloud+ แล้ว + บัญชีลูกเคย Sign in บน iPhone/iPad/Mac อย่างน้อย 1 ครั้ง + เปิด iCloud Mail และเข้าถึงข้อมูลบนเว็บ
              </div>
              <div style="display:flex;flex-direction:column;gap:6px;">
                <div style="padding:7px 10px;border-radius:8px;background:rgba(2,6,23,0.7);border:1px solid rgba(52,211,153,0.4);">
                  <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;">
                    <b style="font-size:11.5px;">🍎 บัญชี #1</b>
                    <span style="padding:1px 7px;border-radius:999px;font-size:10px;font-weight:700;background:rgba(16,185,129,0.22);color:#6ee7b7;">✅ พร้อมใช้งาน</span>
                    <span style="font-size:10px;color:#7dd3fc;">📬 main.user@icloud.com</span>
                  </div>
                </div>
                <div style="padding:7px 10px;border-radius:8px;background:rgba(2,6,23,0.7);border:1px solid rgba(245,158,11,0.55);">
                  <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;margin-bottom:4px;">
                    <b style="font-size:11.5px;">🍎 บัญชี #2</b>
                    <span style="padding:1px 7px;border-radius:999px;font-size:10px;font-weight:700;background:rgba(245,158,11,0.22);border:1px solid rgba(251,191,36,0.45);color:#fcd34d;">⚠️ Web-Only (ต้องเข้าเครื่อง Apple 1 ครั้ง)</span>
                  </div>
                  <div style="font-size:10px;color:#fcd34d;background:rgba(245,158,11,0.08);border:1px solid rgba(245,158,11,0.25);border-radius:6px;padding:4px 7px;">
                    ⚠️ บัญชีนี้เป็น iCloud Web-Only — ต้อง Sign in บน iPhone/iPad/Mac 1 ครั้ง + กดใช้พื้นที่ Family และเปิด iCloud Mail ก่อนจึงจะสร้างเมลได้ (สถานะไม่หลุดและถูกข้ามอัตโนมัติ)
                  </div>
                </div>
              </div>
            </div>
          `
        }
      ]
    },
    {
      version: 'v2.3.171',
      date: '2026-12-08 10:15',
      type: 'fix',
      title: 'แก้ปัญหาเควสอัตโนมัติค้างเมื่อไม่ได้เปิดหน้าต่างเกม พร้อมระบบฟื้นตัวหาเงินวาร์ปใกล้ค่าย และซิงค์ปาร์ตี้ยืนรอคูลดาวน์หนีบอสในค่าย',
      badge: 'BACKGROUND AUTO-QUEST FIX · BROKE RECOVERY · PARTY BOSS-DODGE SYNC',
      features: [
        'เพิ่มโหมดฟื้นตัวหาเงินวาร์ปอัตโนมัติ (ทั้งเล่นเดี่ยวและปาร์ตี้): เมื่อตัวละครอยู่ค่ายแต่เงินไม่พอค่าวาร์ปไปแมพไกลและไม่มีโพชันแดงหรือเพิ่งตายซ้ำระหว่างทาง บอทจะไม่เดินฝ่ามอนหลายแมพไปตาย แต่จะออกไปฟาร์มแมพใกล้ค่ายที่ปลอดภัยพร้อมเปิดเก็บของชั่วคราวจนมีเงินพอวาร์ปและเตรียมยา แล้วค่อยวาร์ปกลับแมพเป้าหมายหลักทันที',
        'เชื่อมสถานะหัวตี้ยืนรอคูลดาวน์ย้ายแชนแนลหนีบอสในค่ายให้ลูกตี้ทราบพร้อมกัน เพื่อให้ลูกตี้ยืนรอในค่ายกับหัวตี้จนย้ายแชนแนลเรียบร้อย แทนที่จะเดินหรือวาร์ปออกไปชนบอสตามลำพัง'
      ],
      fixes: [
        'แก้ปัญหาเควสอัตโนมัติ (ทั้งเปิดเองและตามแผน) ค้างหรือตัวละครยืนนิ่งเมื่อพับจอหรือเปิดซ้อนไว้ด้านหลัง พร้อมเร่งจังหวะการฮีลและบัฟของพระในพื้นหลังให้ตอบสนองทันทีไม่ดีเลย์',
        'แก้ปัญหาล็อกเก็บของไม่ทำงานชั่วคราวระหว่างฟื้นตัวหาเงินวาร์ป และป้องกันระบบปาร์ตี้ดึงสมาชิกที่กำลังฟาร์มหาเงินวาร์ปใกล้ค่ายกลับไปตายระหว่างทางก่อนมีเงินวาร์ปพอ'
      ]
    },
    {
      version: 'v2.3.170',
      date: '2026-12-08 09:30',
      type: 'feature',
      title: 'รองรับการเชื่อมต่อ iCloud+ หลายบัญชีพร้อมกัน (สูงสุด 6 บัญชี · Family Sharing) พร้อมระบบตุนอีเมลอัตโนมัติในพื้นหลังและแยกกล่องรับ OTP ตามเจ้าของเมล',
      badge: 'MULTI-ACCOUNT ICLOUD+ (1-6) · AUTO STOCKPILER · SMART OTP ROUTING',
      features: [
        'เพิ่มระบบจัดการบัญชี iCloud+ สูงสุด 6 ช่อง (เหมาะสำหรับแพ็กเกจ Family Sharing) โดยแต่ละช่องแยกหน้าต่างล็อกอินและคุกกี้อิสระ ไม่ชนกัน และบันทึกเซสชันไว้ต่อเนื่องแม้รีสตาร์ทโปรแกรม',
        'เพิ่มระบบตุนอีเมลอัตโนมัติในพื้นหลัง: เลือกเป้าหมายจำนวนเมลในคลัง (เช่น 30 / 50 / 100 / 200 เมล) และระยะห่างต่อบัญชี แล้วเปิดสวิตช์ทิ้งไว้ ระบบจะสลับสร้างจากทุกบัญชีที่เชื่อมต่อไว้อย่างต่อเนื่อง และหยุดพักเองเมื่อครบเป้า',
        'ระบบจดจำว่าอีเมลใดสร้างจากบัญชี iCloud+ ช่องไหน เมื่อจอเกมเบิกไปสมัครและรอรับรหัส OTP 6 หลัก ระบบจะวิ่งไปอ่านจากกล่องจดหมายของบัญชีเจ้าของโดยตรงทันที แม่นยำทั้งกล่อง Inbox และ Junk'
      ],
      fixes: [
        'แก้ปัญหาติดขีดจำกัดการสร้าง Hide My Email ต่อชั่วโมงเมื่อใช้เพียงบัญชีเดียว โดยหากบัญชีหนึ่งติดลิมิตชั่วคราว ระบบจะสลับไปสร้างจากบัญชีอื่นที่พร้อมใช้งานให้ทันทีโดยไม่หยุดชะงัก',
        'รองรับการย้ายข้อมูลบัญชี iCloud+ เดิมที่เชื่อมต่อไว้อยู่แล้วเข้าสู่ช่องบัญชีหลัก (#1) อัตโนมัติทันทีโดยไม่ต้องล็อกอินใหม่'
      ],
      uiPreviews: [
        {
          title: 'หน้าต่างจัดการ 1–6 บัญชี iCloud+ แยกอิสระ พร้อมแถบความคืบหน้าระบบตุนเมลอัตโนมัติ',
          img: 'assets/updates/ui_v23170_icloud_multi_stockpile.svg',
          mockupHtml: '<div style="background:#0b1220;border:1px solid rgba(129,140,248,.55);border-radius:10px;padding:12px;color:#e2e8f0;font-size:12px;"><div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;margin-bottom:8px;"><span style="font-weight:800;color:#c7d2fe;">🍎 iCloud+ สูงสุด 6 บัญชี + ตุนเมลอัตโนมัติ (v2.3.170)</span><span style="background:rgba(16,185,129,.22);border:1px solid rgba(52,211,153,.55);color:#6ee7b7;border-radius:999px;padding:2px 9px;font-weight:700;font-size:10.5px;">~20–30 เมล/ชม.</span></div><div style="display:grid;grid-template-columns:repeat(2,1fr);gap:6px;margin-bottom:8px;"><div style="background:#070d18;border:1px solid rgba(129,140,248,.42);border-radius:8px;padding:8px;"><div style="font-weight:800;color:#c7d2fe;font-size:11px;margin-bottom:3px;">👥 เพิ่มได้ 1–6 บัญชี Family</div><div style="font-size:10.5px;color:#cbd5e1;">แยกเซสชันอิสระทุกช่อง บัญชีไหนติดลิมิตระบบข้ามไปใช้อีกบัญชีให้ทันที</div></div><div style="background:#071b1a;border:1px solid rgba(52,211,153,.45);border-radius:8px;padding:8px;"><div style="font-weight:800;color:#6ee7b7;font-size:11px;margin-bottom:3px;">🔋 ตุนลงคลังอัตโนมัติ</div><div style="font-size:10.5px;color:#cbd5e1;">ตั้งเป้า 50–200 เมล ทยอยสร้างสะสมรอไว้ล่วงหน้า จอเกมเบิกใช้ 0 วินาที</div></div></div><div style="background:#0f172a;border:1px solid rgba(56,189,248,.42);border-radius:7px;padding:7px 10px;font-size:11px;color:#bae6fd;">✅ จับคู่เมลกับกล่องรับ OTP ของบัญชีเจ้าของอัตโนมัติทั้ง Inbox และ Junk</div></div>'
        }
      ]
    },
    {
      version: 'v2.3.169',
      date: '2026-12-08 08:55',
      type: 'fix',
      title: 'แก้ไขอาการบอทค้างหยุดนิ่งเมื่อหน้าต่างเกมถูกโปรแกรมอื่นหรือจออื่นบังทับ พร้อมแยกสถานะจอโดนบังออกจากจอที่พับลงแถบงานอย่างชัดเจน',
      badge: 'NO OCCLUDED FREEZE · FULL-SPEED BACKGROUND BOT · ALL SCREENS PROTECTED',
      features: [
        'แยกการตรวจจับระหว่างหน้าต่างเกมที่ถูกโปรแกรมอื่นบัง กับหน้าต่างที่ผู้เล่นสั่งพับเก็บลงแถบงานจริงออกจากกันอย่างชัดเจน เพื่อไม่ให้หน้าต่างที่แค่โดนบังถูกเข้าใจผิดว่าเป็นโหมดพับจอประหยัดไฟ',
        'ปรับตัวช่วยขับเคลื่อนจังหวะเกมในพื้นหลังให้พร้อมทำงานทันทีตั้งแต่เริ่มเปิดหน้าต่างใหม่ รีเฟรชหน้า รวมถึงอัปเดตให้หน้าต่างเกมที่เปิดค้างไว้อยู่แล้วครบทุกหน้า ตั้งแต่หน้าล็อกอิน สมัครไอดี หน้าเลือกตัวละคร ไปจนถึงในแมพฟาร์ม'
      ],
      fixes: [
        'แก้ปัญหาบอทหยุดเดิน หยุดตี หรือหยุดเก็บของเมื่อเปิดหลายหน้าต่างซ้อนกัน หรือสลับไปใช้งานโปรแกรมอื่นทับหน้าต่างเกม โดยยังคงทำงานเต็มความเร็วต่อเนื่องแม้ถูกบัง',
        'ป้องกันปัญหาตัวช่วยประหยัดพลังงานไม่ยอมติดตั้งลงบนหน้าต่างที่เปิดใช้งานอยู่แล้วขณะยังไม่เปิดโหมดพับจอ ทำให้ทุกหน้าต่างได้รับการป้องกันอาการค้างเหมือนกันทั้งหมด'
      ],
      uiPreviews: [
        {
          title: 'หน้าต่างเกมที่โดนบังยังบอทเต็มสปีดไม่ค้าง แยกชัดเจนจากหน้าต่างที่พับลงแถบงาน',
          img: 'assets/updates/ui_v23169_occluded_window_bot_fix.svg',
          mockupHtml: '<div style="background:#0b1220;border:1px solid rgba(52,211,153,.52);border-radius:10px;padding:12px;color:#e2e8f0;font-size:12px;"><div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;margin-bottom:8px;"><span style="font-weight:800;color:#6ee7b7;">⚡ บอททำงานเต็มสปีดแม้โดนจออื่นบัง (v2.3.169)</span><span style="background:rgba(16,185,129,.22);border:1px solid rgba(52,211,153,.55);color:#a7f3d0;border-radius:999px;padding:2px 9px;font-weight:700;font-size:10.5px;">✅ ไม่มีอาการค้าง</span></div><div style="display:grid;grid-template-columns:repeat(2,1fr);gap:6px;margin-bottom:8px;"><div style="background:#071b1a;border:1px solid rgba(52,211,153,.45);border-radius:8px;padding:8px;"><div style="font-weight:800;color:#6ee7b7;font-size:11px;margin-bottom:3px;">🪟 หน้าต่างโดนบัง (ไม่พับจอ)</div><div style="font-size:10.5px;color:#cbd5e1;">เดิน ตีมอน เก็บของ และสมัคร/เข้าเกมต่อเต็มความเร็ว ไม่มีหยุดชะงัก</div></div><div style="background:#070d18;border:1px solid rgba(129,140,248,.45);border-radius:8px;padding:8px;"><div style="font-weight:800;color:#c7d2fe;font-size:11px;margin-bottom:3px;">📥 พับลงแถบงานจริง</div><div style="font-size:10.5px;color:#cbd5e1;">แยกสถานะชัดเจน พับจอจริงจึงเข้าโหมดประหยัดซีพียูและกลับมาไวทันที</div></div></div><div style="background:#0f172a;border:1px solid rgba(56,189,248,.42);border-radius:7px;padding:7px 10px;font-size:11px;color:#bae6fd;">✅ รองรับทันทีทั้งหน้าต่างที่เปิดใหม่ รีเฟรช และหน้าต่างที่เปิดค้างอยู่แล้วทุกหน้า</div></div>'
        }
      ]
    },
    {
      version: 'v2.3.168',
      date: '2026-12-08 02:10',
      type: 'fix',
      title: 'แก้ไขอาการรายการจดหมาย iCloud+ ไม่อัปเดตเมื่อเปิดค้างไว้ที่หน้า iCloud+ หลัก ให้ซิงก์กล่องเมลสดใหม่ทุกครั้งและยืนยัน OTP ทันทีโดยไม่ต้องเข้าหน้า Mail',
      badge: 'ICLOUD LIVE MAILBOX SYNC · NO MAIL TAB NEEDED · INSTANT OTP POLL',
      features: [
        'เพิ่มคำสั่งบังคับซิงก์กล่องจดหมายล่าสุดกับเซิร์ฟเวอร์ iCloud โดยตรงในทุกรอบที่ตรวจสอบรหัส OTP ทำให้สามารถเปิดหน้าต่างทิ้งไว้ที่หน้าหลัก iCloud+ ได้ทันทีโดยไม่ต้องเปิดหน้าเว็บ Mail ค้างไว้',
        'ยกเลิกการจำข้อมูลตอบกลับเก่าขณะดึงรายการจดหมายและเนื้อหาเมล เพื่อให้อ่านรหัส OTP 6 หลักที่เพิ่งส่งเข้ามาได้แบบเรียลไทม์'
      ],
      fixes: [
        'แก้ปัญหาจดหมายยืนยันเข้า Junk แล้วแต่รายการจดหมายยังส่งผลเก่าค้างอยู่จนบอทไม่เห็นเมลใหม่ ทำให้สมัครหลายหน้าจอต่อเนื่องได้ราบรื่นทันที'
      ],
      uiPreviews: [
        {
          title: 'ซิงก์กล่องจดหมาย iCloud สดใหม่ทุกครั้ง — เปิดแค่หน้า iCloud+ หลักก็รับ OTP อัตโนมัติทันที',
          img: 'assets/updates/ui_v23168_icloud_live_sync_fix.svg',
          mockupHtml: '<div style="background:#0b1220;border:1px solid rgba(52,211,153,.5);border-radius:10px;padding:12px;color:#e2e8f0;font-size:12px;"><div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;margin-bottom:8px;"><span style="font-weight:800;color:#6ee7b7;">🔄 ซิงก์เมล iCloud สดทุกครั้ง (v2.3.168)</span><span style="background:rgba(16,185,129,.22);border:1px solid rgba(52,211,153,.55);color:#a7f3d0;border-radius:999px;padding:2px 9px;font-weight:700;font-size:10.5px;">✅ ไม่ต้องเปิดหน้า Mail</span></div><div style="background:#070d18;border:1px solid rgba(56,189,248,.4);border-radius:8px;padding:8px;font-size:11px;color:#cbd5e1;">เปิดค้างไว้ที่หน้าแรก iCloud+ และพับจอได้ทันที ระบบจะสั่งเช็กกล่องจดหมายล่าสุดจากเซิร์ฟเวอร์ iCloud แบบสดใหม่ทุกครั้ง เพื่อดึง OTP เข้าเกมทันทีที่เมลมาถึง</div></div>'
        }
      ]
    },
    {
      version: 'v2.3.167',
      date: '2026-12-08 01:55',
      type: 'fix',
      title: 'แก้ไขระบบดึงรหัส OTP อีเมล iCloud+ ให้สแกนกล่องจดหมายขยะ (Junk / Spam) ทุกครั้ง พร้อมขยายเวลาค้นหาย้อนหลัง 30 นาทีและจัดลำดับเมลเกมก่อนเสมอ',
      badge: 'ICLOUD JUNK & SPAM OTP SCAN · 30-MIN LOOKBACK · PRIORITY VERIFY EMAIL',
      features: [
        'อัปเกรดการอ่านกล่องจดหมาย iCloud+ ให้สแกนทั้งกล่องหลัก (Inbox) และกล่องจดหมายขยะ (Junk / Spam) ควบคู่กันทุกครั้ง ไม่พลาดรหัส OTP แม้จดหมายจากเกมจะถูกจัดเข้า Junk',
        'ขยายเวลาค้นหารหัส OTP ย้อนหลังเป็น 30 นาที และจัดลำดับเมลยืนยันจาก Night Camp ขึ้นมาดึงเนื้อหาก่อนเสมอ เพื่อให้พบรหัสยืนยันล่าสุดได้ทันที'
      ],
      fixes: [
        'แก้ปัญหาระบบข้ามการตรวจกล่อง Junk เมื่อพบจดหมายต้อนรับใน Inbox ที่มีคำใกล้เคียง ทำให้บอทสามารถดึงรหัสยืนยัน 6 หลักที่อยู่ในกล่อง Junk มากรอกเข้าเกมได้สำเร็จทันที',
        'ล้างอักขระซ่อนที่ติดมากับข้อความจดหมายให้สะอาดก่อนดึงรหัส OTP 6 หลัก ลดอาการอ่านรหัสผิดพลาด'
      ],
      uiPreviews: [
        {
          title: 'อ่านรหัส OTP จากทั้งกล่อง Inbox และ Junk พร้อมกันทุกครั้ง + ย้อนหลัง 30 นาที',
          img: 'assets/updates/ui_v23167_icloud_junk_otp_fix.svg',
          mockupHtml: '<div style="background:#0b1220;border:1px solid rgba(52,211,153,.5);border-radius:10px;padding:12px;color:#e2e8f0;font-size:12px;"><div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;margin-bottom:8px;"><span style="font-weight:800;color:#6ee7b7;">📬 สแกน OTP ครบทั้ง Inbox + Junk ทุกครั้ง (v2.3.167)</span><span style="background:rgba(16,185,129,.22);border:1px solid rgba(52,211,153,.55);color:#a7f3d0;border-radius:999px;padding:2px 9px;font-weight:700;font-size:10.5px;">✅ อ่านเข้า Junk อัตโนมัติ</span></div><div style="display:grid;grid-template-columns:repeat(2,1fr);gap:6px;margin-bottom:8px;"><div style="background:#070d18;border:1px solid rgba(56,189,248,.4);border-radius:8px;padding:8px;"><div style="font-weight:800;color:#7dd3fc;font-size:11px;margin-bottom:3px;">📥 Inbox + 🗑️ Junk พร้อมกัน</div><div style="font-size:10.5px;color:#cbd5e1;">ตรวจสอบทั้งกล่องหลักและกล่อง Junk / Spam ทุกครั้งไม่มีข้าม</div></div><div style="background:#070d18;border:1px solid rgba(16,185,129,.42);border-radius:8px;padding:8px;"><div style="font-weight:800;color:#6ee7b7;font-size:11px;margin-bottom:3px;">⏱️ ย้อนหลัง 30 นาทีเต็ม</div><div style="font-size:10.5px;color:#cbd5e1;">จัดลำดับเมลเกมก่อนเสมอ พร้อมดึงรหัสล่าสุดที่ส่งเข้ามารอกรอกเข้าเกมทันที</div></div></div><div style="background:#0f172a;border:1px solid rgba(52,211,153,.4);border-radius:7px;padding:7px 10px;font-size:11px;color:#a7f3d0;">✅ ยืนยัน OTP 6 หลักจาก iCloud+ Hide My Email ได้สำเร็จแม้อีเมลเข้า Junk</div></div>'
        }
      ]
    },
    {
      version: 'v2.3.166',
      date: '2026-12-08 01:45',
      type: 'fix',
      title: 'แก้ไขระบบอ่านรหัส OTP 6 หลักจากหน้าเว็บ iCloud Mail อัตโนมัติ พร้อมแจ้งเตือนปลายทางส่งต่ออีเมล (Forward to) และค้นหาในกล่องจดหมายขยะสำรอง',
      badge: 'ICLOUD OTP WEB READER FIX · JUNK FALLBACK · FORWARD-TO ALERT BANNER',
      features: [
        'เพิ่มการตรวจจับที่อยู่ปลายทางส่งต่ออีเมล (Forward to) ของ Hide My Email อัตโนมัติ พร้อมแถบแจ้งเตือนแนะนำวิธีตั้งค่าในหน้าตั้งค่า iCloud+ เมื่อระบบพบว่าเมลถูกส่งต่อไปยังกล่องนอกเหนือจาก @icloud.com โดยยังไม่ได้ตั้งค่ารับอีเมลอัตโนมัติ',
        'เพิ่มการค้นหารหัส OTP สำรองในกล่องจดหมายขยะ (Junk) อัตโนมัติ และระบบแบ่งปันข้อมูลการดึงกล่องเมลชั่วคราวเพื่อลดการทำงานซ้ำเมื่อสมัครหลายหน้าจอพร้อมกัน',
        'ปรับปรุงระบบอัปเดตตัวจัดการให้รองรับการตรวจสอบและป้องกันการถอยหลังเวอร์ชันระหว่างการทดสอบ'
      ],
      fixes: [
        'แก้ปัญหาระบบไม่กรอกรหัส OTP 6 หลักอัตโนมัติเมื่อเปิดรับจดหมายจากหน้าเว็บ iCloud Mail โดยปรับวิธีเปิดกล่องขาเข้า ดึงเนื้อหาจดหมายฉบับเต็ม และอ่านรหัสผู้รับตรงตัวจากหัวจดหมายให้ครบถ้วน',
        'แก้ปัญหาเมื่อใช้อีเมลซ่อนตัวที่ส่งต่อเข้าเมลปลายทางคนละกล่องแล้วระบบรอเงียบ เปลี่ยนเป็นแสดงคำแนะนำชัดเจนทันทีว่าต้องสลับปลายทางหรือตั้งค่ากล่องรับอีเมล'
      ],
      uiPreviews: [
        {
          title: 'อ่านรหัส OTP 6 หลักจาก iCloud Mail Web สำเร็จ + แถบแจ้งเตือนปลายทางส่งต่ออีเมลอัตโนมัติ',
          img: 'assets/updates/ui_v23166_icloud_otp_webinbox.svg',
          mockupHtml: '<div style="background:#0b1220;border:1px solid rgba(52,211,153,.48);border-radius:10px;padding:12px;color:#e2e8f0;font-size:12px;"><div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;margin-bottom:8px;"><span style="font-weight:800;color:#6ee7b7;">🍎 อัปเกรดระบบอ่าน OTP จาก iCloud Mail Web (v2.3.166)</span><span style="background:rgba(16,185,129,.2);border:1px solid rgba(52,211,153,.55);color:#a7f3d0;border-radius:999px;padding:2px 9px;font-weight:700;font-size:10.5px;">✅ ยืนยัน OTP อัตโนมัติ</span></div><div style="display:grid;grid-template-columns:repeat(2,1fr);gap:6px;margin-bottom:8px;"><div style="background:#070d18;border:1px solid rgba(56,189,248,.4);border-radius:8px;padding:8px;"><div style="font-weight:800;color:#7dd3fc;font-size:11px;margin-bottom:3px;">📬 อ่านเมลฉบับเต็ม &amp; Junk</div><div style="font-size:10.5px;color:#cbd5e1;">ดึงหัวจดหมายผู้รับแท้จริง + เนื้อหาอีเมลยืนยัน และค้นหาในกล่อง Junk สำรองให้อัตโนมัติ</div></div><div style="background:#1a1207;border:1px solid rgba(245,158,11,.5);border-radius:8px;padding:8px;"><div style="font-weight:800;color:#fcd34d;font-size:11px;margin-bottom:3px;">⚠️ แจ้งเตือน Forward to ชัดเจน</div><div style="font-size:10.5px;color:#fde68a;">พบปลายทางเป็น Gmail ที่ยังไม่ได้ตั้ง IMAP จะขึ้นแนะนำวิธีสลับเป็น @icloud.com ทันที</div></div></div><div style="background:#0f172a;border:1px solid rgba(129,140,248,.42);border-radius:7px;padding:7px 10px;font-size:11px;color:#c7d2fe;">✅ ดึงรหัส OTP 6 หลักเข้าเกมอัตโนมัติ รวดเร็ว และไม่ปะปนข้ามจอ</div></div>'
        }
      ]
    },
    {
      version: 'v2.3.165',
      date: '2026-12-08 01:20',
      type: 'fix',
      title: 'แก้ไขปัญหาสร้างและดึงรายชื่อเมล iCloud+ Hide My Email ล้มเหลว พร้อมเพิ่มคู่มือตั้งค่ารับ OTP สำหรับ Gmail และ iCloud Mail ในหน้าเดียว',
      badge: 'ICLOUD+ CONNECTION FIX · SMOOTH ALIAS CREATE & SYNC · DUAL INBOX GUIDE',
      features: [
        'ปรับปรุงคู่มือตั้งค่ากล่องรับรหัส OTP ในหน้าตั้งค่า iCloud+ ให้แสดงขั้นตอนชัดเจนครบทั้ง 2 แบบ: สำหรับเมลปลายทาง @gmail.com (ใช้รหัส Google App Password 16 หลัก) และ @icloud.com (ใช้ App-Specific Password จาก account.apple.com)',
        'รองรับการตรวจจับที่อยู่รับ-ส่งของระบบเมล iCloud+ ให้ครบถ้วนยิ่งขึ้น ทั้งรายการอีเมลซ่อนตัวและข้อมูลกล่องอีเมลปลายทางที่ผูกไว้'
      ],
      fixes: [
        'แก้ปัญหากดปุ่ม "ทดสอบสร้าง Alias ใหม่ 1 เมล" หรือ "ดึงรายชื่อเมล Hide My Email เข้าคลัง" แล้วขึ้นข้อความเชื่อมต่อล้มเหลว โดยปรับรูปแบบการส่งคำขอให้เชื่อมต่อกับ iCloud+ ได้ตรงและผ่านฉลุยในครั้งเดียว',
        'แก้ปัญหาการอ่านจดหมาย OTP สำรองจากหน้าเว็บ iCloud Mail ให้เชื่อมต่อกับที่อยู่เซิร์ฟเวอร์มาตรฐานได้ถูกต้อง ไม่มีปัญหาพอร์ตค้างติดท้ายลิงก์'
      ],
      uiPreviews: [
        {
          title: 'แก้ไขการเชื่อมต่อ iCloud+ Hide My Email ผ่านฉลุย + คู่มือตั้งค่ากล่องรับ OTP ทั้ง Gmail และ iCloud Mail',
          img: 'assets/updates/ui_v23165_icloud_cors_fix.svg',
          mockupHtml: '<div style="background:#0b1220;border:1px solid rgba(52,211,153,.48);border-radius:10px;padding:12px;color:#e2e8f0;font-size:12px;"><div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;margin-bottom:8px;"><span style="font-weight:800;color:#6ee7b7;">🍎 แก้ไขเชื่อมต่อ iCloud+ Hide My Email &amp; คู่มือรับ OTP (v2.3.165)</span><span style="background:rgba(16,185,129,.2);border:1px solid rgba(52,211,153,.55);color:#a7f3d0;border-radius:999px;padding:2px 9px;font-weight:700;font-size:10.5px;">✅ เชื่อมต่อตรงผ่านทันที</span></div><div style="display:grid;grid-template-columns:repeat(2,1fr);gap:6px;margin-bottom:8px;"><div style="background:#070d18;border:1px solid rgba(56,189,248,.38);border-radius:8px;padding:8px;"><div style="font-weight:800;color:#7dd3fc;font-size:11px;margin-bottom:3px;">📧 กล่องปลายทาง @gmail.com</div><div style="font-size:10.5px;color:#cbd5e1;">เลือก Gmail + กรอกเมล Gmail และ Google App Password 16 หลักจาก myaccount.google.com/apppasswords</div></div><div style="background:#070d18;border:1px solid rgba(129,140,248,.42);border-radius:8px;padding:8px;"><div style="font-weight:800;color:#c7d2fe;font-size:11px;margin-bottom:3px;">🍎 กล่องปลายทาง @icloud.com</div><div style="font-size:10.5px;color:#cbd5e1;">เลือก iCloud Mail + กรอก Apple ID และ App-Specific Password 16 หลักจาก account.apple.com</div></div></div><div style="background:#0f172a;border:1px solid rgba(52,211,153,.4);border-radius:7px;padding:7px 10px;font-size:11px;color:#a7f3d0;">✅ กดทดสอบสร้างเมลใหม่ ดึงรายชื่อเมล และอ่านรหัส OTP จากหน้าเว็บ iCloud+ ได้เสถียรกว่าเดิม</div></div>'
        }
      ]
    },
    {
      version: 'v2.3.164',
      date: '2026-12-08 01:00',
      type: 'major',
      title: 'เพิ่มระบบสมัครเมลที่ 3: iCloud+ Hide My Email (@icloud.com ส่วนตัว ไม่ซ้ำ 100%) พร้อมคลังเมล สร้าง Alias อัตโนมัติ และอ่านรหัส OTP 6 หลักเข้ากล่องเดียว',
      badge: 'ICLOUD+ HIDE MY EMAIL · PERSONAL @ICLOUD.COM POOL · SINGLE-INBOX AUTO OTP',
      features: [
        'เพิ่มตัวเลือก "ระบบที่ 3: iCloud+ Hide My Email (แนะนำ · ไม่ซ้ำ 100%)" ในหน้าตั้งค่าระบบสมัครเมล & รับรหัส OTP พร้อมป้ายสถานะ iCloud 🍎 บนแถบเมนูตั้งค่า',
        'รองรับทั้งการวางรายชื่ออีเมล @icloud.com / @me.com / @mac.com เข้าคลังส่วนตัว (ตัดซ้ำให้อัตโนมัติ) และการกดเชื่อมต่อเว็บ iCloud+ เพื่อดึงรายชื่อหรือสร้างเมล Hide My Email ใหม่อัตโนมัติเมื่อคลังหมด',
        'เพิ่มระบบอ่านรหัส OTP 6 หลักอัตโนมัติแบบกล่องเดียว (รองรับทั้ง iCloud Mail และ Gmail Forward ด้วย App-Specific Password หรืออ่านจากเว็บ iCloud Mail สำรอง) พร้อมคัดแยกตามอีเมลผู้รับตรงตัวไม่ปะปนข้ามจอ'
      ],
      fixes: [
        'ปรับหน้าต่างตั้งค่าระบบสมัครเมลให้แสดงเฉพาะช่องตั้งค่าของระบบที่กำลังเลือกใช้ (Outlook / SmailPro / iCloud+) ช่วยให้หน้าจอเป็นระเบียบและตั้งค่าง่ายขึ้น',
        'ป้องกันการขึ้นแบนเนอร์แจ้งเตือนหลุดเซสชันของ SmailPro โดยไม่จำเป็นเมื่อผู้เล่นเลือกใช้งานระบบ iCloud+ Hide My Email และส่งข้อความยืนยันอีเมลสำเร็จเข้าบัญชีอย่างถูกต้อง'
      ],
      uiPreviews: [
        {
          title: 'หน้าต่างตั้งค่าระบบสมัครเมล 3 ระบบ & ระบบ iCloud+ Hide My Email พร้อมคลังเมลและอ่าน OTP อัตโนมัติ',
          img: 'assets/updates/ui_v23164_icloud_hide_my_email.svg',
          mockupHtml: '<div style="background:#0b1220;border:1px solid rgba(129,140,248,.5);border-radius:10px;padding:12px;color:#e2e8f0;font-size:12px;"><div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;margin-bottom:8px;"><span style="font-weight:800;color:#c7d2fe;">🍎 ระบบที่ 3: iCloud+ Hide My Email (v2.3.164)</span><span style="background:rgba(99,102,241,.24);border:1px solid rgba(129,140,248,.55);color:#e0e7ff;border-radius:999px;padding:2px 9px;font-weight:700;font-size:10.5px;">แนะนำ · ไม่ซ้ำ 100%</span></div><div style="display:grid;grid-template-columns:repeat(3,1fr);gap:6px;margin-bottom:8px;"><div style="background:#070d18;border:1px solid rgba(129,140,248,.42);border-radius:8px;padding:8px;"><div style="font-weight:800;color:#c7d2fe;font-size:11px;margin-bottom:3px;">🍎 3 ระบบเลือกใช้งาน</div><div style="font-size:10.5px;color:#cbd5e1;">สลับใช้ Outlook / SmailPro / iCloud+ Hide My Email ได้ในหน้าเดียว</div></div><div style="background:#070d18;border:1px solid rgba(56,189,248,.38);border-radius:8px;padding:8px;"><div style="font-weight:800;color:#7dd3fc;font-size:11px;margin-bottom:3px;">📦 คลังเมล + สร้างอัตโนมัติ</div><div style="font-size:10.5px;color:#cbd5e1;">วางเมล @icloud.com เข้าคลังหรือเชื่อมเว็บ iCloud+ ดึง/สร้างใหม่อัตโนมัติ</div></div><div style="background:#070d18;border:1px solid rgba(52,211,153,.38);border-radius:8px;padding:8px;"><div style="font-weight:800;color:#6ee7b7;font-size:11px;margin-bottom:3px;">📬 รับ OTP 6 หลักกล่องเดียว</div><div style="font-size:10.5px;color:#cbd5e1;">อ่านรหัสจากกล่องรับหลักตรงผู้รับ 100% กรอกเข้าเกมอัตโนมัติทันที</div></div></div><div style="background:#0f172a;border:1px solid rgba(129,140,248,.42);border-radius:7px;padding:7px 10px;font-size:11px;color:#c7d2fe;">✅ ใช้เมล @icloud.com ส่วนตัวสะอาด ไม่แย่งเมลกับใคร และลดปัญหาถูกปฏิเสธตอนสมัครไอดีหลายจอ</div></div>'
        }
      ]
    },
    {
      version: 'v2.3.163',
      date: '2026-12-07 23:55',
      type: 'fix',
      title: 'อัปเกรดระบบสมัครไอดีอัตโนมัติ: ล้างอีเมลที่ถูกปฏิเสธสะอาด ปิดการเชื่อมต่อค้างก่อนสลับเซสชันผู้มาเยือน และพัก 8 วิแล้วลองใหม่ไม่ค้างถาวร',
      badge: 'CLEAN SIGNUP RESET · GUEST SESSION ROTATION · NO PERMANENT HALT',
      features: [
        'เมื่อสลับเซสชันผู้มาเยือนระหว่างขั้นตอนสมัคร ระบบจะตัดการเชื่อมต่อเก่าที่ค้างออกให้สะอาดก่อนขอสิทธิ์ผู้มาเยือนใหม่ทุกครั้ง ช่วยลดโอกาสรับเซสชันค้างจากรอบก่อน',
        'เพิ่มระบบพักคูลดาวน์อัตโนมัติ 8 วินาทีเมื่อเซสชันสมัครขัดข้องต่อเนื่องครบ 4 รอบ แล้วรีเซ็ตตัวนับและเริ่มขอเซสชันใหม่ให้อัตโนมัติแทนการหยุดค้างถาวร',
        'เพิ่มการล้างอีเมลที่ระบบไม่รองรับหรือถูกปฏิเสธออกจากช่องกรอกอย่างหมดจด พร้อมคำแนะนำโดเมนที่เกมรองรับ (Gmail และ iCloud) บนหน้าสมัครให้ชัดเจนยิ่งขึ้น'
      ],
      fixes: [
        'แก้ปัญหาหน้าจอสมัครสมาชิกค้างหยุดทำงานถาวรหลังหมุนเปลี่ยนเซสชันผู้มาเยือนครบ 4 ครั้งเมื่อเซิร์ฟเวอร์ตอบกลับข้อผิดพลาดชั่วคราว',
        'แก้ปัญหาการสลับเซสชันผู้มาเยือนที่ยังใช้การเชื่อมต่อเก่าค้างอยู่จนส่งคำขอรับรหัส OTP รอบใหม่ไม่ผ่านต่อเนื่อง',
        'แก้ปัญหาอีเมลเดิมที่ถูกปฏิเสธยังค้างอยู่ในขั้นตอนถัดไป ป้องกันการวนส่งซ้ำอีเมลที่ใช้ไม่ได้'
      ],
      uiPreviews: [
        {
          title: 'สรุปการปรับปรุง v2.3.163: ล้างอีเมลไม่ผ่านสะอาด · สลับเซสชันผู้มาเยือนนิ่ง · พัก 8 วิแล้วลองใหม่อัตโนมัติ',
          img: 'assets/updates/ui_v23163_signup_clean_reset.svg',
          mockupHtml: '<div style="background:#0b1220;border:1px solid rgba(56,189,248,.42);border-radius:10px;padding:12px;color:#e2e8f0;font-size:12px;"><div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;margin-bottom:8px;"><span style="font-weight:800;color:#7dd3fc;">🧹 รีเซ็ตสมัครไอดีสะอาด &amp; สลับเซสชันผู้มาเยือน (v2.3.163)</span><span style="background:rgba(16,185,129,.16);border:1px solid rgba(52,211,153,.45);color:#6ee7b7;border-radius:999px;padding:2px 9px;font-weight:700;font-size:10.5px;">✨ ไม่ค้างถาวร</span></div><div style="display:grid;grid-template-columns:repeat(3,1fr);gap:6px;margin-bottom:8px;"><div style="background:#070d18;border:1px solid rgba(56,189,248,.35);border-radius:8px;padding:8px;"><div style="font-weight:800;color:#7dd3fc;font-size:11px;margin-bottom:3px;">📧 ล้างอีเมลไม่ผ่าน</div><div style="font-size:10.5px;color:#cbd5e1;">เคลียร์อีเมลที่ถูกปฏิเสธและรหัสค้างหน้าต่างทันที พร้อมสุ่มใหม่สะอาด</div></div><div style="background:#070d18;border:1px solid rgba(52,211,153,.35);border-radius:8px;padding:8px;"><div style="font-weight:800;color:#6ee7b7;font-size:11px;margin-bottom:3px;">🔄 ตัดเชื่อมต่อค้าง + พัก 8 วิ</div><div style="font-size:10.5px;color:#cbd5e1;">ปิดช่องทางเก่าก่อนสลับเซสชันผู้มาเยือน และพัก 8 วิแล้วลองใหม่ไม่ค้างถาวร</div></div><div style="background:#070d18;border:1px solid rgba(251,191,36,.35);border-radius:8px;padding:8px;"><div style="font-weight:800;color:#fde68a;font-size:11px;margin-bottom:3px;">📮 แจ้งเตือน Gmail / iCloud</div><div style="font-size:10.5px;color:#cbd5e1;">ระบุโดเมนที่ระบบรองรับชัดเจน ลดการลองกรอกอีเมลที่ใช้ไม่ได้</div></div></div><div style="background:#0f172a;border:1px solid rgba(52,211,153,.38);border-radius:7px;padding:7px 10px;font-size:11px;color:#a7f3d0;">✅ สมัครหลายจอพร้อมกันไหลลื่น ไม่ติดค้างหน้าล็อกอินแม้เจอจังหวะเซสชันขัดข้องชั่วคราว</div></div>'
        }
      ]
    },
    {
      version: 'v2.3.162',
      date: '2026-12-07 23:30',
      type: 'major',
      title: 'เพิ่มความเร็วหน้าจัดการแบบทันใจ ลดภาระเครื่องเมื่อเปิดหลายสิบจอ พร้อมปรับปรุงระบบพับหน้าจอและสมัครเมล SmailPro',
      badge: 'FAST MANAGER RESPONSE · LOW-CPU STABILITY · SMAILPRO RELIABILITY',
      features: [
        'ปรับปรุงปุ่มเริ่มบอท หยุดบอท และลบโปรไฟล์ให้ตอบสนองบนการ์ดทันทีหลังสั่งงาน ไม่ต้องรอจังหวะรีเฟรชรอบถัดไป และลดการทำงานเบื้องหลังของหน้าต่างที่ไม่ได้เปิดใช้งานหรือพับแท็บไว้',
        'อัปเกรดการแสดงผลการ์ดหน้าจอให้ปรับปรุงเฉพาะการ์ดที่มีข้อมูลเปลี่ยนจริง ช่วยให้เลื่อนดูและคลิกสั่งงานขณะเปิดหลายสิบจอได้ลื่นขึ้นอย่างชัดเจน',
        'ปรับปุ่มพับหน้าจอบนแถบเครื่องมือให้ฉลาดขึ้น: เมื่อมีบางจอถูกเปิดค้างไว้ ปุ่มจะแสดงเป็น "พับจอที่เหลือ (พับอยู่ X/Y จอ)" และคลิกเพื่อพับจอที่เหลือให้ครบ ส่วนการกางทุกจอยังใช้ปุ่มจัดเรียงหน้าต่างได้ตลอด'
      ],
      fixes: [
        'ลดการใช้ CPU ขณะเปิดเกมหลายจอพร้อมกัน โดยหยุดวาดภาพซ้ำบนหน้าโหลดเกมและลดการตรวจจับหน้าจอที่ซ้ำซ้อน รวมถึงป้องกันไม่ให้ระบบพับจอและโหมดประหยัดการ์ดจอทำงานขัดกันเอง',
        'แก้ปัญหาจอบนหน้าเลือกเซิร์ฟเวอร์ผู้มาเยือนค้างแสดงข้อความรอคิวดึงเมล SmailPro ต่อเนื่องโดยไม่ยอมเข้าหน้าสมัครไอดี',
        'แก้ปัญหาระบบดึงอีเมลจาก SmailPro อ่านชื่ออีเมลยาวไม่ครบ (กรณีหน้าเว็บแสดงจุดไข่ปลา ...) และเพิ่มการเคลียร์รายการอีเมลเก่าอัตโนมัติก่อนเต็มโควตา 20 กล่อง'
      ],
      uiPreviews: [
        {
          title: 'สรุปการอัปเกรด v2.3.162: หน้าจัดการตอบสนองทันที · พับจอประหยัด CPU เสถียร · สมัครเมล SmailPro แม่นยำ',
          img: 'assets/updates/ui_v23162_speed_stability_smailpro.svg',
          mockupHtml: '<div style="background:#0b1220;border:1px solid rgba(56,189,248,.42);border-radius:10px;padding:12px;color:#e2e8f0;font-size:12px;"><div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;margin-bottom:8px;"><span style="font-weight:800;color:#7dd3fc;">⚡ ความเร็วหน้าจัดการ · พับจอเสถียร · สมัครเมลแม่นยำ (v2.3.162)</span><span style="background:rgba(16,185,129,.16);border:1px solid rgba(52,211,153,.45);color:#6ee7b7;border-radius:999px;padding:2px 9px;font-weight:700;font-size:10.5px;">🚀 ลื่นกว่าเดิม</span></div><div style="display:grid;grid-template-columns:repeat(3,1fr);gap:6px;margin-bottom:8px;"><div style="background:#070d18;border:1px solid rgba(56,189,248,.35);border-radius:8px;padding:8px;"><div style="font-weight:800;color:#7dd3fc;font-size:11px;margin-bottom:3px;">⚡ สั่งงานลื่นทันใจ</div><div style="font-size:10.5px;color:#cbd5e1;">เริ่ม/หยุด/ลบการ์ดเห็นผลทันที พร้อมปุ่ม "พับจอที่เหลือ (X/Y จอ)"</div></div><div style="background:#070d18;border:1px solid rgba(52,211,153,.35);border-radius:8px;padding:8px;"><div style="font-weight:800;color:#6ee7b7;font-size:11px;margin-bottom:3px;">🧊 ประหยัด CPU นิ่งขึ้น</div><div style="font-size:10.5px;color:#cbd5e1;">ตัดการวาดภาพหน้าโหลดเกมและลดงานซ้ำซ้อนเวลาพับจอหลายสิบจอ</div></div><div style="background:#070d18;border:1px solid rgba(251,191,36,.35);border-radius:8px;padding:8px;"><div style="font-weight:800;color:#fde68a;font-size:11px;margin-bottom:3px;">📧 SmailPro ครบถ้วน</div><div style="font-size:10.5px;color:#cbd5e1;">อ่านอีเมลตัวเต็มไม่ขาด ... และลบเมลเก่าก่อนติดโควตา 20/20</div></div></div><div style="background:#0f172a;border:1px solid rgba(52,211,153,.38);border-radius:7px;padding:7px 10px;font-size:11px;color:#a7f3d0;">✅ รองรับการเปิดฟาร์ม 50–80 จอพร้อมกันได้อย่างลื่นไหล ไม่ค้างเวลาสั่งงาน</div></div>'
        }
      ]
    },
    {
      version: 'v2.3.161',
      date: '2026-12-07 22:45',
      type: 'major',
      title: 'เพิ่มระบบสุ่มแนวทางการอัป Stat / Skill / ตำแหน่งปุ่มลัด และจังหวะดองแต้มแยกตามแต่ละตัวละคร (เป้าหมายปลายทางเหมือนเดิม 100%)',
      badge: 'PER-CHARACTER BUILD HUMANIZER · UNIQUE PATHS · SAME ENDGOAL',
      features: [
        'เพิ่มเมนู "สุ่มแนวทางอัป Plan" ในเมนูตั้งค่าและหน้าจัดการแผน พร้อมปุ่มสถานะ (ปิด / เบา / กลาง / สูง) และสวิตช์แยก 4 ส่วน ได้แก่ สุ่มลำดับ Stat, สุ่มลำดับ Skill, สุ่มตำแหน่งปุ่ม Hotkey ด้านล่าง และสุ่มจังหวะดองแต้มอัป',
        'เมื่อใช้ Plan เดียวกันหลายจอ แต่ละตัวละครจะกระจายลำดับการอัปสเตตัส สกิล (โดยยังเรียงตามเงื่อนไขสกิลและช่วงอาชีพอย่างถูกต้อง) รวมถึงจัดเรียงปุ่มลัด (q e r f 3 4 5 6) และเว้นจังหวะอัปแต้มให้แตกต่างกันตามธรรมชาติของแต่ละตัวละคร และสุ่มใหม่ให้อัตโนมัติเมื่อ Renew ตัวละคร',
        'เพิ่มหน้าต่าง "ดูตัวอย่าง 3 ตัวละคร" ในเมนูตั้งค่าเพื่อเปรียบเทียบลำดับ Stat, Skill, แถวปุ่มลัด และจังหวะการอัปของ 3 ตัวละครจากแผนเดียวกันได้ทันทีก่อนบันทึก',
        'เพิ่มตัวเลือกเฉพาะแผนในหน้าแก้ไขแผน (ตามค่าหลัก / บังคับสุ่ม / เรียงเป๊ะตามแผน) และปุ่ม "สุ่มผังสกิลใหม่" ในหน้าเลือกแผนรายจอสำหรับปรับแนวทางของตัวละครนั้นทันที'
      ],
      fixes: [
        'ปรับปรุงระบบจัดเรียงช่องสกิลแถวล่างและจังหวะอัปแต้มหลังเปลี่ยนอาชีพหรือรีเซ็ตสเตตัส/สกิลให้ยังใช้งานได้ทันที ไม่ปล่อยให้ตัวละครขาดสกิลกลางคัน'
      ],
      uiPreviews: [
        {
          title: 'สุ่มแนวทางอัป Plan รายตัวละคร: 1 แผนแตกเป็นลำดับ Stat / Skill / ปุ่มลัดที่ต่างกันแต่จบเป้าหมายเดียวกัน',
          img: 'assets/updates/ui_v23161_plan_build_humanizer.svg',
          mockupHtml: '<div style="background:#0b1220;border:1px solid rgba(56,189,248,.42);border-radius:10px;padding:12px;color:#e2e8f0;font-size:12px;"><div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;margin-bottom:8px;"><span style="font-weight:800;color:#7dd3fc;">🎲 สุ่มแนวทางอัป Plan รายตัวละคร (ระดับ: กลาง)</span><span style="background:rgba(16,185,129,.16);border:1px solid rgba(52,211,153,.45);color:#6ee7b7;border-radius:999px;padding:2px 9px;font-weight:700;font-size:10.5px;">🎯 เป้าหมายปลายทางเดียวกัน 100%</span></div><div style="display:grid;grid-template-columns:repeat(3,1fr);gap:6px;margin-bottom:8px;"><div style="background:#070d18;border:1px solid rgba(56,189,248,.35);border-radius:8px;padding:7px;"><div style="font-weight:800;color:#7dd3fc;font-size:11px;margin-bottom:3px;">ตัวละคร 1</div><div style="font-size:10.5px;color:#cbd5e1;">Stat: DEX+5 ➔ AGI+4</div><div style="font-size:10.5px;color:#e9d5ff;">Skill: เบิ้ล ➔ นก ➔ เหยี่ยว</div><div style="font-size:10px;color:#94a3b8;margin-top:2px;">ปุ่ม: q·e·r·f · พัก 6–14วิ</div></div><div style="background:#070d18;border:1px solid rgba(251,191,36,.35);border-radius:8px;padding:7px;"><div style="font-weight:800;color:#fde68a;font-size:11px;margin-bottom:3px;">ตัวละคร 2</div><div style="font-size:10.5px;color:#cbd5e1;">Stat: AGI+6 ➔ DEX+4</div><div style="font-size:10.5px;color:#e9d5ff;">Skill: เหยี่ยว ➔ ฝน ➔ เบิ้ล</div><div style="font-size:10px;color:#94a3b8;margin-top:2px;">ปุ่ม: e·q·f·3 · พัก 4–12วิ</div></div><div style="background:#070d18;border:1px solid rgba(52,211,153,.35);border-radius:8px;padding:7px;"><div style="font-weight:800;color:#6ee7b7;font-size:11px;margin-bottom:3px;">ตัวละคร 3</div><div style="font-size:10.5px;color:#cbd5e1;">Stat: DEX+3 ➔ AGI+5</div><div style="font-size:10.5px;color:#e9d5ff;">Skill: นก ➔ เบิ้ล ➔ ดัก</div><div style="font-size:10px;color:#94a3b8;margin-top:2px;">ปุ่ม: f·r·q·4 · พัก 8–18วิ</div></div></div><div style="background:#0f172a;border:1px solid rgba(52,211,153,.38);border-radius:7px;padding:7px 10px;font-size:11px;color:#a7f3d0;">✅ กดปุ่ม "ดูตัวอย่าง 3 ตัวละคร" เพื่อเทียบผลลัพธ์จริงและส่งคำสั่งให้ทุกจอออนไลน์ทันที</div></div>'
        }
      ]
    },
    {
      version: 'v2.3.160',
      date: '2026-12-07 22:15',
      type: 'fix',
      title: 'ลดการเด้งเตือน "เชื่อมต่อช้า" ที่ไม่จำเป็นเวลาสลับหน้าต่างหรือพับจอหลายสิบจอ พร้อมเพิ่มปุ่มกดปิดแถบเตือน',
      badge: 'SMART CONNECTION WATCHDOG · ZERO FALSE ALARMS',
      features: [
        'ปรับเกณฑ์ตรวจจับการเชื่อมต่อช้าให้เหมาะสมกับการเปิดหลายสิบหน้าต่าง (25 วินาที) พร้อมช่วงพัก 12 วินาทีเมื่อสลับหน้าต่างกลับมา เพื่อไม่ให้เด้งเตือนระหว่างกำลังดึงข้อมูลรอบใหม่',
        'เพิ่มปุ่ม "✕" บนแถบแจ้งเตือนการเชื่อมต่อ เพื่อให้กดซ่อนแถบได้ทันทีหากบังปุ่มด้านบนหน้าจอ'
      ],
      fixes: [
        'แก้ปัญหาแถบสีส้ม "เชื่อมต่อช้า — ไม่ได้รับข้อมูลใหม่มาแล้ว 11 วินาที" เด้งกวนใจบ่อยเวลาสลับแท็บกลับมา หรือขณะเปิดโหมดพับจอประหยัด CPU หลายหน้าต่าง',
        'ปรับการเตือนหลุดการเชื่อมต่อให้แสดงเฉพาะเมื่อเชื่อมต่อไม่สำเร็จต่อเนื่องจริง 2 ครั้งขึ้นไป ลดการกระพริบเตือนจากจังหวะสะดุดชั่วคราว'
      ],
      uiPreviews: [
        {
          title: 'แถบตรวจสอบการเชื่อมต่อรุ่นปรับปรุงใหม่ ไม่เด้งเตือนหลอกตอนพับจอ/สลับหน้าต่าง และกดปิดได้',
          img: 'assets/updates/ui_v23160_connection_banner_anti_false_alarm.svg',
          mockupHtml: '<div style="background:#0b1220;border:1px solid rgba(52,211,153,.4);border-radius:10px;padding:12px;color:#e2e8f0;font-size:12px;"><div style="font-weight:800;color:#6ee7b7;margin-bottom:8px;">🛡️ ตัวเฝ้าดูการเชื่อมต่ออัจฉริยะ (ไม่เด้งเตือนหลอก)</div><div style="display:flex;flex-wrap:wrap;gap:6px;align-items:center;background:#070d18;border:1px solid #1e293b;border-radius:8px;padding:8px;margin-bottom:8px;"><span style="background:rgba(16,185,129,.16);border:1px solid rgba(52,211,153,.45);color:#6ee7b7;border-radius:999px;padding:3px 10px;font-weight:700;font-size:11px;">🟢 ปกติ ไม่เด้ง 11วิ อีกต่อไป</span><span style="background:rgba(120,53,15,.88);border:1px solid rgba(245,158,11,.55);color:#fef3c7;border-radius:999px;padding:3px 10px;font-weight:700;font-size:11px;margin-left:auto;">🟡 เตือนเมื่อช้าจริง (&gt;25วิ) [ลองใหม่] [✕]</span></div><div style="background:#0f172a;border:1px solid rgba(56,189,248,.35);border-radius:8px;padding:8px;font-size:11px;color:#cbd5e1;">มีเวลาพักรอซิงก์ 12 วินาทีเวลาสลับกลับมาหน้าเว็บ และกด ✕ ซ่อนแถบได้ทันที</div></div>'
        }
      ]
    },
    {
      version: 'v2.3.159',
      date: '2026-12-07 22:00',
      type: 'fix',
      title: 'แก้ไขระบบส่งออก (Export) และนำเข้า (Import) แผนระบบปาร์ตี้ ให้แนบแผนย่อยครบทุกช่องและเชื่อมกลุ่มตี้กลับมาใช้งานได้ทันที',
      badge: 'PARTY PLAN EXPORT/IMPORT FIX · AUTO-BUNDLE SUB-PLANS',
      features: [
        'เมื่อกดส่งออก (Export) แผนแบบกลุ่มปาร์ตี้ ไม่ว่าจะกดจากบนการ์ดหรือหน้าต่างเลือกส่งออก ระบบจะรวบรวมและแนบแผนย่อยครบทั้ง 2 / 3 / 5 ช่องลงในไฟล์เดียวกันให้อัตโนมัติ',
        'ปรับหน้าต่างเลือกแผนสำหรับส่งออกให้จัดกลุ่มปาร์ตี้ไว้ด้านบนพร้อมป้าย "กลุ่มตี้ X ช่อง · แนบแผนย่อยอัตโนมัติ" และพับแผนย่อยไว้อย่างเป็นระเบียบ (เปิดดูเพิ่มได้หากต้องการ)',
        'หลังนำเข้า (Import) จะแสดงสรุปจำนวนกลุ่มปาร์ตี้ แผนย่อยแต่ละช่อง และแผนเดี่ยวอย่างชัดเจน และยังคงรูปแบบการ์ด "กลุ่มตี้" พร้อมให้กดจัดตี้หรือใช้งานได้ทันที'
      ],
      fixes: [
        'แก้ปัญหานำเข้าแผนระบบปาร์ตี้แล้วแตกออกเป็นการ์ด "ระบบ Solo" แยกตามช่องจนกดจัดตี้/ใช้งานแบบกลุ่มไม่ได้',
        'รักษาค่าการตั้งค่าของกลุ่มปาร์ตี้ครบถ้วนหลังนำเข้า ทั้งจำนวนตำแหน่งในตี้ แผนย่อยแต่ละช่อง รายการกันขายของแพง แผนที่แนะนำ และแท็บหมวด "กลุ่มตี้ (5/3/2 คน)" รวมถึงรองรับการนำเข้าไฟล์เก่าที่เคยกด "เลือกทั้งหมด" เพื่อประกอบกลับเป็นกลุ่มตี้ให้อัตโนมัติ'
      ],
      uiPreviews: [
        {
          title: 'ส่งออกและนำเข้าแผนกลุ่มปาร์ตี้ครบชุดในไฟล์เดียว ไม่แตกเป็นช่อง Solo อีกต่อไป',
          img: 'assets/updates/ui_v23159_party_plan_export_import_bundle.svg',
          mockupHtml: '<div style="background:#0b1220;border:1px solid rgba(251,191,36,.42);border-radius:10px;padding:12px;color:#e2e8f0;font-size:12px;"><div style="font-weight:800;color:#fde68a;margin-bottom:8px;">📤 Export ➜ 📥 Import แผนกลุ่มปาร์ตี้แบบครบชุด</div><div style="display:flex;flex-wrap:wrap;gap:6px;align-items:center;background:#070d18;border:1px solid #1e293b;border-radius:8px;padding:8px;margin-bottom:8px;"><span style="background:rgba(245,158,11,.18);border:1px solid rgba(251,191,36,.45);color:#fde68a;border-radius:999px;padding:3px 10px;font-weight:700;font-size:11px;">👑 กลุ่มตี้ 5 ช่อง · แนบแผนย่อยอัตโนมัติ</span><span style="color:#38bdf8;font-weight:800;">➜</span><span style="background:rgba(16,185,129,.16);border:1px solid rgba(52,211,153,.45);color:#6ee7b7;border-radius:999px;padding:3px 10px;font-weight:700;font-size:11px;">✅ นำเข้ากลับเป็นกลุ่มปาร์ตี้ครบทั้ง 5 ช่อง</span></div><div style="background:#0f172a;border:1px solid rgba(52,211,153,.38);border-radius:8px;padding:8px;font-size:11px;color:#cbd5e1;">ส่งออกเพียงคลิกเดียว ก็นำไป Import อีกเครื่องแล้วกด <b>จัดตี้ / ใช้งานตี้</b> ได้ทันที ไม่แตกเป็นการ์ด Solo แยกช่อง</div></div>'
        }
      ]
    },
    {
      version: 'v2.3.158',
      date: '2026-12-07 19:25',
      type: 'improvement',
      title: 'ปรับปรุงหน้าต่างเลือกจอใช้งานกลุ่มแผนปาร์ตี้: แสดงเลเวลและอาชีพครบทุกแถว พร้อมติ๊กเลือกจอลื่นไม่กระพริบและไม่เด้งกลับด้านบน',
      badge: 'PARTY ASSIGN MODAL · LV & JOB BADGES · NO-JUMP SELECTION',
      features: [
        'แสดงป้าย "อาชีพ" และ "เลเวลตัวละคร (Base Lv · Job Lv)" บนรายการเลือกจอเกมฝั่งซ้าย และในเมนูตัวเลือกตำแหน่งปาร์ตี้ฝั่งขวา ช่วยแยกตัวละครและสายอาชีพได้ทันทีก่อนจัดลงช่อง',
        'บันทึกเลเวลล่าสุด (Base Lv และ Job Lv) ของแต่ละตัวละครไว้แสดงต่อเนื่องแม้หน้าจอเกมนั้นจะพับหรือปิดอยู่'
      ],
      fixes: [
        'แก้ปัญหาเวลาติ๊กเลือกหรือสลับจอในหน้าต่างใช้งานกลุ่มแผนปาร์ตี้ แล้วตัวหน้าต่างรีเฟรชตัวเองใหม่ทุกครั้งจนแถบเลื่อนเด้งกลับขึ้นด้านบน (ตอนนี้ติ๊กเลือกจอล่าง ๆ ต่อเนื่องได้ทันทีโดยไม่กระพริบและไม่เด้งกลับ)'
      ],
      uiPreviews: [
        {
          title: 'หน้าต่างเลือกจอเข้ากลุ่มแผนปาร์ตี้ แสดงป้ายอาชีพ + Base/Job Lv ชัดเจน และติ๊กเลือกต่อเนื่องไม่เด้งกลับด้านบน',
          img: 'assets/updates/ui_v23158_party_assign_modal_smooth_lv_job.svg',
          mockupHtml: '<div style="background:#0b1220;border:1px solid rgba(251,191,36,.42);border-radius:10px;padding:12px;color:#e2e8f0;font-size:12px;"><div style="font-weight:800;color:#fde68a;margin-bottom:8px;">👑 หน้าต่างเลือกจอใช้งานกลุ่มแผนปาร์ตี้ (ลื่น ไม่เด้ง · ครบ Lv &amp; อาชีพ)</div><div style="display:flex;flex-direction:column;gap:6px;background:#070d18;border:1px solid #1e293b;border-radius:8px;padding:8px;margin-bottom:8px;"><div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;"><span style="font-weight:700;color:#f8fafc;">☑️ จอที่ 20 [Ford2002]</span><span style="background:rgba(56,189,248,.14);border:1px solid rgba(56,189,248,.38);color:#bae6fd;border-radius:999px;padding:1px 8px;font-size:10.5px;font-weight:700;">🛡️ พาลาดิน</span><span style="background:rgba(245,158,11,.16);border:1px solid rgba(251,191,36,.4);color:#fde68a;border-radius:999px;padding:1px 8px;font-size:10.5px;font-weight:700;">Lv.71 · J.42</span><span style="margin-left:auto;color:#fde68a;font-size:10.5px;font-weight:800;">👑 ช่อง 1</span></div><div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;"><span style="font-weight:700;color:#f8fafc;">☑️ จอที่ 9 [IronFang]</span><span style="background:rgba(56,189,248,.14);border:1px solid rgba(56,189,248,.38);color:#bae6fd;border-radius:999px;padding:1px 8px;font-size:10.5px;font-weight:700;">🔮 อาร์คเมจ</span><span style="background:rgba(245,158,11,.16);border:1px solid rgba(251,191,36,.4);color:#fde68a;border-radius:999px;padding:1px 8px;font-size:10.5px;font-weight:700;">Lv.47 · J.20</span><span style="margin-left:auto;color:#5eead4;font-size:10.5px;font-weight:800;">🤝 ช่องที่ 4</span></div></div><div style="background:#0f172a;border:1px solid rgba(52,211,153,.4);border-radius:8px;padding:8px;font-size:11px;color:#a7f3d0;">✅ กดติ๊กจอด้านล่างได้ต่อเนื่องทันใจ ไม่รีเฟรชหน้าต่างและไม่เลื่อนหนี</div></div>'
        }
      ]
    },
    {
      version: 'v2.3.157',
      date: '2026-12-07 18:30',
      type: 'fix',
      title: 'แก้ไขปุ่มเมนู "ตั้งค่า" และ "เครื่องมือ" ด้านบนให้กดเปิดได้ครบทุกหัวข้อ พร้อมจัดตำแหน่งแถบแจ้งเตือนการเชื่อมต่อให้แสดงกึ่งกลางอย่างถูกต้อง',
      badge: 'SETTINGS & TOOLS MENUS FIX · CONNECTION BANNER POSITION',
      features: [
        'กู้คืนการทำงานของปุ่มเมนู "ตั้งค่า" และ "เครื่องมือ" ด้านบนให้คลิกเปิด-ปิดรายการได้ทันที พร้อมจัดตำแหน่งให้พอดีกับขอบหน้าจออัตโนมัติในทุกขนาดหน้าจอ',
        'จัดวางแถบแจ้งเตือนสถานะการเชื่อมต่อให้แสดงตรงกึ่งกลางด้านบนอย่างชัดเจนเมื่อการเชื่อมต่อล่าช้า และหายไปอัตโนมัติทันทีที่ซิงก์ข้อมูลเป็นปกติ'
      ],
      fixes: [
        'แก้ปัญหาคลิกปุ่ม "ตั้งค่า" และ "เครื่องมือ" ด้านบนแล้วรายการเมนูไม่เปิดขึ้นเนื่องจากโมดูลหน้าจอทำงานขัดกันระหว่างโหลดหน้าเว็บ',
        'แก้ปัญหาการซิงก์สถานะรายชั่วโมงไม่รายงานผลตามปกติจนเกิดแถบแจ้งเตือนสีส้มค้างนับเวลา "ไม่ได้รับข้อมูลใหม่มาแล้ว ... วินาที"',
        'แก้ปัญหาแถบแจ้งเตือนการเชื่อมต่อแอบติดอยู่ด้านล่างซ้ายและถูกขอบหน้าจอตัดข้อความออกครึ่งหนึ่ง'
      ],
      uiPreviews: [
        {
          title: 'ปุ่มเมนู "ตั้งค่า" และ "เครื่องมือ" กลับมาใช้งานได้ครบ พร้อมแถบแจ้งเตือนการเชื่อมต่อตำแหน่งกึ่งกลางด้านบน',
          img: 'assets/updates/ui_v23157_header_dropdown_menus_fix.svg',
          mockupHtml: '<div style="background:#0b1220;border:1px solid rgba(56,189,248,.38);border-radius:10px;padding:12px;color:#e2e8f0;font-size:12px;"><div style="font-weight:800;color:#7dd3fc;margin-bottom:8px;">🛠️ แก้ไขเมนูแถบบน &amp; แถบแจ้งเตือนการเชื่อมต่อ</div><div style="display:flex;flex-wrap:wrap;gap:6px;background:#070d18;border:1px solid #1e293b;border-radius:8px;padding:8px;margin-bottom:8px;"><span style="background:#1e293b;border:1px solid #38bdf8;color:#f8fafc;border-radius:6px;padding:3px 10px;font-weight:700;font-size:11px;">⚙️ ตั้งค่า ▴ (เปิดได้แล้ว)</span><span style="background:#1e293b;border:1px solid #34d399;color:#f8fafc;border-radius:6px;padding:3px 10px;font-weight:700;font-size:11px;">🧰 เครื่องมือ ▴ (เปิดได้แล้ว)</span><span style="background:rgba(120,53,15,.92);border:1px solid rgba(245,158,11,.6);color:#fef3c7;border-radius:999px;padding:3px 10px;font-weight:700;font-size:11px;margin-left:auto;">🟡 แถบเตือนวางกลางบน ไม่ล้นขอบล่าง</span></div><div style="background:#0f172a;border:1px solid rgba(52,211,153,.4);border-radius:8px;padding:8px;font-size:11px;color:#a7f3d0;">✅ เมนูตั้งค่า/เครื่องมือและตัวนับซิงก์สดกลับมาทำงานปกติเต็ม 100% ไม่มีข้อความแจ้งเตือนค้าง</div></div>'
        }
      ]
    },
    {
      version: 'v2.3.156',
      date: '2026-12-07 16:45',
      type: 'improvement',
      title: 'จัดระเบียบแถบเครื่องมือจัดการแผนและรวมกลุ่มปาร์ตี้ทั้งหมดไว้ในหมวด "กลุ่มตี้ (5/3/2 คน)" จุดเดียว',
      badge: 'CLEAN PLAN TOOLBAR · UNIFIED PARTY GROUPS',
      features: [
        'จัดระเบียบแถบปุ่มด้านบนในหน้าจัดการแผนให้กระชับและเป็นระเบียบมากขึ้น โดยนำปุ่มเปิดหน้าต่างแยกที่ซ้ำซ้อนออกทั้งหมด',
        'รวมการสร้าง แก้ไข และสั่งใช้งานกลุ่มแผนปาร์ตี้ 5 คน / 3 คน / 2 คน ให้กดเลือกได้โดยตรงจากแท็บตัวกรอง "กลุ่มตี้ (5/3/2 คน)" ในหน้าจัดการแผนและลิ้นชักปาร์ตี้ตามปกติ'
      ],
      fixes: [
        'ลดความสับสนจากปุ่มเมนูพิเศษด้านบนและในลิ้นชักปาร์ตี้ ทำให้เลือกใช้แผนแบบกลุ่มได้ตรงจากรายการแผนปาร์ตี้หลักได้ทันที'
      ],
      uiPreviews: [
        {
          title: 'แถบเครื่องมือหน้าจัดการแผนที่สะอาดขึ้น พร้อมการ์ดกลุ่มตี้ 5/3/2 คน ในจุดเดียว',
          img: 'assets/updates/ui_v23156_clean_party_group_plans.svg',
          mockupHtml: '<div style="background:#0b1220;border:1px solid rgba(251,191,36,.38);border-radius:10px;padding:12px;color:#e2e8f0;font-size:12px;"><div style="font-weight:800;color:#fbbf24;margin-bottom:8px;">👑 หน้าจัดการแผนแบบรวมศูนย์ (สะอาดตา ไม่มีปุ่มเกิน)</div><div style="display:flex;flex-wrap:wrap;gap:6px;background:#070d18;border:1px solid #1e293b;border-radius:8px;padding:8px;margin-bottom:8px;"><span style="background:#0284c7;color:#fff;border-radius:6px;padding:3px 9px;font-weight:700;font-size:11px;">+ สร้าง Plan ใหม่</span><span style="background:rgba(16,185,129,.16);border:1px solid #10b981;color:#6ee7b7;border-radius:6px;padding:3px 9px;font-weight:700;font-size:11px;">🌱 โหลดแผนตัวอย่าง</span><span style="background:rgba(14,165,233,.2);border:1px solid #38bdf8;color:#7dd3fc;border-radius:6px;padding:3px 9px;font-weight:700;font-size:11px;">☁️ คลังแผน Cloud</span><span style="background:rgba(251,191,36,.16);border:1px solid rgba(251,191,36,.5);color:#fde68a;border-radius:999px;padding:3px 10px;font-weight:800;font-size:11px;margin-left:auto;">👑 กลุ่มตี้ (5/3/2 คน)</span></div><div style="background:#0f172a;border:1px solid rgba(251,191,36,.45);border-radius:8px;padding:8px;font-size:11px;color:#cbd5e1;">✅ การ์ดกลุ่มปาร์ตี้ 5 / 3 / 2 ตำแหน่งกด <b>จัดตี้ / ใช้งานตี้</b> ได้จากในรายการแผนโดยตรง</div></div>'
        }
      ]
    },
    {
      version: 'v2.3.155',
      date: '2026-12-07 15:20',
      type: 'major',
      title: 'อัปเกรดปุ่ม "พับหน้าจอทุกจอ (ประหยัด CPU)" พร้อมแสดง % CPU สดแบบสลับพับ-กางในคลิกเดียว และระบบปลุกดูทีละจอจาก Taskbar ทันที',
      badge: 'ULTRA-LOW CPU MODE · LIVE CPU% · TASKBAR INSTANT WAKE',
      features: [
        'อัปเกรดปุ่ม "พับหน้าจอทุกจอ (ประหยัด CPU)" บนแถบเครื่องมือหลักให้สลับสถานะได้ในคลิกเดียว พร้อมแสดงตัวเลข % CPU ของเครื่องแบบสดๆ ช่วยให้เห็นความแตกต่างก่อนและหลังพับหน้าจอได้ทันที',
        'เมื่อพับหน้าจอทุกจอแล้ว ปุ่มจะเปลี่ยนเป็นสีเขียวพร้อมแสดงจำนวนจอที่พับอยู่และค่า CPU ปัจจุบัน เช่น "กางหน้าจอทุกจอ (พับอยู่ 50 จอ · CPU 24%)" และคลิกซ้ำเพื่อกางหน้าต่างทั้งหมดกลับมาได้ทันที',
        'เพิ่มระบบคลิกดูทีละจอจาก Taskbar ทันที: ขณะพับหน้าจอทุกจออยู่ หากคลิกหน้าต่างเกมใดใน Taskbar จอนั้นจะตื่นขึ้นมาแสดงภาพสดทันทีโดยไม่ค้างหรือจอดำ ส่วนจอที่เหลือยังพับประหยัด CPU ต่อไป และเมื่อกดพับจอนั้นกลับลง Taskbar ก็จะกลับเข้าโหมดประหยัด CPU ให้อัตโนมัติ',
        'ปรับแต่งการทำงานเบื้องหลังทั้งตัวเกมและหน้าจัดการให้กิน CPU ต่ำลงอย่างมากขณะพับหน้าจอ โดยที่บอทฟาร์ม เควส ปาร์ตี้ ฮีล บัฟ ปั๊มยา ตลาดกลาง และการเชื่อมต่อเซิร์ฟเวอร์ยังคงทำงานครบ 100% ตามปกติ'
      ],
      fixes: [
        'แก้ปัญหาเปิดหลายสิบหน้าต่างแล้วตัวควบคุมยังส่งคำสั่งตรวจสอบซ้ำซ้อนหรือวนเช็คจอที่ปิดอยู่ ช่วยลดภาระการประมวลผลและอาการหน่วงของเครื่องได้อย่างชัดเจน',
        'ปรับการกางหน้าต่างกลับทั้งหมดให้ทยอยแสดงผลอย่างนุ่มนวล ลดอาการกระตุกหรือค้างชั่วขณะเวลาเปิดหน้าต่างหลายสิบจอพร้อมกัน'
      ],
      uiPreviews: [
        {
          title: 'ปุ่มสลับ "พับหน้าจอทุกจอ (ประหยัด CPU)" พร้อมป้าย % CPU สด และตื่นทีละจอจาก Taskbar',
          img: 'assets/updates/ui_v23155_deep_minimize_low_cpu.svg',
          mockupHtml: '<div style="background:#0b1220;border:1px solid rgba(52,211,153,.38);border-radius:10px;padding:12px;color:#e2e8f0;font-size:12px;"><div style="font-weight:800;color:#6ee7b7;margin-bottom:8px;">⚡ โหมดพับหน้าจอทุกจอ (ประหยัด CPU ขั้นสุด)</div><div style="display:flex;flex-wrap:wrap;align-items:center;gap:8px;background:#070d18;border:1px solid #1e293b;border-radius:9px;padding:8px 10px;margin-bottom:8px;"><span style="display:inline-flex;align-items:center;gap:6px;background:rgba(14,165,233,.12);border:1px solid rgba(56,189,248,.45);color:#bae6fd;border-radius:999px;padding:4px 11px;font-weight:700;">🔽 พับหน้าจอทุกจอ (ประหยัด CPU) <span style="background:rgba(239,68,68,.22);border:1px solid rgba(248,113,113,.55);color:#fca5a5;border-radius:999px;padding:1px 7px;font-size:10.5px;">CPU 90%</span></span><span style="color:#34d399;font-weight:800;">➜</span><span style="display:inline-flex;align-items:center;gap:6px;background:rgba(16,185,129,.16);border:1px solid rgba(52,211,153,.58);color:#6ee7b7;border-radius:999px;padding:4px 12px;font-weight:700;">● 🪟 กางหน้าจอทุกจอ (พับอยู่ 50 จอ · CPU 24%)</span></div><div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;"><div style="background:#052e2b;border:1px solid rgba(16,185,129,.35);border-radius:7px;padding:7px 10px;color:#a7f3d0;font-size:11px;">✅ บอทฟาร์ม เควส ตี้ ปั๊มยา ตลาด ทำงาน 100% แม้พับครบทุกจอ</div><div style="background:#0f172a;border:1px solid rgba(56,189,248,.35);border-radius:7px;padding:7px 10px;color:#7dd3fc;font-size:11px;">🖥️ คลิกจอไหนใน Taskbar จอนั้นเด้งภาพสดทันที (เช่น พับอยู่ 49/50 จอ)</div></div></div>'
        }
      ]
    },
    {
      version: 'v2.3.154',
      date: '2026-12-07 14:40',
      type: 'major',
      title: 'เพิ่มหน้าต่างลอย "เช็คของแพง & แมพฟาร์มทำเงิน (5 ชม. / 10 ชม. / 24 ชม.)" พร้อมแก้สถานะปุ่ม Auto-Sell ในกระเป๋าและซิงก์เข้าปาร์ตี้เดียวกันอัตโนมัติ',
      badge: 'MARKET FINDER 5H/10H · FARM RANKING · PARTY AUTO-SELL SYNC',
      features: [
        'เพิ่มปุ่มลัดบนแถบเครื่องมือลอยด้านขวา "เช็คของแพง / ตลาดฟาร์ม (5ชม./10ชม.)" เปิดดูอันดับไอเทมราคาสูงที่ขายออกจริงใน 5 ชั่วโมง, 10 ชั่วโมง, 24 ชั่วโมง และ 7 วันล่าสุด พร้อมตัวกรองหมวดหมู่และปุ่มกดดูสถิติการซื้อขายรายชั่วโมง',
        'เพิ่มแท็บ "แมพฟาร์มทำเงิน" คำนวณ Zeny/ชม. แยกตามช่วงเลเวล (รวมผลต่างเลเวลต่ออัตราดรอป) และขนาดตี้ เพื่อสั่งส่งหลายจอลงฟาร์มพร้อมตั้งค่าป้องกันขายไอเทมสำคัญได้ในคลิกเดียว',
        'เพิ่มแท็บ "ของแพงในตัวทุกจอ" และ "สแกนราคาสด" เพื่อรวมดูไอเทมมีค่าในกระเป๋า/คลังของทุกจอที่เปิดอยู่ กดสลับไปดูหน้าจอนั้นหรือเพิ่มเข้า Auto-Sell ได้ทันที',
        'เพิ่มระบบซิงก์กฎ Auto-Sell เข้าเพื่อนร่วมปาร์ตี้เดียวกันอัตโนมัติ เมื่อเพิ่ม เปิดใช้งาน หรือแก้ไขรายการขายตลาดกลางจากจอใดจอหนึ่ง ระบบจะส่งต่อไปยังจออื่นในปาร์ตี้เดียวกันทันทีโดยไม่ลบรายการเดิมของเพื่อนในตี้'
      ],
      fixes: [
        'แก้ปุ่ม Auto-Sell ในหน้ากระเป๋าตัวละครให้ตรวจสอบตรงกับกฎที่มีอยู่แล้วจริง รองรับทั้งไอเทมแว่นตา รูนสกิลหลายระดับ และไอเทมตีบวก พร้อมแสดงปุ่ม "✅ มีใน Auto Sell แล้ว · แก้ไข" เพื่อกดเข้าไปแก้รายการเดิมได้ทันที (แทนที่จะขึ้นให้กดเพิ่มซ้ำ)',
        'แก้ระบบสแกนแผนที่ฟาร์มและตลาดการ์ด/รูนไม่ให้ข้ามแมพที่มีจุดพัก/กองไฟปลอดภัยบางส่วน (เช่น ป่าไหม้ถ่านคุ, สุสาน ฯลฯ) ทำให้คำนวณรายได้และค้นหาแมพฟาร์มของแพงได้ครบทุกแผนที่'
      ],
      uiPreviews: [
        {
          title: 'แถบลอย "เช็คของแพง / ตลาดฟาร์ม (5ชม./10ชม.)" และสถานะ Auto-Sell ในกระเป๋าพร้อมซิงก์ยกปาร์ตี้',
          img: 'assets/updates/ui_v23154_market_dock_and_party_autosell.svg',
          mockupHtml: '<div style="background:#0b1220;border:1px solid rgba(245,158,11,.35);border-radius:10px;padding:12px;color:#e2e8f0;font-size:12px;"><div style="font-weight:800;color:#fbbf24;margin-bottom:8px;">💎 เช็คของแพง &amp; แมพฟาร์มทำเงิน (5 ชม. / 10 ชม.) + Auto-Sell ยกปาร์ตี้</div><div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-bottom:8px;"><div style="background:#070d18;border:1px solid #1e293b;border-radius:8px;padding:8px;"><div style="font-weight:700;color:#fde68a;margin-bottom:4px;">🔥 ของแพงขายดี (5 ชม. / 10 ชม.)</div><div style="font-size:11px;color:#cbd5e1;">🕶️ แว่นเปลวไฟ · ป่าไหม้ถ่านคุ (Lv.39–46)</div><div style="font-size:11px;color:#34d399;margin-top:3px;">🗺️ รวมแมพที่มีจุดพัก (ป่าไหม้ถ่านคุ, สุสาน ฯลฯ) ครบ</div></div><div style="background:#070d18;border:1px solid #1e293b;border-radius:8px;padding:8px;"><div style="font-weight:700;color:#7dd3fc;margin-bottom:4px;">🎒 กระเป๋าตัวละคร · Auto-Sell</div><div style="display:inline-block;background:rgba(16,185,129,.18);border:1px solid #10b981;color:#6ee7b7;border-radius:6px;padding:3px 9px;font-weight:700;font-size:11px;">✅ มีใน Auto Sell แล้ว · แก้ไข</div><div style="font-size:11px;color:#94a3b8;margin-top:4px;">🔄 ซิงก์เข้าเพื่อนร่วมปาร์ตี้เดียวกันทุกจออัตโนมัติ</div></div></div></div>'
        }
      ]
    },
    {
      version: 'v2.3.153',
      date: '2026-12-07 12:50',
      type: 'major',
      title: 'เพิ่มปุ่ม "พับหน้าจอทุกจอ" บนแถบควบคุมหลัก — คลิกเดียวพับหน้าต่างเกมทุกหน้าลง Taskbar โดยที่บอทยังฟาร์มต่อเนื่องปกติ',
      badge: 'ONE-CLICK MINIMIZE ALL · WINDOW CONTROL',
      features: [
        'เพิ่มปุ่ม "พับหน้าจอทุกจอ" ไว้บนแถบควบคุมด้านบนข้างปุ่มจัดหน้าต่าง กดครั้งเดียวพับหน้าต่างเกมที่เปิดอยู่ทั้งหมดลง Taskbar ทันที ไม่ต้องไล่กดพับทีละหน้า',
        'รองรับการทำงานต่อเนื่องเต็มรูปแบบระหว่างพับหน้าจอ บอทฟาร์ม เควส และโหมดประหยัดการ์ดจอยังทำงานตามปกติไม่สะดุด',
        'เพิ่มคำสั่ง "พับหน้าจอทุกจอลง Taskbar" และ "กางหน้าจอทุกจอขึ้น" ไว้ในเมนูจัดหน้าต่าง เพื่อให้สลับพับและกางหน้าต่างเกมทั้งหมดได้สะดวกในจุดเดียว'
      ],
      fixes: [
        'รองรับการพับหน้าต่างเกมแม้มีบางจอเปิดแบบเต็มหน้าจออยู่ โดยปรับสถานะหน้าต่างก่อนพับให้อัตโนมัติเพื่อให้พับลงได้ครบทุกหน้า'
      ],
      uiPreviews: [
        {
          title: 'ปุ่ม "พับหน้าจอทุกจอ" บนแถบควบคุมหลักและเมนูกางหน้าต่างกลับ',
          img: 'assets/updates/ui_v23153_minimize_all_windows.svg',
          mockupHtml: '<div style="background:#0b1220;border:1px solid rgba(56,189,248,.35);border-radius:10px;padding:12px;color:#e2e8f0;font-size:12px;"><div style="font-weight:800;color:#38bdf8;margin-bottom:8px;">🪟 แถบควบคุมหน้าต่างเกมแบบคลิกเดียว</div><div style="display:flex;flex-wrap:wrap;align-items:center;gap:6px;background:#070d18;border:1px solid #1e293b;border-radius:9px;padding:6px 8px;margin-bottom:8px;"><span style="color:#cbd5e1;padding:4px 8px;font-weight:600;">📐 จัดหน้าต่าง ▾</span><span style="background:rgba(14,165,233,.22);border:1px solid #38bdf8;color:#e0f2fe;border-radius:7px;padding:4px 10px;font-weight:700;">🔽 พับหน้าจอทุกจอ</span><span style="background:rgba(14,165,233,.14);border:1px solid rgba(56,189,248,.45);color:#7dd3fc;border-radius:7px;padding:4px 10px;font-weight:600;">⚡ พักอัตโนมัติ (Focus เพื่อดู)</span><span style="color:#cbd5e1;padding:4px 8px;font-weight:600;">▶️ START BOT ทุกจอ</span><span style="color:#cbd5e1;padding:4px 8px;font-weight:600;">⏹️ STOP BOT ทุกจอ</span></div><div style="background:rgba(16,185,129,.12);border:1px solid rgba(16,185,129,.35);border-radius:7px;padding:7px 10px;color:#34d399;font-weight:600;">✅ กดครั้งเดียวพับหน้าต่างเกมทั้งหมดลง Taskbar ทันที โดยบอทยังทำงานปกติ และกางกลับได้จากเมนูจัดหน้าต่าง</div></div>'
        }
      ]
    },
    {
      version: 'v2.3.143',
      date: '2026-12-07 14:15',
      type: 'major',
      title: 'อัปเกรด Nightcamp Manager รุ่นปกป้องพิเศษ — โหลดหน้าจอควบคุมไวขึ้น อัปเดตอัตโนมัติผ่านเซิร์ฟเวอร์หลักโดยตรงพร้อมตรวจสอบความปลอดภัย และรักษาข้อมูลผู้ใช้ครบ 100%',
      badge: 'PROTECTED MANAGER · DIRECT SAFE UPDATE · AUTO-ROLLBACK',
      features: [
        'ยกระดับระบบทำงานภายในของ Nightcamp Manager เป็นรุ่นปกป้องพิเศษ ทำให้โหลดหน้าจอควบคุม วิกิ แคตตาล็อกไอเทม และระบบจำลองบิลด์ได้รวดเร็วยิ่งขึ้นและเป็นระเบียบมากขึ้นในโฟลเดอร์เครื่อง',
        'เปลี่ยนช่องทางอัปเดตอัตโนมัติของ Manager ให้รับชุดอัปเดตจากเซิร์ฟเวอร์หลักโดยตรงแบบมีลายเซ็นดิจิทัลตรวจสอบความถูกต้องทุกครั้ง ไม่ติดข้อจำกัดความถี่จากระบบภายนอก',
        'รองรับการอัปเกรดทับโฟลเดอร์เดิมได้ทันทีโดยรักษาโปรไฟล์ แผนฟาร์ม พรีเซต การตั้งค่า และบัญชีที่ล็อกอินค้างไว้ครบ 100% พร้อมระบบย้อนกลับรุ่นเดิมอัตโนมัติหากเกิดเหตุขัดข้องหลังอัปเดต',
        'รองรับการรีสตาร์ทตัวควบคุมหลังอัปเดตโดยไม่ปิดหน้าต่างเกมที่เปิดฟาร์มค้างไว้ และยังคงรองรับการเปลี่ยนไอคอนโลโก้ PM ของ Pmhee Browser รวมถึงระบบเชื่อมต่อ Proxy แยกจอครบทุกฟีเจอร์'
      ],
      fixes: [
        'ปรับปรุงระบบดึงข้อมูลแคตตาล็อกของเกม วิกิ แผนที่ดรอปการ์ด/รูน และระบบช่วยแก้ภาพยืนยันตัวตนให้ทำงานต่อเนื่องได้ทันทีโดยไม่ต้องพึ่งพาไฟล์หน้าเว็บแยกชิ้นบนเครื่อง',
        'ปรับปรุงระบบควบคุมข้ามเครื่อง (Remote Fleet) ให้เปิดหน้าจัดการของเครื่องปลายทางได้อย่างราบรื่นในโหมดปกป้องพิเศษ'
      ],
      uiPreviews: [
        {
          title: 'หน้าอัปเกรดและสถานะ Nightcamp Manager รุ่นปกป้องพิเศษ',
          img: 'assets/updates/ui_v23143_protected_manager_upgrade.svg',
          mockupHtml: '<div style="background:#0f172a;border:1px solid rgba(56,189,248,.35);border-radius:10px;padding:12px;color:#e2e8f0;font-size:12px;"><div style="font-weight:800;color:#38bdf8;margin-bottom:8px;">🛡️ Nightcamp Manager รุ่นปกป้องพิเศษ</div><div style="background:linear-gradient(145deg,#131c2e,#1e1b4b);border:1px solid rgba(99,102,241,.45);border-radius:8px;padding:10px;display:flex;align-items:center;gap:10px;margin-bottom:8px;"><div style="width:36px;height:36px;border-radius:9px;background:#0f172a;border:1px solid rgba(125,211,252,.5);display:flex;align-items:center;justify-content:center;font-weight:900;color:#7dd3fc;">PM</div><div style="flex:1;"><div style="font-weight:800;color:#f8fafc;">อัปเดตอัตโนมัติจากเซิร์ฟเวอร์หลักโดยตรง</div><div style="font-size:11px;color:#94a3b8;">ตรวจลายเซ็นความปลอดภัยทุกครั้ง รักษาข้อมูลโปรไฟล์และแผนฟาร์มครบ 100%</div></div><span style="background:#0284c7;color:#fff;border-radius:6px;padding:5px 10px;font-weight:700;font-size:11px;">⚡ อัปเกรดในคลิกเดียว</span></div><div style="background:#020617;border:1px solid rgba(52,211,153,.35);border-radius:7px;padding:7px 10px;color:#34d399;font-weight:600;">✅ รีสตาร์ทตัวควบคุมหลังอัปเดตโดยไม่ปิดหน้าต่างเกม พร้อมย้อนกลับอัตโนมัติหากขัดข้อง</div></div>'
        }
      ]
    },
    {
      version: 'v2.3.152',
      date: '2026-12-07 13:40',
      type: 'major',
      title: 'ย้ายการค้นหาช่องยืนยันตัวตนไปทำที่ระดับเบราว์เซอร์แทนระดับหน้าเว็บ — ทะลุชั้นซ่อนแบบปิดที่สคริปต์ทั่วไปมองไม่เห็น ทำให้ปั๊มติ๊กช่องยืนยันได้จริง',
      badge: 'HUMAN VERIFY · ENGINE-LEVEL WIDGET SEARCH · PIERCES CLOSED SHADOW DOM',
      features: [
        'ค้นหาช่องยืนยันตัวตนที่ระดับตัวเบราว์เซอร์โดยตรง ซึ่งมองทะลุชั้นซ่อนแบบปิด (closed shadow) และกรอบย่อยทุกชั้นที่สคริปต์ในหน้าเว็บเข้าถึงไม่ได้ จึงหาช่องยืนยันเจอแม้เกมจะซ่อนไว้ลึกแค่ไหน',
        'ได้ตำแหน่งช่องยืนยันมาเป็นพิกัดจริงบนหน้าจอโดยตรงจากตัวเบราว์เซอร์ ไม่ต้องคำนวณบวกลบตำแหน่งกรอบซ้อนเองอีกต่อไป จึงคลิกลงตรงช่องยืนยันได้แม่นยำ'
      ],
      fixes: [
        'แก้ปัญหาระบบหาช่องยืนยันตัวตนไม่เจอทุกวิธีในรุ่นก่อนหน้า ทั้งที่ช่องยืนยันแสดงอยู่ตรงหน้าและรหัสยืนยันถูกเตรียมไว้แล้ว (สาเหตุ: เกมซ่อนช่องยืนยันไว้ในชั้นเอกสารเงาแบบปิด ซึ่งโดยการออกแบบแล้วสคริปต์ภายนอกมองทะลุเข้าไปไม่ได้เลย ไม่ว่าจะค้นด้วยวิธีใด)',
        'ปรับจังหวะการปั๊มติ๊กให้ห่างกันอย่างน้อย 4 วินาที และจำกัดไม่เกิน 15 ครั้งต่อนาทีต่อหน้าต่าง เพื่อไม่ให้พฤติกรรมคลิกถี่ทำให้ระดับความเสี่ยงของ IP สูงขึ้น',
        'เพิ่มข้อมูลวินิจฉัยตำแหน่งที่ระบบคลิกไปล่าสุด (lastManagerClickBox) ไว้ตรวจว่าคลิกลงพิกัดใดและค้นเจอช่องยืนยันด้วยวิธีไหน'
      ]
    },
    {
      version: 'v2.3.151',
      date: '2026-12-07 13:00',
      type: 'fix',
      title: 'แก้ระบบปั๊มติ๊กช่องยืนยันตัวตนหาช่องไม่เจอ แม้รหัสยืนยันถูกเตรียมไว้แล้วในหน้าเกม (เพิ่มวิธีไล่หาจากช่องเก็บรหัสขึ้นไปหากรอบ และวิธีจับจากขนาดกรอบ)',
      badge: 'HUMAN VERIFY · WALK-UP FROM TOKEN FIELD · SIZE SIGNATURE MATCH',
      features: [],
      fixes: [
        'แก้บั๊กระบบหาช่องยืนยันตัวตนไม่เจอทั้งที่ช่องแสดงอยู่ตรงหน้า (สาเหตุ: เกมซ่อนกรอบช่องยืนยันไว้ในชั้นเอกสารเงาแบบปิด ซึ่งสคริปต์ภายนอกมองทะลุเข้าไปไม่ได้ ระบบเดิมจึงค้นหากรอบไม่พบทุกวิธี)',
        'เพิ่มวิธีค้นหาแบบไล่ขึ้นจากช่องเก็บรหัสยืนยันของเกม (ซึ่งเข้าถึงได้เสมอ) ขึ้นไปทีละชั้นสูงสุด 12 ชั้น เพื่อหากรอบที่มีขนาดตรงกับช่องยืนยันจริง ทำให้ได้ตำแหน่งช่องยืนยันแม้เกมจะซ่อนไว้ในชั้นที่มองไม่เห็น',
        'เพิ่มวิธีสำรองท้ายสุด: กวาดหาทุกกรอบบนหน้าจอที่มีขนาดตรงลายเซ็นของช่องยืนยัน (กว้าง 260–340 สูง 60–80 จุด) เพื่อให้ปั๊มติ๊กได้แม้รูปแบบการซ่อนของเกมเปลี่ยนไปในอนาคต',
        'เพิ่มข้อมูลวินิจฉัยโครงสร้างกล่องยืนยัน (nccShape) ไว้ตรวจดูได้ว่าเกมวางช่องยืนยันไว้ชั้นไหน มีชั้นเอกสารเงาหรือไม่ และเส้นทางจากช่องเก็บรหัสขึ้นไปถึงกรอบนอกสุดเป็นอย่างไร'
      ]
    },
    {
      version: 'v2.3.150',
      date: '2026-12-07 12:30',
      type: 'fix',
      title: 'แก้ระบบปั๊มติ๊กกล่องยืนยันตัวตนยังหาช่องยืนยันไม่เจอ (เพราะกล่องยืนยันอยู่ในกรอบย่อยของเกม ไม่ใช่ในหน้าหลัก) ทำให้ปั๊มเสมือนคลิกกลางหน้าจอเปล่าๆ',
      badge: 'HUMAN VERIFY · RECURSIVE FRAME SEARCH · AUTO OFFSET CORRECTION',
      features: [],
      fixes: [
        'แก้บั๊กระบบปั๊มติ๊กกล่องยืนยันตัวตนคลิกเสมือนลงตรงที่ว่างเปล่ากลางหน้าจอ (สาเหตุ: กล่องยืนยันตัวตนของเกมแสดงอยู่ในกรอบย่อยของเกมที่หน้าหลักมองไม่เห็น ระบบเดิมเลยหาช่องยืนยันไม่เจอและคลิกลงกลางกล่องโปร่งใสที่คลุมทั้งหน้าจอแทน ทำให้คลิกไปในที่ว่างเปล่าไม่ถูกช่องยืนยัน)',
        'เปลี่ยนไปเป็นระบบค้นหาแบบไล่เข้ากรอบย่อยทีละชั้น ลึกสูงสุด 4 ชั้น (ผ่านทั้งกรอบย่อยของเกมและเงาเอกสารภายใน) พร้อมบวกค่าตำแหน่งของกรอบย่อยในแต่ละชั้นเข้ากับตำแหน่งช่องยืนยันโดยอัตโนมัติ ทำให้คลิกเสมือนลงตรงช่องยืนยันจริงไม่ว่าเกมจะซ้อนช่องไว้ลึกแค่ไหน',
        'ปรับปรุงคลังวินิจฉัย window.__ncCfClickDebug ให้แสดงรายการกรอบย่อยทุกชั้น (เส้นทางการซ้อน, ที่อยู่, ขนาด, มองเห็นหรือไม่) และเพิ่มช่อง foundNow ที่ตอบทันทีว่าระบบหาช่องยืนยันเจอหรือยัง และถ้าเจอ อยู่ที่พิกัดใด'
      ]
    },
    {
      version: 'v2.3.149',
      date: '2026-12-07 11:55',
      type: 'fix',
      title: 'แก้ระบบปั๊มติ๊กกล่องยืนยันตัวตนจับกรอบช่องยืนยันไม่เจอ ทำให้ Manager ไม่ได้รับคำสั่งให้คลิกให้เลย (ขยายวิธีค้นหากรอบให้ครอบคลุม 4 แบบ)',
      badge: 'HUMAN VERIFY · WIDENED WIDGET DETECTION · 4-STRATEGY LOCATOR',
      features: [],
      fixes: [
        'แก้บั๊กระบบวัดกรอบช่องยืนยันตัวตนหากรอบไม่เจอ ทำให้ Manager ไม่ได้รับคำสั่งให้คลิกให้เลย (สาเหตุ: รุ่นก่อนค้นหาเฉพาะรูปแบบเดียวจากที่อยู่ของผู้ให้บริการ ซึ่งบางครั้งเกมหุ้มด้วยกรอบนอกหรือใช้ที่อยู่อื่น ทำให้ค้นไม่เจอ)',
        'เพิ่มวิธีค้นหากรอบช่องยืนยัน 4 แบบเรียงลำดับความแม่นยำ: (1) หาจากที่อยู่ผู้ให้บริการเดิม, (2) หากรอบใดๆ ภายในกล่องยืนยันตัวตน, (3) หากรอบจากช่องของเกม (คลาส cf-turnstile หรือรหัสเว็บไซต์), (4) ใช้ตัวกล่องยืนยันทั้งกล่องเป็นกรอบสำรอง เมื่อไม่พบวิธีใดๆ ทำให้คลิกให้ได้ในทุกรูปแบบที่เกมใช้แสดงช่องยืนยัน',
        'ปรับปรุงคลังวินิจฉัย window.__ncCfClickDebug ให้ละเอียดขึ้น: แสดงรายการกรอบทั้งหมดบนหน้า (ที่อยู่ ขนาด อยู่ในกล่องยืนยันหรือไม่), แหล่งที่มาของกรอบที่เลือก (lastTargetSource), และสถานะช่องของเกม เพื่อไว้ส่งเทียบเวลาปั๊มไม่ผ่านจริง'
      ]
    },
    {
      version: 'v2.3.148',
      date: '2026-12-07 11:30',
      type: 'major',
      title: 'ปั๊มติ๊กกล่อง "ยืนยันว่าคุณไม่ใช่บอท" ให้อัตโนมัติด้วยคำสั่งคลิก "ของจริง" ระดับเบราว์เซอร์ (ไม่ใช้สคริปต์จำลองคลิกอีกต่อไป) ผ่าน Manager — ผู้เล่นไม่ต้องกดเองอีกต่อไป',
      badge: 'HUMAN VERIFY · MANAGER-SIDE TRUSTED CLICK · NO MORE MANUAL TICK',
      features: [
        'ปั๊มติ๊กกล่องยืนยันตัวตนให้โดยอัตโนมัติผ่าน Manager — ผู้เล่นไม่ต้องย้ายเมาส์ไปติ๊กช่องเองอีกต่อไป เพียงแค่เปิด Manager ไว้ ระบบจะสั่งเบราว์เซอร์คลิกช่องยืนยันให้เอง (รองรับทั้ง Pmhee Browser และ Chrome)',
        'ใช้คลิกเสมือนระดับเบราว์เซอร์จริง (ไม่ใช่สคริปต์จำลองที่ตัวตรวจบอทมองออก) จึงทะลุด่านป้องกันของ Cloudflare ได้ต่อเมื่อระดับความเสี่ยงของ IP อยู่ในระดับปกติถึงกลาง (ถ้า IP ของคุณถูกจัดเป็นความเสี่ยงสูงมาก ระบบจะคลิกให้แต่ Cloudflare อาจบังคับให้ต้องแก้ปริศนาเพิ่ม)',
        'เพิ่มคลังวินิจฉัย window.__ncCfClickDebug สำหรับไว้เปิดใน DevTools Console เพื่อตรวจว่าระบบวัดกรอบกล่องยืนยันได้หรือยัง, Manager สั่งคลิกไปเมื่อไหร่ล่าสุด, และรหัสยืนยันออกมาแล้วหรือยัง ใช้ไว้ส่งเทียบเวลาปั๊มไม่ผ่านจริง',
        'สถานะการทำงานขึ้นในมุมบนของหน้าจอตอนเข้าเกม ("ขอให้ Manager คลิกยืนยัน Turnstile แบบ trusted click อัตโนมัติ...") ให้ผู้เล่นเห็นชัดเจนว่าระบบกำลังช่วยติ๊กให้'
      ],
      fixes: [
        'แก้ที่ต้นตอปัญหาระบบปั๊มกล่องยืนยันไม่ทำงานในรุ่นก่อนๆ (ซึ่งใช้วิธีจำลองคลิกจากหน้าเว็บ ซึ่ง Cloudflare ปฏิเสธเพราะไม่ใช่คลิกจริงจากมนุษย์) เปลี่ยนไปใช้คลิกเสมือนระดับเบราว์เซอร์แทน ซึ่งแยกไม่ออกจากคลิกของผู้เล่นจริง',
        'กำหนดช่วงเวลาระหว่างการขอให้ Manager คลิกใหม่ไม่ต่ำกว่า 3.5 วินาที และจำกัดจำนวนครั้งคลิกต่อ 1 นาที เพื่อไม่ให้ Cloudflare จัด IP เป็นความเสี่ยงสูงขึ้นจากพฤติกรรมคลิกถี่'
      ]
    },
    {
      version: 'v2.3.147',
      date: '2026-12-07 10:10',
      type: 'fix',
      title: 'แก้ปัญหากล่อง "ยืนยันว่าคุณไม่ใช่บอท" โหลดไม่ขึ้น ("โหลดตัวตรวจบอทไม่ได้ ปิดตัวบล็อกโฆษณาแล้วลองใหม่") ใน Pmhee Browser และโหมดเปิดหลายจอผ่าน Proxy',
      badge: 'HUMAN VERIFY · CLEAN IFRAME ISOLATION · PROXY & BROWSER COMPATIBILITY',
      features: [],
      fixes: [
        'แยกการทำงานของระบบจัดการตัวตนในแต่ละหน้าต่างไม่ให้เข้าไปแทรกแซงกรอบหน้าต่างของตัวตรวจบอทภายนอก ทำให้ตัวตรวจของเกมโหลดและแสดงช่องยืนยันได้ตามปกติ ไม่ขึ้นข้อความ "โหลดตัวตรวจบอทไม่ได้ ปิดตัวบล็อกโฆษณาแล้วลองใหม่"',
        'ปรับข้อมูลเวอร์ชันเบราว์เซอร์ที่ส่งออกให้ตรงกับรุ่นจริงของ Pmhee Browser รวมถึงปิดส่วนเสริมเบราว์เซอร์ที่อาจบล็อกโฆษณาหรือสคริปต์ตรวจบอทอัตโนมัติเมื่อเปิดหน้าต่างเกม',
        'เพิ่มการรองรับเส้นทางเครือข่ายสำหรับตัวตรวจบอททุกชนิดเมื่อเปิดโหมดส่งเฉพาะทราฟฟิกเกมผ่าน Proxy และปรับเวลาลองเชื่อมต่อ Proxy ให้เร็วขึ้นเพื่อไม่ให้เกินเวลาที่ตัวเกมรอโหลด',
        'เมื่อหน้าต่าง "ยืนยันว่าคุณไม่ใช่บอท" เปิดอยู่ ระบบจะปลุกหน้าจอจากโหมดประหยัดพลังงานและพักการกดเข้าเกมซ้ำอัตโนมัติชั่วคราว พร้อมแจ้งเตือนให้ผู้เล่นกดยืนยันได้ทันทีโดยไม่ถูกรีเซ็ตกล่องยืนยัน'
      ]
    },
    {
      version: 'v2.3.142',
      date: '2026-12-07 09:11',
      type: 'fix',
      title: 'แก้ปัญหาไอคอน Pmhee Browser บนแถบ Taskbar ของ Windows ยังแสดงเป็นไอคอนกลมสีฟ้าเดิม ให้แสดงเป็นโลโก้ PM ครบทุกหน้าต่าง',
      badge: 'PMHEE BROWSER · WINDOWS TASKBAR PM ICON FIX',
      features: [],
      fixes: [
        'อัปเกรดระบบตั้งค่าไอคอนของ Pmhee Browser ให้เปลี่ยนชุดไอคอนภายในตัวโปรแกรมที่ใช้แสดงบนแถบ Taskbar และ Alt+Tab ของ Windows ครบทั้งหมด ทำให้ทุกหน้าต่างที่เปิดด้วย Pmhee Browser แสดงเป็นไอคอนโลโก้ PM ทันที'
      ]
    },
    {
      version: 'v2.3.141',
      date: '2026-12-07 09:05',
      type: 'fix',
      title: 'แก้ปัญหากดเลือก Pmhee Browser แล้วค่าเด้งกลับเป็น Google Chrome อัตโนมัติ',
      badge: 'PMHEE BROWSER · PERSISTENT SELECTION FIX',
      features: [],
      fixes: [
        'แก้ปัญหาระบบบันทึกการตั้งค่าเบราว์เซอร์ไม่ยอมเก็บตัวเลือก "Pmhee Browser" ทำให้พอกดเลือกแล้วตัวเลือกในหน้าต่างเด้งกลับเป็น Google Chrome ทันที ตอนนี้บันทึกและจำค่า Pmhee Browser ถาวรแม้ปิดเปิด Manager ใหม่'
      ]
    },
    {
      version: 'v2.3.140',
      date: '2026-12-07 08:55',
      type: 'feature',
      title: 'เพิ่มตัวเลือก "Pmhee Browser" พร้อมปุ่มดาวน์โหลดและติดตั้งอัตโนมัติในคลิกเดียว เปลี่ยนไอคอนเป็นโลโก้ PM และแก้บั๊กสลับเบราว์เซอร์แล้วเปิดเป็น Edge ค้าง',
      badge: 'PMHEE BROWSER · ONE-CLICK INSTALL · PM ICON · SWITCH FIX',
      features: [
        'เพิ่มตัวเลือกที่ 3 "Pmhee Browser" ในหน้าต่างเลือกเบราว์เซอร์ (แยกจาก Google Chrome และ Microsoft Edge ชัดเจน) พร้อมไอคอนประจำแอปแบบโลโก้ PM แทนไอคอนเดิม',
        'หากเครื่องยังไม่ได้ติดตั้ง Pmhee Browser ระบบจะแสดงปุ่ม "ดาวน์โหลด Pmhee Browser" พร้อมแถบความคืบหน้าให้กดติดตั้งได้ทันที โดยระบบเลือกโฟลเดอร์ติดตั้งให้เองทั้งหมดและซ่อนตำแหน่งไฟล์ไม่แสดงบนหน้าจอ',
        'แยกพื้นที่เก็บโปรไฟล์และแคชของ Pmhee Browser อิสระจาก Chrome และ Edge ลดปัญหาชนกันเมื่อสลับเบราว์เซอร์ใช้งาน'
      ],
      fixes: [
        'แก้ปัญหาเปลี่ยนเบราว์เซอร์แล้วเปิดจอเกมยังเปิดเป็น Microsoft Edge ตัวเดิมค้างอยู่ โดยระบบจะตรวจจับชนิดเบราว์เซอร์จริงทั้ง 3 แบบและเคลียร์ตัวเดิมที่ค้างอยู่ในพื้นหลังให้อัตโนมัติเมื่อปิดจอครบหรือสลับตัวเลือก',
        'ปรับช่องสถานะในหน้าต่างเลือกเบราว์เซอร์ให้แสดงเฉพาะสถานะความพร้อมใช้งาน ไม่แสดงตำแหน่งโฟลเดอร์ในเครื่อง'
      ],
      uiPreviews: [
        {
          title: 'หน้าต่างเลือก Browser ใหม่ (3 ตัวเลือก + ดาวน์โหลด Pmhee Browser อัตโนมัติ)',
          img: 'assets/updates/ui_v23140_pmhee_browser_selector.svg',
          mockupHtml: '<div style="background:#0f172a;border:1px solid rgba(56,189,248,.35);border-radius:10px;padding:12px;color:#e2e8f0;font-size:12px;"><div style="font-weight:800;color:#38bdf8;margin-bottom:8px;">🌐 เลือกเบราว์เซอร์ที่ใช้เปิดจอเกม</div><div style="display:flex;gap:8px;align-items:center;margin-bottom:8px;"><span style="font-weight:700;">เบราว์เซอร์:</span><span style="background:#111c33;border:1px solid #6366f1;border-radius:6px;padding:4px 10px;font-weight:700;color:#f8fafc;">🛡️ Pmhee Browser ▾</span></div><div style="background:#020617;border:1px solid rgba(52,211,153,.35);border-radius:7px;padding:7px 10px;color:#34d399;font-weight:600;margin-bottom:8px;">✅ พร้อมใช้งาน — Pmhee Browser ติดตั้งเรียบร้อยแล้ว</div><div style="background:linear-gradient(145deg,#131c2e,#1e1b4b);border:1px solid rgba(99,102,241,.45);border-radius:8px;padding:9px 10px;display:flex;align-items:center;gap:10px;"><div style="width:32px;height:32px;border-radius:8px;background:#131c2e;border:1px solid rgba(148,163,184,.4);display:flex;align-items:center;justify-content:center;font-weight:900;color:#7dd3fc;">PM</div><div style="flex:1;"><div style="font-weight:800;color:#f8fafc;">ติดตั้ง Pmhee Browser ในคลิกเดียว</div><div style="font-size:11px;color:#94a3b8;">ดาวน์โหลดและติดตั้งอัตโนมัติพร้อมไอคอน PM ไม่แสดงตำแหน่งโฟลเดอร์</div></div><span style="background:#0284c7;color:#fff;border-radius:6px;padding:5px 10px;font-weight:700;font-size:11px;">⬇️ ดาวน์โหลด</span></div></div>'
        }
      ]
    },
    {
      version: 'v2.3.139',
      date: '2026-12-07 08:45',
      type: 'fix',
      title: 'แก้ปัญหากล่อง "ยืนยันว่าคุณไม่ใช่บอท" (Cloudflare) ขึ้นมาขวางหน้าเลือกตัวละคร ทำให้บอทเข้าเกมไม่ได้',
      badge: 'HUMAN VERIFY · AUTO-TICK · ENTER WORLD · RESUME',
      features: [],
      fixes: [
        'เพิ่มระบบดักกล่อง "ยืนยันว่าคุณไม่ใช่บอท" ของ Cloudflare ที่ขึ้นมาขวางตอนกดเข้าเล่นที่หน้าเลือกตัวละคร: บอทจะรอให้ Cloudflare ตรวจผ่านเองก่อน (ไม่รบกวนการตรวจอัตโนมัติ) และหากรอแล้วยังไม่ผ่าน ระบบจะพยายามติ๊กช่องยืนยันให้อัตโนมัติ เพื่อให้บอทเข้าเล่นต่อได้ทันทีโดยไม่ต้องกลับมานั่งเฝ้าหน้าจอ',
        'เพิ่มการแจ้งเตือนที่แถบสถานะล็อกอินให้ชัดเจนว่าตอนนี้ระบบกำลังเคลียร์กล่องยืนยันอัตโนมัติ (🛡️ กำลังเคลียร์กล่องยืนยันไม่ใช่บอท) และกรณีที่ Cloudflare ขอให้ผู้เล่นยืนยันด้วยตัวเองเพียงครั้งเดียว ระบบจะบอกชัดว่าให้คลิกช่องในกล่องนี้ครั้งเดียวแล้วรอบถัดไปจะไม่ต้องยืนยันซ้ำ',
        'ระบบดักกล่องยืนยันทำงานตลอดเวลาตั้งแต่เปิดหน้าเกม ไม่ว่าจะพบกล่องนี้ตอนล็อกอิน หน้าเลือกเซิร์ฟเวอร์ หน้าเลือกตัวละคร หรือระหว่างสลับเซิร์ฟ บอทก็สามารถเคลียร์กล่องให้และเดินทางกลับเข้าโลกเกมต่อได้เอง'
      ]
    },
    {
      version: 'v2.3.138',
      date: '2026-12-07 00:58',
      type: 'fix',
      title: 'แก้ปัญหาโหมดพักกราฟิก (Zero-Render) ไม่ซ่อนภาพและยังเรนเดอร์ฉากหน้าล็อกอิน / หน้าเลือกเซิร์ฟเวอร์ / หน้าเลือกตัวละคร',
      badge: 'ZERO-RENDER · LOGIN & CHARACTER SELECT · FULL GPU/CPU SAVING',
      features: [],
      fixes: [
        'เมื่อเปิดโหมดพักกราฟิกอัตโนมัติ (Zero-Render) ระบบจะซ่อนภาพพื้นหลังและฉากของหน้าล็อกอิน หน้าเลือกเซิร์ฟเวอร์ และหน้าเลือกตัวละครทันที (ไม่ต้องรอให้เข้าสู่โลกเกมก่อน) โดยแสดงเป็นพื้นมืดเรียบพร้อมป้ายแจ้งเตือนพักกราฟิกและสถานะการทำงานของบอทแทน',
        'หยุดการวาดเฟรมแอนิเมชันและลดรอบอัปเดตหน้าจอของหน้าล็อกอินและหน้าเลือกตัวละครตั้งแต่ก่อนเข้าเกม ช่วยประหยัดการ์ดจอ (GPU) และซีพียู (CPU) ได้เต็มประสิทธิภาพแม้เปิดค้างรอคิวหรือรอเชื่อมต่อหลายสิบจอพร้อมกัน',
        'ระบบล็อกอินอัตโนมัติ ทะลุคิว ตรวจจับเซิร์ฟเวอร์ปิดปรับปรุง และการคลิกจอหรือกดปุ่มค้างภาพเพื่อดูหน้าจอทันที ยังทำงานได้ครบตามปกติ 100%'
      ]
    },
    {
      version: 'v2.3.137',
      date: '2026-12-07 00:10',
      type: 'fix',
      title: 'แก้ปัญหา Newรวมเงิน (Beta) เปิดทิ้งไว้ทั้งวันแล้วเงียบไม่ยอมรวมเงิน (ต้องกดหยุดแล้วเริ่มใหม่) เพิ่มระบบปลดล็อกและฟื้นตัวอัตโนมัติ 24 ชม.',
      badge: 'STEALTH CONSOLIDATE · 24/7 SELF-HEALING WATCHDOG · ZERO HANG',
      features: [],
      fixes: [
        'แก้ปัญหาระบบรวมเงินผ่านตลาดกลางหยุดทำงานเงียบๆ หลังเปิดทิ้งไว้นาน (เช่น มีบางจอค้างกลางขั้นตอน จอล็อกค้าง หรือระบบตรวจสอบคิวค้าง ทำให้ไม่ดึงคิวใหม่ทั้งวันจนต้องกดหยุดแล้วกดเริ่มใหม่)',
        'เพิ่มตัวจับเวลาสูงสุดและระบบตรวจสอบตัวเองอัตโนมัติ: หากพบขั้นตอนใดค้างเกิน 2.5 นาที รอบตรวจคิวค้างเกิน 45 วินาที หรือรอบทำงานค้างเกินกำหนด ระบบจะปลดล็อกตัวละคร ปล่อยตัวละครกลับไปทำงานต่อ และรีเซ็ตคิวให้เดินต่ออัตโนมัติทันที',
        'ปรับให้ประวัติการผิดพลาดชั่วคราวของตัวรับเงินถูกรีเซ็ตเองเมื่อผ่านไป 15 นาที เพื่อไม่ให้ตัวรับเงินติดพักคิวซ้ำง่ายๆ หลังใช้งานต่อเนื่องทั้งวัน และเมื่อกดหยุดระบบจะล้างสถานะค้างทั้งหมดให้สะอาดทันที'
      ]
    },
    {
      version: 'v2.3.136',
      date: '2026-12-07 00:02',
      type: 'improvement',
      title: 'อัปเกรดโหมด Burst (Newรวมเงิน) ให้ดูดเงินหลายจอต่อเนื่องไวขึ้นหลายเท่าแบบ Pipeline ไม่อืดรอคิวซ้ำซ้อน',
      badge: 'STEALTH CONSOLIDATE BURST · TURBO PIPELINE · ZERO IDLE GAP',
      features: [
        'ในโหมด Burst ตัวรับเงินจะยืนรอที่ร้านลุงโกโก้ต่อเนื่องจนกว่าจะดึงเงินจากตัวเด็กที่รอคิวครบทุกจอ (ไม่วิ่งกลับแมพฟาร์มแล้วย้อนกลับมาใหม่ทุกรอบ) พร้อมส่งตัวเด็กจอถัดไปมารอคิวพร้อมกันได้สูงสุด 4 จอและจัดคิวตัวเงินเยอะขึ้นก่อนอัตโนมัติ',
        'ตัดขั้นตอนหน่วงรอและการสุ่มค้นหาที่ไม่จำเป็นในโหมด Burst ทิ้งหมด ลดวงจรรอลงขาย/รอซื้อ/รอเคลมเงินจดหมายให้สั้นลง เหลือเวลาเพียงไม่กี่วินาทีต่อจอ (ส่วนโหมดเนียนปกติยังคงจังหวะและการแกล้งเปิดตลาดเหมือนเดิม 100%)',
        'เมื่อเปิดหรือเพิ่มคิวในโหมด Burst จะล้างคูลดาวน์ฝั่งตัวเด็กให้ทันทีไม่ต้องรอพักรอบเก่า'
      ],
      fixes: []
    },
    {
      version: 'v2.3.135',
      date: '2026-12-06 23:35',
      type: 'fix',
      title: 'แก้ปัญหา Cloud List Market ไม่อัปเดตเงื่อนไขรายการที่ซ้ำกับค่าเริ่มต้นของบอท (เช่น หินขัดเกรด 1 ก้อน → 100 ก้อน) ลงแต่ละจออัตโนมัติ',
      badge: 'CLOUD LIST MARKET · DEFAULT RULE SYNC · AUTO-HEAL EXISTING SUBSCRIBERS',
      features: [],
      fixes: [
        'แก้ปัญหากรณีผู้แชร์ Cloud List Market ปรับจำนวนขั้นต่ำ โหมดขาย หรือราคาของไอเทมที่มีอยู่ในค่าเริ่มต้นของบอทอยู่แล้ว (เช่น หินขัดเกรด หินออฟ กล่องรูน จากขายทีละ 1 ก้อน เป็นขายทีละ 100 ก้อน) แล้วเครื่องผู้ที่โหลดมาใช้งานอัปเดตเฉพาะตัวรายการแต่ไม่ดันค่าใหม่ลงแต่ละจอ',
        'หากในจอของลูกค้ายังมีรายการค่าเริ่มต้นของบอทที่ยังไม่เคยแก้ไขเองเลย ระบบจะยอมให้ Cloud List เข้ามาอัปเดตและซิงก์เงื่อนไขตามผู้แชร์ให้อัตโนมัติทันที (รวมถึงอัปเดตย้อนหลังให้จอที่ผูก Cloud List ค้างไว้ก่อนหน้านี้ด้วย)',
        'ยังคงปกป้องกฎที่ผู้ใช้แก้ไขราคาหรือจำนวนด้วยตัวเองไว้เหมือนเดิมไม่ถูกเขียนทับ และหากยกเลิกผูก Cloud List หรือผู้แชร์ลบรายการนั้นออก ระบบจะคืนค่าเริ่มต้นเดิมกลับมาให้เรียบร้อย'
      ]
    },
    {
      version: 'v2.3.134',
      date: '2026-12-06 22:30',
      type: 'fix',
      title: 'แก้ปัญหา Newรวมเงิน (Beta) วนพักคิวตัวรับเงิน 2 นาทีไม่ยอมโยกเงิน เมื่อเซิร์ฟเวอร์แจ้งช่องตลาดเต็มแม้รายการที่แสดงอยู่ยังไม่ถึง 20 ชิ้น',
      badge: 'STEALTH CONSOLIDATE · REACTIVE AUTO-UNLIST · ZERO STALL LOOP',
      features: [],
      fixes: [
        'แก้ปัญหาระบบ Newรวมเงิน (Beta) ติดลูปพักคิวตัวรับเงิน 2 นาทีซ้ำๆ และตัวเด็กซื้อสุ่มไปแล้วโยกเงินไม่สำเร็จ (0g) เมื่อเซิร์ฟเวอร์แจ้งว่า "ลงขายได้พร้อมกัน 20 รายการ · ถอนรายการเก่าก่อน" ทั้งที่หน้าตลาดกลางของตัวรับแสดงรายการที่กำลังขายอยู่ไม่ถึง 20 ชิ้น',
        'เมื่อตัวรับเงินลงขายอาวุธแล้วเซิร์ฟเวอร์ปฏิเสธว่าช่องตลาดเต็ม ระบบจะถอนรายการเก่าที่หมดอายุหรือราคาถูกที่สุดออกจากตลาดให้อัตโนมัติทันที แล้วลงขายอาวุธใหม่อีกรอบในขั้นตอนเดียวกันโดยไม่พักคิวและไม่ทำให้อาวุธในกระเป๋าถูกข้ามโดยไม่จำเป็น',
        'ปรับการตรวจจับหลังกดถอนรายการขายของเก่าให้แม่นยำขึ้น แม้ว่ารายการขายที่แสดงในหน้าตลาดจะขยับแทนที่จากรายการเก่ากว่าก็ยังนับว่าถอนสำเร็จและลงขายต่อได้ทันที'
      ]
    },
    {
      version: 'v2.3.133',
      date: '2026-12-06 21:50',
      type: 'fix',
      title: 'แก้ปัญหาระบบหยุด Renew เมื่อช่องตัวละครเต็ม 3/3 แล้วบอทยังขึ้นทำงาน/ค้างสถานะ Renew อยู่ ให้หยุดบอทและเคลียร์งาน Renew อัตโนมัติทันที',
      badge: 'RENEW SLOTS-FULL CLEAN HALT · AUTO TASK CLEAR',
      features: [],
      fixes: [
        'เมื่อระบบหยุดการ Renew เนื่องจากช่องตัวละครเต็ม 3/3 (หรือติดลิมิตลบ 1 ตัว/วัน หรือเก็บตัวเก่าไว้ป้องกันของแพงสูญหาย) ระบบจะหยุดการทำงานของบอทให้เรียบร้อย (เป็นสถานะหยุด/ยืนรอ ไม่ค้างขึ้นกำลังทำงาน) และล้างสถานะงาน Renew ที่ค้างอยู่ทันที',
        'หากผู้เล่นเข้าไปลบตัวละครเพื่อเปิดช่องว่าง กดปุ่มหยุดหรือเริ่มบอทใหม่ ยกเลิก Renew หรือกดเลือกตัวละครเข้าสู่โลกเกม ระบบจะล้างข้อความแจ้งเตือนช่องตัวละครเต็มและสถานะหยุด Renew ให้อัตโนมัติทันที'
      ]
    },
    {
      version: 'v2.3.132',
      date: '2026-12-06 21:25',
      type: 'fix',
      title: 'แก้ปัญหากด Renew แล้วค้างหน้า "กำลังเตรียมเช็กของราคาแพงฝากเข้าคลังร่วมก่อน Renew..." ไม่เดินต่อ (ทั้งตอนบอทหยุดทำงานและหลังอัปเดตบอทกลางเกม)',
      badge: 'RENEW PRE-VAULT CHECK FIX · HOT-RELOAD WATCHDOG · SAFE RPC TIMEOUTS',
      features: [],
      fixes: [
        'แก้ปัญหากดปุ่ม Renew แล้วหน้าจอค้างอยู่ที่สถานะ "กำลังเตรียมเช็กของราคาแพงฝากเข้าคลังร่วมก่อน Renew..." ไม่ขยับไปไหน โดยเฉพาะกรณีที่เพิ่งกดอัปเดตตัวช่วยกลางเกมโดยไม่ได้รีเฟรชจอ หรือตัวละครอยู่ในสถานะหยุดทำงาน (STANDBY) ให้ตัววนเช็กสถานะรอบใหม่เข้ามารับช่วงต่อและเริ่มตรวจสอบของแพงเข้าคลังร่วมได้ทันที',
        'แก้ปัญหาระบบเข้าใจผิดว่างาน Renew ที่เพิ่งกดเริ่มใหม่หมดอายุหรือซ้ำซ้อนกับรอบก่อนหน้าเมื่อพื้นที่เก็บสถานะในจอยังไม่อัปเดต ทำให้ขั้นตอนฝากของแพงและออกจากแมพหยุดกลางคันไม่ยอมทำงานต่อ',
        'เพิ่มตัวจับเวลาปลอดภัยให้กับการสแกนราคาตลาดของไอเทมจำนวนมาก การฝากของเข้าคลังร่วม และการออกจากแผนที่ก่อนสร้างตัวใหม่ เพื่อไม่ให้ขั้นตอนใดค้างรอคำตอบจากเซิร์ฟเวอร์นานเกินไป พร้อมระบบป้องกันไม่ให้ลบตัวละครเก่าทิ้งหากยังตรวจสอบคลังไม่เสร็จและเปิดคุ้มครองของมีค่าไว้',
        'เพิ่มระบบตรวจจับอัตโนมัติหากการตรวจสอบของราคาแพงก่อน Renew ค้างเกิน 15 วินาที ให้ช่วยกระตุ้นเริ่มขั้นตอนตรวจสอบและฝากคลังต่อให้อัตโนมัติทันที'
      ]
    },
    {
      version: 'v2.3.131',
      date: '2026-12-06 20:30',
      type: 'feature',
      title: 'ระบบนัดรวมเงินเข้าพ่อค้า CH 290+ (มาถึงก่อน เดลก่อน) + ปุ่มรวมเงินเข้าพ่อค้าราย User & ทั้งเซิร์ฟ + รองรับตัวละครที่อยู่หน้าล็อบบี้/คิวโดยไม่ค้างไม่ตัดเวลา',
      badge: 'MERCHANT HUB COLLECT · CH 290+ RENDEZVOUS · FIRST-COME FIRST-TRADED · LOBBY SAFE',
      features: [
        'เพิ่มปุ่มใหม่ "🧲 รวมเงินเข้าพ่อค้า" ข้างปุ่ม "💰 รวมเงิน User นี้ก่อน" ในหัวกลุ่มของผู้ฝากขายแต่ละราย รวมถึงเพิ่มโหมด "🧲 นัดเจอ CH 290+ (มาถึงก่อน เดลก่อน — แนะนำ)" ในหน้าต่างรวมเงินทั้งเซิร์ฟเวอร์ (ยังคงโหมดดึงทีละตัวและโหมดตลาดกลางแบบเดิมไว้ให้เลือกสลับได้ครบ)',
        'ระบบแนะนำแชนแนลนัดพบท้ายเซิร์ฟ (CH 290–300 เช่น CH 295) อัตโนมัติตามเครื่องเซิร์ฟเวอร์ที่ว่างและคิวน้อยที่สุด พร้อมปุ่มลัด CH 290 / 292 / 295 / 298 / 300 และช่องระบุเลข CH เองได้อิสระ',
        'ทำงานแบบ "มาถึงก่อน เดลก่อน" ภาษี 0%: ตัวรับเงินพ่อค้าจะไปยืนปักหลักรอที่ค่ายกลางป่า (Camp) บน CH นัดพบ และสั่งตัวละครผู้ฝากขายทุกตัวที่เลือกย้ายตามมาพร้อมกัน ตัวไหนเข้าค่ายถึงก่อนระบบรับเดลให้ก่อนทันทีตามลำดับ ไม่ต้องนั่งรอตัวที่กำลังติดคิวหรือคูลดาวน์ย้าย CH',
        'รองรับตัวละครที่กำลังพักอยู่หน้าล็อบบี้หรือหน้าเลือกตัวละคร: ระบบสามารถดึงเข้าตรงสู่ CH นัดพบ (290+) ให้ทันที พร้อมแสดงสถานะสดรายตัวครบถ้วน (กำลังย้าย CH, รอคิวเข้า CH พร้อมเลขคิว, ถึงค่ายแล้วรอคิวเดล, กำลังเดล และยอดที่รับสำเร็จ)',
        'เพิ่มปุ่ม "⏹ หยุดรับ & ปิดรอบตอนนี้" ในหน้าติดตามสถานะสด ให้พ่อค้ากดปิดรอบเมื่อไหร่ก็ได้โดยยังเก็บยอดที่รับสำเร็จไปแล้วครบถ้วน แยกลงบัญชีค้างเคลียร์ราย User และฝากเงินเข้าคลังตัวรับให้อัตโนมัติ พร้อมคุ้มครองยอดเก็บติดตัว (Keep) 2 ชั้นและดึงเฉพาะหลักแสน/หลักล้าน (ทีละ 100,000 Z) เหมือนเดิมทุกตัว'
      ],
      fixes: [
        'แก้ปัญหาตัวละครติดค้างหรือหลุดหมดเวลาระหว่างรอคิวข้ามเครื่องเซิร์ฟเวอร์ในรอบรวมเงิน โดยเปลี่ยนเป็นการติดตามสถานะเป็นระยะอย่างต่อเนื่องไม่บล็อกหน้าจอ และป้องกันไม่ให้ระบบสลับเครื่องคิวน้อยอัตโนมัติดึงตัวละครออกนอก CH นัดพบระหว่างกำลังรอคิวรวมเงิน',
        'ปรับปรุงการส่งคำขอเทรดในค่ายให้ลองส่งซ้ำอัตโนมัติอย่างนุ่มนวลหากตัวรับเพิ่งปิดหน้าต่างเทรดกับตัวละครก่อนหน้าเสร็จ ลดอาการรอค้างระหว่างเปลี่ยนคิวเดล',
        'แก้ปัญหาตัวละครที่หลุดติดคิวหลักร้อยหลังย้ายแชนแนลแล้วระบบเข้าใจผิดว่ายังอยู่ในเกมจนไม่ยอมสลับไปเครื่องที่คิวน้อยกว่าอัตโนมัติ ให้ตรวจจับสถานะคิวที่หน้าจอและสลับไปเครื่องที่ว่างกว่าทันที'
      ],
      uiPreviews: [
        {
          title: '🧲 ปุ่ม "รวมเงินเข้าพ่อค้า" + นัดเจอ CH 290+ (มาถึงก่อน เดลก่อน) + ติดตามคิวสดรายตัว',
          desc: 'กดนัดรับเงินเข้าตัวพ่อค้าได้ทั้งราย User และทั้งเซิร์ฟเวอร์ เลือก CH 290–300 คิวน้อยได้ในคลิกเดียว รองรับตัวที่อยู่หน้าล็อบบี้ ใครถึงค่ายก่อนเดลก่อนทันที พร้อมปุ่มหยุดรับและปิดรอบได้ทุกเมื่อ',
          img: 'assets/updates/ui_v23131_merchant_hub_collect.svg',
          mockupHtml: '<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(205px,1fr));gap:10px;font-family:sans-serif;font-size:11.5px;color:#e2e8f0;">'
            + '<div style="background:#052e2b;border:1px solid rgba(45,212,191,0.58);border-radius:10px;padding:10px;">'
            + '<div style="color:#5eead4;font-weight:700;margin-bottom:4px;">🧲 ปุ่มใหม่ข้างปุ่มรวมเงิน User</div>'
            + '<div style="color:#cbd5e1;">กด <b>รวมเงินเข้าพ่อค้า</b> ได้ทันทีราย User หรือเลือกโหมด <b>นัดเจอ CH 290+</b> ในหน้าต่างรวมเงินทั้งเซิร์ฟ</div>'
            + '</div>'
            + '<div style="background:#0c172a;border:1px solid rgba(56,189,248,0.52);border-radius:10px;padding:10px;">'
            + '<div style="color:#7dd3fc;font-weight:700;margin-bottom:4px;">📍 เลือก CH 290–300 คิวน้อย</div>'
            + '<div style="color:#cbd5e1;">แนะนำ CH ท้ายเซิร์ฟที่ว่างที่สุดให้อัตโนมัติ (ปุ่มลัด 290 / 292 / 295 / 298 / 300) พร้อมดึงตัวจากหน้าล็อบบี้เข้าตรง CH นัดพบ</div>'
            + '</div>'
            + '<div style="background:#261a08;border:1px solid rgba(251,191,36,0.55);border-radius:10px;padding:10px;">'
            + '<div style="color:#fde68a;font-weight:700;margin-bottom:4px;">⚡ มาถึงก่อน เดลก่อน · ปิดรอบได้ตลอด</div>'
            + '<div style="color:#cbd5e1;">ดูสถานะสดรายตัว (รอคิว CH / ถึงค่ายรอเดล / กำลังเดล / สำเร็จ) พร้อมปุ่ม <b>หยุดรับ &amp; ปิดรอบตอนนี้</b> โดยยอดที่รับแล้วบันทึกครบ</div>'
            + '</div></div>'
        }
      ]
    },
    {
      version: 'v2.3.130',
      date: '2026-12-06 19:30',
      type: 'fix',
      title: 'แก้หน้าต่างจัดการสกิล สเตตัส เซ็ตอุปกรณ์ และป๊อปอัปต่างๆ กดแล้วค้างไม่แสดงผล + แก้ปาร์ตี้เดินวนเข้า-ออกประตูวาร์ปซ้ำไปมา + ยกเครื่องซิงก์ชื่อตัวละคร Renew & Auto-Login + แก้ระบบสลับเครื่องคิวน้อยหน้าเลือกตัวละคร',
      badge: 'SKILL/STAT MODAL FREEZE FIX · PARTY PORTAL PING-PONG FIX · RENEW AUTO-LOGIN SYNC · LOW-QUEUE AUTO-SWITCH',
      features: [],
      fixes: [
        'แก้ปัญหาหน้าต่าง "จัดการสกิล (Skill Build)", "จัดการสเตตัส (Stat Build)", "จัดเซ็ตอุปกรณ์", หน้าต่างเลือกรูนสกิล รวมถึงหน้าต่างป๊อปอัปอื่นๆ ในโปรแกรม (เช่น หน้าต่าง Renew หลายจอ, โค้ดชวนเพื่อน และประวัติอัปเดต) กดเปิดแล้วค้างเงียบไม่แสดงหน้าต่างขึ้นมาและคลิกพื้นที่อื่นไม่ได้ ให้เปิดแสดงผลชัดเจนซ้อนทับเหนือหน้าต่างแก้ไขแผนฟาร์มทันทีและกดแก้ไขหรือปิดกลับได้อย่างราบรื่น',
        'ปรับปรุงการแสดงผลหน้าต่างจัดการสกิลในแผนที่มีหลายรอบรีสกิล (เช่น รอบเริ่มต้นและรอบรีสกิล #1) ให้แสดงข้อมูลสกิลและตัวเลือกปลุกพลังของแต่ละรอบได้ถูกต้องไม่สลับกัน',
        'แก้ปัญหาตัวละครเดินวนเข้า-ออกประตูวาร์ปซ้ำไปมาเมื่อเดินเท้าข้ามหลายแผนที่: เมื่อข้ามประตูวาร์ปเข้าสู่แผนที่ทางผ่านแล้ว ระบบจะไม่เผลอกระตุ้นประตูวาร์ปขากลับที่ตัวละครยืนทับอยู่ตอนโผล่เข้าแมพอีกต่อไป แต่ยังคงช่วยดันให้เข้าประตูวาร์ปขาไปที่ต้องการได้อย่างราบรื่น',
        'แก้ปัญหาลูกปาร์ตี้ที่มีแผนฟาร์มส่วนตัวอยู่แผนที่เลเวลสูงกว่าแผนที่ของหัวหน้าปาร์ตี้สลับเป้าหมายไปมาจนเดินเข้า-ออกวาร์ปไม่หยุด โดยให้ระบบยึดแผนที่ของหัวหน้าปาร์ตี้เป็นหลักก่อนเสมอ จดจำแผนที่ฟาร์มล่าสุดของหัวหน้าปาร์ตี้ไว้อย่างต่อเนื่อง และปรับเกณฑ์ช่วงห่างเลเวลของปาร์ตี้ให้ตรงกันทุกจุด',
        'แก้ปัญหาข้อผิดพลาดในระบบซิงก์ปาร์ตี้อัตโนมัติที่ทำให้ลูกปาร์ตี้เลเวลสูงกว่าหัวหน้าปาร์ตี้วาร์ปหรือเดินหนีไปแผนที่ตามแผนฟาร์มของตัวเองแล้ววาร์ปกลับมาแผนที่หัวหน้าปาร์ตี้สลับไปมาทุกๆ ไม่กี่วินาทีจนเงินหมดตัว พร้อมแยกการทำงานของระบบยึดแผนที่หัวหน้าปาร์ตี้ออกเป็นอิสระเพื่อไม่ให้แผนที่เป้าหมายของลูกปาร์ตี้หลุดหรือสลับกลับไปมาอีก',
        'เพิ่มระยะเว้นห่างจากประตูวาร์ปจริงในแผนที่ระหว่างการลากมอนสเตอร์ การยืนคุมจุดฟาร์ม และการวิ่งเก็บของดรอป เพื่อป้องกันไม่ให้ตัวละครเผลอเดินเฉียดเข้าประตูวาร์ปออกนอกแผนที่โดยไม่ได้ตั้งใจ',
        'ป้องกันไม่ให้สายซัพพอร์ตในโหมดตามช่วยเหลือเดินข้ามประตูวาร์ปหลุดออกจากแผนที่ฟาร์มหลักของปาร์ตี้เมื่อมีเพื่อนร่วมทีมเผลอหลุดเข้าวาร์ปชั่วคราว',
        'แก้ปัญหากด Renew แล้วตัวละครสลับกลับไปเข้าตัวเก่าหรือชื่อตัวละครในช่องตั้งค่า Auto-Login เด้งกลับเป็นชื่อเดิมที่หน้าเลือกตัวละคร โดยล็อกและซิงก์ชื่อตัวละครใหม่อัตโนมัติอย่างสมบูรณ์ระหว่างทุกขั้นตอน พร้อมหยุดรอที่หน้าเลือกตัวละครและแจ้งเตือนชัดเจนกรณีช่องตัวละครเต็ม 3/3 และติดลิมิตลบ 1 ตัว/วัน (ไม่กลับเข้าตัวเดิมโดยพลการ)',
        'แก้ปัญหาระบบหาเครื่องเซิร์ฟเวอร์คิวน้อยไม่ยอมสลับเครื่องเมื่อติดคิวยาวที่หน้าเลือกตัวละคร (เช่น คิวหลักร้อยในโหมด CH อัตโนมัติ) จนต้องกดรีเฟรชเอง โดยให้เลือกเครื่องที่ว่างกว่าพร้อมระบุ CH ของเครื่องนั้นโดยตรงเพื่อสลับไปคิวที่สั้นกว่าให้อัตโนมัติทันที'
      ],
      uiPreviews: [
        {
          title: '⚡ หน้าต่างจัดสกิล · สเตตัส · เซ็ตอุปกรณ์เปิดทันที + ปาร์ตี้ไม่วนประตูวาร์ป + ซิงก์ Renew & สลับเครื่องคิวน้อยอัตโนมัติ',
          desc: 'แก้ไขหน้าต่างซ้อนทับให้เปิดได้ทันที ป้องกันปาร์ตี้เดินวนเข้า-ออกประตูวาร์ป ล็อกซิงก์ชื่อตัวละครใหม่หลัง Renew สมบูรณ์ และสลับไปเครื่องที่ว่างกว่าพร้อมระบุ CH อัตโนมัติเมื่อติดคิวยาว',
          img: 'assets/updates/ui_v23130_modal_overlay_and_party_fix.svg',
          mockupHtml: '<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(205px,1fr));gap:10px;font-family:sans-serif;font-size:11.5px;color:#e2e8f0;">'
            + '<div style="background:#1e1038;border:1px solid rgba(168,85,247,0.55);border-radius:10px;padding:10px;">'
            + '<div style="color:#e9d5ff;font-weight:700;margin-bottom:4px;">⚡ จัดสกิล · สเตตัส · เซ็ตอุปกรณ์ เปิดทันที</div>'
            + '<div style="color:#cbd5e1;">กดแก้ไขสกิล สเตตัส รูนสกิล หรือเซ็ตอุปกรณ์ในแผนฟาร์มแล้วหน้าต่างเด้งขึ้นชัดเจนซ้อนทับอย่างถูกต้อง ไม่ค้างหน้าจออีกต่อไป</div>'
            + '</div>'
            + '<div style="background:#0c172a;border:1px solid rgba(56,189,248,0.52);border-radius:10px;padding:10px;">'
            + '<div style="color:#7dd3fc;font-weight:700;margin-bottom:4px;">🪟 ครบทุกหน้าต่างป๊อปอัป</div>'
            + '<div style="color:#cbd5e1;">รองรับทั้งแผนฟาร์มที่มีหลายรอบรีสกิล หน้าต่าง Renew หลายจอ โค้ดชวนเพื่อน และป๊อปอัปตั้งค่าทุกจุด เปิด-ปิดลื่นไหล</div>'
            + '</div>'
            + '<div style="background:#052e2b;border:1px solid rgba(52,211,153,0.52);border-radius:10px;padding:10px;">'
            + '<div style="color:#6ee7b7;font-weight:700;margin-bottom:4px;">🧭 ปาร์ตี้ไม่วนประตูวาร์ป</div>'
            + '<div style="color:#cbd5e1;">เดินข้ามหลายแมพไม่เด้งกลับ ลูกตี้ยึดแผนที่หัวหน้าปาร์ตี้ก่อนเสมอ และเว้นระยะจากประตูวาร์ประหว่างฟาร์ม</div>'
            + '</div>'
            + '<div style="background:#261a08;border:1px solid rgba(251,191,36,0.55);border-radius:10px;padding:10px;">'
            + '<div style="color:#fde68a;font-weight:700;margin-bottom:4px;">🔄 ซิงก์ Renew &amp; สลับเครื่องคิวน้อย</div>'
            + '<div style="color:#cbd5e1;">ล็อกชื่อตัวละครใหม่หลัง Renew ไม่เด้งกลับตัวเก่า (หยุดรอชัดเจนเมื่อช่องเต็ม 3/3) พร้อมสลับไปเครื่องว่างและระบุ CH อัตโนมัติเมื่อติดคิวยาว</div>'
            + '</div></div>'
        }
      ]
    },
    {
      version: 'v2.3.129',
      date: '2026-12-06 15:25',
      type: 'feature',
      title: 'ล็อกยอดเก็บติดตัว (Keep) 2 ชั้น & ดึงเอมทีละ 100,000 Z + แพ็กแว่นไว้เทรดก่อนลงตลาดกลางอัตโนมัติ + Cloud List Market เติมเฉพาะรายการที่ขาด (ไม่ทับของเดิม)',
      badge: 'KEEP GOLD · 100K STEP ONLY · AUTO PACK GLASSES · CLOUD LIST ADDITIVE MERGE',
      features: [
        'ปรับระบบดึงเอมในหน้าตลาดฝากขาย (ทั้งโหมดเทรดปกติ, เทรดตรงให้ลูกค้า, ดึงผ่านตลาดกลาง และรวมเงินทั้งเซิร์ฟเวอร์) ให้ดึงได้เฉพาะหลักแสนและหลักล้าน (ขั้นต่ำและทีละ 100,000 Z — ไม่ดึงเศษหลักหมื่น) เพื่อให้ตัวละครของผู้ฝากขายมีเงินหมุนเวียนติดตัวไว้ใช้งานเสมอ',
        'อัปเกรดหน้าต่างยืนยันการดึงเอมให้แสดงยอด "เก็บติดตัว (Keep)" และ "ดึงได้สูงสุด" ชัดเจน พร้อมปุ่มลัด 100K / 500K / 1M / 5M / 10M / Max ที่ปัดเป็นหลักแสนอัตโนมัติ และแจ้งเตือนทันทีหากกรอกเศษหลักหมื่นหรือยอดต่ำกว่า 100,000 Z',
        'ตารางตลาดฝากขายแสดงยอดพร้อมดึงแบบหลักแสน/หลักล้านโดยตรง และแสดงป้าย "ไม่ถึง 100K" อัตโนมัติหากตัวละครมียอดหลังหักเก็บติดตัวยังไม่ถึง 100,000 Z',
        'เพิ่มระบบกด "แพ็กไว้เทรด" อัตโนมัติก่อนลงตลาดกลาง: ไอเทมในรายการตั้งขายตลาดกลางอัตโนมัติที่ต้องแพ็กไว้เทรดก่อน (เช่น แว่นสกีเลนส์รุ้ง และแว่นตาที่ดรอปได้) ระบบจะแพ็กไว้เทรดให้ก่อนลงขายอัตโนมัติ พร้อมระบบป้องกันไม่ยุ่งกับแว่นแฟชั่นที่มีออปชัน หรือของที่กำลังสวมใส่ ล็อกไว้ หรือกันไว้ใช้ในชุดอุปกรณ์',
        'อัปเกรด Cloud List Market เป็นแบบเติมเฉพาะรายการที่ขาด (ไม่ทับของเดิม): เมื่อเลือกใช้ Cloud List Market กับหน้าจอใด ระบบจะเพิ่มเฉพาะรายการที่จอนั้นยังไม่มีโดยไม่ลบหรือเขียนทับรายการตั้งขายเดิมของจอ พร้อมแสดงจำนวนรายการที่ Cloud เติมเพิ่มให้บนแต่ละจอ',
        'ยกเลิกหรือเปลี่ยนไปใช้ Cloud List อื่นได้อย่างไร้กังวล: ระบบจะถอนออกเฉพาะรายการที่ Cloud เดิมเติมเข้ามาให้ โดยคงรายการเดิมของจอและรายการที่ผู้เล่นแก้ไขราคาหรือเงื่อนไขด้วยตัวเองไว้ครบถ้วน พร้อมซิงก์เพิ่ม/ลดรายการให้อัตโนมัติเมื่อผู้แชร์อัปเดต List บน Cloud'
      ],
      fixes: [
        'แก้ปัญหาพ่อค้าสามารถดึงเงินเกินยอด "เก็บติดตัว (Keep)" ที่ผู้ฝากขายตั้งไว้ได้ โดยเฉพาะกรณีที่ข้อมูลเงินในคลังยังไม่รีเฟรชหรือดึงผ่านตลาดกลางหลายรอบ โดยเพิ่มระบบล็อกและตรวจสอบยอดเก็บติดตัวแบบ 2 ชั้น ทั้งฝั่งเครื่องผู้ฝากขายเองและฝั่งเซิร์ฟเวอร์กลางก่อนเบิกคลัง ก่อนส่งเทรด และก่อนกดซื้อสินค้าบนตลาดกลางทุกครั้ง',
        'ป้องกันไม่ให้การอัปเดตรายการฝากขายเผลอรีเซ็ตค่า "เก็บติดตัว (Keep)" กลับเป็น 0 โดยไม่ตั้งใจ และเก็บยอดเก็บติดตัวไว้ในเครื่องผู้ฝากขายอย่างถาวรเพื่อคุ้มครองทันทีแม้ระหว่างรอรีเฟรชข้อมูล',
        'แก้ปัญหาปุ่ม "ขายวัสดุทั้งหมด" ที่ลุงโคโค่มองข้ามของดรอปมอนสเตอร์ระดับสูง (เช่น ดวงตาพายุ, หัวใจหิมะไม่ละลาย, ก้อนเงินบริสุทธิ์, ผลึกลมพันปี, แกนผลึกส้ม, ตะเกียงเหมืองเงิน) และวัตถุดิบทั่วไปบางชนิด พร้อมรีเซ็ตตัวกรองหมวดหมู่ร้านเป็น "ทุกหมวด" อัตโนมัติก่อนกดขาย และขายเฉพาะรายการที่อนุญาตอย่างปลอดภัยโดยไม่ไปยุ่งกับการล็อกไอเทมของผู้เล่น ขณะที่ยังคุ้มครองวัตถุดิบแรร์จากบอส, ของเควส, ของที่ล็อกไว้, รูน, การ์ด, หินขัด/หินออฟ และรายการตั้งขายตลาดกลางอัตโนมัติครบถ้วน'
      ],
      uiPreviews: [
        {
          title: '🛡️ ล็อกยอดเก็บติดตัว (Keep) 2 ชั้น · ดึงได้เฉพาะหลักแสน / หลักล้าน (ทีละ 100,000 Z)',
          desc: 'หักยอดเก็บติดตัว (Keep) และตัดเศษหลักหมื่นออกอัตโนมัติทุกช่องทางทั้ง P2P, เทรดตรง, ตลาดกลาง และรวมเงินทั้งเซิร์ฟเวอร์ เพื่อให้ตัวละครผู้ฝากขายไม่โดนดึงเงินจนหมดตัว',
          img: 'assets/updates/ui_v23129_stock_money_keep_and_100k_step.svg',
          mockupHtml: '<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(205px,1fr));gap:10px;font-family:sans-serif;font-size:11.5px;color:#e2e8f0;">'
            + '<div style="background:#052e2b;border:1px solid rgba(52,211,153,0.52);border-radius:10px;padding:10px;">'
            + '<div style="color:#6ee7b7;font-weight:700;margin-bottom:4px;">🔒 ล็อกเก็บติดตัว (Keep) 2 ชั้น</div>'
            + '<div style="color:#cbd5e1;">ตรวจสอบทั้งฝั่งเครื่องผู้ฝากขายและเซิร์ฟเวอร์กลางก่อนเบิกคลัง เทรด และซื้อตลาดกลาง ไม่ดึงเกินยอด Keep เด็ดขาด</div>'
            + '</div>'
            + '<div style="background:#261a08;border:1px solid rgba(251,191,36,0.52);border-radius:10px;padding:10px;">'
            + '<div style="color:#fde68a;font-weight:700;margin-bottom:4px;">✂️ ดึงเฉพาะหลักแสน / หลักล้าน</div>'
            + '<div style="color:#cbd5e1;">ขั้นต่ำและทีละ 100,000 Z (เช่น มี 3,383,291 Z · Keep 10,000 ➔ ดึงได้สูงสุด 3,300,000 Z เหลือติดตัว 83,291 Z)</div>'
            + '</div>'
            + '<div style="background:#0c172a;border:1px solid rgba(56,189,248,0.52);border-radius:10px;padding:10px;">'
            + '<div style="color:#7dd3fc;font-weight:700;margin-bottom:4px;">🤝 หน้าต่างดึงเอมชัดเจนขึ้น</div>'
            + '<div style="color:#cbd5e1;">โชว์ยอด Keep + ยอดดึงสูงสุด + ปัดเศษอัตโนมัติ พร้อมปุ่มลัด 100K / 500K / 1M / 5M / 10M / Max</div>'
            + '</div></div>'
        },
        {
          title: '🏪 Cloud List Market เติมเฉพาะรายการที่ยังไม่มี (ไม่ทับของเดิม) · ถอน/เปลี่ยน List ลบเฉพาะส่วนที่ Cloud เติมให้',
          desc: 'ผสานรายการขายจาก Cloud เพิ่มเข้าหน้าจอโดยรักษารายการเดิมไว้ครบ 100% แสดงจำนวนรายการที่เติมเพิ่ม (+N รายการ) และเมื่อยกเลิกหรือสลับไปใช้ List อื่นจะถอนออกเฉพาะส่วนที่ Cloud เคยเติมให้เท่านั้น',
          img: 'assets/updates/ui_v23129_cloud_market_additive_merge.svg',
          mockupHtml: '<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(205px,1fr));gap:10px;font-family:sans-serif;font-size:11.5px;color:#e2e8f0;">'
            + '<div style="background:#052e2b;border:1px solid rgba(45,212,191,0.52);border-radius:10px;padding:10px;">'
            + '<div style="color:#5eead4;font-weight:700;margin-bottom:4px;">➕ เติมเฉพาะส่วนที่ยังไม่มี</div>'
            + '<div style="color:#cbd5e1;">คงรายการตั้งขายเดิมของจอไว้ครบ 100% ไม่ลบ ไม่ทับราคาเดิม และเพิ่มเฉพาะรายการที่ขาดพร้อมป้ายจำนวน (+N รายการ)</div>'
            + '</div>'
            + '<div style="background:#1c1014;border:1px solid rgba(248,113,113,0.48);border-radius:10px;padding:10px;">'
            + '<div style="color:#fecaca;font-weight:700;margin-bottom:4px;">🧹 ยกเลิก/สลับ List ถอนแม่นยำ</div>'
            + '<div style="color:#cbd5e1;">เมื่อยกเลิกหรือเปลี่ยน Cloud List จะลบออกเฉพาะรายการที่ Cloud เดิมเติมเข้ามา ไม่กระทบรายการเดิมของจอ</div>'
            + '</div>'
            + '<div style="background:#261a08;border:1px solid rgba(251,191,36,0.5);border-radius:10px;padding:10px;">'
            + '<div style="color:#fde68a;font-weight:700;margin-bottom:4px;">✏️ คุ้มครองรายการที่แก้ไขเอง</div>'
            + '<div style="color:#cbd5e1;">หากผู้เล่นปรับราคาหรือเงื่อนไขของรายการใดเอง ระบบจะเปลี่ยนเป็นรายการส่วนตัวทันที ไม่โดน Cloud ทับหรือลบออก</div>'
            + '</div></div>'
        }
      ]
    },
    {
      version: 'v2.3.128',
      date: '2026-12-06 14:40',
      type: 'feature',
      title: 'ยกเครื่องระบบฝากขายเอม & ดึงเงินข้ามเครื่อง: แสดงสถานะสดในตาราง (คิวเข้าเซิร์ฟ/คูลดาวน์ย้าย CH/ขั้นตอนเทรด), ปุ่มดูสดและปลดล็อกรายแถว, เลือกเครื่องว่างอัตโนมัติเลี่ยงคิวเต็ม และสลับตลาดกลางในคลิกเดียวเมื่อติดคูลดาวน์ 5 นาที',
      badge: 'LIVE STOCK STATUS · FORCE UNLOCK · SMART LOW-QUEUE CH · 1-CLICK MARKET FALLBACK',
      features: [
        'แสดงสถานะการทำงานสดแบบเรียลไทม์ในคอลัมน์ "รายละเอียด" ของตารางตลาดฝากขายเอม แยกป้ายสีชัดเจนตามลำดับความสำคัญ: ขั้นตอนที่กำลังเทรดอยู่, ลำดับคิวเข้าเซิร์ฟเวอร์, เวลานับถอยหลังพักหน้าล็อบบี้หลังเทรด, เวลานับถอยหลังคูลดาวน์ย้าย CH และสถานะหน้าจอปัจจุบัน โดยยังคงแสดงหมายเหตุเดิมไว้ด้านล่างอย่างเป็นระเบียบ',
        'ปรับคอลัมน์ "เครื่อง / CH" ให้แสดงป้ายสถานะจริงเมื่อตัวละครอยู่ในคิวเข้าเซิร์ฟ (เช่น คิว #12) หรือพักหน้าล็อบบี้ แทนการแสดงค่าแผนที่ค้างเก่า ช่วยให้พ่อค้าและผู้ฝากขายรู้สถานะจริงของทุกจอได้ทันที',
        'เพิ่มปุ่ม "👁️ ดูสด" (เปิดหน้าต่างติดตามขั้นตอนการเทรดทันที) และปุ่ม "🛑 ปลดล็อก" บนแถวที่ขึ้นสถานะกำลังเทรด เพื่อช่วยเคลียร์คิวเทรดที่ค้างหรือไม่ตอบสนองได้ทันทีผ่านหน้าต่างยืนยันแบบไม่บล็อกหน้าจอ',
        'เพิ่มระบบตรวจจับความหนาแน่นของแต่ละเครื่องเซิร์ฟเวอร์ก่อนนัดย้าย CH เทรดและหลังจบการพักหน้าล็อบบี้ โดยเลือกช่องทางบนเครื่องที่ยังว่างมากที่สุดให้อัตโนมัติ ลดโอกาสโดนเตะไปต่อคิวหน้าเลือกตัวละคร',
        'เพิ่มการรอคูลดาวน์ย้าย CH ระยะสั้น (ไม่เกิน 45 วินาที) ให้อัตโนมัติพร้อมแสดงเวลานับถอยหลังแทนการตัดจบเทรดทันที และเมื่อติดคูลดาวน์ 5 นาทีของเซิร์ฟเวอร์เกม จะแสดงกล่องคำแนะนำชัดเจนพร้อมปุ่ม "🏪 สลับไปเทรดผ่านตลาดกลาง (ไม่ต้องย้าย CH)" ในคลิกเดียว'
      ],
      fixes: [
        'แก้ปัญหาสถานะ "🔄 กำลังเทรด" ค้างยาวในตารางตลาดฝากขายเมื่อการเชื่อมต่อสะดุดกลางคัน โดยเพิ่มระบบเคลียร์สถานะค้างอัตโนมัติทั้งฝั่งเครื่องและเซิร์ฟเวอร์กลาง รวมถึงอัปเดตสถานะสดของจอในเครื่องทับลงตารางทันทีแม้ระหว่างเทรด',
        'แก้ปัญหาตรวจจับคิวหน้าเลือกตัวละครคลาดเคลื่อน และแก้ปัญหาตัวละครหลังเทรดเสร็จติดคิวเข้าเครื่องเต็มค้างหน้าล็อบบี้โดยไม่สลับไปเครื่องที่ว่างกว่า (รวมถึงกรณีที่ปิดระบบล็อกอินอัตโนมัติไว้) ให้สลับเข้าเครื่องที่ว่างกว่าให้อัตโนมัติทันที'
      ],
      uiPreviews: [
        {
          title: '📡 ตารางฝากขายเอมแสดงสถานะสด · ปุ่ม 👁️ ดูสด / 🛑 ปลดล็อก · เลือกเครื่องว่างเลี่ยงคิว · สลับตลาดกลางในคลิกเดียว',
          desc: 'เห็นขั้นตอนเทรด คิวเข้าเซิร์ฟ คูลดาวน์ย้าย CH และเวลานับถอยหลังล็อบบี้สดในตาราง พร้อมปลดล็อกแถวค้างและสลับไปดึงผ่านตลาดกลางได้ทันทีเมื่อติดคูลดาวน์ 5 นาที',
          img: 'assets/updates/ui_v23128_stock_money_live_status_and_low_queue.svg',
          mockupHtml: '<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(205px,1fr));gap:10px;font-family:sans-serif;font-size:11.5px;color:#e2e8f0;">'
            + '<div style="background:#0c172a;border:1px solid rgba(56,189,248,0.52);border-radius:10px;padding:10px;">'
            + '<div style="color:#7dd3fc;font-weight:700;margin-bottom:4px;">📡 สถานะสดในตาราง + ป้ายคิว/ล็อบบี้</div>'
            + '<div style="color:#cbd5e1;">แสดงขั้นตอนเทรดสด, 🚦 คิวเข้าเซิร์ฟ #12, ⏱️ คูลดาวน์ย้าย CH และ ⏳ พักล็อบบี้ แทนข้อมูลแผนที่ค้างเก่า</div>'
            + '</div>'
            + '<div style="background:#1c1014;border:1px solid rgba(248,113,113,0.52);border-radius:10px;padding:10px;">'
            + '<div style="color:#fecaca;font-weight:700;margin-bottom:4px;">👁️ ดูสด &amp; 🛑 ปลดล็อกรายแถว</div>'
            + '<div style="color:#cbd5e1;">กดดูหน้าต่างเทรดสดหรือปลดล็อกคิวค้างได้จากหน้าตารางทันที พร้อมระบบปลดล็อกค้างอัตโนมัติ</div>'
            + '</div>'
            + '<div style="background:#07231d;border:1px solid rgba(52,211,153,0.52);border-radius:10px;padding:10px;">'
            + '<div style="color:#6ee7b7;font-weight:700;margin-bottom:4px;">⚡ เลี่ยงเครื่องเต็ม + สลับตลาดกลาง 1 คลิก</div>'
            + '<div style="color:#cbd5e1;">เลือกช่องบนเครื่องที่ว่างกว่าอัตโนมัติ รอคูลดาวน์สั้น ≤45 วิให้เอง และสลับดึงผ่านตลาดกลางได้ทันทีเมื่อติดคูลดาวน์ 5 นาที</div>'
            + '</div></div>'
        }
      ]
    },
    {
      version: 'v2.3.127',
      date: '2026-12-06 12:30',
      type: 'feature',
      title: 'เปิดตัวโหมด "🏕️ แคมป์จำลอง" ดูตัวละครทุกจอเดินฟาร์ม พักผ่อน ขึ้นบันไดสวรรค์ Renew หรือกู้จอมีปัญหาแบบเรียลไทม์ พร้อมคลิกสั่งงานได้ครบ',
      badge: 'LIVE IDLE CAMP · 6-ZONE ISLAND · 70-CHAR LAYOUT · INTERACTIVE LANDMARKS',
      features: [
        'เพิ่มโหมดมุมมองใหม่ "🏕️ แคมป์จำลอง" ข้างปุ่ม "เรียงปกติ" และ "จัดกลุ่มตามตี้" เปลี่ยนหน้ารายชื่อจอให้กลายเป็นเกาะแคมป์จำลองมีชีวิต เห็นตัวละครทุกจอเดินไปมาและทำกิจกรรมตามสถานะจริงแบบเรียลไทม์',
        'แบ่งพื้นที่เกาะแคมป์เป็น 6 โซนสำคัญที่เห็นสถานะชัดเจนทันที: ลานฟาร์มมอนสเตอร์พร้อมเต็นท์นักล่า (ตัวละครเดินฟันมอนสเตอร์พร้อมยอดเงินเด้ง), ตลาดกลางและคลังลุงโกโก้บนลานหินกรวด, บันไดสวรรค์และแท่นนางฟ้า Renew สีทองเรืองแสง (ตัวละครที่กำลัง Renew จะเดินไต่บันไดขึ้นแท่น), กองไฟพักผ่อนพร้อมหม้อต้มและขอนไม้ (ตัวที่หยุดบอทจะนั่งพักพร้อมฟอง 💤), บ่อน้ำพร้อมท่าเรือและห่วงชูชีพกู้จอ (ตัวที่กำลังโหลด หลุด หรือมีปัญหาจะตะเกียดตะกายในบ่อน้ำพร้อมป้ายเตือนชัดเจน) และมุมแจ้งเตือน/คุก',
        'ตกแต่งฉากหมู่บ้าน 2D RPG วาดมือครบชุด ทั้งเกาะหญ้าหลากโทนสี ดอกไม้ป่า ชายฝั่งฟองคลื่น ทางเดินหินกรวดโค้งเชื่อมทุกโซน ต้นสนรอบเกาะ เสาตะเกียงส่องแสงอุ่น ใบบัวลอยน้ำ ประกายไฟกองไฟ ขนนกสีทอง และแสงระยิบระยับรอบตลาดกับคลังสมบัติ',
        'แสดงเลเวล เงิน Zeny และหลอดพลังชีวิตเหนือศีรษะทุกตัวละคร พร้อมขยายชื่อจอและรายได้ต่อชั่วโมงเมื่อชี้เมาส์หรือซูมเข้า และรองรับการจัดวางสูงสุดถึง 70 ตัวละครโดยไม่ซ้อนทับกัน',
        'รองรับการลากเลื่อนแผนที่ ซูมเข้า-ออก ปุ่มกระโดดไปยังแต่ละโซนในคลิกเดียว รวมถึงทำงานร่วมกับช่องค้นหาและตัวกรองสถานะด้านบนได้ทันที',
        'เพิ่ม "💰 ถุงเงินรวมกลางหมู่บ้าน" วางเด่นอยู่กลางลานหินกรวดสี่แยก แสดงยอด Zeny รวมทุกจอพร้อมชิปแยกตามเซิร์ฟเวอร์ทันที ขนาดถุงเงินจะขยายใหญ่ขึ้นตามยอดเงินรวมจริง พร้อมแอนิเมชันถุงเงินเด้งดึ๋งและเหรียญทองกระจัดกระจายทุกครั้งที่ยอดเงินเพิ่มหรือเอาเมาส์ชี้/คลิก โดยคลิกที่ถุงเงินเพื่อเปิดสรุปยอดเงินติดตัว คลังร่วม และรายได้ต่อชั่วโมงแยกแต่ละเซิร์ฟเวอร์ พร้อมปุ่มลัดเปิดหน้า รวมเงิน, Newรวมเงิน และตลาดกลางได้ในคลิกเดียว',
        'คลิกที่ตัวละครใดก็ได้เพื่อเปิดการ์ดควบคุมครบวงจร (เริ่ม/หยุดบอท, เปิด/ปิดจอ, โฟกัสจอ, รีเฟรช, แผนฟาร์ม, Renew, กระเป๋า, ตลาดกลาง และตอบยืนยันตัวตน) และคลิกที่สิ่งปลูกสร้างแต่ละจุดเพื่อสั่งงานรวมได้ทันที เช่น เปิดตลาดกลาง, ดึงของจากคลังลุงโกโก้หลายจอ, เปิดหน้าเลือกตัว Renew, สั่งเริ่มบอทที่หยุดอยู่ทั้งหมด หรือรีเฟรชจอที่มีปัญหาทั้งหมดในปุ่มเดียว'
      ],
      fixes: [
        'พักการวาดภาพแคมป์จำลองให้อัตโนมัติทันทีเมื่อสลับไปแท็บอื่น สลับกลับมุมมองปกติ หรือพับหน้าต่างเบราว์เซอร์ เพื่อประหยัดซีพียูและรองรับโหมดลดการเคลื่อนไหวอย่างเต็มรูปแบบ',
        'แก้ปัญหาเมนูจัดการจอ (ปุ่ม ☰ บนการ์ดจอเกม) เปิดแล้วค้างปิดไม่ได้ ให้สามารถกดปุ่มเดิม กดพื้นที่ว่างด้านนอก กดเลือกคำสั่งในเมนู หรือกดปุ่ม Esc เพื่อปิดได้ทันทีโดยไม่ค้างระหว่างอัปเดตสถานะอัตโนมัติ',
        'แก้ปัญหาหน้าต่างป๊อปอัป (เช่น หน้าต่างดึงเอมข้ามเครื่อง และหน้าต่างกรอกข้อมูลอื่นๆ) ปิดตัวเองโดยไม่ตั้งใจเวลาลากเมาส์คลุมตัวเลขหรือข้อความในช่องกรอกแล้วเผลอปล่อยเมาส์ออกนอกกรอบหน้าต่าง โดยจะปิดเฉพาะเมื่อคลิกบนพื้นหลังด้านนอกโดยตรงเท่านั้น',
        'แก้ปัญหาหลัง Renew สร้างตัวละครใหม่แล้วบอทเผลอล็อกอินกลับเข้าไปเล่นตัวละครเก่าแทน (โดยเฉพาะกรณีที่เก็บตัวเก่าไว้ไม่ลบหรือมีตัวละครหลายช่อง) โดยล็อกเป้าหมายและยืนยันช่องตัวละครใหม่ทุกครั้งก่อนเข้าเกม พร้อมระบบตรวจจับและสลับออกเข้าตัวละครใหม่อัตโนมัติหากเกมพาเข้าตัวเดิม',
        'ระบบ Renew สลับใช้ตัวละครเลเวล 1 ที่มีอยู่ในไอดีอัตโนมัติเมื่อสล็อตตัวละครเต็มหรือติดโควต้าลบตัวละครวันละ 1 ตัว แล้วเดินไปดึงของจากคลังก่อนเริ่มฟาร์มต่อทันที'
      ],
      uiPreviews: [
        {
          title: '🏕️ แคมป์จำลอง 6 โซนมีชีวิต · รองรับ 70 ตัวละครไม่ทับกัน · คลิกตัวละครและสิ่งปลูกสร้างสั่งงานได้ทันที',
          desc: 'สลับมาดูตัวละครเดินฟาร์ม ขายของ ขึ้นบันไดสวรรค์ Renew นั่งพักรอบกองไฟ หรือเช็กจอมีปัญหาในบ่อน้ำ พร้อมซูม/เลื่อนและคลิกจัดการครบทุกคำสั่ง',
          img: 'assets/updates/ui_v23127_live_idle_camp_view.svg',
          mockupHtml: '<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(205px,1fr));gap:10px;font-family:sans-serif;font-size:11.5px;color:#e2e8f0;">'
            + '<div style="background:#0b1724;border:1px solid rgba(52,211,153,0.5);border-radius:10px;padding:10px;">'
            + '<div style="color:#6ee7b7;font-weight:700;margin-bottom:4px;">⚔️ 6 โซนมีชีวิต + เลเวล &amp; Zeny เหนือหัว</div>'
            + '<div style="color:#cbd5e1;">แยกโซนฟาร์ม ตลาด/คลัง บันไดสวรรค์ Renew กองไฟพักผ่อน บ่อน้ำจอมีปัญหา และมุมแจ้งเตือน รองรับ 70 ตัวละครไม่ซ้อนทับ</div>'
            + '</div>'
            + '<div style="background:#16140a;border:1px solid rgba(250,204,21,0.5);border-radius:10px;padding:10px;">'
            + '<div style="color:#fef08a;font-weight:700;margin-bottom:4px;">💰 ถุงเงินรวมกลางหมู่บ้าน &amp; สิ่งปลูกสร้างสั่งงานรวม</div>'
            + '<div style="color:#cbd5e1;">ถุงเงินยักษ์กลางลานขยายใหญ่ตามยอด Zeny เด้งแจกเหรียญทองและแยกยอดแต่ละเซิร์ฟเวอร์ พร้อมคลิกตลาดกลาง คลังลุงโกโก้ แท่นสวรรค์ กองไฟ หรือบ่อน้ำสั่งงานรวมทันที</div>'
            + '</div>'
            + '<div style="background:#0c1426;border:1px solid rgba(56,189,248,0.52);border-radius:10px;padding:10px;">'
            + '<div style="color:#7dd3fc;font-weight:700;margin-bottom:4px;">🧙 คลิกตัวละครเปิดการ์ดควบคุม + ซูม/เลื่อน</div>'
            + '<div style="color:#cbd5e1;">ลากแผนที่ ซูมดูใกล้ๆ และคลิกตัวละครเพื่อเริ่ม/หยุดบอท โฟกัสจอ เปิดกระเป๋า ตลาด หรือจัดการยืนยันตัวตนได้ครบในหน้าเดียว</div>'
            + '</div></div>'
        }
      ]
    },
    {
      version: 'v2.3.126',
      date: '2026-12-06 12:10',
      type: 'fix',
      title: 'แก้ปัญหากลุ่มแถบสถานะและเซิร์ฟเวอร์ในหน้ารายชื่อจอแสดงซ้ำหลายแถวเมื่อพับเก็บ รีเฟรช หรือจัดเรียง',
      badge: 'PROFILES GROUP DEDUP FIX · SMOOTH COLLAPSE',
      features: [],
      fixes: [
        'แก้ปัญหากลุ่มแถบสถานะและเซิร์ฟเวอร์ในหน้ารายชื่อจอ (เช่น แถบบอทที่หยุดทำงาน และแถบเซิร์ฟเวอร์) แสดงซ้ำซ้อนกันหลายแถวเมื่อพับเก็บ/ขยายกลุ่ม สลับมุมมอง รีเฟรชข้อมูลอัตโนมัติ หรือเปลี่ยนการจัดเรียงและตัวกรอง',
        'ปรับปรุงการพับเก็บและขยายแถบกลุ่มในหน้ารายชื่อจอให้อัปเดตเฉพาะเนื้อหาด้านในโดยไม่สร้างแถบหัวซ้ำ รักษาสถานะการเลือก การพับกลุ่ม และตำแหน่งเลื่อนหน้าจอได้อย่างถูกต้อง'
      ]
    },
    {
      version: 'v2.3.125',
      date: '2026-12-06 11:20',
      type: 'feature',
      title: 'ยกเครื่องหน้าจอ Manager โฉมใหม่ระดับโปรดักชัน: แถบหัวกระชับ, ค้นหา+กรอง+สลับ 3 มุมมอง, แถบคำสั่งด่วน Ctrl+K, สั่งงานหลายจอพร้อมกัน และลื่นไหล 60fps ทุกแท็บ',
      badge: 'PRODUCTION UI/UX · 3 VIEW MODES · CTRL+K PALETTE · SEASON PASS AUTO-CLAIM · POST-RENEW VAULT PULL',
      features: [
        'เพิ่มระบบรับของรางวัล Season Pass อัตโนมัติในโหมดรับของรางวัลกิจกรรม: กดรับรางวัลทั้งสายฟรีและสายพรีเมียมได้ทันทีเมื่อผ่านภารกิจ โดยข้ามรางวัลเลือกปีกขั้นที่ 50 (สายพรีเมียม) ให้ผู้เล่นเลือกเองเพื่อไม่ให้พลาดรางวัลถาวร พร้อมเช็กน้ำหนักกระเป๋าอัตโนมัติให้รับทองและเพชรได้ทันทีส่วนยาหรือไอเทมจะรอจนกระเป๋าว่างก่อน',
        'อัปเกรดลำดับการทำงานหลัง Renew ตัวละครใหม่: เมื่อตัวละครใหม่ออกจากห้องหุ่นไม้แล้ว บอทจะเดินไปดึงของและเงินที่ฝากไว้จากคลังร่วม (รวมถึงคลังค่าย) คืนเข้าตัวและสวมใส่อุปกรณ์ให้เรียบร้อยก่อน แล้วจึงค่อยเริ่มฟาร์มอัตโนมัติ',
        'ย่อแถบด้านบนให้กระชับเหลือ 2 ชั้นและรวมปุ่มตั้งค่ากับเครื่องมือรองเข้าเมนูแบบคลิกเปิด ทำให้เปิดหน้าแรกมาเห็นการ์ดจอเกมได้ทันทีโดยไม่ต้องเลื่อนลงไกล และซ่อนแถบหัวซ้ำซ้อนอัตโนมัติเมื่อสลับไปหน้าตลาดกลาง กระเป๋ารวม หรือหน้าเครื่องทั้งหมด',
        'เพิ่มแถบค้นหาและตัวกรองหน้าจอเกมแบบติดด้านบน ค้นหาได้ทันทีตามชื่อจอ ชื่อตัวละคร แผนที่ หรือเซิร์ฟเวอร์ พร้อมปุ่มกรองสถานะ (ทั้งหมด / กำลังฟาร์ม / แจ้งเตือน / หยุดอยู่ / ออนไลน์) และตัวเรียงลำดับใหม่ (แจ้งเตือนขึ้นก่อน, Zeny มากสุด, รายได้ต่อชั่วโมง, เลเวล, น้ำหนัก)',
        'เพิ่มโหมดสลับมุมมองรายชื่อจอเกม 3 แบบในคลิกเดียว: แบบกะทัดรัด (ดูได้หลายจอพร้อมกัน), แบบมาตรฐาน (สมดุลครบถ้วน) และแบบตาราง (สแกนตัวเลขและสั่งงานเร็วสำหรับคนคุมหลายสิบจอ) โดยจดจำมุมมองที่เลือกไว้ให้อัตโนมัติ',
        'เพิ่มระบบติ๊กเลือกหลายจอ (รองรับกด Shift+คลิก เพื่อเลือกเป็นช่วง) พร้อมแถบคำสั่งด่วนด้านล่างสำหรับสั่งเริ่มบอท หยุดบอท ตั้งแผน Renew เปลี่ยนเซิร์ฟเวอร์ หรือลบหลายจอได้ในครั้งเดียว',
        'เพิ่มหน้าต่างค้นหาและสั่งงานด่วนด้วยปุ่มลัด Ctrl+K (หรือปุ่ม ⌘K มุมบนขวา) ช่วยกระโดดไปโฟกัสจอ เปิดกระเป๋า เปิดแผน สลับแท็บ หรือสลับมุมมองได้จากคีย์บอร์ดทันที',
        'รวมปุ่มเครื่องมือลอยขอบขวาทั้งหมดเข้าสู่แถบเครื่องมือด้านขวาแบบเป็นระเบียบพร้อมปุ่มพับเก็บ ไม่ซ้อนทับกันเองและไม่บังการ์ดจอเกมอีกต่อไป',
        'เปลี่ยนกล่องแจ้งเตือน กล่องยืนยัน และช่องกรอกชื่อทั้งหมดในทุกแท็บให้เป็นหน้าต่างธีมมืดดีไซน์เดียวกันทั้งระบบ พร้อมแถบแจ้งเตือนมุมขวาที่หยุดนับเวลาเมื่อเอาเมาส์ชี้ โครงโหลดล่วงหน้าระหว่างดึงข้อมูล และแถบเตือนเมื่อการเชื่อมต่อเซิร์ฟเวอร์สะดุด'
      ],
      fixes: [
        'แก้ปัญหาแถบสถานะ Renew ค้างข้อความกำลังฝากของราคาแพงทั้งที่จอเกมไปถึงหน้าเลือกตัวละครหรือเข้าตัวละครใหม่แล้ว โดยปรับปรุงให้ซิงก์สถานะต่อเนื่องข้ามการรีโหลดหน้าจอและไม่ให้ขั้นตอนเก่ามาทับสถานะล่าสุด',
        'ปรับป้ายสถานะรอดึงคลังและข้อความตัวเลือกฝากคลังในหน้า Renew หลายจอให้สื่อความหมายตรงกับระบบดึงคลังอัตโนมัติหลังสร้างตัวละครใหม่',
        'แก้ปัญหาตัวอักษรและปุ่มหลักบางจุดสีกลืนกับพื้นหลัง ปรับขนาดตัวอักษรภาษาไทยให้อ่านง่ายคมชัดสบายตา และลดกรอบเรืองแสงซ้ำซ้อนเพื่อให้การ์ดที่มีปัญหาหรือแจ้งเตือนเด่นชัดขึ้นทันที',
        'แก้ปัญหาหน้า "หน้าเครื่องทั้งหมด", "กระเป๋ารวม", "ตลาดกลาง" และหน้าจำลองบิลด์ กระพริบหรือเด้งกลับด้านบนระหว่างอัปเดตข้อมูลอัตโนมัติ โดยปรับเป็นการอัปเดตเฉพาะตัวเลขและเวลานับถอยหลังที่เปลี่ยนจริง พร้อมจำตำแหน่งเลื่อนหน้าจอไว้ครบถ้วน',
        'แก้ปัญหาป้ายตัวเลขจำนวนไอเทมบนแท็บ "กระเป๋ารวม" ล้นขอบเมื่อมีไอเทมหลักหมื่นชิ้น (ย่อแสดงเป็น 29.7k พร้อมดูยอดเต็มเมื่อชี้เมาส์) และปรับหน่วยเงินในหน้าเครื่องทั้งหมดให้แสดงเป็น z ตรงกันทุกจุด',
        'แก้ปัญหาหน้าตลาดกลางซ่อนข้อผิดพลาดเงียบๆ เมื่อดึงข้อมูลไม่สำเร็จ ตอนนี้แสดงแถบแจ้งเตือนพร้อมปุ่มลองใหม่อย่างชัดเจน และแก้การ์ดแผงควบคุมตลาดกลางไม่ให้ล้นจอ',
        'เพิ่มความลื่นไหลของหลอด HP/SP แถบเลื่อนใต้แท็บ และหยุดแอนิเมชันเบื้องหลังทันทีเมื่อพับหน้าต่างหรือจบหน้าโหลดเริ่มต้น ช่วยลดภาระการ์ดจอและรองรับโหมดลดการเคลื่อนไหวได้อย่างสมบูรณ์'
      ],
      uiPreviews: [
        {
          title: '🎛️ โฉมใหม่ Obsidian Console · ค้นหา/กรอง 3 มุมมอง · สั่งงานด่วน Ctrl+K · แถบเครื่องมือขวาไม่บังการ์ด',
          desc: 'แถบหัวกระชับ 2 ชั้น พร้อมโหมดกะทัดรัด/มาตรฐาน/ตาราง เลือกสั่งงานหลายจอ แถบเครื่องมือขวาเป็นระเบียบ และแอนิเมชัน 60fps ลื่นไหลทุกแท็บ',
          img: 'assets/updates/ui_v23125_production_ui_ux_motion_upgrade.svg',
          mockupHtml: '<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(210px,1fr));gap:10px;font-family:sans-serif;font-size:11.5px;color:#e2e8f0;">'
            + '<div style="background:#0c121e;border:1px solid rgba(56,189,248,0.48);border-radius:10px;padding:10px;">'
            + '<div style="color:#7dd3fc;font-weight:700;margin-bottom:4px;">🔍 ค้นหา + กรอง + 3 มุมมอง</div>'
            + '<div style="color:#cbd5e1;">สลับ Compact / Standard / Table ทันที เรียงการ์ดแจ้งเตือนขึ้นบนสุด พร้อมติ๊กเลือกสั่งงานหลายจอในครั้งเดียว</div>'
            + '</div>'
            + '<div style="background:#0c121e;border:1px solid rgba(52,211,153,0.45);border-radius:10px;padding:10px;">'
            + '<div style="color:#6ee7b7;font-weight:700;margin-bottom:4px;">⚡ ปุ่มลัด Ctrl+K &amp; แถบขวาใหม่</div>'
            + '<div style="color:#cbd5e1;">พิมพ์ชื่อจอหรือคำสั่งเพื่อเปิดทันที พร้อมจัดระเบียบปุ่มเครื่องมือขอบขวาทั้งหมดไม่ให้ชนกันหรือบังการ์ด</div>'
            + '</div>'
            + '<div style="background:#0c121e;border:1px solid rgba(250,204,21,0.42);border-radius:10px;padding:10px;">'
            + '<div style="color:#fde68a;font-weight:700;margin-bottom:4px;">🚀 อัปเดตนิ่ง 60fps ทุกแท็บ</div>'
            + '<div style="color:#cbd5e1;">อัปเดตตัวเลขและเวลานับถอยหลังแบบไม่กระพริบ จำตำแหน่งเลื่อนหน้าจอ และแสดงแถบเตือนเมื่อเชื่อมต่อสะดุด</div>'
            + '</div></div>'
        }
      ]
    },
    {
      version: 'v2.3.124',
      date: '2026-12-06 10:50',
      type: 'feature',
      title: 'อัปเกรดระบบ Renew ถอนของตลาดกลางเข้าคลังร่วมอัตโนมัติ, ย้ายหมวก+แว่นเข้าหมวดเครื่องประดับ และแก้กระเป๋ารวมค้นหากล่องรูน',
      badge: 'RENEW MARKET UNLIST · ACCESSORY SELL CATEGORY · GLOBAL BAG RUNEBOX',
      features: [
        'อัปเกรดระบบ Renew ตัวละคร: ก่อนลบตัวเก่า บอทจะเช็กและกดรับจดหมาย จากนั้นวาร์ปกลับค่ายไปถอนรายการที่วางขายค้างอยู่ในตลาดกลางทั้งหมดกลับเข้ากระเป๋า แล้วนำของที่ถอนมาพร้อมของราคาแพงและเหรียญทั้งหมดฝากเข้าคลังร่วมไอดีให้อัตโนมัติ (ถ้าคลังเต็มหรือไม่มีสิทธิ์ฝากคลัง จะเก็บตัวเก่าไว้ไม่ลบเพื่อป้องกันของหาย)',
        'ย้าย "หมวก" และ "แว่น" ไปรวมอยู่ในหมวด "เครื่องประดับ/หมวก/แว่น" ในตั้งค่า Auto ขายของร้านลุงโกโก้ เพื่อให้แยกการขายออกจากเสื้อผ้า/ชุดเกราะ/โล่ได้ตามต้องการทั้งในหน้าตั้งค่าในเกมและหน้า Manager'
      ],
      fixes: [
        'แก้ปัญหาหน้าต่าง "กระเป๋ารวม" ค้นหา "กล่องรูน" ไม่เจอเมื่อตัวละครอยู่ในโลกออนไลน์ ทำให้ตอนนี้แสดงจำนวน มูลค่า และจัดการกล่องรูนในกระเป๋ารวมได้ครบทุกจอ'
      ],
      uiPreviews: [
        {
          title: '🕊️ Renew ถอนตลาดกลาง + ฝากคลัง · 💍 หมวดเครื่องประดับ/หมวก/แว่น · 📦 กระเป๋ารวมพบกล่องรูน',
          desc: 'ถอนของตลาดกลางและรับจดหมายเข้าคลังร่วมอัตโนมัติก่อน Renew พร้อมแยกหมวก/แว่นออกจากชุดเกราะ และแสดงกล่องรูนครบในกระเป๋ารวม',
          img: 'assets/updates/ui_v23124_renew_unlist_hat_acc_and_runebox_inv.svg',
          mockupHtml: '<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(210px,1fr));gap:10px;font-family:sans-serif;font-size:11.5px;color:#e2e8f0;">'
            + '<div style="background:#0c192c;border:1px solid rgba(56,189,248,0.55);border-radius:10px;padding:10px;">'
            + '<div style="color:#7dd3fc;font-weight:700;margin-bottom:4px;">🕊️ Renew ถอนตลาดกลางก่อนฝากคลัง</div>'
            + '<div style="color:#cbd5e1;">รับจดหมาย ➔ กลับค่ายถอนของที่ตั้งขายอยู่ ➔ ฝากคลังร่วมและเหรียญครบก่อนลบตัวเก่า</div>'
            + '</div>'
            + '<div style="background:#1a1228;border:1px solid rgba(192,132,252,0.55);border-radius:10px;padding:10px;">'
            + '<div style="color:#e9d5ff;font-weight:700;margin-bottom:4px;">💍 หมวดเครื่องประดับ/หมวก/แว่น</div>'
            + '<div style="color:#cbd5e1;">ย้ายหมวกและแว่นออกจากหมวดชุดเกราะ มาควบคุมระดับการขายร่วมกับเครื่องประดับ</div>'
            + '</div>'
            + '<div style="background:#07231d;border:1px solid rgba(16,185,129,0.55);border-radius:10px;padding:10px;">'
            + '<div style="color:#6ee7b7;font-weight:700;margin-bottom:4px;">📦 กระเป๋ารวมพบกล่องรูนครบ</div>'
            + '<div style="color:#cbd5e1;">แสดงกล่องรูน ราคากลาง และจำนวนที่มีอยู่ในหน้ากระเป๋ารวมทุกจอ</div>'
            + '</div></div>'
        }
      ]
    },
    {
      version: 'v2.3.123',
      date: '2026-12-06 10:12',
      type: 'fix',
      title: 'แก้ปัญหาบอทไม่วางขาย "กล่องรูน" ในตลาดกลาง, ปรับปรุง Cloud List Market และแก้ปัญหาจอค้างขาว/กินแรมการ์ดจอสะสม',
      badge: 'RUNE BOX MARKET FIX · CLOUD LIST GUARD · GPU & ZERO-RENDER STABILITY',
      features: [
        'ซ่อมรายการ "กล่องรูน" ที่ผู้ใช้เพิ่มไว้ในตลาดกลางก่อนหน้านี้ให้อัตโนมัติ ทำให้กลับมาวางขายและเช็กราคากลางได้ทันทีโดยไม่ต้องลบเพิ่มใหม่',
        'ปรับปรุงระบบ Cloud List Market เมื่อผู้ใช้แก้ไขหรือบันทึกรายการขายของจอนั้นด้วยตนเอง ระบบจะปลดการผูกซิงก์ให้จอนั้นอัตโนมัติ และไม่ล้างไอเทมที่กดเพิ่มเองในหน้าจอเกมทุก 30 วินาที'
      ],
      fixes: [
        'แก้บั๊กที่ระบบไม่นำ "กล่องรูน" ที่ตั้งค่าไว้ในตลาดกลางขึ้นวางขายอัตโนมัติ (เนื่องจากตัวเกมจัดหมวดกล่องรูนรวมกับรูน ทำให้บอทมองข้ามกล่องรูนในกระเป๋า) โดยยังคงป้องกันไม่ให้เผลอขายกล่องรูนทิ้งให้ NPC ลุงโกโก้เช่นเดิม',
        'แก้บั๊กข้อผิดพลาดขณะคำนวณราคาตลาดกลางอัตโนมัติ (โหมดอิงราคาตลาด/ตัดราคา) ซึ่งทำให้การวางขายกล่องรูน วัสดุ การ์ด ยา และรูน ขัดข้องและไม่ถูกส่งขึ้นชั้นวางตลาดกลาง',
        'แก้ให้ "กล่องรูน" แสดงจำนวน ราคากลาง และกดใช้งาน/จัดการได้ครบถ้วนทั้งในหน้าคลังรวมทั้งฟาร์ม, ช่องเก็บของ, และระบบฝากคลังอัตโนมัติ',
        'ปรับปรุงระบบนับหมวดหมู่และซิงก์รายการ Cloud List Market ให้แยกรายการ "กล่องรูน" ออกจากรูนอย่างถูกต้อง',
        'แก้ปัญหาจอบางส่วนค้างหน้าจอขาว เกมหน่วง หรือกินแรมการ์ดจอสะสมหนักหลังอัปเดตบอทกลางคัน (เกิดจากตัวพักกราฟิกอัตโนมัติหลุดการทำงานหลังอัปเดต ทำให้หลายสิบจอเรนเดอร์พร้อมกันจนหน่วยความจำการ์ดจอเต็มและรีเซ็ตซ้ำ) ตอนนี้ระบบพักกราฟิกกลับมาทำงานครบทุกจออัตโนมัติและปรับโหมดวาดภาพประหยัดแรมให้เรียบร้อย'
      ]
    },
    {
      version: 'v2.3.122',
      date: '2026-12-06 01:55',
      type: 'feature',
      title: 'เพิ่มแจ้งเตือนสีแดง + ป้องกันการบันทึกเงื่อนไข Plan ที่เป็นไปไม่ได้ และแก้บอทแอบข้ามไปใช้คิวรีสกิลก่อนถึงเงื่อนไขจริง',
      badge: 'PLAN VALIDATION GUARD · RED ALERTS · SKILL QUEUE PROTECTION',
      features: [
        'เพิ่มระบบตรวจสอบความถูกต้องของเงื่อนไขในหน้าสร้างแผน (Plan Script) ทันทีเมื่อเลือกเงื่อนไขที่เป็นไปไม่ได้ในเกม เช่น ตั้ง "Job Lv. มากกว่า 10" โดยช่องอาชีพยังเป็น "นักเดินทาง" (ซึ่ง Job Lv. สูงสุดแค่ 10), ตั้ง Job Lv. เกิน 50 ใน Class 1–2, หรือตั้งอาชีพต้นทาง/ปลายทางในคำสั่งเปลี่ยนอาชีพสลับกันหรือข้ามขั้น',
        'แสดงกรอบแจ้งเตือนสีแดงพร้อมข้อความอธิบายชัดเจนว่าต้องแก้ช่องไหนเป็นอาชีพหรือเลเวลใด ทั้งในหน้าต่างแก้ไขเงื่อนไขและบนแถบสรุปด้านบนของแผน รวมถึงเน้นขอบสีแดงที่การ์ดที่มีปัญหาและไม่อนุญาตให้บันทึกแผนจนกว่าจะแก้ไขให้ถูกต้อง',
        'เพิ่มคำแนะนำเตือนเพิ่มเติมเมื่อตั้งค่ารีสกิลที่ Class 2 ช่วง Job Lv.45–50 เพื่อช่วยเช็กว่าต้องการรีสกิลหลังเปลี่ยนคลาสหรือช่วงท้ายก่อนขึ้น Class 3'
      ],
      fixes: [
        'แก้บั๊กที่บอทยอมให้เงื่อนไข "นักเดินทาง Job Lv. สูงกว่า 10" ผ่านเองอัตโนมัติเมื่อตัวละครเปลี่ยนเป็น Class 1 ส่งผลให้บอทแอบข้ามคิวอัปสกิลใน "รอบเริ่มต้น" ไปใช้คิวในแท็บ "รีสกิล #1" ตั้งแต่ยังไม่ได้รีสกิล',
        'เพิ่มระบบกู้สถานะอัตโนมัติในบอท: หากตัวละครใดเคยถูกสลับข้ามไปอยู่ในรอบรีสกิลแล้วทั้งที่เงื่อนไขรีสกิลยังไม่ถึงจริง บอทจะดีดกลับมาอัปสกิลตามคิว "รอบเริ่มต้น" ให้อัตโนมัติทันที ไม่ดองแต้มค้างอีกต่อไป'
      ],
      uiPreviews: [
        {
          title: '⛔ แจ้งเตือนสีแดง + บล็อกบันทึกเงื่อนไขที่เป็นไปไม่ได้ & กู้คิวสกิลรอบเริ่มต้นอัตโนมัติ',
          desc: 'ตรวจสอบเงื่อนไข Job Lv. กับอาชีพที่เลือกแบบเรียลไทม์ บอกจุดที่ต้องแก้ชัดเจน และกันไม่ให้บอทแอบข้ามไปรอบรีสกิลก่อนเวลา',
          img: 'assets/updates/ui_v23122_plan_trigger_validation_and_skill_round_fix.svg',
          mockupHtml: '<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(230px,1fr));gap:10px;font-family:sans-serif;font-size:11.5px;color:#e2e8f0;">'
            + '<div style="background:#2b1218;border:1px solid rgba(248,113,113,0.6);border-radius:10px;padding:10px;">'
            + '<div style="color:#fecaca;font-weight:700;margin-bottom:5px;">⛔ แจ้งเตือนสีแดง &amp; ห้ามบันทึกเมื่อตั้งผิด</div>'
            + '<div style="color:#fee2e2;">เตือนทันทีเมื่อตั้ง Job Lv. เกินเพดานอาชีพ (เช่น นักเดินทาง > Lv.10) หรือเปลี่ยนอาชีพข้ามขั้น พร้อมชี้จุดแก้ไขก่อนบันทึก</div>'
            + '</div>'
            + '<div style="background:#0b1329;border:1px solid rgba(52,211,153,0.55);border-radius:10px;padding:10px;">'
            + '<div style="color:#6ee7b7;font-weight:700;margin-bottom:5px;">🛡️ กู้คิวสกิลกลับ "รอบเริ่มต้น" อัตโนมัติ</div>'
            + '<div style="color:#cbd5e1;">ตัวที่เคยข้ามไปรอบรีสกิลก่อนกำหนดจะถูกดีดกลับมาอัปคิวรอบเริ่มต้นให้ถูกต้องทันที</div>'
            + '</div></div>'
        }
      ]
    },
    {
      version: 'v2.3.121',
      date: '2026-12-06 01:35',
      type: 'feature',
      title: 'จัดระเบียบแถบเมนูหลักขึ้นด้านบนสุดใต้แถบหน้าเครื่อง + ปรับโทนสีและหน้าตาให้เรียบหรู สบายตา ลดสีรุ้งฟุ้ง',
      badge: 'TOP NAVIGATION LAYOUT · REFINED PALETTE · SMOOTH MOTION',
      features: [
        'ย้ายแถบเมนูแท็บหลัก (รายชื่อจอเกมและบอท, ระบบรวมเงิน, ตลาดกลาง, กระเป๋ารวม, คัมภีร์) ขึ้นไปติดด้านบนสุดใต้แถบ "หน้าเครื่องทั้งหมด" ทันที กดสลับหน้าจากมุมบนได้สะดวกขึ้นและไม่ถูกแถบเครื่องมือคั่นกลาง',
        'ยกเลิกการลอยค้างของกล่องหัวข้อด้านบนขณะเลื่อนหน้าจอ และรวมกล่องสถิติทั้ง 4 ช่องเป็นแถบสถิติเส้นแบ่งเดียวที่บางกระชับ ช่วยเพิ่มพื้นที่ดูรายชื่อจอเกมและหน้าต่างๆ ให้กว้างขึ้น',
        'ปรับโทนสีทั้งหน้า Manager ใหม่ให้เรียบหรู สบายตา ลดสีไล่เฉดแบบฉูดฉาดและกรอบเรืองแสงเกินจำเป็น โดยเน้นสีชัดเจนเฉพาะปุ่มคำสั่งสำคัญและตัวเลขสถานะจริง',
        'เพิ่มแอนิเมชันแถบเลื่อนใต้แท็บที่กำลังใช้งาน รวมถึงการเปิด-ปิดหน้าต่างและสลับแท็บที่นุ่มนวลสบายตา (พร้อมรองรับโหมดลดการเคลื่อนไหวของระบบ)'
      ],
      fixes: [
        'ซ่อนแถบเครื่องมือจัดการรายจออัตโนมัติเมื่อกดสลับไปหน้าตลาดกลาง กระเป๋ารวม รวมเงิน หรือคัมภีร์ เพื่อให้เนื้อหาเต็มจอทันทีโดยไม่มีช่องว่างคั่น'
      ],
      uiPreviews: [
        {
          title: '🧭 แถบเมนูหลักด้านบนสุด + โทนสีเรียบหรูและแถบสถิติกระชับ',
          desc: 'จัดลำดับหน้าจอเป็น 1) แถบเครื่อง -> 2) แถบแท็บเมนูหลักติดด้านบน -> 3) แถบคำสั่งเรียบสะอาดสบายตา -> 4) แถบสถิติรวมบางกระชับ',
          img: 'assets/updates/ui_v23121_impeccable_layout_and_quiet_ui.svg',
          mockupHtml: '<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(230px,1fr));gap:10px;font-family:sans-serif;font-size:11.5px;color:#e2e8f0;">'
            + '<div style="background:#0c111c;border:1px solid rgba(56,189,248,0.45);border-radius:10px;padding:10px;">'
            + '<div style="color:#7dd3fc;font-weight:700;margin-bottom:5px;">🧭 แถบแท็บเมนูบนสุด + ตัวเลื่อนนุ่มนวล</div>'
            + '<div style="color:#cbd5e1;">อยู่ใต้แถบหน้าเครื่องทั้งหมดโดยตรง กดสลับแท็บจากด้านบนได้ตลอดเวลา พร้อมแถบเลื่อนตามแท็บที่เลือก</div>'
            + '</div>'
            + '<div style="background:#0c111c;border:1px solid rgba(148,163,184,0.28);border-radius:10px;padding:10px;">'
            + '<div style="color:#f1f5f9;font-weight:700;margin-bottom:5px;">🎨 โทนสีเรียบสะอาด ลดแสงฟุ้ง</div>'
            + '<div style="color:#cbd5e1;">ปรับปุ่มเสริมทั้งหมดให้เป็นโทนเทาเข้มเรียบเสมอภาค เน้นสีเฉพาะปุ่มหลักและสถานะจริง</div>'
            + '</div></div>'
        }
      ]
    },
    {
      version: 'v2.3.120',
      date: '2026-12-06 01:20',
      type: 'feature',
      title: 'ใหม่! ระบบ Cloud List Market (แชร์/โหลด List ตลาดกลาง & ซิงก์อัปเดตทุกจออัตโนมัติ) + แก้ระบบพักจอให้ทำงานเฉพาะหน้าต่างที่ Active จริงเท่านั้น',
      badge: 'CLOUD LIST MARKET · AUTO SYNC · WINACTIVE ZERO-RENDER',
      features: [
        'เพิ่มเมนู "☁️ Cloud List Market" สำหรับสร้าง จัดการ แชร์ และดาวน์โหลดรายการตั้งขายตลาดกลาง (List Market) จากชุมชนผู้เล่น คล้ายกับระบบคลังแผน Cloud',
        'สามารถเลือกกำหนด List ตลาดกลางให้แต่ละหน้าจอเกมได้ทันทีผ่านปุ่ม "⚡ เลือกจอใช้" โดยจอที่เลือกจะเปลี่ยนรายการตั้งขายตลาดกลางเป็นชุดนั้นทันที และยังคงเชื่อมซิงก์ไว้ต่อเนื่อง',
        'เมื่อผู้แชร์แก้ไขและอัปเดต List ตลาดกลางขึ้น Cloud เครื่องและหน้าจอเกมทั้งหมดที่เลือกใช้ List นั้นอยู่จะได้รับรายการใหม่และอัปเดตให้เองอัตโนมัติ (ทั้งในตั้งค่าและจอเกมที่เปิดอยู่)',
        'แยก List ที่โหลดจาก Cloud เป็นแบบอ่านอย่างเดียวเพื่อรับอัปเดตอัตโนมัติ พร้อมปุ่ม "📋 คัดลอกเพื่อแก้ไข" สำหรับนำไปปรับแต่งเป็นชุดส่วนตัวได้ทุกเมื่อ และรองรับการนำเข้า/ส่งออกไฟล์ .json รวมถึงปุ่มลัดจากหน้าต่างจัดการ Whitelist ของแต่ละจอ'
      ],
      fixes: [
        'แก้ระบบพักกราฟิกอัตโนมัติ (แสดงภาพเฉพาะจอที่ Focus) ไม่ให้ตื่นขึ้นมาแสดงกราฟิกเพียงเพราะเลื่อนเมาส์ผ่านหน้าต่างที่ไม่ได้ใช้งานอยู่',
        'ปรับกฎให้แสดงภาพเฉพาะเมื่อหน้าต่างเกมนั้นถูกคลิกเลือกใช้งานอยู่จริง (Active Window) เท่านั้น และยังคงแสดงภาพต่อเนื่องแม้จะวางเมาส์นิ่งโดยไม่ขยับ จากนั้นเมื่อสลับไปใช้งานหน้าต่างอื่นหรือย่อหน้าต่างก็จะพักกราฟิกกลับให้ทันที (~0.9 วินาที)'
      ],
      uiPreviews: [
        {
          title: '☁️ Cloud List Market + ⚡ พักจอเฉพาะหน้าต่างที่ Active จริง',
          desc: 'แชร์/โหลดและผูก List ตลาดกลางเข้ากับจอเกมพร้อมซิงก์อัปเดตอัตโนมัติเมื่อผู้แชร์แก้ไข และป้องกันจอพื้นหลังตื่นเมื่อแค่เลื่อนเมาส์ผ่าน',
          img: 'assets/updates/ui_v23120_cloud_market_list_and_winactive_zero_render.svg',
          mockupHtml: '<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(230px,1fr));gap:10px;font-family:sans-serif;font-size:11.5px;color:#e2e8f0;">'
            + '<div style="background:#0b162d;border:1px solid rgba(45,212,191,0.6);border-radius:10px;padding:10px;">'
            + '<div style="color:#5eead4;font-weight:700;margin-bottom:5px;">☁️ Cloud List Market &amp; ซิงก์ทุกเครื่อง</div>'
            + '<div style="color:#cbd5e1;">โหลด List แล้วกด <b>⚡ เลือกจอใช้</b> — เมื่อผู้แชร์อัปเดตรายการใหม่ ทุกเครื่องและทุกจอที่ใช้ List นั้นจะอัปเดตตามให้อัตโนมัติ</div>'
            + '</div>'
            + '<div style="background:#0b162d;border:1px solid rgba(56,189,248,0.6);border-radius:10px;padding:10px;">'
            + '<div style="color:#7dd3fc;font-weight:700;margin-bottom:5px;">⚡ พักจอเฉพาะหน้าต่างที่ Active จริง</div>'
            + '<div style="color:#cbd5e1;">เลื่อนเมาส์ผ่านจอพื้นหลังไม่ทำให้กราฟิกตื่นอีกต่อไป · จะแสดงภาพเฉพาะหน้าต่างที่คลิกใช้งานอยู่จริงเท่านั้น</div>'
            + '</div></div>'
        }
      ]
    },
    {
      version: 'v2.3.119',
      date: '2026-12-06 00:25',
      type: 'feature',
      title: 'แยกชัดเจนระหว่าง "แผนของฉัน" กับ "แผนจาก Cloud" (ล็อกอ่านอย่างเดียว + คัดลอกเพื่อแก้ไข) และแก้ปุ่มลบ Cloud ค้าง',
      badge: 'CLOUD PLAN READ-ONLY · COPY TO EDIT · DELETE SYNC FIX',
      features: [
        'แยกหมวดหมู่ในหน้าจัดการแผนให้ชัดเจนเป็น "📝 แผนของฉัน (แก้ไข/แชร์ได้)" และ "☁️ แผนที่โหลดจาก Cloud (🔒 ล็อกอ่านอย่างเดียว)" พร้อมปุ่มตัวกรองแยกด้านบน',
        'แผนที่ดาวน์โหลดจากผู้เล่นอื่นบน Cloud จะไม่สามารถแก้ไขทับโดยตรงหรือกดแชร์ซ้ำได้ เพื่อรักษาการซิงก์อัปเดตจากผู้สร้างและป้องกันการนำไปอัปโหลดซ้ำ',
        'เพิ่มปุ่ม "📋 คัดลอกเพื่อแก้ไข" บนการ์ดแผนจาก Cloud เมื่อกดแล้วระบบจะคัดลอกเป็นแผนส่วนตัวใหม่ชื่อ "(ปรับแต่งเอง)" (รวมถึงแผนย่อยในกลุ่มตี้) และเปิดหน้าแก้ไขให้ใช้งานได้ทันที',
        'อัปเดตรายการตั้งขายตลาดกลางเริ่มต้นเป็น 162 รายการ ครอบคลุมการ์ดมอนสเตอร์ 51 ใบ รูน 77 ชนิด อาวุธและอุปกรณ์ 17 ชิ้น และวัสดุ/ตั๋วมีค่า 17 รายการ พร้อมเลือกเปิด-ปิดขายรูนแต่ละชนิดล่วงหน้าให้เหมาะสมยิ่งขึ้น'
      ],
      fixes: [
        'แก้บั๊กที่ผู้ใช้งานลบแผนของตัวเองออกจาก Cloud แล้ว แต่กลับมาดูในรายการยังมีปุ่ม "🗑️ ลบ Cloud" หรือสถานะเชื่อมโยงค้างอยู่ — ตอนนี้จะล้างออกให้ทันทีและล้างสถานะเก่าที่ค้างอยู่ให้อัตโนมัติด้วย',
        'แก้บั๊กชื่อแผนจาก Cloud ที่ซ้อนคำว่า "(โดย ...)" ซ้ำกันหลายรอบหลังดาวน์โหลดหรือซิงก์อัปเดต',
        'แก้ปัญหาโหมดพักกราฟิกอัตโนมัติ (แสดงภาพเฉพาะจอที่ Focus) เผลอพักหน้าจอกลับเองทั้งที่ผู้เล่นยังเปิดดูจอนั้นอยู่แต่ไม่ได้ขยับเมาส์หรือคลิกจอ และแก้การกดโฟกัสหน้าต่างจาก Manager ไม่ให้ดึงโฟกัสไปที่แถบเมนูของเบราว์เซอร์',
        'แก้ปัญหาสคริปต์บอทหลุดหายเองกลางทาง (ทั้งขณะอยู่ในเกม หน้าเลือกตัวละคร หลังเกมอัปเดต หรือหลังสลับตัวเช็ครูน) พร้อมเพิ่มระบบตรวจจับและโหลดสคริปต์กลับให้อัตโนมัติทันทีโดยไม่ต้องปิดเปิดจอใหม่',
        'แก้ระบบปาร์ตี้ให้ยึดแชนแนลปัจจุบันของหัวตี้เป็นหลักเสมอ (ไม่ค้างแชนแนลเก่าตอนหัวตี้ย้ายแนลหรือหลบบอส) และหากลูกตี้หรือพระอยู่คนละแชนแนลกับหัวตี้ จะวาร์ปกลับไปพักรอที่ค่ายกลางป่าอย่างปลอดภัยจนกว่าจะย้ายแชนแนลตามหัวตี้สำเร็จ ไม่วาร์ปออกไปตายซ้ำในแมพฟาร์มอีก',
        'แก้ระบบหลบบอสอัตโนมัติให้ตรวจจับบอสแมพและบอสเลือดสูงได้แม่นยำขึ้น หยุดโหมดตี/ซัพพอร์ตทันทีไม่เดินย้อนกลับเข้าหาบอส และหากติดคูลดาวน์ย้ายแชนแนลหรือเป็นลูกตี้ที่บอสเข้ามาใกล้ จะวาร์ปกลับค่ายกลางป่าตั้งหลักรอจนกว่าจะย้ายแชนแนลหนีบอสได้'
      ],
      uiPreviews: [
        {
          title: '🔒 แยกแผนจาก Cloud (อ่านอย่างเดียว) + ปุ่ม 📋 คัดลอกเพื่อแก้ไข',
          desc: 'จัดกลุ่มแผนส่วนตัวกับแผนที่โหลดจากผู้เล่นอื่นอย่างชัดเจน พร้อมแก้ปุ่มลบ Cloud ค้างหลังลบสำเร็จ',
          img: 'assets/updates/ui_v23119_cloud_plan_readonly_copy.svg',
          mockupHtml: '<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(230px,1fr));gap:10px;font-family:sans-serif;font-size:11.5px;color:#e2e8f0;">'
            + '<div style="background:#0b1329;border:1px solid rgba(52,211,153,0.55);border-radius:10px;padding:10px;">'
            + '<div style="color:#6ee7b7;font-weight:700;margin-bottom:5px;">📝 แผนของฉัน (แก้ไข &amp; แชร์ได้)</div>'
            + '<div style="color:#cbd5e1;">แก้ไขตั้งค่า แชร์ขึ้น Cloud และลบออกจาก Cloud ได้ตามปกติ (ลบแล้วปุ่มหายทันที)</div>'
            + '</div>'
            + '<div style="background:#0c1a30;border:1px solid rgba(56,189,248,0.58);border-radius:10px;padding:10px;">'
            + '<div style="color:#7dd3fc;font-weight:700;margin-bottom:5px;">☁️ แผนจาก Cloud (🔒 อ่านอย่างเดียว)</div>'
            + '<div style="color:#cbd5e1;">ห้ามแก้ไขหรือแชร์ทับต้นฉบับ · กดปุ่ม <b>📋 คัดลอกเพื่อแก้ไข</b> เพื่อนำไปแต่งเองได้ทันที</div>'
            + '</div></div>'
        }
      ]
    },
    {
      version: 'v2.3.118',
      date: '2026-12-06 00:15',
      type: 'feature',
      title: 'ระบบพักกราฟิกอัตโนมัติตลอดเวลา (แสดงภาพเฉพาะจอที่ Focus) + ปรับปรุงลดการกิน RAM & CPU สูงสุด',
      badge: 'AUTO FOCUS ZERO-RENDER · RAM & CPU OPTIMIZATION',
      features: [
        'เปิดระบบ "⚡ พักอัตโนมัติ (Focus เพื่อดู)" เป็นค่าเริ่มต้นตลอดเวลา: ทุกจอเกมที่ไม่ได้ใช้งานอยู่ด้านหน้าจะพักกราฟิกที่ GPU 0% อัตโนมัติโดยไม่ต้องคอยกดเปิด-ปิดเอง',
        'เมื่อคลิกที่หน้าต่างเกมจอนั้นหรือกดปุ่มโฟกัสจาก Manager จอนั้นจะแสดงภาพทันที และเมื่อคลิกสลับไปจออื่นหรือย่อหน้าต่าง ระบบจะหน่วงสั้นๆ (~1.2 วิ) แล้วพักกราฟิกกลับให้อัตโนมัติ พร้อมปุ่ม "📌 ค้างภาพจอนี้" เผื่ออยากเปิดค้างดูหลายจอ',
        'ปรับโหมดวาดจอเริ่มต้นสำหรับหลายจอให้กินหน่วยความจำ (RAM/GPU) น้อยลง ปิดเอฟเฟกต์พื้นหลังที่กินสเปค และลดรอบประมวลผลพื้นหลังตอนพักจอโดยที่บอทยังตีมอน ฟาร์ม กินยา และขายของครบ 100%',
        'ล้างท่อเชื่อมต่อเก่าที่ค้างสะสม ลดภาระแท็บรายการตลาด/บอสโดยสร้างหน้าจอเฉพาะตอนเปิดใช้งาน ช่วยลดอาการหน่วงและลดการกิน RAM ระยะยาวเมื่อเปิดพร้อมกันหลายสิบจอ'
      ],
      uiPreviews: [
        {
          title: '⚡ พักอัตโนมัติตลอดเวลา — แสดงเฉพาะจอที่คลิก/Focus อยู่',
          desc: 'คุมการใช้ GPU 0% ทุกจอพื้นหลังอัตโนมัติ สลับดูจอไหนภาพมาทันที สลับออกพักกลับเอง พร้อมลดการกิน RAM/CPU หลายสิบจอ',
          img: 'assets/updates/ui_v23118_auto_focus_zero_render_and_ram_opt.svg',
          mockupHtml: '<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(230px,1fr));gap:10px;font-family:sans-serif;font-size:11.5px;color:#e2e8f0;">'
            + '<div style="background:#0b1329;border:1px solid rgba(56,189,248,0.55);border-radius:10px;padding:10px;">'
            + '<div style="color:#7dd3fc;font-weight:700;margin-bottom:5px;">⚡ พักอัตโนมัติ (Focus เพื่อดู)</div>'
            + '<div style="color:#cbd5e1;">จอพื้นหลังพัก GPU 0% ตลอดเวลา · คลิกจอไหนแสดงภาพทันที · สลับออกพักกลับเองอัตโนมัติ</div>'
            + '</div>'
            + '<div style="background:#0b1329;border:1px solid rgba(52,211,153,0.58);border-radius:10px;padding:10px;">'
            + '<div style="color:#6ee7b7;font-weight:700;margin-bottom:5px;">🚀 ประหยัด RAM &amp; CPU ระยะยาว</div>'
            + '<div style="color:#cbd5e1;">ลดโหลดกราฟิกพื้นหลัง ล้างท่อเชื่อมต่อค้าง และเรนเดอร์รายการหนักเฉพาะตอนเปิดแท็บ</div>'
            + '</div></div>'
        }
      ]
    },
    {
      version: 'v2.3.117',
      date: '2026-12-05 23:55',
      type: 'feature',
      title: 'อัปเกรดปุ่ม "✨ เช็ครูนก้อง/กัดกร่อนทอง" — ตรวจพร้อมกันทั้ง รูนก้องทอง และ รูนกัดกร่อนทอง ในรอบเดียว',
      badge: 'GLOBAL INVENTORY · ECHO & CORRODE GOLD RUNE CHECKER',
      features: [
        'เพิ่มการตรวจ "รูนกัดกร่อน" สีทอง (+5.0% ขึ้นไป ทุกขั้น) รวมเข้ากับระบบเช็ค "รูนก้อง" สีทองเดิม ให้ตรวจสอบทั้ง 2 ชนิดพร้อมกันในการสลับตัวรองรอบเดียว (ปุ่ม "✨ เช็ครูนก้อง/กัดกร่อนทอง")',
        'เมื่อพบทั้ง รูนก้องสีทอง หรือ รูนกัดกร่อนสีทอง ในคลังร่วมหรือบนตัวรอง (Lv>1) ระบบจะระบุชื่อรูนและ % ที่พบชัดเจนพร้อมหยุดจอรอให้กดเข้าไปหยิบของทันที',
        'ยังคงระบบสลับ CH/เครื่องอัตโนมัติเมื่อคิวยาว, กดเกิดอัตโนมัติเมื่อตัวตาย, และสลับเช็คทีละ 2 จอพร้อมป้าย Pass เช่นเดิม'
      ],
      uiPreviews: [
        {
          title: '✨ เช็ครูนก้องทอง + รูนกัดกร่อนทอง พร้อมกันในรอบเดียว',
          desc: 'ตรวจทั้งคลังร่วมและตัวรอง Lv>1 หาทั้งรูนก้องและรูนกัดกร่อนสีทอง (+5%+) ในการวิ่งรอบเดียว',
          img: 'assets/updates/ui_v23117_echo_corrode_gold_scan.svg',
          mockupHtml: '<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(230px,1fr));gap:10px;font-family:sans-serif;font-size:11.5px;color:#e2e8f0;">'
            + '<div style="background:#0b1329;border:1px solid rgba(56,189,248,0.55);border-radius:10px;padding:10px;">'
            + '<div style="color:#7dd3fc;font-weight:700;margin-bottom:5px;">🔊 รูนก้อง + 🧪 รูนกัดกร่อน (สีทอง +5%+)</div>'
            + '<div style="color:#cbd5e1;">ตรวจทั้งคลังร่วมและตัวรอง Lv&gt;1 ในรอบเดียว ไม่ต้องเสียเวลาสลับตัวเช็คซ้ำ 2 รอบ</div>'
            + '</div>'
            + '<div style="background:#0b1329;border:1px solid rgba(251,191,36,0.58);border-radius:10px;padding:10px;">'
            + '<div style="color:#fde047;font-weight:700;margin-bottom:5px;">🌟 แจ้งชัดว่าเจอรูนไหน &amp; หยุดจอรอหยิบ</div>'
            + '<div style="color:#cbd5e1;">ระบุชื่อรูน (% Roll) และชื่อตัวรอง/คลังร่วมทันที พร้อมปุ่มโฟกัสจอและกลับตัวเดิม</div>'
            + '</div></div>'
        }
      ]
    },
    {
      version: 'v2.3.116',
      date: '2026-12-05 23:32',
      type: 'fix',
      title: 'ปรับปรุง "✨ เช็ครูนก้องทอง" — เปลี่ยน CH/เครื่องอัตโนมัติเมื่อคิวยาว + รอเช็คสถานะจนออกหน้าเลือกตัวละครครบไม่ข้ามง่าย',
      badge: 'FIX · QUEUE AUTO CHANNEL SWITCH · PATIENT STATE WAIT',
      fixes: [
        'เพิ่มระบบเลือก CH/เครื่องที่ว่างก่อนเข้าตัวละคร และสลับไป CH/เครื่องอื่นให้อัตโนมัติทันทีหากเจอคิวยาว (เช่น คิวที่ 400+) แทนที่จะค้างรออยู่ CH เดิมจนหมดเวลา',
        'เปลี่ยนระบบรอเข้าค่ายและรอออกหน้าเลือกตัวละครให้เช็คสถานะจริงอย่างต่อเนื่อง (กดเกิดหากตาย, วาร์ปหนีมอนรอพ้นสถานะต่อสู้จนหมด และรอคิวเข้าเกมอย่างอดทน) ไม่ข้ามหรือขึ้นผิดพลาดกลางทางง่ายๆ',
        'รองรับกรณีที่หน้าจอกำลังค้างอยู่หน้าเลือกตัวละครอยู่แล้ว ให้เริ่มเช็คต่อได้ทันทีโดยไม่ขึ้นผิดพลาด'
      ]
    },
    {
      version: 'v2.3.115',
      date: '2026-12-05 23:25',
      type: 'fix',
      title: 'แก้ไขบั๊ก "✨ เช็ครูนก้องทอง" ขึ้น "ตัวละครไม่อยู่ในโลกหรือยังตายค้าง" ทุกจอ + ข้ามการออกล็อบบี้เมื่อไม่มีตัวรอง Lv>1',
      badge: 'FIX · ECHO GOLD SCANNER UNWRAP · FAST NO-ALT SKIP',
      fixes: [
        'แก้ไขปัญหาการอ่านค่าตอบกลับจากหน้าจอเกมในระบบเช็ครูนก้องทอง ที่ทำให้ทุกจอขึ้นข้อความผิดพลาด "ตัวละครไม่อยู่ในโลกหรือยังตายค้าง" ทั้งที่ตัวละครออนไลน์ปกติ',
        'ปรับให้บัญชีที่ไม่มีตัวละครรองเลเวลมากกว่า 1 ไม่ต้องสลับออกไปหน้าเลือกตัวละครให้เสียเวลาหลังตรวจสอบคลังร่วมเสร็จแล้ว',
        'คงตำแหน่งการเลื่อนของรายการจอในหน้าต่างเช็ครูนก้องทองไว้ระหว่างที่สถานะอัปเดตแบบเรียลไทม์ ไม่เด้งกลับด้านบนเมื่อมีหลายจอ'
      ]
    },
    {
      version: 'v2.3.114',
      date: '2026-12-05 23:15',
      type: 'feature',
      title: 'ปุ่ม "✨ เช็ครูนก้องทอง" ในแท็บกระเป๋ารวม (เช็คคลังร่วม + สลับตัวรอง Lv>1 ทีละ 2 จอ + ป้าย Pass)',
      badge: 'GLOBAL INVENTORY · ECHO GOLD RUNE ALT & VAULT CHECKER (TEMPORARY TOOL)',
      features: [
        'เพิ่มปุ่มชั่วคราว "✨ เช็ครูนก้องทอง" ในแท็บ "🎒 กระเป๋ารวม" สำหรับไล่ตรวจสอบรูนก้องสีทอง (+5.0% ขึ้นไป) ทั้งในคลังร่วมไอดีและทุกตัวละครรองที่มีเลเวลมากกว่า 1 (ข้ามตัวเลเวล 1 โดยอัตโนมัติ)',
        'มีหน้าต่างให้ติ๊กเลือกจอที่ต้องการเช็ค พร้อมป้าย "✅ Pass" ติดจำสถานะจอที่ตรวจสอบเสร็จแล้ว รวมถึงปุ่มเลือกเฉพาะจอที่ยังไม่ Pass และปุ่มล้างสถานะ Pass',
        'ทำงานเป็นคิวทีละ 2 จอพร้อมกันเพื่อไม่ให้หนักเครื่อง/เซิร์ฟเวอร์: กดเกิดอัตโนมัติหากตัวละครตายอยู่ -> เช็คคลังร่วม -> สลับเข้าเช็คตัวรอง Lv>1 ทีละตัวจนครบ -> หากไม่พบจะสลับกลับตัวละครเดิมและกลับมาทำงานต่อให้อัตโนมัติพร้อมขึ้น Pass',
        'หากพบรูนก้องสีทองในคลังร่วมหรือบนตัวรอง ระบบจะหยุดจอนั้นค้างไว้ในค่ายพร้อมแถบแจ้งเตือนสีทองให้กด "🎯 โฟกัสจอ" เข้าไปหยิบของได้ทันที และมีปุ่ม "↩️ กลับตัวเดิม & Pass" เมื่อหยิบเสร็จแล้ว'
      ],
      uiPreviews: [
        {
          title: '✨ เช็ครูนก้องทองข้ามทุกตัวรอง (Lv>1) + คลังร่วม ทีละ 2 จอ',
          desc: 'เลือกจอที่ต้องการเช็ค (แสดงป้าย Pass ชัดเจน) สลับตัวรองที่เลเวลมากกว่า 1 เช็คให้ครบแล้วกลับตัวเดิม หรือหยุดรอให้หยิบเมื่อพบของ',
          img: 'assets/updates/ui_v23114_echo_gold_scan.svg',
          mockupHtml: '<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(230px,1fr));gap:10px;font-family:sans-serif;font-size:11.5px;color:#e2e8f0;">'
            + '<div style="background:#0b1329;border:1px solid rgba(251,191,36,0.58);border-radius:10px;padding:10px;">'
            + '<div style="color:#fde047;font-weight:700;margin-bottom:5px;">✨ 1. เลือกจอ + เช็คทีละ 2 จอ (ติดป้าย Pass)</div>'
            + '<div style="color:#cbd5e1;">ไล่เช็คคลังร่วม + ตัวรอง Lv&gt;1 (กดเกิดให้ถ้าตายอยู่) ไม่เจอกลับตัวเดิมและขึ้น ✅ Pass อัตโนมัติ</div>'
            + '</div>'
            + '<div style="background:#0b1329;border:1px solid rgba(52,211,153,0.55);border-radius:10px;padding:10px;">'
            + '<div style="color:#6ee7b7;font-weight:700;margin-bottom:5px;">🌟 2. เจอรูนก้องทอง = หยุดจอรอหยิบ</div>'
            + '<div style="color:#cbd5e1;">แจ้งเตือนทันทีว่าอยู่ตัวรองไหนหรือคลังร่วม พร้อมปุ่มโฟกัสจอและปุ่มกลับตัวเดิมเมื่อหยิบเสร็จ</div>'
            + '</div></div>'
        }
      ]
    },
    {
      version: 'v2.3.113',
      date: '2026-12-05 21:05',
      type: 'feature',
      title: 'Auto-Sell ตลาดกลาง: แยกระดับสีรูน & ป้องกันการขายรูนทอง (+5% ขึ้นไป) อัตโนมัติ',
      badge: 'CENTRAL MARKET AUTO-SELL · RUNE GRADE PROTECTION & SPLIT RULES',
      features: [
        'ปรับค่าเริ่มต้นตัวป้องกันรูนท็อปของ Auto-Sell ตลาดกลางเป็น "🟡 ไม่ขายรูนทอง (+5%+)" ให้ตรงกับเกณฑ์สีทองจริงในเกม (ตั้งแต่ +5.0% ขึ้นไป เช่น +6.9%) เพื่อกันไม่ให้เผลอขายรูนทองที่มีค่าลงตลาดอัตโนมัติ',
        'เพิ่มตัวเลือก "ระดับสีรูน" แยกรายรายการใน Auto-Sell ตลาดกลางทั้งในหน้าจัดการจอและหน้าต่างตั้งค่าในเกม: เลือกได้ทั้ง ⚪ ไม่ขายรูนทอง (+5%+), 🪨 เฉพาะรูนเทา (<0%), 🔵 เฉพาะขาว-ฟ้า (0% ~ +4.9%), 🟡 เฉพาะรูนทอง (+5.0% ~ +10%), หรือ 💸 ทุกระดับ (รวมทอง)',
        'รองรับการตั้งกฎขายรูนชื่อเดียวกันแยกคนละระดับสีได้พร้อมกันหลายกฎ (เช่น ให้ขายรูนก้อง I ธรรมดา/เทาอัตโนมัติ แยกกับกฎรูนก้อง I สีทองที่ตั้งราคาพิเศษเฉพาะ หรือเลือกไม่ขายทองเลย) พร้อมรองรับปุ่มคัดลอกรายการไปยังจออื่นโดยไม่ทับกฎต่างสี'
      ],
      fixes: [
        'แก้ไขปัญหาที่การตั้งราคาขายแบบกำหนดเองเคยข้ามการตรวจระดับรูน ทำให้รูนทองในช่วง +5.0% ถึง +6.4% มีโอกาสหลุดลงขายในตลาดได้ โดยให้ตรวจเงื่อนไขระดับสีรูนก่อนเสนอขายทุกกรณี',
        'ปรับข้อความแสดงสถานะของรูนในรายการ Auto-Sell ให้บอกชัดเจนเมื่อมีรูนอยู่ในกระเป๋าแต่ถูกเก็บไว้เพราะไม่ตรงระดับสีที่อนุญาตให้ขาย'
      ],
      uiPreviews: [
        {
          title: '🎨 แยกระดับสีรูนใน Auto-Sell ตลาดกลาง (ป้องกันรูนทอง + ตั้งกฎแยกสีได้)',
          desc: 'เลือกระดับสีของรูนแต่ละรายการได้อย่างละเอียด ป้องกันรูนทอง +5% ขึ้นไปหลุดขาย และแยกตั้งราคาขายเฉพาะรูนทองออกจากรูนทั่วไปได้ทันที',
          img: 'assets/updates/ui_v23113_autosell_rune_grade.svg',
          mockupHtml: '<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(230px,1fr));gap:10px;font-family:sans-serif;font-size:11.5px;color:#e2e8f0;">'
            + '<div style="background:#0b1329;border:1px solid rgba(251,191,36,0.55);border-radius:10px;padding:10px;">'
            + '<div style="color:#fde68a;font-weight:700;margin-bottom:5px;">🔒 ตัวป้องกันหลัก: 🟡 ไม่ขายรูนทอง (+5%+)</div>'
            + '<div style="color:#cbd5e1;">กันรูนสีทองทุกชิ้นตั้งแต่ +5.0% ขึ้นไปให้อัตโนมัติเป็นค่าเริ่มต้น แม้ตั้งราคาขายแบบกำหนดเองไว้ก็ปลอดภัย</div>'
            + '</div>'
            + '<div style="background:#0b1329;border:1px solid rgba(56,189,248,0.55);border-radius:10px;padding:10px;">'
            + '<div style="color:#7dd3fc;font-weight:700;margin-bottom:5px;">🎨 แยกกฎ 2 ระดับสีในรูนชื่อเดียวกัน</div>'
            + '<div style="color:#cbd5e1;">ตั้งกฎขายรูนก้อง I แบบ "⚪ ไม่ขายทอง" แยกกับกฎ "🟡 เฉพาะทอง" ที่ตั้งราคาต่างกันได้พร้อมกัน</div>'
            + '</div></div>'
        }
      ]
    },
    {
      version: 'v2.3.112',
      date: '2026-12-05 19:45',
      type: 'feature',
      title: 'ระบบ "🤝 เทรดรวมไอเทม" ในแท็บกระเป๋ารวม (เลือกตัวรับ ➔ ค้นหาไอเทม ➔ เทรดรวมจากทุกจอมาตัวเดียวอัตโนมัติ)',
      badge: 'GLOBAL ITEM TRADE CONSOLIDATION · SEARCH & TRADE TO ONE RECEIVER',
      features: [
        'เพิ่มปุ่ม "🤝 เทรดรวมไอเทม" ในแท็บ "🎒 กระเป๋ารวม" สำหรับรวมไอเทมชิ้นเดียวกันจากทุกตัวละครในเซิร์ฟเดียวกันมาส่งให้ตัวละครหลักตัวเดียวอัตโนมัติ',
        'ขั้นตอนใช้งานง่าย 2 ขั้น: ขั้นที่ 1 เลือกตัวละครผู้รับที่ต้องการก่อน -> ขั้นที่ 2 พิมพ์ค้นหาไอเทมที่ต้องการรวม (เช่น รูนก้อง, การ์ดก้อนหิน, หินออปชัน หรือกดปุ่มค้นหาด่วน "💎 รูนทั้งหมด" / "🃏 การ์ดทั้งหมด") ระบบจะแสดงรายชื่อทุกจอที่มีของชิ้นนั้นแบบเทรดได้ทันที',
        'เมื่อกดเริ่มเทรด ตัวรับและแต่ละตัวส่งจะวาร์ปมาเจอกันที่ค่ายกลางป่า ย้ายแชนแนลมาตรงกัน (รวมถึงดึงไอเทมตรงชื่อจากคลังร่วมของตัวส่งให้ด้วยหากติ๊กไว้) แล้วทยอยเทรดรวมไอเทมทีละจอจนครบทุกจอ พร้อมกลับไปฟาร์มต่อให้อัตโนมัติ'
      ],
      uiPreviews: [
        {
          title: '🤝 เทรดรวมไอเทมข้ามทุกจอ (เลือกตัวรับ ➔ ค้นหาไอเทม ➔ เทรดรวมอัตโนมัติ)',
          desc: 'เลือกตัวรับ แล้วค้นหาชื่อไอเทมที่ทุกจอมี เช่น รูนก้อง ระบบจะแสดงทุกจอที่มีและทยอยเทรดรวมเข้าตัวที่เลือกทันที',
          img: 'assets/updates/ui_v23112_global_item_trade.svg',
          mockupHtml: '<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:10px;font-family:sans-serif;font-size:11.5px;color:#e2e8f0;">'
            + '<div style="background:#0b1329;border:1px solid rgba(52,211,153,0.55);border-radius:10px;padding:10px;">'
            + '<div style="color:#6ee7b7;font-weight:700;margin-bottom:5px;">👑 1. เลือกตัวละครผู้รับ + 🔍 ค้นหาไอเทม</div>'
            + '<div style="color:#cbd5e1;">เลือกตัวรับแล้วพิมพ์ชื่อไอเทม (เช่น รูนก้อง) จะโชว์ทุกจอที่มีพร้อมจำนวนเทรดได้ทันที</div>'
            + '</div>'
            + '<div style="background:#0b1329;border:1px solid rgba(56,189,248,0.55);border-radius:10px;padding:10px;">'
            + '<div style="color:#7dd3fc;font-weight:700;margin-bottom:5px;">🤝 2. ทยอยวาร์ปเทรดรวมทีละจอ</div>'
            + '<div style="color:#cbd5e1;">ย้ายแชนแนลมาค่ายเดียวกัน เทรดครบทุกรอบ แม้มีมากกว่า 12 ชิ้น แล้วส่งกลับฟาร์มต่ออัตโนมัติ</div>'
            + '</div></div>'
        }
      ]
    },
    {
      version: 'v2.3.111',
      date: '2026-12-05 19:25',
      type: 'feature',
      title: 'ดึงของจากคลังทั้งหมด (รายจอ & ทยอยดึงหลายจอทีละตัวในแท็บกระเป๋ารวม) + ดึงของจากคลังคืนให้ตัวใหม่หลัง Renew ทันที',
      badge: 'VAULT WITHDRAW ALL · SEQUENTIAL BULK WITHDRAW · IMMEDIATE POST-RENEW PULL',
      features: [
        'เพิ่มปุ่ม "🏦 ดึงคลังทั้งหมด" บนหัวการ์ดของทุกจอออนไลน์ในแท็บ "🎒 กระเป๋ารวม" กดคลิกเดียวให้ตัวละครกลับค่ายไปดึงของและเงินทั้งหมดจากทั้ง "คลังร่วมไอดี" และ "คลังค่าย" เข้าตัวให้อัตโนมัติ',
        'เพิ่มปุ่ม "🏦 ดึงคลังหลายจอ" ด้านบนขวาของแท็บกระเป๋ารวม เปิดหน้าต่างเลือกหลายจอ (พร้อมเลือกเฉพาะจอที่มีของในคลัง, กรองเซิร์ฟเวอร์, และเลือกว่าจะดึงคลังร่วม/คลังค่าย) จากนั้นระบบจะค่อยๆ ส่งตัวละครกลับเมืองไปดึงของทีละ 1 ตัวตามลำดับจนครบ พร้อมแถบแสดงความคืบหน้าและปุ่มหยุดคิว'
      ],
      fixes: [
        'แก้ไขระบบ Renew ตัวละครอัตโนมัติ: หลังสร้างตัวละครใหม่เสร็จและตัวละครออกจากห้องหุ่นไม้แล้ว ระบบจะดึงของที่ฝากไว้ในคลังร่วมและคลังค่ายพร้อมเงินคืนกลับมาให้ตัวละครใหม่ทันทีโดยไม่ต้องรอถึง Lv.31 อีกต่อไป (และทยอยดึงทีละตัวไม่กลับเมืองพร้อมกัน)'
      ],
      uiPreviews: [
        {
          title: '🏦 ปุ่มดึงคลังทั้งหมด (รายจอ / หลายจอทีละตัว) + ดึงของหลัง Renew ทันที',
          desc: 'ดึงของค้างในคลังกลับมาที่ตัวละครได้ทั้งแบบกดทีละจอ หรือเลือกหลายจอให้ระบบทยอยกลับค่ายไปดึงทีละตัว พร้อมดึงของให้ตัวใหม่หลัง Renew ทันที',
          img: 'assets/updates/ui_v23111_vault_withdraw_and_renew_pull.svg',
          mockupHtml: '<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:10px;font-family:sans-serif;font-size:11.5px;color:#e2e8f0;">'
            + '<div style="background:#0b1329;border:1px solid rgba(251,191,36,0.55);border-radius:10px;padding:10px;">'
            + '<div style="color:#fde68a;font-weight:700;margin-bottom:5px;">🏦 ดึงคลังรายจอ &amp; หลายจอทีละตัว</div>'
            + '<div style="color:#cbd5e1;">เลือกหลายจอในหน้าต่างเดียว ตัวละครจะค่อยๆ กลับค่ายไปดึงคลังร่วม + คลังค่ายทีละตัวไม่ชนกัน</div>'
            + '</div>'
            + '<div style="background:#0b1329;border:1px solid rgba(52,211,153,0.55);border-radius:10px;padding:10px;">'
            + '<div style="color:#6ee7b7;font-weight:700;margin-bottom:5px;">🕊️ หลัง Renew ดึงของให้ตัวใหม่ทันที</div>'
            + '<div style="color:#cbd5e1;">พอตัวใหม่พ้นห้องหุ่นไม้ ระบบจะดึงไอเทมมีค่า การ์ด รูน และเงินคืนตัวใหม่ทันที</div>'
            + '</div></div>'
        }
      ]
    },
    {
      version: 'v2.3.110',
      date: '2026-12-05 19:00',
      type: 'feature',
      title: 'แท็บใหม่ "🎒 กระเป๋ารวมทุกจอ" (ดูของ & กรองหมวดหมู่ข้ามทุก ID) · แก้ปัญหา Proxy "ไม่มีอินเทอร์เน็ต" + กดรีเฟรชซ่อมอัตโนมัติ · ลบเครื่อง & Force Logout · แท๊งค์ลากมอน 360°',
      badge: 'GLOBAL INVENTORY TAB · PROXY NO-INTERNET AUTO-REPAIR · CLEAN MACHINE REMOVE & FORCE LOGOUT · 360° TANK ORBIT',
      features: [
        'เพิ่มแถบเมนูใหม่ "🎒 กระเป๋ารวม" บนหน้าหลัก สำหรับดูไอเทมจากทุกตัวละครและทุกจอพร้อมกันในหน้าเดียว (ยังไม่พิมพ์ค้นหาจะโชว์ของทั้งหมด และทันทีที่พิมพ์ค้นหาหรือกดเลือกหมวด ทุกตัวละครจะกรองแสดงเฉพาะไอเทมที่ตรงเงื่อนไข พร้อมซ่อนจอที่ไม่มีของชิ้นนั้นให้อัตโนมัติ)',
        'แยกหมวดหมู่ครบ 8 หมวด (อาวุธ, ชุดเกราะ, ประดับ, แฟชั่น, ยา/กล่อง, การ์ด, รูน, วัตถุดิบ) พร้อมช่องค้นหาอัจฉริยะ, ตัวกรองเซิร์ฟเวอร์/ระดับความหายาก/เทรดได้, ปุ่มสลับมุมมอง "👥 แยกตามตัวละคร" ↔ "📦 รวมตามชื่อไอเทม" เพื่อดูยอดรวมทั้งฟาร์ม, ช่องติ๊กรวม "คลังค่าย" และ "ของสวมใส่" รวมถึงจำแคชล่าสุดให้ดูจอออฟไลน์ได้',
        'รองรับชี้เมาส์เพื่อดูออปชันและราคาตลาดกลางประเมินของแต่ละชิ้น คลิกที่ไอเทมเพื่อเด้งเข้าหน้าต่างกระเป๋าจอนั้นทันที พร้อมปุ่มลัด 🎒 กระเป๋า / 🏪 ตลาดกลาง / 🪟 โฟกัสจอ และสวิตช์ Auto-Sync ทุก 30 วินาที',
        'เปิดให้กดปุ่มถังขยะ (🗑️) ลบได้ทั้ง "เครื่องที่ออฟไลน์" และ "เครื่องที่กำลังออนไลน์อยู่" จากหน้าจัดการหลายเครื่อง (Multi-PC)',
        'เมื่อสั่งลบเครื่องที่กำลังออนไลน์อยู่ ระบบจะตัดสิทธิ์เซสชันของเครื่องนั้น หยุดโปรไฟล์บอทที่รันอยู่ และดีดหน้าโปรแกรมกลับไปหน้าเข้าสู่ระบบ (Login) ทันที — หากต้องการใช้งานเครื่องนั้นอีกต้องเข้าสู่ระบบใหม่อีกครั้ง'
      ],
      fixes: [
        'แก้ไขปัญหาใช้งานโหมด Proxy แล้วบางจอค้างหน้า "ไม่มีอินเทอร์เน็ต" และกดรีเฟรชจอไม่หายต้องปิดเปิดใหม่: แยกช่วงพอร์ตช่องทางเชื่อมต่อของ Nightcamp ไม่ให้ชนกับแอพอื่น พร้อมจดจำพอร์ตเดิมของแต่ละจอให้กลับมาตรงเดิมอัตโนมัติ',
        'อัปเกรดปุ่ม "🔄 รีเฟรชจอ": เมื่อกดรีเฟรชหน้าจอที่ขึ้นไม่มีอินเทอร์เน็ตหรือค้าง ระบบจะทดสอบ Proxy ของจอนั้นให้อัตโนมัติ หาก IP เดิมหลุด/มีปัญหาจะสลับไปใช้ IP ใหม่ที่ใช้งานได้ พร้อมสร้างช่องทางเชื่อมต่อเบราว์เซอร์ของจอนั้นใหม่ทันทีโดยไม่ต้องปิดแล้วเปิดจอเอง',
        'แก้ไขปัญหาลบเครื่องออกจากบัญชีแล้วลบออกแค่รายชื่อโปรไฟล์ แต่การ์ดชื่อเครื่องเก่ายังค้างกลับมาเป็น "เวอร์ชันเก่า (ดูสถานะ)" จากประวัติส่วนบุญเดิมของเครื่อง: ตอนนี้ลบแล้วการ์ดเครื่องหายออกจากรายการทันทีถาวร และไม่กระทบยอดส่วนบุญคงเหลือของบัญชี',
        'แก้ไขปัญหาแท๊งค์วิ่งออกไปแค่ตัวเดียวแล้วเดินกลับ: ปรับให้แท๊งค์วิ่งวนเป็นวงกลมรอบกลุ่มครบ 6 จุด (รัศมี ~390px อยู่ในระยะปลอดภัยไม่หลุดรีเซ็ตมอน 800px ของเกม) พร้อมสับเปลี่ยนทิศทวน/ตามเข็มนาฬิกาทุกรอบ',
        'ระหว่างวิ่งวนรอบตี้ แท๊งค์จะวิ่งต่อเนื่องเต็มสปีดไม่หยุดตีค้าง พร้อมส่งคำสั่งสะกิดและสกิลล่อมอนรอบทางไปด้วย นับเฉพาะมอนที่ไล่ตามแท๊งค์จริงๆ ก่อนหันกลับมาตรงกลางกลุ่มให้ทีมรุมเคลียร์'
      ],
      uiPreviews: [
        {
          title: '🎒 แท็บใหม่ "กระเป๋ารวมทุกจอ" — Filter แยกหมวดหมู่ & รวมยอดไอเทมข้ามทุก ID',
          desc: 'ดูไอเทมทุกตัวละครพร้อมกัน แยก 8 หมวด กรองเฉพาะของที่ค้นหาได้ทุก ID ทันที หรือสลับดูยอดรวมตามชื่อไอเทมพร้อมมูลค่าตลาดในคลิกเดียว',
          img: 'assets/updates/ui_v23110_global_inventory_tab.svg',
          mockupHtml: '<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:10px;font-family:sans-serif;font-size:11.5px;color:#e2e8f0;">'
            + '<div style="background:#0b1329;border:1px solid rgba(56,189,248,0.55);border-radius:10px;padding:10px;">'
            + '<div style="color:#7dd3fc;font-weight:700;margin-bottom:5px;">🔍 Filter &amp; 8 หมวดหมู่ครบทุก ID</div>'
            + '<div style="color:#cbd5e1;">เลือกหมวด (เช่น 🃏 การ์ด / 💎 รูน / 🪨 วัตถุดิบ) หรือพิมพ์ชื่อของ ทุกตัวละครจะโชว์เฉพาะของที่ตรงเงื่อนไขทันที</div>'
            + '</div>'
            + '<div style="background:#0b1329;border:1px solid rgba(251,191,36,0.55);border-radius:10px;padding:10px;">'
            + '<div style="color:#fde047;font-weight:700;margin-bottom:5px;">📦 สลับดูยอดรวม + คลังค่าย + คลิกเปิดจอ</div>'
            + '<div style="color:#cbd5e1;">สลับ 1 คลิกเพื่อรวมจำนวนชิ้นข้ามทุกจอ พร้อมดูมูลค่าตลาดประเมินและกดเปิดกระเป๋าจอนั้นได้ทันที</div>'
            + '</div></div>'
        },
        {
          title: '🗑️ ลบเครื่องออกจาก User ได้ทั้งออนไลน์/ออฟไลน์ + บังคับดีดกลับหน้า Login ทันที',
          desc: 'กดลบเครื่องที่ไม่ใช้งานจากหน้ารวมหลายเครื่องได้ทันทีแม้เครื่องนั้นจะเปิดออนไลน์อยู่ โดยไม่เหลือการ์ดเครื่องค้างในรายการ',
          img: 'assets/updates/ui_v23110_fleet_remove_force_logout.svg',
          mockupHtml: '<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:10px;font-family:sans-serif;font-size:11.5px;color:#e2e8f0;">'
            + '<div style="background:#0b1329;border:1px solid rgba(16,185,129,0.5);border-radius:10px;padding:10px;">'
            + '<div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:6px;">'
            + '<span style="color:#6ee7b7;font-weight:700;">🟢 ออนไลน์ · 🛰️ พร้อมรีโมท</span>'
            + '<span style="background:rgba(239,68,68,0.25);border:1px solid rgba(248,113,113,0.75);color:#fecaca;border-radius:6px;padding:2px 7px;font-weight:700;">🗑️ ลบ & Force Logout</span>'
            + '</div>'
            + '<div style="color:#f8fafc;font-weight:700;">ลบออกทั้งการ์ด + ไม่เหลือการ์ดเก่า</div>'
            + '<div style="color:#94a3b8;font-size:11px;margin-top:3px;">ล้างการแสดงผลเครื่องเก่าที่เคยค้างจากประวัติส่วนบุญ</div>'
            + '</div>'
            + '<div style="background:#0b1329;border:1px solid rgba(248,113,113,0.6);border-radius:10px;padding:10px;">'
            + '<div style="font-weight:700;color:#fca5a5;margin-bottom:6px;">🔐 เครื่องที่ถูกลบ (แม้กำลังออนไลน์)</div>'
            + '<div style="background:rgba(239,68,68,0.16);border:1px solid rgba(248,113,113,0.45);border-radius:6px;padding:6px 8px;color:#fecaca;">'
            + 'ตัดสิทธิ์ทันที · หยุดบอท · เด้งกลับหน้า Login ต้องล็อกอินใหม่เท่านั้น'
            + '</div></div></div>'
        }
      ]
    },
    {
      version: 'v2.3.109',
      date: '2026-12-05 17:45',
      type: 'fix',
      title: 'แก้ไขอาการบอทเข้าใจผิดว่ามอนสเตอร์กลุ่มแตกตัว / เรียกลูกน้องเป็นบอสจนวาร์ปกลับค่าย + ปรับระบบลากมอนปาร์ตี้ให้แท๊งค์วิ่งออกไปลากวงนอกจริงๆ',
      badge: 'FALSE BOSS DODGE FIX · TANK OUTER-RING PULL FIX',
      fixes: [
        'แก้ไขระบบตรวจจับบอสไม่ให้นับมอนสเตอร์ธรรมดากลุ่ม "แตกตัว" (เช่น ก้อนหินลอยแตกตัว, เม่นแตกตัว, เห็ดน้ำแตกตัว, ทากพิษแตกตัว, โกเลมผลึกแตกตัว, กองกระดูกแตกตัว, ก้อนแมกมาแตกตัว, หยดหมึกแตกตัว), กลุ่ม "เรียกลูกน้อง" (แม่มดเทียนไข, คนงานเหมืองผี, ค้างคาวแม่รัง, ตัวอ่อนต้นแม่พิษ) รวมถึงลูกน้องของบอส ว่าเป็นบอสจริงอีกต่อไป',
        'แก้ปัญหาระบบหลบบอสอัตโนมัติวาร์ปกลับค่ายหรือสลับแชนแนลหนีซ้ำๆ ทุกครั้งที่ตีมอนกลุ่มแตกตัวจนลูกน้อง 2–3 ตัวโผล่ขึ้นมา รวมถึงแก้ไขทั้งระบบเก็บเกี่ยว แผนเล่นทีมปาร์ตี้ และหน้าต่างแสดงผลจุดมอนให้แยกแยะตรงกันทั้งหมด',
        'ปรับปรุงระบบปาร์ตี้โหมด "🛡️ ลากมอนเป็นกอง + ทีมค่อยๆ ตาม" ให้ตัวแท๊งค์วิ่งออกไปกวาดลากมอนวงนอกจริงๆ (ระยะ 250–950px แยกทิศวนรอบกลุ่มไม่ซ้ำจุดเดิม) และปลดการเกาะติดตัวแท๊งค์ของลูกตี้ขณะแท๊งค์ออกไปลาก เพื่อให้ทีมและซัพยืนเคลียร์กองเดิมก่อนแล้วค่อยขยับตามแท๊งค์ ไม่เดินวนกระจุกอยู่จุดเดิม',
        'ปรับค่าเริ่มต้นของตัวเลือก "📦 เปิดกล่องสุ่มในกระเป๋าอัตโนมัติ (กล่องรูน/กล่องสุ่ม)" ในหัวข้อ Upgrade BOT AI ให้เป็น "ปิด" เพื่อป้องกันการเปิดกล่องโดยไม่ได้ตั้งใจ (หากต้องการให้เปิดอัตโนมัติสามารถติ๊กเปิดเองได้ตลอดเวลา)'
      ]
    },
    {
      version: 'v2.3.108',
      date: '2026-12-05 17:30',
      type: 'feature',
      title: 'แผนการเล่นทีมปาร์ตี้ (แท๊งค์ลากมอนเป็นกอง + ทีมค่อยๆ ตาม) · เปิดกล่องสุ่ม/กล่องรูนอัตโนมัติใน Upgrade BOT AI · ปุ่ม "⚡ โหมด Burst" & แก้คิวค้างใน Newรวมเงิน (Beta)',
      badge: 'PARTY TANK PULL TACTIC · AUTO OPEN BOXES · STEALTH BURST MODE & QUEUE FIX',
      features: [
        'เพิ่ม Dropdown "🎯 แผนการเล่นทีม (Performance)" ในหน้าจัดปาร์ตี้ Nightcamp เลือกได้ 3 แบบ: ปกติ, "🛡️ ลากมอนเป็นกอง + ทีมค่อยๆ ตาม" (แท๊งค์วิ่งออกไปลากมอนเข้าหาเพื่อน แล้วพามอนกลับมาให้ทีมรุมเคลียร์ เหลือ 1–2 ตัวค่อยออกไปลากต่อ ส่วนทีมและซัพจะค่อยๆ ขยับตามแท๊งค์โดยไม่วิ่งแตกแถว), และ "🧲 ปักหลักรุมจุดเดียว" พร้อมช่องเลือกตัวแท๊งค์ของตี้ได้เอง',
        'เพิ่มตัวเลือก "📦 เปิดกล่องสุ่มในกระเป๋าอัตโนมัติ (กล่องรูน/กล่องสุ่ม)" ในหัวข้อ Upgrade BOT AI (ค่าเริ่มต้นเปิดไว้ให้เลย): เมื่อมีกล่องรูนหรือกล่องสุ่มแพ็กไอเทมในกระเป๋า บอทจะกดเปิดให้เองอัตโนมัติ พร้อมเช็คพื้นที่ว่างกระเป๋ารูน ข้ามกล่องที่กดล็อกไว้ และปิดหน้าต่างรางวัลให้อัตโนมัติไม่บังหน้าจอ',
        'เพิ่มช่องติ๊ก "⚡ โหมด Burst" ไว้ใต้ปุ่มเปิดระบบในแท็บ Newรวมเงิน (Beta): เมื่อเปิดแล้ว ตัวไหนเงินถึงเกณฑ์ที่ตั้งไว้ ระบบจะส่งตัวรับไปตั้งขายและให้ตัวเด็กดึงเงินรวดเดียวจบใน 1 รอบทันที ไม่ต้องซื้อของสุ่มพรางตัว ไม่ต้องรอเวลาทยอย ไม่ต้องรอคูลดาวน์ และไม่ต้องรอให้ตัวเด็กกด Start Bot ก่อน'
      ],
      fixes: [
        'แก้ปัญหาระบบ Newรวมเงิน (Beta) วางขายอาวุธไม่สำเร็จซ้ำๆ จากอาวุธชิ้นเดิมที่ติดเงื่อนไขหรือยืนห่างร้านลุงโกโก้เกินไป: ระบบจะเดินเข้าใกล้ร้านมากขึ้น, จับเหตุผลปฏิเสธจริงจากเซิร์ฟเวอร์มาแสดง, และข้ามอาวุธชิ้นที่วางขายไม่ได้ไปใช้อาวุธชิ้นถัดไปหรือซื้อใหม่จากตลาดให้ทันทีในรอบเดียว',
        'แก้ปัญหาเมื่อมีตัวรับเงินเพียงตัวเดียวและกำลังพักคิวชั่วคราว แล้วคิวตัวเด็กทั้งหมดถูกข้ามทิ้งพร้อมข้อความ "ไม่มีตัวรับเงินออนไลน์": ระบบจะเก็บคิวตัวเด็กทั้งหมดรอไว้และแจ้งเวลานับถอยหลังพักคิว จากนั้นจะเริ่มรวมเงินต่อให้อัตโนมัติทันทีที่ตัวรับหายพักคิว (พร้อมลดเวลาพักคิวเมื่อมีตัวรับตัวเดียวเหลือ 2 นาที)',
        'ยืนยันการแยกระบบรวมเงินเมื่อเลือกตัวรับเงินหลายคนข้ามเซิร์ฟเวอร์ (เช่น ตัวรับตัวหนึ่งอยู่ S2 และอีกตัวอยู่ S3): ระบบจับคู่ตัวเด็กและจัดการคูลดาวน์แยกตามเซิร์ฟเวอร์อย่างอิสระ ไม่ชนหรือปนข้ามเซิร์ฟเวอร์แน่นอน'
      ],
      uiPreviews: [
        {
          title: '🎯 แผนการเล่นทีมปาร์ตี้ (Tank Pull) + 📦 เปิดกล่องสุ่ม/กล่องรูนอัตโนมัติ',
          desc: 'เลือกแผนการเล่นทีมและตัวแท๊งค์ลากมอนได้ในหน้าปาร์ตี้ และเปิดใช้งานระบบเปิดกล่องสุ่มอัตโนมัติเป็นค่าเริ่มต้นใน Upgrade BOT AI',
          img: 'assets/updates/ui_v23108_party_tactic_and_autobox.svg',
          mockupHtml: '<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:10px;font-family:sans-serif;font-size:11.5px;color:#e2e8f0;">'
            + '<div style="background:#0b1329;border:1px solid rgba(245,158,11,0.45);border-radius:10px;padding:10px;">'
            + '<div style="font-weight:700;color:#fde68a;margin-bottom:6px;">👑 ปาร์ตี้ · 🎯 แผนการเล่นทีม</div>'
            + '<div style="background:#050a18;border:1px solid rgba(245,158,11,0.6);border-radius:6px;padding:5px 8px;margin-bottom:6px;color:#fef3c7;">🛡️ ลากมอนเป็นกอง + ทีมค่อยๆ ตาม</div>'
            + '<div style="background:#0f172a;border:1px solid #334155;border-radius:6px;padding:5px 8px;color:#cbd5e1;">ตัวแท๊งค์: ✨ อัตโนมัติ / เลือกตัวแท๊งค์ได้</div>'
            + '</div>'
            + '<div style="background:#0b1329;border:1px solid rgba(139,92,246,0.5);border-radius:10px;padding:10px;">'
            + '<div style="font-weight:700;color:#7dd3fc;margin-bottom:6px;">🧠 Upgrade BOT AI</div>'
            + '<div style="background:rgba(139,92,246,0.22);border:1px solid rgba(167,139,250,0.65);border-radius:6px;padding:5px 8px;margin-bottom:6px;color:#f5f3ff;">☑️ 📦 เปิดกล่องสุ่มในกระเป๋าอัตโนมัติ</div>'
            + '<div style="background:#0f172a;border:1px solid #334155;border-radius:6px;padding:5px 8px;color:#a7f3d0;">รองรับกล่องรูน + กล่องสุ่มทุกชนิด (ค่าเริ่มต้น: เปิด)</div>'
            + '</div></div>'
        },
        {
          title: '⚡ ปุ่มเปิด "โหมด Burst" ใต้ปุ่มเปิดระบบ + แก้อาการคิวค้างใน Newรวมเงิน (Beta)',
          desc: 'ติ๊กเปิดโหมด Burst ใต้ปุ่มเปิดระบบได้ทันทีเพื่อดึงเงินรวดเดียวเมื่อเงินถึงเกณฑ์ โดยไม่ต้องรอคูลดาวน์หรือซื้อของสุ่ม',
          img: 'assets/updates/ui_v23108_stealth_burst_mode.svg',
          mockupHtml: '<div style="background:#0b1329;border:1px solid rgba(245,158,11,0.45);border-radius:10px;padding:10px;font-family:sans-serif;font-size:11.5px;color:#e2e8f0;">'
            + '<div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;margin-bottom:8px;">'
            + '<b style="color:#f8fafc;">🛡️ Newรวมเงิน (Beta)</b>'
            + '<span style="background:#059669;color:#fff;padding:4px 10px;border-radius:6px;font-weight:700;">🚀 เปิดระบบออโต้</span>'
            + '</div>'
            + '<div style="background:rgba(245,158,11,0.18);border:1px solid rgba(251,191,36,0.75);border-radius:7px;padding:6px 10px;color:#fde68a;font-weight:700;margin-bottom:8px;">'
            + '☑️ ⚡ โหมด Burst (ดึงรวดเดียว ไม่ต้องเนียน · ไม่ซื้อสุ่ม · ไม่รอคูลดาวน์/Start Bot)'
            + '</div>'
            + '<div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;">'
            + '<div style="background:#0f172a;border:1px solid #1e3a5f;border-radius:6px;padding:7px;color:#7dd3fc;">⚔️ อาวุธขายไม่ได้ → ข้าม/ซื้อใหม่ในรอบเดียว</div>'
            + '<div style="background:#0f172a;border:1px solid #065f46;border-radius:6px;padding:7px;color:#6ee7b7;">⏳ ตัวรับพักคิว → เก็บคิวตัวเด็กรออัตโนมัติ</div>'
            + '</div></div>'
        }
      ]
    },
    {
      version: 'v2.3.107',
      date: '2026-12-05 16:25',
      type: 'feature',
      title: 'เลือกเซิร์ฟย่อยคิวน้อย/คนน้อยอัตโนมัติ (ครบทุกเครื่อง m1–m6+) + Proxy สมัครเดี่ยว + แจ้งเตือน & สลับ IP เมื่อติดลิมิตสมัครต่อวัน + เปลี่ยนเมลที่มี + อัตโนมัติ',
      badge: 'SMART MULTI-MACHINE QUEUE · STANDALONE SIGNUP PROXY · IP LIMIT AUTO-ROTATE · AUTO REPLACE PLUS EMAIL',
      features: [
        'ระบบเลือกเซิร์ฟย่อย (CH) ที่คนน้อยและคิวสั้นที่สุดให้อัตโนมัติทั้งก่อนกดเข้าเกมและระหว่างติดคิวยาว: ไล่เช็กครบทุกเครื่องย่อยที่มีอยู่ (m1–m6+ หรือทุกเครื่องที่เปิดเพิ่ม) ไม่กระจุกตัวแค่ 2 เครื่องแรก หยุดทันทีที่เจอเครื่องคิวสั้น (ไม่เกิน 15 คิว) หรือปักหลักที่เครื่องที่คิวสั้นที่สุดโดยไม่ต้องรีเฟรชหน้าเว็บ',
        'ปรับปรุงปุ่ม Proxy สมัครให้สามารถสลับหน้าต่างเกมเข้าช่องทาง Proxy ชั่วคราวเฉพาะตอนสมัครสมาชิกและรับรหัส OTP ได้ทันที โดยไม่จำเป็นต้องเปิดระบบแยก IP รายจอค้างไว้ และจะสลับกลับไปใช้เน็ตบ้านปกติให้อัตโนมัติทันทีที่สมัครเสร็จ',
        'เพิ่มการตรวจจับและแจ้งเตือนภาษาไทยที่ชัดเจนทั้งในหน้าต่างบอทและการ์ดจอ เมื่อเซิร์ฟเวอร์เกมแจ้งว่า IP นี้ติดลิมิตจำนวนการสมัครต่อวันแล้ว (แทนที่อาการรอค้างหรือไม่เข้าหน้า OTP)',
        'หากเปิดใช้งาน Proxy สมัครหรือแยก IP รายจอไว้ เมื่อเจอปัญหา IP ติดลิมิตการสมัครต่อวัน ระบบจะสลับเป็น Proxy IP ใหม่และลองส่งสมัครรับรหัส OTP ต่อให้โดยอัตโนมัติ'
      ],
      fixes: [
        'บัญชีที่ยังไม่ได้ยืนยันอีเมลและยังมีเครื่องหมาย + อยู่ในอีเมลเดิม (และยังมีสิทธิ์เปลี่ยนเมลเหลืออยู่) ระบบจะช่วยเปลี่ยนเป็นอีเมลใหม่ที่ไม่มีเครื่องหมาย + และรับรหัส OTP ยืนยันให้อัตโนมัติทันที (เช่นเดียวกับการกดปุ่มดึงเมล SmailPro ใหม่ในหน้าแก้ไขโปรไฟล์ที่ข้ามเมลที่มี + ให้เรียบร้อยแล้ว)'
      ],
      uiPreviews: [
        {
          title: '🌐 Proxy สมัครชั่วคราวเฉพาะตอนสมัคร + แจ้งเตือนเมื่อ IP ติดลิมิตสมัครต่อวัน',
          desc: 'ใช้งาน Proxy สมัครแยกเดี่ยวได้ทันที สมัครเสร็จคืนเน็ตบ้านให้อัตโนมัติ และสลับ IP ใหม่ให้อัตโนมัติเมื่อเจอ IP ติดลิมิตต่อวัน',
          img: 'assets/updates/ui_v23107_proxy_signup_alert.svg',
          mockupHtml: '<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:10px;font-family:sans-serif;font-size:11.5px;color:#e2e8f0;">'
            + '<div style="background:#0b1329;border:1px solid rgba(56,189,248,0.45);border-radius:10px;padding:10px;">'
            + '<div style="font-weight:700;color:#38bdf8;margin-bottom:6px;">🌐 Proxy สมัคร (ใช้ชั่วคราวตอนสมัคร)</div>'
            + '<div style="background:#0f172a;border:1px solid #1e3a5f;border-radius:6px;padding:7px 9px;margin-bottom:6px;">1. เปิด <b>Proxy สมัคร</b> → สลับหน้าต่างเข้า Proxy IP ชั่วคราวตอนสมัคร OTP</div>'
            + '<div style="background:rgba(16,185,129,0.14);border:1px solid rgba(52,211,153,0.45);border-radius:6px;padding:7px 9px;color:#6ee7b7;">2. สมัครสำเร็จ → สลับกลับเน็ตบ้านปกติอัตโนมัติ</div>'
            + '</div>'
            + '<div style="background:#0b1329;border:1px solid rgba(239,68,68,0.55);border-radius:10px;padding:10px;">'
            + '<div style="font-weight:700;color:#fca5a5;margin-bottom:6px;">🚫 แจ้งเตือน IP ติดลิมิตสมัครต่อวัน</div>'
            + '<div style="background:rgba(127,29,29,0.45);border:1px solid rgba(239,68,68,0.5);border-radius:6px;padding:7px 9px;margin-bottom:6px;color:#fecaca;">IP นี้ติดลิมิตสมัครต่อวันของเกม — กรุณาเปิด 🌐 Proxy สมัคร</div>'
            + '<div style="background:rgba(14,165,233,0.15);border:1px solid rgba(56,189,248,0.45);border-radius:6px;padding:7px 9px;color:#7dd3fc;">♻️ เมื่อเปิด Proxy ไว้ ระบบจะสลับ IP ใหม่ให้โดยอัตโนมัติ</div>'
            + '</div></div>'
        }
      ]
    },
    {
      version: 'v2.3.106',
      date: '2026-12-05 15:03',
      type: 'fix',
      title: 'แก้ปัญหา OTP ไม่เข้าเมื่อได้อีเมลแบบมีเครื่องหมาย + (Alias) — บังคับใช้อีเมลปกติและกรองข้ามเมลที่มี + อัตโนมัติ',
      badge: 'REAL NON-PLUS EMAIL ONLY · AUTO-SKIP PLUS ALIAS',
      fixes: [
        'แก้ไขระบบสุ่มอีเมลในโหมดเมลปกติ (Real) ไม่ให้เผลอสลับไปขออีเมลแบบ Alias (ที่มีเครื่องหมาย +)',
        'เพิ่มตัวกรองข้ามอีเมลที่มีเครื่องหมาย + อัตโนมัติขณะจองเมลใหม่ เพื่อป้องกันปัญหาส่งรหัสยืนยันแล้วไม่ได้รับ OTP ในกล่องจดหมาย'
      ]
    },
    {
      version: 'v2.3.105',
      date: '2026-12-05 14:25',
      type: 'fix',
      title: 'แก้ไขระบบสมัครสมาชิกขึ้นรหัสผ่านผิด (เซสชันชนกัน) + หยุดค้างหน้า Login และลดเวลารอเชื่อมต่อใหม่',
      badge: 'EPHEMERAL SIGNUP SESSION · NO FALSE LOGIN STUCK · FASTER RETRY',
      fixes: [
        'แยกเซสชันชั่วคราวเฉพาะจอขณะสมัครสมาชิก ป้องกันปัญหา 2 จอในกลุ่มเครื่องเดียวกันเซสชันชนกันจนเกมแจ้ง "อีเมลหรือรหัสผ่านไม่ถูกต้อง" ตั้งแต่หน้าสมัคร และรีเฟรชเซสชันส่งคำขอ OTP ให้อัตโนมัติทันที',
        'แก้ไขอาการบัญชีที่ยังสมัครไม่เสร็จถูกเข้าใจผิดว่าสมัครเสร็จแล้วและสลับกลับมาค้างหน้าเข้าสู่ระบบ (รวมถึงช่วยให้บัญชีที่ค้างอยู่ก่อนหน้านี้สลับไปสมัครและรับ OTP ต่อจนเสร็จอัตโนมัติ)',
        'ลดเวลารอเมื่อลองเข้าสู่ระบบใหม่จาก 60–90 วินาที เหลือเพียง 4–20 วินาที (คงการพักนานเฉพาะกรณีติดลิมิต/เซิร์ฟเวอร์ปิดปรับปรุงจริงเท่านั้น)'
      ]
    },
    {
      version: 'v2.3.104',
      date: '2026-12-05 13:35',
      type: 'fix',
      title: 'แก้ระบบ Login รอเซิร์ฟเวอร์ตอบกลับให้เสร็จก่อน + กันอาการวนสลับเข้าสู่ระบบ/สมัครสมาชิกตอนเซิร์ฟช้า',
      badge: 'LOGIN RESPONSE WAIT · NO LOGIN-SIGNUP PING-PONG',
      fixes: [
        'รอให้เซิร์ฟเวอร์เกมตอบกลับคำขอเข้าสู่ระบบหรือสมัครสมาชิกให้เสร็จสมบูรณ์ก่อนทุกครั้ง ไม่รีบสลับไปหน้าสมัครระหว่างที่ยังรอคำตอบจากเซิร์ฟเวอร์',
        'แก้ปัญหาล็อกอินวนสลับไปมา (เข้าสู่ระบบ ↔ สมัครสมาชิก) เมื่อเซิร์ฟเวอร์เกมช้าหรือตอบกลับขัดข้อง: บัญชีเดิมที่เคยเข้าเกมแล้วหรือมีบัญชีอยู่แล้วจะไม่ถูกสลับไปหน้าสมัครอีก แต่จะพักรอแล้วลองเข้าสู่ระบบซ้ำให้อัตโนมัติ',
        'สำหรับไอดีใหม่ที่กรอกเอง หากเซิร์ฟเวอร์แจ้งไม่พบบัญชี ระบบจะรอและลองเข้าสู่ระบบยืนยันซ้ำ 2 ครั้งก่อนจึงค่อยสลับไปหน้าสมัครให้',
        'เพิ่มการรองรับข้อความขัดข้องชั่วคราวของเซิร์ฟเวอร์หลายรูปแบบ (เช่น เกตเวย์ขัดข้อง, ล็อกชั่วคราว, โหลดข้อมูลไม่สำเร็จ) ให้พักรอแล้วลองใหม่แบบถอยจังหวะอัตโนมัติแทนการค้าง'
      ]
    },
    {
      version: 'v2.3.103',
      date: '2026-12-05 13:30',
      type: 'feature',
      title: 'คิวสมัครไอดีทีละจอ + คิว Renew จำกัดพร้อมกันไม่เกิน 2 จอ (ลดเครื่องค้าง) + ลดปัญหา SmailPro ช้า/ค้างเมื่อเปิดหลายจอ',
      badge: 'SERIAL SIGNUP · MAX-2 RENEW QUEUE · SMAILPRO INBOX FIX',
      features: [
        'เมื่อเปิดหลายจอที่ยังไม่ได้สมัครสมาชิกพร้อมกัน ระบบจะจัดคิวให้สมัครทีละจอตั้งแต่ต้นจนจบ (จองเมล → สมัคร → ยืนยัน OTP เสร็จ แล้วค่อยเริ่มจอถัดไปอัตโนมัติ) ไม่แย่งกันสมัครและเช็ก OTP พร้อมกันหลายจอ',
        'ระบบ Auto Renew และการกดสั่ง Renew หลายจอพร้อมกัน จะจำกัดให้ทำพร้อมกันไม่เกิน 2 จอ จอที่เหลือจะเข้าคิวรอพร้อมแสดงลำดับคิวบนการ์ดให้อัตโนมัติ และเริ่มจอถัดไปทันทีเมื่อเสร็จหรือปิดจอ ลดปัญหาเครื่องโหลดหนักและค้าง',
        'จอที่รอคิวสมัครจะแสดงข้อความบอกลำดับคิวและชื่อจอที่กำลังสมัครอยู่บนหน้าต่างบอท พร้อมสลับไปจอถัดไปให้อัตโนมัติทันทีเมื่อจอที่กำลังสมัครทำเสร็จ หรือเมื่อปิดหน้าต่างนั้น'
      ],
      fixes: [
        'เพิ่มระยะเวลารอรับข้อมูลกล่องจดหมาย SmailPro และเปลี่ยนจากการรีสโตร์กล่องซ้ำเมื่อการเชื่อมต่อช้าชั่วคราว เป็นการรอและลองเช็ก OTP ใหม่อัตโนมัติ ลดอาการขึ้นแจ้งเตือน SmailPro inbox fetch timeout',
        'จัดลำดับให้จอที่กำลังถือคิวสมัครอยู่ได้รับการเช็ก OTP ก่อนจออื่นทุกรอบ เพื่อลดเวลารอและป้องกันหลายจอยิงคำขอพร้อมกัน'
      ]
    },
    {
      version: 'v2.3.102',
      date: '2026-12-05 13:10',
      type: 'fix',
      title: 'แก้ระบบสมัครไอดีให้ดึงเมล SmailPro มาใช้ตั้งแต่ขั้นตอนแรกทันที + รองรับหน้าสมัครแบบ 3 ขั้นตอนใหม่ของเกม',
      badge: 'SMAILPRO-FIRST SIGNUP · 3-STEP OTP RECOVERY',
      features: [
        'ดึงอีเมลจริงจาก SmailPro มาเตรียมให้เสร็จก่อนกรอกสมัครทันที ไม่สุ่มอีเมลอื่นมากรอกนำหน้าในขั้นตอนที่ 1 อีกต่อไป',
        'รองรับหน้าต่างสมัครสมาชิกแบบ 3 ขั้นตอนใหม่ของเกม (กรอกอีเมลและรหัสผ่าน → ยืนยันรหัส OTP 6 หลัก → สร้างตัวละคร) พร้อมส่งรหัสผ่านและรหัส OTP 6 หลักต่อเนื่องอัตโนมัติ'
      ],
      fixes: [
        'แก้ปัญหาหน้าจอบอทค้างอยู่หน้ารอยืนยัน OTP โดยอีเมลหน้าเกมกับกล่องจดหมาย SmailPro ไม่ตรงกัน (เช่น สมัครด้วยเมลสุ่มอื่นแล้วไปเช็ก OTP ใน SmailPro) ให้ระบบกดแก้อีเมลและส่งรหัสใหม่ให้ตรงกันอัตโนมัติ',
        'เพิ่มการตรวจจับข้อความแจ้งเตือนอีเมลซ้ำหรือโดเมนอีเมลที่ไม่รองรับบนหน้าสมัครรูปแบบใหม่ พร้อมคัดกรองเฉพาะโดเมนอีเมลที่เกมอนุญาต (เช่น Outlook / Hotmail / Gmail / iCloud) และสลับอีเมลใหม่ให้อัตโนมัติ',
        'แก้ปัญหาข้อความแจ้งเตือน "Error finding or creating user account." ระหว่างเปิดหน้าสมัคร และป้องกันไม่ให้ระบบรีเซ็ตเซสชันผู้เยี่ยมชมซ้ำระหว่างรอรับรหัส OTP 6 หลักจนรหัสเดิมใช้งานไม่ได้'
      ]
    },
    {
      version: 'v2.3.101',
      date: '2026-12-05 12:35',
      type: 'feature',
      title: 'เลือกรูปแบบดึง/รวมเงินได้ 2 ระบบ (เทรดปกติ vs เทรดผ่านตลาดกลาง) + กรอกยอดดึงเงินตัดเศษอัตโนมัติ + แก้ Plan & Premium Lv.<31',
      badge: 'DUAL-MODE CENTRAL MARKET · CLEAN PULL AMOUNT · PLAN & PREMIUM FIX',
      uiPreviews: [
        {
          label: 'เลือก 2 ระบบ (เทรดปกติ vs ตลาดกลาง) + กรอกยอดดึงเงินตัดเศษอัตโนมัติ',
          title: 'ดึงเงินข้ามเครื่อง & รวมเงินทุกจอเลือกได้ทั้ง เทรดปกติ (P2P) หรือ ดึงผ่านตลาดกลาง (ไม่ต้องย้าย CH)',
          desc: 'เพิ่มการ์ดเลือก 2 ระบบทั้งในหน้าฝากขายเอม (ดึงเงินข้ามเครื่อง / รวมเงิน User ก่อน / รวมเงินทั้งเซิร์ฟ) และหน้ารวมเงินทุกจอ พร้อมกรอกยอดดึงเงินเริ่มต้นแบบตัดเศษหลักแสน/หลักหมื่นให้อัตโนมัติ (เช่น 4,716,330 ➔ 4,700,000) และปุ่มกด Max เผื่อดึงเต็มยอด',
          img: 'assets/updates/ui_v23101_dual_mode_market_transfer.svg',
          mockupHtml: `
            <div style="display:flex;flex-direction:column;gap:8px;font-family:'Prompt',sans-serif;">
              <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;">
                <div style="background:rgba(120,53,15,0.45);border:1px solid rgba(251,191,36,0.75);border-radius:9px;padding:7px 9px;">
                  <div style="font-size:10.5px;font-weight:800;color:#fde68a;">🤝 เทรดปกติ (P2P) · ภาษี 0%</div>
                  <div style="font-size:10px;color:#fef3c7;margin-top:3px;">นัดเทรดตรงในค่ายกลางป่า ย้าย CH ให้อัตโนมัติ รับเต็ม 100%</div>
                </div>
                <div style="background:rgba(6,78,59,0.55);border:1px solid rgba(52,211,153,0.85);border-radius:9px;padding:7px 9px;">
                  <div style="font-size:10.5px;font-weight:800;color:#6ee7b7;">🛒 เทรดผ่านตลาดกลาง · ไม่ต้องย้าย CH</div>
                  <div style="font-size:10px;color:#d1fae5;margin-top:3px;">ตั้งขาย-ซื้อผ่านตลาดทีเดียว ไม่ติดคูลดาวน์ย้าย CH (ภาษี 10–15%)</div>
                </div>
              </div>
              <div style="background:rgba(15,23,42,0.75);border:1px solid rgba(56,189,248,0.45);border-radius:8px;padding:6px 9px;font-size:10px;color:#e2e8f0;">
                ✂️ <b>ตัดเศษยอดดึงอัตโนมัติ:</b> 4,716,330 Z ➜ กรอกเริ่มต้น <b>4,700,000</b> (หรือ 476,330 ➜ <b>470,000</b>) พร้อมปุ่มกด <b>Max</b> ในคลิกเดียว
              </div>
            </div>
          `
        }
      ],
      features: [
        'ระบบฝากขายเอมเพิ่มตัวเลือก 2 ระบบ — "🤝 เทรดปกติ (P2P)" กับ "🛒 เทรดผ่านตลาดกลาง (ดึงไอเทมผ่านตลาดทีเดียว ไม่ต้องย้าย CH / ไม่ติดคูลดาวน์ย้าย CH)" ทั้งตอนกดดึงเงินข้ามเครื่อง, รวมเงิน User นี้ก่อน และรวมเงินทั้งเซิร์ฟเวอร์',
        'ระบบรวมเงินทุกจอภายในเครื่องเพิ่มหน้าต่างเลือกระหว่าง "🤝 เทรดปกติ (P2P)" และ "🛒 เทรดผ่านตลาดกลาง" พร้อมคำนวณภาษี (10% Premium / 15% ธรรมดา) และยอดรับสุทธิให้เห็นก่อนกดยืนยัน',
        'หน้าต่างดึงเงินข้ามเครื่องกรอกยอดดึงเริ่มต้นให้อัตโนมัติแบบตัดเศษ (เช่น มียอดหลักล้าน 4,716,330 จะกรอก 4,700,000 · มียอดหลักแสน 476,330 จะกรอก 470,000) พร้อมปุ่ม "✂️ ตัดเศษ" และ "Max" สำหรับสลับใช้งานได้ทันที',
        'รองรับตัวละครไอดี Premium ทุกเลเวล (รวมถึงเลเวลต่ำกว่า 31 เช่น Lv.29) ให้สามารถดึงเงินข้ามเครื่องจากหน้าฝากขายเอมและร่วมรวมเงินได้ตามกติกาจริงของเกม',
        'ระบบแผนการเล่น (Plan) กู้คืนสถานะการทำงานและตัวจับเวลาอัตโนมัติทุกจอที่ผูกแผนไว้ ทำให้เปลี่ยนแมพและเปลี่ยนอาชีพต่อทันทีเมื่อถึงเงื่อนไขโดยไม่ต้องกดใช้งานซ้ำ'
      ],
      fixes: [
        'แก้ปัญหาบางจอที่เปิดหรือรีโหลดเกมใหม่แล้วสถานะ Plan ถูกปิดอยู่ หรือวงรอบการทำงานหยุดค้าง ทำให้ไม่เปลี่ยนแมพและไม่เปลี่ยนอาชีพจนกว่าผู้ใช้จะกดอัปเดตหรือใช้งานแผนใหม่อีกครั้ง',
        'แก้ปัญหาคำสั่งเปลี่ยนอาชีพจากเงื่อนไขใน Plan ที่เคยลองเพียงครั้งเดียวให้ลองซ้ำอัตโนมัติเมื่อตัวละครพร้อมเปลี่ยนอาชีพ และไม่ทับสิทธิ์จอที่ผู้ใช้ตั้งใจกดปิด Plan ไว้ด้วยตัวเอง',
        'แก้ปัญหาเวลากดดึงเงินข้ามเครื่องจากหน้าเว็บแล้วขึ้นแจ้งเตือน "เลเวลต่ำกว่าเกณฑ์เทรด" ทั้งที่ไอดีมีสถานะ Premium และแสดงสถานะพร้อมดึงบนตารางแล้ว โดยตรวจสิทธิ์จากสถานะ Premium และเงื่อนไขเทรดจริงของเกมโดยตรง',
        'แก้ไขจุดตรวจเงื่อนไขเลเวลของระบบฝากขายเอมและรวมเงินให้สอดคล้องกับกติกา "Lv.31+ หรือมี Premium" (และยังคงแจ้งเตือนชัดเจนหากติดเงื่อนไขอื่นของเกม เช่น ยังไม่ยืนยันอีเมล)'
      ]
    },
    {
      version: 'v2.3.100',
      date: '2026-12-05 01:25',
      type: 'feature',
      title: 'อัปเดต Wiki ข้อมูลเกมล่าสุดครบทุกแพตช์ + คลิกที่แมพเพื่อดูรูนที่ดรอปทั้งหมดได้ทั้งใน Wiki และหน้าเช็คราคารูน',
      badge: 'LATEST GAME DATA · CLICK MAP FOR RUNE DROPS',
      uiPreviews: [
        {
          label: 'อัปเดต Wiki ล่าสุด 77 รูน & อาวุธใหม่ + คลิกแมพดูรูนที่ดรอปทั้งหมดในหน้าเช็คราคารูน',
          title: 'คลิกแมพไหนก็เห็นทันทีว่าดรอปรูนอะไรบ้าง พร้อมราคาตลาดสดและปุ่มสั่งฟาร์ม',
          desc: 'เพิ่มโหมด "ดูตามแมพ" และหน้าต่างสรุปรูนประจำแมพเมื่อคลิกป้ายแมพใดก็ได้ ทั้งใน Wiki และหน้าเช็คราคารูน แสดงรูนครบทั้ง 77 ชนิด (รวมรูนยิงไกล, รูนตีปกติ, รูนเลือดน้อย, รูนปืน/ไฟ, รูนธาตุ Lv.70+ และรูนดันโพรงเนื้อหนาม) พร้อมอาวุธทองคลาส 2 ใหม่ 14 ชิ้นและเซ็ตบอส Lv.99',
          img: 'assets/updates/ui_v23100_wiki_and_map_rune_drops.svg',
          mockupHtml: `
            <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;font-family:'Prompt',sans-serif;">
              <div style="background:rgba(15,23,42,0.68);border:1px solid rgba(56,189,248,0.45);border-radius:9px;padding:7px 9px;">
                <div style="font-size:10.5px;font-weight:800;color:#7dd3fc;">📘 Wiki ข้อมูลเกมล่าสุด</div>
                <div style="font-size:10px;color:#e2e8f0;margin-top:3px;">เพิ่มอาวุธทองคลาส 2 ใหม่ 14 ชิ้น, ของบอส Lv.99, ดันโพรงเนื้อหนาม และข้อมูลรูนครบ 77 ชนิดพร้อมไอคอนครบ</div>
              </div>
              <div style="background:rgba(36,16,58,0.65);border:1px solid rgba(192,132,252,0.55);border-radius:9px;padding:7px 9px;">
                <div style="font-size:10.5px;font-weight:800;color:#e9d5ff;">🗺️ คลิกแมพดูรูนที่ดรอปทั้งหมด</div>
                <div style="font-size:10px;color:#f3e8ff;margin-top:3px;">คลิกชื่อแมพในหน้าเช็คราคารูน หรือสลับโหมด "ดูตามแมพ" เพื่อดูรูนทุกชนิดที่ดรอปในแมพนั้นพร้อมราคาขายจริง</div>
              </div>
            </div>
          `
        }
      ],
      features: [
        'อัปเดตฐานข้อมูล Nightcamp Wiki ให้ตรงกับแพตช์เกมล่าสุด: 14 อาวุธทองประจำอาชีพคลาส 2, อุปกรณ์และเซ็ตบอส Lv.99, ดันเจี้ยนรายวันโพรงเนื้อหนามพร้อมเซ็ตหนาม 12 เซ็ต และข้อมูลรูนครบทั้ง 77 ชนิดพร้อมไอคอนครบทุกรูน',
        'หน้าเช็คราคารูนเพิ่มโหมดสลับ "🗺️ ดูตามแมพ" และสามารถคลิกที่ป้ายชื่อแมพบนรายการรูน/การ์ด เพื่อเปิดหน้าต่างสรุปว่าแมพนั้นดรอปรูนอะไรบ้าง แยกหมวดแหล่งดรอป (มอนประจำแมพ, บอส, อีลีท, รูนพิเศษ, รูนธาตุ Lv.70+, ดันรายวัน) พร้อมราคาตลาดและยอดขาย 24 ชม.',
        'รองรับการกดเลือกหลายรูนหรือกดปุ่ม "🚀 ฟาร์มแมพนี้" ได้ทันทีจากหน้าต่างสรุปของดรอปประจำแมพ'
      ],
      fixes: [
        'เพิ่มข้อมูลแหล่งแมพดรอปของรูนกลุ่มปืน (แมงป่อง), รูนไฟเฉพาะทาง (ซาลาแมนเดอร์) และรูนธาตุ Lv.70+ อีก 11 ชนิดที่เดิมยังไม่มีรายชื่อแมพในหน้าเช็คราคารูนให้ครบ 100%',
        'ปรับสูตรคำนวณตัวคูณโอกาสดรอปตามระยะห่างเลเวลและเงื่อนไขการใส่รูนของบางสกิลใน Wiki ให้ตรงกับเกมจริง'
      ]
    },
    {
      version: 'v2.3.99',
      date: '2026-12-05 00:56',
      type: 'improvement',
      title: 'จัดระเบียบป้ายบน Profile Card ให้แสดงเฉพาะไอคอนไม่ซ้อนทับ + เพิ่มปุ่มตั้งค่า Death Count และตัวนับการตายชัดเจน',
      badge: 'CLEAN PROFILE CARD · DEATH COUNT SHORTCUT',
      uiPreviews: [
        {
          label: 'ป้ายสถานะ Premium & พักการ์ดจอแบบไอคอนกระชับ + ปุ่มลัด Death Count',
          title: 'ลดความแออัดแถวบนของการ์ด + ดูและตั้งค่า Death Count ได้ในคลิกเดียว',
          desc: 'เปลี่ยนป้ายสถานะ VIP (👑) และปุ่มพักการ์ดจอ (⚡/🖥️) แถวบนของการ์ดให้เป็นไอคอนล้วนเพื่อไม่ให้ซ้อนทับกับชื่อจอและเลขพอร์ต พร้อมย้ายป้ายนับการตาย (💀 X/N) มาไว้แถวป้ายสถานะให้เห็นครบทุกจอตลอดเวลา และเพิ่มปุ่ม 💀 Death Count บนแถบเมนูด้านบนเพื่อเปิดหน้าตั้งค่าได้ทันที',
          img: 'assets/updates/ui_v2399_profile_card_icons_and_death_count.svg',
          mockupHtml: `
            <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;font-family:'Prompt',sans-serif;">
              <div style="background:rgba(30,41,59,0.55);border:1px solid rgba(250,204,21,0.45);border-radius:9px;padding:7px 9px;">
                <div style="font-size:10.5px;font-weight:800;color:#fde047;">👑 ⚡ ไอคอนกะทัดรัด</div>
                <div style="font-size:10px;color:#e2e8f0;margin-top:3px;">สถานะ Premium และปุ่มพักการ์ดจอแสดงเฉพาะไอคอน ชื่อจอและพอร์ตไม่บังกันอีกต่อไป</div>
              </div>
              <div style="background:rgba(20,42,20,0.45);border:1px solid rgba(163,230,53,0.55);border-radius:9px;padding:7px 9px;">
                <div style="font-size:10.5px;font-weight:800;color:#bef264;">💀 Death Count ชัดทุกจอ</div>
                <div style="font-size:10px;color:#ecfccb;margin-top:3px;">แสดง 💀 X/N บนการ์ดทุกจอพร้อมเวลารีเซ็ตและปุ่มกดเปิดหน้าตั้งค่าได้ทันที</div>
              </div>
            </div>
          `
        }
      ],
      features: [
        'เพิ่มปุ่มลัด "💀 Death Count" ที่แถบเมนูด้านบน (ข้างปุ่ม Auto Renew) กดแล้วเปิดตรงไปยังส่วนตั้งค่าจำนวนการตายทันที',
        'แสดงป้ายจำนวนการตาย (เช่น 💀 0/5 หรือ 💀 1/5 · 2น.) บนการ์ดโปรไฟล์ทุกจอที่ออนไลน์ พร้อมคลิกที่ป้ายเพื่อเปิดหน้าตั้งค่าได้ทันที'
      ],
      fixes: [
        'เปลี่ยนป้ายสถานะ Premium (👑) และปุ่มโหมดพักการ์ดจอ (⚡ / 🖥️) บนหัวการ์ดให้เป็นแบบไอคอนอย่างเดียว ลดปัญหาข้อความซ้อนทับกันบนการ์ด'
      ]
    },
    {
      version: 'v2.3.98',
      date: '2026-12-05 00:25',
      type: 'fix',
      title: 'อัปเกรดระบบซิงค์คลังสำรอง ID/Pass ขึ้นคลาวด์ให้เสถียร + บันทึกสถานะไอดีโดนระงับ/ลบ แยกตามเครื่องย่อย',
      badge: 'CLOUD BACKUP STABILITY · PER-MACHINE & STATUS SYNC',
      features: [
        'ส่งข้อมูลสำรองไอดี/รหัสผ่านขึ้นคลาวด์ด้วยขนาดกะทัดรัด ลดภาระและรองรับผู้ใช้งานหลายสิบจอได้ครบทุกจอไม่ตกหล่น',
        'บันทึกและส่งสถานะไอดีที่โดนระงับพร้อมเหตุผลขึ้นระบบสำรองทันทีแบบอัตโนมัติ แม้ผู้ใช้งานจะลบหรือสลับโปรไฟล์ไปแล้ว'
      ],
      fixes: [
        'แก้ปัญหาการซิงค์ข้อมูลสำรองค้างหรือส่งไม่ครบทุกจอเมื่อมีกฎตั้งค่าราคาตลาดจำนวนมากเกินขีดจำกัดเดิม',
        'แยกการส่งและกู้คืนข้อมูลสำรองตามรหัสเครื่องย่อยแต่ละเครื่องให้แม่นยำขึ้น ป้องกันโปรไฟล์ปนกันระหว่างเครื่อง'
      ]
    },
    {
      version: 'v2.3.97',
      date: '2026-12-04 23:52',
      type: 'feature',
      title: 'ปรับปรุงความเร็วหน้าเว็บ & เซิร์ฟเวอร์กลางให้ลื่นไหล + เพิ่มระบบ Death Count รายชั่วโมง (Re-count & เลือก Action)',
      badge: 'PERFORMANCE BOOST · HOURLY DEATH COUNT · FIXED WINDOW RE-COUNT',
      uiPreviews: [
        {
          label: 'หน้าจัดการเบาและไวขึ้นหลายเท่า + ตัวนับ Death Count รายชั่วโมงพร้อมปุ่มรีเซ็ตและนับถอยหลังบนการ์ด',
          title: 'ลดภาระ CPU และขนาดข้อมูลที่ส่งทุกวินาที + ตั้งเกณฑ์การตายต่อชั่วโมงพร้อมรีเซ็ตตัวนับอัตโนมัติ',
          desc: 'ตัดรายการกฎตลาดขนาดใหญ่ออกจากการโหลดสถานะรายรอบเพื่อลดขนาดข้อมูลกว่าครึ่ง เพิ่มระบบรวมคำขอซ้อนและปรับรอบดึงข้อมูลอัตโนมัติตามการเปิดดูแท็บ พร้อมเพิ่มโหมดนับการตายแบบครบกำหนดแล้วรีเซ็ตเป็น 0 อัตโนมัติ (เช่น 60 นาที) และเลือกได้ว่าจะให้ติดขยะ, หยุดบอทกลับค่าย หรือแค่แจ้งเตือน',
          img: 'assets/updates/ui_v2397_perf_and_hourly_death_count.svg',
          mockupHtml: `
            <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;font-family:'Prompt',sans-serif;">
              <div style="background:rgba(6,78,59,0.34);border:1px solid rgba(52,211,153,0.45);border-radius:9px;padding:7px 9px;">
                <div style="font-size:10.5px;font-weight:800;color:#6ee7b7;">⚡ ลื่นไหลกว่าเดิมหลายเท่า</div>
                <div style="font-size:10px;color:#d1fae5;margin-top:3px;">ลดขนาดการส่งข้อมูลสถานะต่อรอบลงกว่าครึ่ง ลดการดึงข้อมูลซ้อนกัน และเพิ่มดัชนีค้นหาของฐานข้อมูลกลาง</div>
              </div>
              <div style="background:rgba(30,58,138,0.28);border:1px solid rgba(163,230,53,0.45);border-radius:9px;padding:7px 9px;">
                <div style="font-size:10.5px;font-weight:800;color:#bef264;">💀 Death Count รายชั่วโมง</div>
                <div style="font-size:10px;color:#e0f2fe;margin-top:3px;">ตั้งเวลา 1 ชม. (หรือ 1–180 นาที) พร้อมนับถอยหลังรีเซ็ตเป็น 0 อัตโนมัติ เลือกสั่งติดขยะ, หยุดบอทกลับค่าย หรือแค่เตือนบนการ์ดได้</div>
              </div>
            </div>
          `
        }
      ],
      features: [
        'ปรับปรุงความเร็วการโหลดหน้าเว็บหลัก: ตัดข้อมูลกฎตลาดขนาดใหญ่ออกจากรอบดึงสถานะปกติ, ลดการสอบถามจอเกมถี่เกินจำเป็น, ป้องกันคำขอซ้อนกันเมื่อเปิดหลายแท็บ และชะลอความถี่อัตโนมัติเมื่อพับแท็บเว็บไว้',
        'เพิ่มระบบ Death Count รายชั่วโมงในหน้าตั้งค่า Auto Renew & Death Count: เพิ่มปุ่มลัด "⏱️ 1 ชม. (60น.) · ตาย 3 / 5 / 10 รอบ" และเลือกโหมด "รีเซ็ตเป็น 0 เมื่อครบเวลา" เพื่อเริ่มนับรอบใหม่ทุกชั่วโมงโดยอัตโนมัติ',
        'เลือกการตอบสนองเมื่อตายครบจำนวนรอบที่ตั้งไว้ได้ 3 แบบ: ติดแสตมป์ขยะ & Auto Renew, หยุดบอทและวาร์ปกลับค่ายปลอดภัย, หรือแสดงแถบเตือนสีแดงบนการ์ดอย่างเดียว',
        'บนการ์ดจอเกมแสดงตัวนับ "💀 ตาย X/N (รีเซ็ตใน Mน.)" พร้อมปุ่ม ↺ สำหรับกดรีเซ็ตตัวนับการตายของจอนั้นกลับเป็น 0 ได้ทันที',
        'ปรับปรุงฝั่งฐานข้อมูลและระบบเบื้องหลังของเซิร์ฟเวอร์กลางเพื่อลดปัญหาการตอบช้าและการหมดเวลาเชื่อมต่อ'
      ],
      fixes: [
        'แก้ข้อความแจ้งเตือนเมื่อเชื่อมต่อเซิร์ฟเวอร์กลาง (เช่น ตลาดฝากขายเอม) หมดเวลาหรือขัดข้องชั่วคราวให้แสดงชื่อสาเหตุจริงแทนข้อความผิดพลาดของหน้าบอทเช็ก',
        'ขยายเวลาจำประวัติการตายในหน้าจอเกมเป็น 180 นาทีเพื่อให้ตรงกับระยะเวลานับสูงสุดของระบบ'
      ]
    },
    {
      version: 'v2.3.96',
      date: '2026-12-04 23:25',
      type: 'fix',
      title: 'ระบบ "Newรวมเงิน" นับรวมและเบิกเงินในคลังร่วมให้อัตโนมัติ + ตั้งค่าระบบฝากเงินเข้าคลังเป็นปิดเริ่มต้น',
      badge: 'STEALTH CONSOLIDATE VAULT · VAULT BREAKDOWN · DEFAULT DEPOSIT OFF',
      uiPreviews: [
        {
          label: 'หน้าจอ "Newรวมเงิน" แสดงยอดเงินติดตัว + คลังร่วม และเบิกเงินคลังให้อัตโนมัติพร้อมโยกตลาด',
          title: 'มองเห็นเงินในคลังร่วมของตัวเด็กทุกจอครบถ้วน พร้อมเบิกออกมาใช้ได้ตั้งแต่ขั้นซื้อสุ่มตลาด',
          desc: 'เปิดใช้ตัวเลือกนับรวมและเบิกเงินจากคลังร่วมของตัวเด็ก (Premium) เป็นค่าเริ่มต้น, แสดงรายละเอียดยอดติดตัวและยอดในคลังแยกชัดเจนใต้คอลัมน์เงินพร้อมโยก, และปรับตัวเลือกฝากเงินเข้าคลังเมื่อกลับค่ายให้ปิดเป็นค่าเริ่มต้น',
          img: 'assets/updates/ui_v2396_stealth_vault_and_deposit_default.svg',
          mockupHtml: `
            <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;font-family:'Prompt',sans-serif;">
              <div style="background:rgba(14,116,144,0.28);border:1px solid rgba(56,189,248,0.45);border-radius:9px;padding:7px 9px;">
                <div style="font-size:10.5px;font-weight:800;color:#7dd3fc;">🏦 มองเห็น + เบิกคลังอัตโนมัติ</div>
                <div style="font-size:10px;color:#e0f2fe;margin-top:3px;">Newรวมเงินนับรวมเงินในคลังร่วมของตัวเด็กให้อัตโนมัติ แสดงแยก "ติดตัว + 🏦 คลัง" ชัดเจน และเบิกออกมาให้ครบทั้งก่อนซื้อสุ่มและก่อนซื้อของตัวรับ</div>
              </div>
              <div style="background:rgba(120,53,15,0.34);border:1px solid rgba(251,191,36,0.45);border-radius:9px;padding:7px 9px;">
                <div style="font-size:10.5px;font-weight:800;color:#fde68a;">🛡️ ฝากเงินเข้าคลัง: ปิดเป็นค่าเริ่มต้น</div>
                <div style="font-size:10px;color:#fef3c7;margin-top:3px;">ตัวเลือกฝากเงินเข้าคลังตอนกลับค่ายขายของจะถูกปิดไว้เป็นค่าเริ่มต้น (เงินอยู่ติดตัวพร้อมใช้ทันที และเปิดใช้งานเองได้ทุกเมื่อ)</div>
              </div>
            </div>
          `
        }
      ],
      features: [
        'ในหน้า "Newรวมเงิน (Beta)" เปิดตัวเลือก "นับรวมและเบิกเงินจากคลังร่วมของตัวเด็กด้วย (เฉพาะ Premium)" เป็นค่าเริ่มต้น เพื่อให้ตัวเด็กที่มีเงินเก็บอยู่ในคลังร่วมถูกนับยอดและเข้าคิวรวมเงินได้ทันทีโดยไม่ต้องเบิกเอง',
        'เพิ่มการแสดงยอดแยกรายละเอียด "ติดตัว ...g + 🏦 คลัง ...g" ใต้ยอดเงินพร้อมโยกของตัวเด็กและในการ์ดตัวรับเงิน เพื่อให้เห็นชัดเจนว่ามีเงินอยู่ในคลังร่วมเท่าไร',
        'เมื่อตัวเด็กเข้าคิวรวมเงิน ระบบจะเบิกเงินจากคลังร่วมออกมาให้ตั้งแต่วิ่งไปหาลุงโกโก้ก่อนซื้อสุ่มเนียนๆ และก่อนซื้อของจากตัวรับเงิน พร้อมรอตรวจยืนยันยอดเงินเข้าตัวจริงอย่างแม่นยำ'
      ],
      fixes: [
        'แก้บั๊กระบบ "Newรวมเงิน" มองไม่เห็นเงินของตัวเด็กที่ถูกฝากเก็บไว้ในคลังร่วม ทำให้ค้างสถานะ "รอเงินครบ" และแก้ปัญหาขั้นตอนซื้อสุ่มข้ามเมื่อเงินทั้งหมดอยู่ในคลัง',
        'ตั้งค่าตัวเลือก "🏦 ฝากเงินเข้าคลัง (เหลือติดตัว)" ในแท็บซื้อ/ขายและในเกมให้ปิดเป็นค่าเริ่มต้น (รวมถึงปรับโปรไฟล์เก่าที่เคยเปิดค้างไว้ให้ปิดอัตโนมัติ 1 ครั้ง ป้องกันเงินถูกดูดเข้าคลังโดยไม่ตั้งใจ)'
      ]
    },
    {
      version: 'v2.3.95',
      date: '2026-12-04 20:55',
      type: 'fix',
      title: 'แก้ปัญหาจอเกมอยู่คนละ Server กับโปรไฟล์แล้วไม่ยอม Logout กลับไปล็อกอินเซิร์ฟเป้าหมายใหม่',
      badge: 'AUTO LOGOUT & SWITCH SERVER · LIVE SYNC · SESSION CLEANUP',
      uiPreviews: [
        {
          label: 'ตรวจจับและสั่ง Logout ➔ สลับเข้า Server เป้าหมายอัตโนมัติทั้งตอนแก้โปรไฟล์และระหว่างเปิดจอ',
          title: 'หากหน้าต่างเกมเชื่อมต่อผิดเซิร์ฟเวอร์กับโปรไฟล์ ระบบจะออกจากห้อง, Logout และสลับกลับเซิร์ฟที่ตั้งไว้ให้ทันที',
          desc: 'ทั้งเมื่อกดเปลี่ยน Server ผ่านหน้าจัดการหลายจอ, แก้ไขโปรไฟล์รายตัว หรือปล่อยจอเปิดไว้แล้วระบบซิงก์ตรวจเจอว่าเข้าผิดเซิร์ฟ ตัวเกมจะหยุดบอทอย่างปลอดภัย ออกจากเซิร์ฟเดิม ล้างความจำเซิร์ฟเก่า แล้วเข้าสู่ระบบใหม่ในเซิร์ฟเป้าหมายให้อัตโนมัติ',
          img: 'assets/updates/ui_v2395_auto_logout_switch_server.svg',
          mockupHtml: `
            <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;font-family:'Prompt',sans-serif;">
              <div style="background:rgba(14,116,144,0.28);border:1px solid rgba(56,189,248,0.45);border-radius:9px;padding:7px 9px;">
                <div style="font-size:10.5px;font-weight:800;color:#7dd3fc;">🔄 Logout &amp; สลับเซิร์ฟอัตโนมัติ</div>
                <div style="font-size:10px;color:#e0f2fe;margin-top:3px;">เมื่อจอเกมเชื่อมต่อผิดเซิร์ฟเวอร์กับโปรไฟล์ จะออกจากแมพ/หน้าล็อบบี้, Logout และสลับเข้าเซิร์ฟเป้าหมายพร้อมล็อกอินใหม่ทันที</div>
              </div>
              <div style="background:rgba(6,78,59,0.34);border:1px solid rgba(52,211,153,0.45);border-radius:9px;padding:7px 9px;">
                <div style="font-size:10.5px;font-weight:800;color:#6ee7b7;">🛡️ ปลอดภัยไม่ขัดจังหวะสำคัญ</div>
                <div style="font-size:10px;color:#d1fae5;margin-top:3px;">เว้นจังหวะจอที่กำลังรวมเงิน, ตอบคำถาม หรือกำลัง Renew และล้างความจำเซิร์ฟเก่าเมื่อเปลี่ยนโปรไฟล์ที่ปิดอยู่ด้วย</div>
              </div>
            </div>
          `
        }
      ],
      features: [
        'เมื่อเปลี่ยน Server ในหน้าแก้ไขโปรไฟล์หรือหน้าต่าง "🌐 จัดการ Server" สำหรับจอที่เปิดอยู่ ระบบจะออกจากเกมและ Logout ออกจากเซิร์ฟเวอร์เดิม แล้วสลับเข้าเซิร์ฟเป้าหมายและล็อกอินใหม่ให้อัตโนมัติ',
        'ระบบซิงก์เบื้องหลังจะคอยตรวจสอบเซิร์ฟเวอร์จริงที่จอกำลังเชื่อมต่ออยู่ หากพบว่าอยู่คนละเซิร์ฟกับที่ตั้งไว้ในโปรไฟล์จะจัดการ Logout และย้ายกลับมาให้เอง (พร้อมตัวป้องกันไม่ให้ขัดจังหวะตอนรวมเงิน, ตอบคำถาม หรือ Renew)',
        'เมื่อเปลี่ยน Server ให้โปรไฟล์ที่ปิดอยู่ ระบบจะล้างความจำเซิร์ฟเวอร์เก่าทิ้งให้ด้วย เพื่อไม่ให้เปิดจอครั้งถัดไปแล้วยังเด้งกลับเข้าเซิร์ฟเดิม'
      ],
      fixes: [
        'แก้บั๊กที่ตัวเกมเข้าเซิร์ฟเวอร์อื่นอยู่ก่อนแล้ว แม้ในโปรไฟล์จะระบุเป็นคนละเซิร์ฟ แต่หน้าต่างเกมไม่ยอม Logout เพื่อย้ายไปล็อกอินที่เซิร์ฟเวอร์เป้าหมาย',
        'แก้บั๊กหน้าเข้าสู่ระบบค้างเมื่อขึ้นข้อความ "หมดเวลาเชื่อมต่อเซิร์ฟเวอร์" โดยระบบจะเคลียร์ข้อความและกดเข้าสู่ระบบซ้ำให้อัตโนมัติภายในไม่กี่วินาที'
      ]
    },
    {
      version: 'v2.3.94',
      date: '2026-12-04 20:40',
      type: 'feature',
      title: 'ระบบจัดการ Server โปรไฟล์ทีละหลายจอ + บังคับเลือก Server ทุกครั้งเมื่อเพิ่ม/แก้ไขโปรไฟล์',
      badge: 'BULK SERVER MANAGER · MANDATORY SERVER SELECTION · LIVE SYNC',
      uiPreviews: [
        {
          label: 'ปุ่ม 🌐 จัดการ Server พร้อมเลือกเปลี่ยนหรือล็อกเซิร์ฟทีละหลายจอ และบังคับเลือก Server ตอนเพิ่มโปรไฟล์',
          title: 'ป้องกันปัญหาโปรไฟล์เป็นอัตโนมัติแล้วเกมรีใหม่ไปสร้างไอดีผิดเซิร์ฟเวอร์',
          desc: 'เพิ่มหน้าต่างจัดการ Server แบบเลือกหลายโปรไฟล์พร้อมตัวกรองด่วน (เฉพาะที่ยังเป็นอัตโนมัติ / เซิร์ฟไม่ตรงกับที่เล่น) กดตั้งค่าเป้าหมายหรือล็อกตามเซิร์ฟที่กำลังเล่นได้ในคลิกเดียว พร้อมยกเลิกค่าเริ่มต้นอัตโนมัติตอนเพิ่มโปรไฟล์',
          img: 'assets/updates/ui_v2394_bulk_server_manage.svg',
          mockupHtml: `
            <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;font-family:'Prompt',sans-serif;">
              <div style="background:rgba(14,116,144,0.28);border:1px solid rgba(56,189,248,0.45);border-radius:9px;padding:7px 9px;">
                <div style="font-size:10.5px;font-weight:800;color:#7dd3fc;">🌐 จัดการ Server ทีละหลายจอ</div>
                <div style="font-size:10px;color:#e0f2fe;margin-top:3px;">เลือกหลายจอ (รองรับ Shift + คลิก) เพื่อย้าย Server เป้าหมาย หรือกดล็อกตามเซิร์ฟที่เล่นอยู่จริงพร้อมซิงก์เข้าจอที่เปิดทันที</div>
              </div>
              <div style="background:rgba(120,53,15,0.32);border:1px solid rgba(251,191,36,0.45);border-radius:9px;padding:7px 9px;">
                <div style="font-size:10.5px;font-weight:800;color:#fde68a;">⚠️ บังคับเลือก Server เสมอ</div>
                <div style="font-size:10px;color:#fef3c7;margin-top:3px;">หน้าต่างเพิ่มโปรไฟล์ไม่มีโหมดอัตโนมัติอีกต่อไป ต้องระบุ S1–S4 ชัดเจนก่อนสร้าง เพื่อกันเกมรีใหม่แล้วไปสร้างตัวผิดเซิร์ฟ</div>
              </div>
            </div>
          `
        }
      ],
      features: [
        'เพิ่มปุ่ม "🌐 จัดการ Server" บนแถบเครื่องมือด้านบน พร้อมป้ายเตือนจำนวนโปรไฟล์ที่ยังไม่ได้ล็อกเซิร์ฟเวอร์',
        'ภายในหน้าต่างจัดการ Server สามารถค้นหา กรองตามเซิร์ฟเวอร์ กดเลือกเฉพาะโปรไฟล์ที่ยังเป็นอัตโนมัติ หรือเซิร์ฟไม่ตรงกับที่เล่นอยู่ และเลือกเป็นช่วงด้วย Shift + คลิกได้',
        'รองรับทั้งการตั้งค่า Server เป้าหมายให้หลายโปรไฟล์พร้อมกัน และปุ่ม "⚡ ล็อกตามเซิร์ฟที่กำลังเล่นอยู่" ที่จับเซิร์ฟจริงของแต่ละจอมาล็อกให้ทันที พร้อมซิงก์เข้าหน้าต่างเกมที่เปิดอยู่',
        'หน้าต่างเพิ่มและแก้ไขโปรไฟล์เปลี่ยนเป็นบังคับเลือก Server เสมอ (Moonlight / Stardust / Nightfall / Sunflare) ไม่มีค่าเริ่มต้นอัตโนมัติแล้ว'
      ],
      fixes: [
        'แก้ปัญหาเมื่อเพิ่มโปรไฟล์ใหม่แบบสุ่มสมัครไอดีแล้วเกมรีโหลดหรือเปิดจอใหม่ไปเข้าเซิร์ฟอื่นและสร้างตัวละครผิดเซิร์ฟเวอร์'
      ]
    },
    {
      version: 'v2.3.93',
      date: '2026-12-02 22:45',
      type: 'fix',
      title: 'Newรวมเงิน (Beta): แก้บั๊กตัวรับเงินตายค้างกลับค่ายไม่ได้, ปลดล็อกบอทอัตโนมัติ, พักคิวตัวรับ 5 นาทีเมื่อเข้าไม่ได้ และกันซื้อของสุ่มทิ้งฟรี',
      badge: 'STEALTH CONSOLIDATE FIX · DEAD RECEIVER REVIVE · STOP DECOY BURN',
      features: [
        'ปรับการฟื้นคืนชีพให้ใช้คำสั่งชุบชีวิตกลับค่ายของตัวเกมโดยตรง ช่วยให้ตัวละครที่หมดแรงกลางแมพฟื้นกลับค่ายได้จริงทั้งในระบบ Newรวมเงิน, ระบบรวมเงิน และระบบช่วยดึงเงิน/คลัง',
        'เมื่อตัวรับเงินไม่สามารถวาร์ปหรือเดินมาที่ลุงโกโก้ได้ ระบบจะแจ้งเตือนสาเหตุในหน้าต่างบันทึกทันทีและพักคิวตัวรับนั้นชั่วคราว 5 นาที เพื่อไม่ให้ตัวเด็กวิ่งซื้อของสุ่มวนซ้ำโดยไม่ได้โอนเงิน',
        'จำกัดการซื้อของสุ่มก่อนส่งเงินรอบแรกไว้สูงสุดไม่เกิน 1 ชิ้น และข้ามการซื้อของสุ่มที่เหลือทันทีหากตัวรับเงินกำลังพักคิวอยู่'
      ],
      fixes: [
        'แก้บั๊กที่ตัวรับเงินตายหรือวาร์ปกลับค่ายไม่สำเร็จแล้วบอทถูกสั่งหยุดค้างไว้ไม่ยอมกลับมาฟาร์มต่อ — ระบบจะคืนการควบคุมให้บอทกลับมาทำงานต่อทันทีแม้เกิดข้อผิดพลาดระหว่างกลับค่าย',
        'แก้ปัญหาตัวเด็กหลายจอพากันเข้าคิวซื้อของสุ่มทิ้งเรื่อยๆ ขณะที่ตัวรับเงินเพียงตัวเดียวติดสถานะเข้าตลาดไม่ได้'
      ]
    },
    {
      version: 'v2.3.92',
      date: '2026-12-02 16:45',
      type: 'fix',
      title: 'Newรวมเงิน (Beta): แก้บั๊กตัวเด็กติดข้ามคิวจบ 0g — แยกล็อกเฉพาะจอ, เลื่อนลองใหม่เมื่อตัวรับไม่ว่าง, ลดคูลดาวน์เหลือ 3 นาที และงดซื้อสุ่มฟรี',
      badge: 'STEALTH CONSOLIDATE FIX · PER-SCREEN LOCK · AUTO RETRY',
      uiPreviews: [
        {
          label: 'แก้ปัญหาตัวเด็กข้ามการโยกเงินจบ 0g แล้วค้างคูลดาวน์ 20 นาที',
          title: 'แยกล็อกการทำงานเป็นรายจอ เลื่อนลองใหม่อัตโนมัติเมื่อตัวรับไม่ว่างชั่วคราว และเคลียร์ช่องตลาดหลายรายการสำรอง',
          desc: 'ป้องกันไม่ให้ตัวเด็กที่เงินครบเกณฑ์โดนข้ามการโยกเงินไปจนจบรอบ 0g แล้วเสียเงินซื้อสุ่มฟรี พร้อมลดเวลารอกลับมาโยกใหม่จาก 20 นาทีเหลือ 3 นาทีหากรอบนั้นยังโยกไม่สำเร็จ',
          img: 'assets/updates/ui_v2392_stealth_consolidate_retry_fix.svg',
          mockupHtml: `
            <div style="display:grid;grid-template-columns:1fr 1fr 1fr;gap:8px;font-family:'Prompt',sans-serif;">
              <div style="background:rgba(14,116,144,0.28);border:1px solid rgba(56,189,248,0.45);border-radius:9px;padding:7px 9px;">
                <div style="font-size:10.5px;font-weight:800;color:#7dd3fc;">🔄 เลื่อนลองใหม่ ไม่ข้ามทิ้ง</div>
                <div style="font-size:10px;color:#e0f2fe;margin-top:3px;">ถ้าตัวรับไม่ว่างชั่วคราวหรือกำลังรีโหลด ระบบจะเลื่อนลองใหม่สูงสุด 3 ครั้งพร้อมแยกล็อกเป็นรายจอ</div>
              </div>
              <div style="background:rgba(120,53,15,0.32);border:1px solid rgba(251,191,36,0.45);border-radius:9px;padding:7px 9px;">
                <div style="font-size:10.5px;font-weight:800;color:#fde68a;">🧹 เคลียร์ช่องตลาดสำรอง</div>
                <div style="font-size:10px;color:#fef3c7;margin-top:3px;">เมื่อช่องเต็ม (20/20) แล้วยกเลิกชิ้นแรกไม่ลง จะไล่ยกเลิกชิ้นถัดไปอัตโนมัติสูงสุด 4 รายการ</div>
              </div>
              <div style="background:rgba(88,28,135,0.32);border:1px solid rgba(192,132,252,0.45);border-radius:9px;padding:7px 9px;">
                <div style="font-size:10.5px;font-weight:800;color:#e9d5ff;">⚡ ไม่เสียสุ่มฟรี &amp; วน 3 นาที</div>
                <div style="font-size:10px;color:#f3e8ff;margin-top:3px;">หากไม่มีรายการโยกเงินแล้ว จะข้ามซื้อสุ่มที่เหลือและรอแค่ 3 นาทีเพื่อกลับมาโยกใหม่</div>
              </div>
            </div>
          `
        }
      ],
      features: [
        'ปรับการเช็กสถานะไม่ว่างในระบบ Newรวมเงิน (Beta) เป็นรายจอ (เฉพาะจอที่กำลังเทรดฝากขายเอม หรือกำลังรีโหลดสคริปต์จริง) ไม่เหมารวมบล็อกตัวรับหรือตัวเด็กจออื่นที่ไม่เกี่ยวข้อง',
        'เมื่อถึงคิวโยกเงินแล้วตัวรับหรือตัวเด็กไม่ว่างชั่วคราว หรือเคลียร์ช่องตลาดยังไม่สำเร็จ ระบบจะเลื่อนเวลากลับมาลองใหม่ให้อัตโนมัติสูงสุด 3 ครั้ง แทนการข้ามทิ้งทันที',
        'ปรับการเคลียร์ช่องตลาดกลางเมื่อช่องเต็ม: หากถอนรายการเก่าชิ้นแรกไม่สำเร็จ จะไล่ถอนรายการเก่าชิ้นถัดไปให้อัตโนมัติสูงสุด 4 ชิ้น พร้อมเว้นของที่เพิ่งวางขายใหม่ไม่เกิน 60 วินาทีไว้ก่อน'
      ],
      fixes: [
        'แก้บั๊กที่ตัวเด็กมีเงินครบเงื่อนไขแต่จบรอบด้วยยอดโยก 0g แล้วยังวิ่งไปซื้อของสุ่มจนจบก่อนติดคูลดาวน์ยาว 20 นาที — เปลี่ยนเป็นข้ามซื้อสุ่มที่เหลือทันทีและตั้งคูลดาวน์ลองใหม่สั้นๆ เพียง 3 นาที',
        'ยืดอายุการจำสถานะจอที่ทำงานอยู่เบื้องหลังเป็น 3 นาที ลดอาการระบบเข้าใจผิดว่าตัวรับออฟไลน์ชั่วคราว'
      ]
    },
    {
      version: 'v2.3.91',
      date: '2026-12-02 10:15',
      type: 'feature',
      title: 'ระบบ Renew ตัวไม่มีกองไฟ: โอนเงินผ่านตลาดกลางให้ตัวที่มีเงินเยอะสุดบนเซิร์ฟเดียวกันก่อนลบ/สร้างตัวใหม่',
      badge: 'RENEW NO-CAMPFIRE RESCUE · RICHEST SCREEN MARKET TRANSFER',
      uiPreviews: [
        {
          label: 'ตัวไม่มีกองไฟโอนเงินผ่านตลาดกลางก่อน Renew อัตโนมัติ',
          title: 'เลือกตัวที่มีเงินเยอะสุดบนเซิร์ฟเดียวกัน (Lv.31+) ตั้งขายของตลาดกลาง แล้วให้ตัวที่จะ Renew กดซื้อโอนเงินออกก่อนเริ่ม Renew',
          desc: 'แก้ปัญหาตัวละครไม่มีบัตรกองไฟฝากคลังร่วมไม่ได้แล้วเงินหายเมื่อ Renew — ระบบจะให้ตัวที่รวยที่สุดในจอที่ออนไลน์ตั้งขายของและรับเงินเข้าจดหมายให้ก่อน แล้วจึงเริ่มสร้างตัวใหม่ให้อัตโนมัติ (ใช้ได้ทั้ง Renew เดี่ยว, หลายจอพร้อมกัน และ Auto Renew)',
          img: 'assets/updates/ui_v2391_renew_noprem_market_transfer.svg',
          mockupHtml: `
            <div style="display:grid;grid-template-columns:1fr 1fr 1fr;gap:8px;font-family:'Prompt',sans-serif;">
              <div style="background:rgba(120,53,15,0.32);border:1px solid rgba(251,191,36,0.45);border-radius:9px;padding:7px 9px;">
                <div style="font-size:10.5px;font-weight:800;color:#fde68a;">1. ตรวจพบไม่มีกองไฟ</div>
                <div style="font-size:10px;color:#fef3c7;margin-top:3px;">หากตัวที่จะ Renew (Lv.31+) มีเงินไม่ผูกตัวถึงเกณฑ์และฝากคลังไม่ได้ ระบบจะหยุดเตรียมโอนเงินออกก่อน</div>
              </div>
              <div style="background:rgba(6,78,59,0.34);border:1px solid rgba(52,211,153,0.45);border-radius:9px;padding:7px 9px;">
                <div style="font-size:10.5px;font-weight:800;color:#6ee7b7;">2. ตัวรวยสุดตั้งขายตลาด</div>
                <div style="font-size:10px;color:#d1fae5;margin-top:3px;">หาตัวที่มีเงินเยอะสุดบนเซิร์ฟเดียวกันตั้งขายของที่ลุงโกโก้ ให้ตัวที่จะ Renew ซื้อ แล้วกดรับเงิน + กลับไปฟาร์มต่อ</div>
              </div>
              <div style="background:rgba(14,116,144,0.28);border:1px solid rgba(56,189,248,0.45);border-radius:9px;padding:7px 9px;">
                <div style="font-size:10.5px;font-weight:800;color:#7dd3fc;">3. Renew ต่อทันที</div>
                <div style="font-size:10px;color:#e0f2fe;margin-top:3px;">โอนเสร็จแล้วเริ่มสร้างตัวใหม่ต่อทันที พร้อมจัดคิวไม่ให้ชนกันเมื่อกด Renew หลายจอพร้อมกัน</div>
              </div>
            </div>
          `
        }
      ],
      features: [
        'เพิ่มระบบโอนเงินผ่านตลาดกลางอัตโนมัติก่อน Renew สำหรับจอที่ไม่มีกองไฟ (ไม่มีบัตร Premium ฝากคลังร่วม): ระบบจะเลือกตัวละครอื่นที่ออนไลน์อยู่บนเซิร์ฟเดียวกัน (Lv.31+) ที่มียอดเงินรวมเยอะที่สุด มาตั้งขายของในตลาดกลาง แล้วให้ตัวที่จะ Renew วิ่งไปซื้อเพื่อดึงเงินออกไปเก็บอย่างปลอดภัยก่อนลบ/สร้างตัวใหม่',
        'เมื่อตัวที่รวยที่สุดรับเงินจากการขายเข้าจดหมายเรียบร้อยแล้ว ระบบจะกดสั่งกลับไปฟาร์มบอทต่อให้อัตโนมัติทันที และหากกด Renew หลายจอพร้อมกันจะจัดคิวทีละจอไม่ให้ค้างหรือแย่งช่องตลาดกัน',
        'หน้าตั้งค่า Auto Renew, หน้าต่าง Renew รายจอ และหน้าต่าง Renew หลายจอพร้อมกัน สามารถติ๊กเปิด/ปิดตัวเลือกโอนเงินผ่านตลาดเมื่อไม่มีกองไฟ และกำหนดยอดเงินขั้นต่ำ (ค่าเริ่มต้น 2,000 g) ได้อิสระ',
        'หน้าพรีวิวสแกนของก่อน Renew จะแสดงชื่อตัวละครที่รวยที่สุดบนเซิร์ฟเดียวกันที่จะมารับเงินให้อัตโนมัติเมื่อตัวนั้นไม่มีกองไฟ'
      ],
      fixes: [
        'ป้องกันเงินไม่ผูกตัวในตัวละครที่ไม่มีกองไฟสูญหายเวลาสั่ง Auto Renew หรือ Renew หลายจอพร้อมกัน โดยยังคงระบบคุ้มครองไม่ให้ลบตัวเก่าหากยังมีของราคาแพงอื่นค้างในกระเป๋าเหมือนเดิม'
      ]
    },
    {
      version: 'v2.3.90',
      date: '2026-12-02 02:20',
      type: 'improvement',
      title: 'ยกเครื่องความเร็วระบบฝากขายเอม & หน้าจัดการ: โหลดไว สลับแท็บแสดงผลทันที ลดภาระเครื่องและดิสก์อย่างชัดเจน',
      badge: 'SPEED OVERHAUL · INSTANT TAB SWITCH · LOW CPU & BANDWIDTH',
      uiPreviews: [
        {
          label: 'เปิดหน้าฝากขายเอมไวขึ้น สลับแท็บไม่ค้างหน้ารอโหลด พร้อมลดขนาดข้อมูลหน้าจัดการ',
          title: 'สลับแท็บระบบฝากขายเอมแสดงข้อมูลล่าสุดทันที ไม่ขาวโล่งรอโหลด พร้อมรีเฟรชอัปเดตให้เนียนๆ เบื้องหลัง',
          desc: 'ปรับปรุงความเร็วตั้งแต่ฝั่งเซิร์ฟเวอร์กลาง โปรแกรมจัดการ ไปจนถึงหน้าจอฝากขายเอม ลดอาการหน่วงค้างเมื่อเปิดหลายสิบจอและสลับแท็บไปมาได้ลื่นไหลทันที',
          img: 'assets/updates/ui_v2390_speed_optimization.svg',
          mockupHtml: `
            <div style="display:grid;grid-template-columns:1fr 1fr 1fr;gap:8px;font-family:'Prompt',sans-serif;">
              <div style="background:rgba(14,116,144,0.28);border:1px solid rgba(56,189,248,0.45);border-radius:9px;padding:7px 9px;">
                <div style="font-size:10.5px;font-weight:800;color:#7dd3fc;">🚀 สลับแท็บแสดงผลทันที</div>
                <div style="font-size:10px;color:#e0f2fe;margin-top:3px;">โชว์ข้อมูลล่าสุดจากรอบก่อนทันทีแล้วอัปเดตสดตรงปุ่มรีเฟรชด้านบน ไม่ค้างหน้าโหลดเปล่า</div>
              </div>
              <div style="background:rgba(6,78,59,0.34);border:1px solid rgba(52,211,153,0.45);border-radius:9px;padding:7px 9px;">
                <div style="font-size:10.5px;font-weight:800;color:#6ee7b7;">💨 หน้าจัดการเบาลงหลายเท่า</div>
                <div style="font-size:10px;color:#d1fae5;margin-top:3px;">บีบอัดข้อมูลและแคชรูปโปรไฟล์ ช่วยให้คำสั่งฝากขายเอมตอบสนองไวแม้เปิดหลายสิบจอ</div>
              </div>
              <div style="background:rgba(120,53,15,0.32);border:1px solid rgba(251,191,36,0.45);border-radius:9px;padding:7px 9px;">
                <div style="font-size:10.5px;font-weight:800;color:#fde68a;">🌐 เซิร์ฟเวอร์กลางตอบสนองไว</div>
                <div style="font-size:10px;color:#fef3c7;margin-top:3px;">เชื่อมต่อค้างไว้ไม่ต้องต่อใหม่ทุกรอบ พร้อมจัดระเบียบการคำนวณยอดให้ไวขึ้นมาก</div>
              </div>
            </div>
          `
        }
      ],
      features: [
        'ระบบฝากขายเอมเปิดหน้าต่างไวขึ้นมาก: โหลดข้อมูลบัญชีและแท็บที่ต้องการพร้อมกันในรอบเดียว ไม่ต้องรอต่อคิวทีละขั้น และส่งซิงค์ยอดล่าสุดเบื้องหลังแบบไม่บล็อกการเปิดหน้าต่าง',
        'สลับแท็บภายในหน้าฝากขายเอม (ฝากขายของฉัน, ตลาดแยกเซิร์ฟ, เคลียร์ยอด, สรุปยอด, ประกาศ) แสดงข้อมูลล่าสุดทันทีโดยไม่ขึ้นหน้าขาวรอโหลด พร้อมแสดงสถานะ "กำลังอัปเดต..." บนปุ่มรีเฟรชด้านบนอย่างสุภาพ',
        'ระหว่างกำลังพิมพ์ค้นหาหรือกรอกข้อความในหน้าฝากขายเอม ระบบจะไม่รีเฟรชทับช่องที่กำลังพิมพ์อยู่ให้เสียจังหวะ พร้อมตั้งเวลาตัดการเชื่อมต่ออัตโนมัติหากเน็ตสะดุดเพื่อไม่ให้หน้าต่างค้างหมุนตลอด',
        'ลดภาระ CPU และดิสก์ของโปรแกรมจัดการ: บีบอัดข้อมูลหน้าหลักอัตโนมัติ แคชรูปโปรไฟล์ และหยุดการเขียนไฟล์โปรไฟล์ลงดิสก์ซ้ำๆ ทุก 2 วินาที ทำให้กดเปิดดูหรือดึงเอมขณะเปิดหลายสิบจอลื่นไหลขึ้นมาก'
      ],
      fixes: [
        'แก้ปัญหาเวลาเปิดหน้าฝากขายเอมแล้วมีการเรียกข้อมูลบัญชีซ้ำซ้อน 2 รอบติดกัน หรือรอซิงค์รายชื่อจอก่อนจึงจะเปิดหน้าต่างได้',
        'แก้ปัญหาสลับแท็บไปมาเร็วๆ แล้วข้อมูลแท็บเก่าเด้งมาทับแท็บใหม่ หรือค้างหน้า "⏳ กำลังโหลดข้อมูล..." นานผิดปกติ',
        'ลดภาระการคำนวณซ้ำของเซิร์ฟเวอร์กลางและคงท่อการเชื่อมต่อให้พร้อมใช้งานตลอดเวลา ทำให้การเปิดดูตลาดแยกเซิร์ฟ เคลียร์สลิป และสรุปยอดขายตอบสนองรวดเร็วสม่ำเสมอ'
      ]
    },
    {
      version: 'v2.3.89',
      date: '2026-12-02 01:55',
      type: 'feature',
      title: 'Auto-Sell ตลาดกลาง: ปรับของสวมใส่ให้ขายอิงราคาถูกสุดในตลาดเสมอ (ไม่บวกตามเกรด/ราคาย้อนหลังแล้ว) · รูนยังเทียบคุณภาพ % เหมือนเดิม',
      badge: 'CMARKET AUTO-SELL · EQUIPMENT LOWEST PRICE · RUNE QUALITY PRESERVED',
      uiPreviews: [
        {
          label: 'ของสวมใส่ขายราคาถูกสุดในตลาดทันที · รูนยังเทียบ % คุณภาพเหมือนเดิม',
          title: 'อาวุธ/ชุดเกราะขายออกไวขึ้น ไม่ตั้งราคาค้างแผง ส่วนรูนยังคงเทียบ % และเก็บรูนท็อปครบถ้วน',
          desc: 'ปลดล็อกไม่ให้ระบบนำเกรดของสวมใส่ (เช่น สีฟ้า/วาว) หรือราคากลาง 7 วันย้อนหลังมาดันราคาตั้งขายจนสูงเกินตลาด ของสวมใส่ทุกชิ้นจะอิงราคาถูกสุดบนแผงตลาดจริงทันที ส่วนรูนยังคงเทียบเปอร์เซ็นต์และป้องกันรูนท็อปเหมือนเดิมทุกประการ',
          img: 'assets/updates/ui_v2389_cmarket_gear_lowest_price.svg',
          mockupHtml: `
            <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;font-family:'Prompt',sans-serif;">
              <div style="background:rgba(6,78,59,0.38);border:1px solid rgba(16,185,129,0.55);border-radius:9px;padding:7px 9px;">
                <div style="font-size:10.5px;font-weight:800;color:#6ee7b7;">⚔️ ของสวมใส่ ➔ ขายราคาถูกสุดในตลาดจริง</div>
                <div style="font-size:10px;color:#d1fae5;margin-top:3px;">ไม่อัพราคาตามเกรดสีฟ้า/วาว และไม่อิงราคากลาง 7 วันที่ค้างสูง ทำให้ตั้งขายตามราคาหน้าแรกจริง (เช่น 848 z / 4,690 z) ออกไวทันใจ</div>
              </div>
              <div style="background:rgba(120,53,15,0.34);border:1px solid rgba(251,191,36,0.55);border-radius:9px;padding:7px 9px;">
                <div style="font-size:10.5px;font-weight:800;color:#fde68a;">🔮 รูน ➔ เทียบ % คุณภาพเหมือนเดิม 100%</div>
                <div style="font-size:10px;color:#fef3c7;margin-top:3px;">รูนออปชันดียังเทียบระดับเดียวกัน กรองราคาล่อ และล็อกเก็บรูนท็อปไม่ให้เผลอขายเหมือนเดิมครบถ้วน</div>
              </div>
            </div>
          `
        }
      ],
      features: [
        'ระบบ Auto-Sell ตลาดกลางสำหรับของสวมใส่ (อาวุธ, ชุดเกราะ, ประดับ): เปลี่ยนไปยึดราคาถูกสุดบนชั้นวางตลาดกลาง ณ เวลานั้นเป็นหลักทันที โดยไม่แบ่งแยกเกรดหรือนำราคากลาง 7 วันเก่ามาอัพราคาให้สูงค้างแผงอีกต่อไป',
        'หากตั้งค่าให้ตั้งราคาขายแบบกำหนดเองกับชิ้นไหนไว้ ระบบจะยังคงขายตามราคาที่กำหนดเองเป็นอันดับแรกตามเดิม และหากชั้นวางตลาดว่างเปล่าไม่มีคู่แข่งเลย จะอ้างอิงราคากลาง 7 วันแทนเพื่อไม่ให้เผลอขายทิ้งต่ำเกินจริง',
        'ปรับป้ายตัวเลือกในเมนูตลาดกลางทั้งบนหน้าจอเกมและหน้าจัดการเป็น "🎯 เทียบราคาตาม % รูน" เพื่อให้ชัดเจนว่าใช้สำหรับรูนเท่านั้น ส่วนรูนยังคงเทียบเปอร์เซ็นต์คุณภาพ บวกพรีเมียม และป้องกันการขายรูนท็อปเหมือนเดิม 100%'
      ],
      fixes: [
        'แก้ปัญหาของสวมใส่ที่ตลาดจริงถูกสุดเหลือหลักร้อย–พันต้นๆ แต่บอทไปหยิบราคาค้างแผงเกรดสูง (เช่น 29,996 z หรือ 199,998 z) หรือไปแย่งช่องวางขายกับรูนเพราะจำราคากลาง 7 วันเก่าที่ค้างสูง',
        'ลดระยะเวลารอสแกนราคาของสวมใส่ให้เหลือเฉพาะหน้าแรกเพื่อความรวดเร็วและแม่นยำกับราคาต่ำสุดจริงในตลาด'
      ]
    },
    {
      version: 'v2.3.88',
      date: '2026-12-02 01:45',
      type: 'feature',
      title: 'ระบบรวมเงิน: เพิ่มทางเลือกดึงเงินผ่านตลาดกลางเมื่อย้าย CH ไม่ได้ทั้ง 2 ฝั่ง + สรุปจอที่ Fail และคำนวณภาษีให้กดดึงซ้ำเฉพาะจอที่พลาด',
      badge: 'MARKET FALLBACK ON CH FAIL · TAX CALCULATOR · FAILED SCREENS SUMMARY RETRY',
      uiPreviews: [
        {
          label: 'ทางเลือกดึงเงินผ่านตลาดกลางเมื่อย้าย CH ไม่ได้ + หน้าต่างสรุปจอที่ Fail พร้อมคำนวณภาษี',
          title: 'เปิดดึงเงินผ่านตลาดกลางอัตโนมัติ หรือปิดเพื่อดูสรุปจอที่ Fail แล้วกดยืนยันดึงผ่านตลาดเฉพาะจอที่พลาดได้ทันที',
          desc: 'ในแท็บรวมเงิน เพิ่มช่องติ๊กเลือกฝั่งขวา: เมื่อตัวส่งและตัวรับย้าย Channel ไปหากันไม่ได้ทั้งคู่ ระบบสามารถสลับไปดึงเงินผ่านตลาดกลางลุงโกโก้ให้โดยอัตโนมัติ (คำนวณราคาตั้งขาย ค่าธรรมเนียม 10%/15% และยอดสุทธิให้ครบ) หรือหากปิดไว้ ระบบจะข้ามตามเดิมแล้วเด้งหน้าต่างสรุปจำนวนจอที่ Fail พร้อมปุ่มกดรวมเงินผ่านตลาดซ้ำเฉพาะจอที่พลาดได้ในคลิกเดียว',
          img: 'assets/updates/ui_v2388_consolidation_market_fallback.svg',
          mockupHtml: `
            <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;font-family:'Prompt',sans-serif;">
              <div style="background:rgba(6,78,59,0.38);border:1px solid rgba(16,185,129,0.55);border-radius:9px;padding:7px 9px;">
                <div style="font-size:10.5px;font-weight:800;color:#6ee7b7;">🛒 ย้าย CH ไม่ได้ทั้ง 2 ฝั่ง ➔ ดึงผ่านตลาดกลาง</div>
                <div style="font-size:10px;color:#d1fae5;margin-top:3px;">ลองให้ตัวส่งย้าย ➜ ไม่ได้ให้ตัวรับย้าย ➜ ไม่ได้ทั้งคู่ดึงผ่านตลาดลุงโกโก้อัตโนมัติ พร้อมคำนวณภาษี 10% / 15%</div>
              </div>
              <div style="background:rgba(30,41,59,0.75);border:1px solid rgba(56,189,248,0.55);border-radius:9px;padding:7px 9px;">
                <div style="font-size:10.5px;font-weight:800;color:#bae6fd;">📊 สรุปจอที่ Fail &amp; กดดึงผ่านตลาดซ้ำ</div>
                <div style="font-size:10px;color:#e0f2fe;margin-top:3px;">หากปิดสวิตช์ไว้ จบรอบจะแสดงจำนวนจอที่ Fail พร้อมยอดคำนวณภาษี และปุ่มยืนยันดึงเงินผ่านตลาดเฉพาะจอที่ Fail</div>
              </div>
            </div>
          `
        }
      ],
      features: [
        'เพิ่มช่องติ๊กเลือกฝั่งขวาในแท็บ "💰 ระบบรวมเงิน" สำหรับตั้งค่าการดึงเงินผ่านตลาดกลางอัตโนมัติเมื่อตัวส่งและตัวรับย้าย Channel ไปหากันไม่ได้ทั้ง 2 ฝั่ง (พร้อมแสดงเรตภาษีตลาดของตัวรับ 10% หรือ 15% แบบสด)',
        'ลำดับการรวมเงินอัจฉริยะ 3 ขั้น: ลองให้ตัวส่งย้าย Channel ไปหาตัวรับก่อน (เทรดตรง 0% ภาษี) ➜ หากติดคูลดาวน์หรือย้ายไม่ได้ ลองให้ตัวรับย้าย Channel ไปหาตัวส่งแทน ➜ หากไม่ได้ทั้ง 2 ฝั่งจึงใช้กติกาตลาดกลางตามที่เลือกไว้',
        'เมื่อเปิดใช้งานทางเลือกตลาดกลาง: ระบบจะคำนวณราคาที่ตัวรับต้องตั้งขาย (รองรับการแบ่งรอบอัตโนมัติหากเกินเพดานราคา) ยอดที่ตัวส่งต้องจ่าย ภาษีตลาด (10% พรีเมียม / 15% ปกติ) และกดรับเงินเข้าตัวรับทันที',
        'เมื่อปิดใช้งานทางเลือกตลาดกลาง: ระบบจะข้ามจอที่ย้าย Channel ไม่ได้ตามเดิม จากนั้นเมื่อรวมเงินจบรอบจะเปิดหน้าต่างสรุปผลให้ดูทันทีว่ามีกี่จอที่ Fail พร้อมแสดงการคำนวณภาษีและปุ่ม "🛒 ยืนยันรวมเงินผ่านตลาดเฉพาะจอที่ Fail" เพื่อให้ดึงซ้ำเฉพาะจอที่พลาดได้ในคลิกเดียว'
      ],
      fixes: [
        'แยกจบรอบให้ตัวส่งที่ดึงเงินผ่านตลาดกลางสำเร็จสามารถกลับแมพฟาร์มได้ทันทีโดยไม่ต้องรอคูลดาวน์หน้าเลือกตัวละคร 5 นาที เพราะไม่ได้ย้าย Channel'
      ]
    },
    {
      version: 'v2.3.87',
      date: '2026-12-02 01:25',
      type: 'feature',
      title: 'อัปเกรดเมนูพ่อค้า: ชี้ปุ่มฝากขายเอมเด้งแถบยอดรวมทุกเซิร์ฟเวอร์กดเข้าได้ทันที + ระบบรวมเงินสลับย้าย CH ไปหาอีกฝั่งอัตโนมัติ',
      badge: 'MERCHANT DOCK SERVER FLYOUT · BIDIRECTIONAL CH FALLBACK IN CONSOLIDATION',
      uiPreviews: [
        {
          label: 'แถบรายการเซิร์ฟ Slide ขึ้นเมื่อชี้ปุ่มฝากขายเอม + สลับย้าย CH อัตโนมัติในรวมเงิน 2 จอ',
          title: 'ชี้ปุ่มฝากขายเอมเพื่อดูยอดทุกเซิร์ฟและคลิกเข้าหน้ารายชื่อ User ทันที พร้อมให้ตัวที่ 2 ย้าย CH ไปหาตัวที่ 1 แทนเมื่อตัวแรกย้ายไม่สำเร็จ',
          desc: 'สำหรับพ่อค้า เมื่อนำเมาส์ไปชี้ที่ปุ่ม "💰 ฝากขายเอม" ด้านล่างจะมีแถบแสดงรายชื่อเซิร์ฟเวอร์และยอดเงิน Slide ขึ้นมาให้คลิกเข้าไปดูผู้ฝากขายในเซิร์ฟนั้นได้ทันที และในระบบรวมเงิน หากตัวที่ 1 ย้าย CH ไปหาตัวที่ 2 ไม่ได้ ระบบจะลองให้ตัวที่ 2 ย้าย CH ไปหาตัวที่ 1 แทนให้อัตโนมัติ',
          img: 'assets/updates/ui_v2387_dock_server_flyout_and_2char_ch_swap.svg',
          mockupHtml: `
            <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;font-family:'Prompt',sans-serif;">
              <div style="background:rgba(146,64,14,0.34);border:1px solid rgba(251,191,36,0.55);border-radius:9px;padding:7px 9px;">
                <div style="font-size:10.5px;font-weight:800;color:#fde68a;">🏪 ชี้ปุ่มฝากขายเอม → ดูยอดทุกเซิร์ฟ</div>
                <div style="font-size:10px;color:#fef3c7;margin-top:3px;">Slide แสดงชื่อเซิร์ฟเวอร์ จำนวนผู้ฝาก และยอดรวม Z พร้อมคลิกตรงเข้าหน้ารวมผู้ฝากขายของเซิร์ฟนั้นทันที</div>
              </div>
              <div style="background:rgba(14,116,144,0.28);border:1px solid rgba(56,189,248,0.55);border-radius:9px;padding:7px 9px;">
                <div style="font-size:10.5px;font-weight:800;color:#bae6fd;">🔄 สลับย้าย CH อัตโนมัติ (ตัว 1 ⇄ ตัว 2)</div>
                <div style="font-size:10px;color:#e0f2fe;margin-top:3px;">ในระบบรวมเงิน 2 จอ ถ้าตัว 1 ย้ายไปหาตัว 2 ไม่ได้ ระบบจะสั่งให้ตัว 2 ย้ายไปหาตัว 1 แทนทันทีทั้งข้ามเครื่องและในเครื่อง</div>
              </div>
            </div>
          `
        }
      ],
      features: [
        'สำหรับพ่อค้า: เมื่อนำเมาส์ไปชี้ที่ปุ่ม "💰 ฝากขายเอม" ด้านล่างจอ จะมีแถบรายการเซิร์ฟเวอร์ Slide ขึ้นมาแสดงจำนวนผู้ฝากขาย ตัวละครพร้อมดึง และยอดรวมเอมของแต่ละเซิร์ฟเวอร์โดยไม่ต้องกดเปิดหน้าต่างหลักก่อน',
        'สามารถคลิกเลือกเซิร์ฟเวอร์จากแถบที่ Slide ขึ้นมาเพื่อกระโดดเข้าไปที่หน้ารวมผู้ฝากขายของเซิร์ฟเวอร์นั้นได้ทันทีในคลิกเดียว',
        'อัปเกรดระบบรวมเงิน (ทั้งรวมเงินราย User ข้ามเครื่องและรวมเงินบนเครื่องเดียวกัน): หากตัวละครส่งย้าย Channel ไปหาตัวถือเงินไม่สำเร็จ (เช่น ติดคูลดาวน์ย้าย CH หรือ CH เต็ม) ระบบจะลองสั่งให้ตัวถือเงินหลักย้าย Channel ไปหาตัวส่งแทนให้อัตโนมัติ (1 ครั้งต่อรอบ)'
      ],
      fixes: [
        'แสดงป้ายแจ้งเตือนบนหน้าติดตามสถานะการรวมเงินเมื่อตัวถือเงินหลักสลับย้าย Channel ไปหาตัวส่งแทน เพื่อความชัดเจนระหว่างการเทรด'
      ]
    },
    {
      version: 'v2.3.86',
      date: '2026-12-02 01:15',
      type: 'feature',
      title: 'ระบบฝากขาย M สำหรับพ่อค้า: เพิ่มปุ่ม "รวมเงินทั้งเซิร์ฟ" ดึงครบทุก User ในคลิกเดียว พร้อมกติกาตัวรับย้าย CH ไปหาได้ 1 ตัวและข้ามตัวถัดไปที่ย้าย CH ไม่ได้ทันที',
      badge: 'SERVER-WIDE PULL · MAX-1 RECEIVER CH HOP · FAST SKIP ON CH COOLDOWN',
      uiPreviews: [
        {
          label: 'ปุ่ม 🌐 รวมเงินทั้งเซิร์ฟ + กติกาย้าย CH ตัวรับ 1/1 และข้ามอัตโนมัติ',
          title: 'แยกเมนูรวมเงินทั้งเซิร์ฟเวอร์ออกมาจากระบบรวมเงินราย User พร้อมดึงเข้าตัวรับพ่อค้าและลงบัญชีค้างเคลียร์ให้ทุก User อัตโนมัติ',
          desc: 'กดปุ่ม "🌐 รวมเงินทั้งเซิร์ฟ" จากหน้ารายการเซิร์ฟเวอร์หรือด้านบนหน้ารวมผู้ฝากขาย เลือกตัวรับเงินและตัวละครที่ต้องการ แล้วปล่อยให้ระบบไล่ดึงทุกตัวในเซิร์ฟเวอร์โดยอัตโนมัติ',
          img: 'assets/updates/ui_v2386_server_consolidate.svg',
          mockupHtml: `
            <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;font-family:'Prompt',sans-serif;">
              <div style="background:rgba(146,64,14,0.34);border:1px solid rgba(251,191,36,0.55);border-radius:9px;padding:7px 9px;">
                <div style="font-size:10.5px;font-weight:800;color:#fde68a;">🌐 รวมเงินทั้งเซิร์ฟ (แยกเฉพาะพ่อค้า)</div>
                <div style="font-size:10px;color:#fef3c7;margin-top:3px;">รวมดึงเอมจากผู้ฝากขายทุก User บนเซิร์ฟเวอร์เข้าสู่ตัวรับของพ่อค้า และบันทึกรายการค้างเคลียร์แยกตามเจ้าของเงินทุกยอด</div>
              </div>
              <div style="background:rgba(14,116,144,0.28);border:1px solid rgba(56,189,248,0.55);border-radius:9px;padding:7px 9px;">
                <div style="font-size:10.5px;font-weight:800;color:#bae6fd;">🔄 ตัวรับย้าย CH 1/1 + ⏭️ ข้ามทันที</div>
                <div style="font-size:10px;color:#e0f2fe;margin-top:3px;">หากตัวส่งตัวแรกย้าย CH ไม่ได้ ตัวรับจะย้ายไปหาให้ 1 ครั้ง ส่วนตัวถัดไปที่ย้าย CH ไม่ได้จะถูกข้ามทันทีเพื่อให้ตัวอื่นมาหาต่อได้เลย</div>
              </div>
            </div>
          `
        }
      ],
      features: [
        'เพิ่มระบบ "รวมเงินทั้งเซิร์ฟ" สำหรับพ่อค้า แยกเป็นอีกโหมดจากปุ่มรวมเงินราย User โดยมีปุ่มเปิดใช้งานทั้งบนการ์ดเซิร์ฟเวอร์ในหน้าตลาดและแถบด้านบนเมื่อกดเข้าดูเซิร์ฟเวอร์นั้น',
        'สามารถเลือกตัวรับเงินฝั่งพ่อค้า, กรองขั้นต่ำยอดต่อตัว, ติ๊กเลือกหรือยกเลิกรายตัวละครจากหลาย User พร้อมกัน และเลือกฝากคลังตัวรับอัตโนมัติหลังดึงเสร็จได้ในหน้าเดียว',
        'ระบบจัดคิวชาญฉลาด: ดึงตัวละครที่อยู่ Channel เดียวกับตัวรับก่อน แล้วจึงเรียกตัวอื่นมาหา — หากตัวส่งตัวใดย้าย Channel ไม่สำเร็จ ระบบจะให้ตัวรับย้ายไปหาที่ Channel ของตัวนั้นแทนได้สูงสุด 1 ครั้ง (1/1)',
        'หากตัวส่งตัวถัดไปยังย้าย Channel มาหาตัวรับไม่ได้อีก (เช่น ติดคูลดาวน์ย้าย CH หรือตัวรับใช้สิทธิ์ย้าย CH ครบ 1/1 แล้ว) ระบบจะข้าม (Skip) ตัวนั้นทันทีโดยไม่รอค้าง และเดินหน้าดึงตัวถัดไปต่อทันที',
        'ทุกยอดที่ดึงสำเร็จจะแยกลงบัญชีค้างเคลียร์ของแต่ละ User ให้โดยอัตโนมัติ พร้อมแสดงสรุปยอดแยกราย User และสถานะสิทธิ์ย้าย CH ของตัวรับแบบเรียลไทม์'
      ],
      fixes: [
        'แสดงปุ่มติดตามสถานะสดบนการ์ดเซิร์ฟเวอร์ทันทีเมื่อพ่อค้ากำลังรันรวมเงินทั้งเซิร์ฟเวอร์อยู่ สามารถกดกลับมาดูความคืบหน้าหรือสั่งหยุดกลางคันได้ทุกเมื่อ'
      ]
    },
    {
      version: 'v2.3.85',
      date: '2026-12-02 00:50',
      type: 'feature',
      title: 'อัปเกรดระบบ Renew: เพิ่มเงื่อนไขเลเวลเกินเกณฑ์, ดึงของฝากคลัง+เงินคืนอัตโนมัติตอน Lv.31 และปุ่ม Renew หลายจอ',
      badge: 'AUTO RENEW LEVEL CONDITION · LV.31 AUTO VAULT WITHDRAW · BULK RENEW',
      uiPreviews: [
        {
          label: 'Auto Renew เลือกเปิดเงื่อนไขเลเวลเกินเกณฑ์ + ดึงคลังคืนอัตโนมัติตอน Lv.31 + ปุ่ม Renew หลายจอ',
          title: 'Renew อัตโนมัติเมื่อตายหรือเลเวลเกินที่ตั้งไว้ พร้อมดึงของแพงและเงินที่ฝากไว้คืนอัตโนมัติ และเลือก Renew หลายจอพร้อมกันได้',
          desc: 'ติ๊กเลือกเปิดเฉพาะเงื่อนไขตาย เงื่อนไขเลเวล (เช่น มากกว่า 40) หรือเปิดทั้งสองพร้อมกันได้เลย พร้อมปุ่ม "🪽 Renew หลายจอ" ข้างปุ่ม Auto Renew สำหรับเลือกรายชื่อจอที่แสดงชื่อ อาชีพ และเงินในตัว',
          img: 'assets/updates/ui_v2385_auto_renew_level_vault_bulk.svg',
          mockupHtml: `
            <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;font-family:'Prompt',sans-serif;">
              <div style="background:rgba(14,116,144,0.28);border:1px solid rgba(56,189,248,0.55);border-radius:9px;padding:7px 9px;">
                <div style="font-size:10.5px;font-weight:800;color:#bae6fd;">📈 เงื่อนไขเลเวล + 📦 ดึงคลัง Lv.31</div>
                <div style="font-size:10px;color:#e0f2fe;margin-top:3px;">ตั้งให้ Renew เมื่อเลเวลมากกว่าที่กำหนด (เปิดคู่กับเงื่อนไขตายได้) และเมื่อตัวใหม่ครบ Lv.31 จะดึงของ+เงินในคลังร่วมคืนให้อัตโนมัติ</div>
              </div>
              <div style="background:rgba(146,64,14,0.34);border:1px solid rgba(251,191,36,0.55);border-radius:9px;padding:7px 9px;">
                <div style="font-size:10.5px;font-weight:800;color:#fde68a;">🪽 ปุ่ม Renew หลายจอ</div>
                <div style="font-size:10px;color:#fef3c7;margin-top:3px;">คลิกเลือกหลายโปรไฟล์จากรายการที่แสดงชื่อจอ อาชีพ และเงินในตัว แล้วสั่ง Renew ทีละหลายจอได้ในปุ่มเดียว</div>
              </div>
            </div>
          `
        }
      ],
      features: [
        'เพิ่ม "เงื่อนไขที่ 2: เลเวลมากกว่าที่กำหนด" ในหน้าตั้งค่า Auto Renew (เช่น มากกว่า 40) พร้อมสวิตช์เลือกเปิดเฉพาะเงื่อนไขการตาย, เงื่อนไขเลเวล หรือเปิดทั้ง 2 เงื่อนไขพร้อมกัน (เข้าเงื่อนไขใดเงื่อนไขหนึ่งจะ Renew ทันที)',
        'เพิ่มระบบดึงของที่ฝากไว้ในคลังร่วมทั้งหมด (อุปกรณ์ การ์ด รูน วัสดุ ยา และเงิน) คืนเข้าตัวให้อัตโนมัติเมื่อตัวละครใหม่ที่เพิ่ง Renew เก็บเลเวลครบ Lv.31',
        'เพิ่มปุ่ม "🪽 Renew หลายจอ" ข้างปุ่ม Auto Renew สำหรับเลือกหลายจอพร้อมกัน โดยมีตารางแสดงชื่อจอ ตัวละคร/เลเวล อาชีพ และเงินในตัว ให้คลิกเลือกทั้งแถวและกดสั่ง Renew พร้อมกันได้'
      ],
      fixes: [
        'อัปเดตแถบสถานะ Auto Renew ให้แสดงเงื่อนไขที่เปิดใช้งานอยู่ (เช่น ขยะ / Lv>40 / เปิดคู่กัน) อย่างชัดเจน'
      ]
    },
    {
      version: 'v2.3.84',
      date: '2026-12-02 00:35',
      type: 'feature',
      title: 'เพิ่มระบบโค้ดเชิญเพื่อนอัตโนมัติ: เพิ่มได้หลายโค้ดบน Manager พร้อมคละโค้ดกรอกตอนสมัครไอดีให้เอง',
      badge: 'MULTI-CODE INVITE MIXER · AUTO-FILL SIGNUP · QUOTA TRACKING',
      uiPreviews: [
        {
          label: 'ปุ่ม 🤝 โค้ดเชิญเพื่อน บนหน้า Manager: จัดการคลังโค้ดและกรอกอัตโนมัติตอนสมัคร',
          title: 'เพิ่มหลายโค้ดได้ในครั้งเดียว (วางลิงก์ชวนเพื่อนหรือดึงจากจอออนไลน์ก็ได้) พร้อมระบบคละและนับจำนวนครั้ง',
          desc: 'เมื่อเปิดใช้งาน บอทจะเลือกโค้ดเชิญเพื่อนตามโหมดที่ตั้งไว้ (สุ่มเฉลี่ยเท่าๆ กัน / วนทีละโค้ด / สุ่มล้วน) แล้วกรอกลงช่องโค้ดชวนในหน้าสมัครสมาชิกให้อัตโนมัติทุกจอ',
          img: 'assets/updates/ui_v2384_invite_code.svg',
          mockupHtml: `
            <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;font-family:'Prompt',sans-serif;">
              <div style="background:rgba(6,78,59,0.34);border:1px solid rgba(52,211,153,0.55);border-radius:9px;padding:7px 9px;">
                <div style="font-size:10.5px;font-weight:800;color:#6ee7b7;">🤝 คลังหลายโค้ด + คละอัตโนมัติ</div>
                <div style="font-size:10px;color:#d1fae5;margin-top:3px;">วางโค้ดหรือลิงก์ชวนได้หลายอัน พร้อมจำกัดจำนวนครั้งต่อโค้ดและดึงโค้ดจากจอที่ออนไลน์อยู่</div>
              </div>
              <div style="background:rgba(14,116,144,0.28);border:1px solid rgba(56,189,248,0.55);border-radius:9px;padding:7px 9px;">
                <div style="font-size:10.5px;font-weight:800;color:#bae6fd;">📝 กรอกให้อัตโนมัติตอนสมัคร</div>
                <div style="font-size:10px;color:#e0f2fe;margin-top:3px;">ใส่ลงช่องโค้ดชวนตอนสมัครให้ครบทุกจอ หากโค้ดไหนใช้ไม่ได้ระบบจะสลับไปใช้อีกโค้ดให้เอง</div>
              </div>
            </div>
          `
        }
      ],
      features: [
        'เพิ่มปุ่ม "🤝 โค้ดเชิญเพื่อน" บนหน้า Manager สำหรับเปิด-ปิดและจัดการรายการโค้ดเชิญเพื่อนได้หลายโค้ดพร้อมกัน',
        'รองรับการวางโค้ดหรือลิงก์ชวนเพื่อนทีละหลายบรรทัด และมีปุ่ม "📥 ดึงโค้ดจากจอที่ออนไลน์" เพื่อเก็บโค้ดจากตัวละครที่เปิดอยู่เข้าคลังทันที',
        'เลือกวิธีคละโค้ดได้ 3 แบบ: สุ่มแบบเฉลี่ยเท่าๆ กัน, วนตามลำดับทีละโค้ด, หรือสุ่มล้วน พร้อมกำหนดจำนวนครั้งสูงสุดของแต่ละโค้ดได้',
        'เมื่อบอทสมัครสมาชิกใหม่ ระบบจะกรอกโค้ดเชิญเพื่อนลงหน้าสมัครให้อัตโนมัติทั้งขั้นตอนกรอกข้อมูลและขั้นตอนยืนยันรหัสอีเมล และสลับโค้ดให้อัตโนมัติหากโค้ดใดใช้งานไม่ได้'
      ],
      fixes: [
        'แยกข้อมูลสถานะโค้ดชวนของแต่ละจอไม่ให้ปะปนกันเมื่อเปิดหลายจอพร้อมกัน'
      ]
    },
    {
      version: 'v2.3.83',
      date: '2026-12-01 23:25',
      type: 'improvement',
      title: 'ยกระดับระบบ Cache เกม: ดึงไฟล์จากเครื่อง 100% แม้เปิดจอแยก IP ไม่แอบโหลดซ้ำจากเซิร์ฟเวอร์ และโหลดใหม่เฉพาะตอนเกมอัปเดต',
      badge: 'LOCAL ASSET CACHE SW BYPASS · CROSS-PATCH DEDUP · 200MB RAM CACHE',
      uiPreviews: [
        {
          label: 'แคชเกมอัปเกรดใหม่: กันตัวเว็บโหลดซ้ำผ่าน Proxy + แชร์ไฟล์ข้ามแพทช์',
          title: 'เปิดกี่จอก็ดึงจาก SSD/RAM ในเครื่อง ไม่เสียเน็ตโหลดซ้ำทุกครั้ง',
          desc: 'ปิดช่องโหว่ที่ตัวจัดการพื้นหลังของเว็บแอบโหลดภาพใหม่ทุกครั้งในจอแยก IP พร้อมเก็บสคริปต์ระบบเกมและเชื่อมไฟล์รูปภาพข้ามแพทช์ให้ใช้ไฟล์เดิมในเครื่องได้ทันที',
          img: 'assets/updates/ui_v2383_asset_cache_sw_bypass.svg',
          mockupHtml: `
            <div style="display:grid;grid-template-columns:repeat(3,1fr);gap:8px;font-family:'Prompt',sans-serif;">
              <div style="background:rgba(6,95,70,0.34);border:1px solid rgba(52,211,153,0.55);border-radius:9px;padding:7px 9px;">
                <div style="font-size:10.5px;font-weight:800;color:#6ee7b7;">⚡ ไม่แอบโหลดผ่าน Proxy</div>
                <div style="font-size:10px;color:#d1fae5;margin-top:3px;">ข้ามตัวจัดการพื้นหลังของเว็บ ให้ทุกจอใช้แคชในเครื่อง 100%</div>
              </div>
              <div style="background:rgba(146,64,14,0.34);border:1px solid rgba(251,191,36,0.55);border-radius:9px;padding:7px 9px;">
                <div style="font-size:10.5px;font-weight:800;color:#fde68a;">🔄 แชร์ไฟล์ข้ามแพทช์</div>
                <div style="font-size:10px;color:#fef3c7;margin-top:3px;">ไฟล์ที่เหมือนเดิมใช้จากเครื่องทันที โหลดใหม่เฉพาะไฟล์ที่เปลี่ยน</div>
              </div>
              <div style="background:rgba(30,58,138,0.32);border:1px solid rgba(96,165,250,0.55);border-radius:9px;padding:7px 9px;">
                <div style="font-size:10.5px;font-weight:800;color:#bfdbfe;">🖼️ แคชภาพเริ่มต้น 100%</div>
                <div style="font-size:10px;color:#dbeafe;margin-top:3px;">เพิ่มแคชสคริปต์และขยายแคช RAM 200 MB เปิดหลายจอไวขึ้น</div>
              </div>
            </div>
          `
        }
      ],
      features: [
        'เมื่อเปิดใช้งานระบบแคชเกม ตัวเกมในทุกหน้าต่าง (รวมถึงจอแยก IP) จะดึงไฟล์จากแคชในเครื่อง 100% โดยไม่ปล่อยให้ตัวเว็บแอบโหลดภาพซ้ำจากเซิร์ฟเวอร์',
        'เมื่อเกมอัปเดตแพทช์ใหม่ ระบบจะตรวจสอบไฟล์เทียบกับแคชเดิมบนเครื่องและใช้ไฟล์เดิมทันที โหลดใหม่เฉพาะไฟล์ที่มีการเปลี่ยนแปลงเท่านั้น',
        'ขยายความจุแคชบนหน่วยความจำ (200 MB) พร้อมเพิ่มการแคชสคริปต์หน้าต่างระบบเกมและเตรียมไฟล์ภาพเริ่มต้นให้ครบตั้งแต่กดเตรียมแคช'
      ],
      fixes: [
        'แก้ปัญหาสคริปต์เกมบางโฟลเดอร์และภาพที่อ้างอิงผ่านชื่อแพทช์ใหม่ถูกโหลดซ้ำจากเซิร์ฟเวอร์ทุกครั้งที่เปิดจอ',
        'เพิ่มคำอธิบายในหน้าต่างแคชเกมให้ชัดเจนว่าแถบ "กำลังโหลดภาพ..." ตอนเปิดจอเป็นเพียงการถอดรหัสภาพจากแคชในเครื่องเข้าหน้าจอเบราว์เซอร์'
      ]
    },
    {
      version: 'v2.3.82',
      date: '2026-12-01 23:10',
      type: 'feature',
      title: 'หน้า Manager: เพิ่มปุ่ม Redeem Code ให้ทุกจอพร้อมกัน พร้อมหน้าต่างแยกเฉพาะจอที่ผิดพลาดสำหรับแก้ไขและกดส่งซ้ำได้ทันที',
      badge: 'BULK REDEEM CODE · FAILED-ONLY RETRY DIALOG',
      uiPreviews: [
        {
          label: 'ปุ่ม 🎁 Redeem Code ส่งโค้ดรับของรางวัลทุกจอ + Dialog แยกเฉพาะตัวที่ผิดพลาดให้ส่งซ้ำ',
          title: 'ส่งโค้ดครั้งเดียวครบทุกจอ และกดส่งใหม่เฉพาะจอที่ไม่สำเร็จ',
          desc: 'เพิ่มปุ่ม Redeem Code บนแถบเครื่องมือหน้า Manager เมื่อกดส่งโค้ดแล้วจะมีแถบสรุปผลรายจอแบบเรียลไทม์ หากมีจอใดกรอกไม่สำเร็จหรือติดปัญหา ระบบจะเด้งหน้าต่างเฉพาะจอที่ผิดพลาดขึ้นมาให้แก้โค้ดหรือติ๊กเลือกกดส่งใหม่ได้ทันที',
          img: 'assets/updates/ui_v2382_bulk_redeem_code.svg',
          mockupHtml: `
            <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;font-family:'Prompt',sans-serif;">
              <div style="background:rgba(112,26,117,0.32);border:1px solid rgba(217,70,239,0.55);border-radius:9px;padding:7px 9px;">
                <div style="font-size:10.5px;font-weight:800;color:#f5d0fe;">🎁 Redeem Code ทุกจอ</div>
                <div style="font-size:10px;color:#fae8ff;margin-top:3px;">พิมพ์โค้ดครั้งเดียวส่งทุกจอที่ออนไลน์ หรือเลือกเฉพาะบางจอ พร้อมสรุปผลสำเร็จ / ใช้แล้ว / ผิดพลาด</div>
              </div>
              <div style="background:rgba(127,29,29,0.34);border:1px solid rgba(248,113,113,0.55);border-radius:9px;padding:7px 9px;">
                <div style="font-size:10.5px;font-weight:800;color:#fecaca;">⚠️ Dialog ส่งซ้ำเฉพาะจอที่ผิดพลาด</div>
                <div style="font-size:10px;color:#fee2e2;margin-top:3px;">คัดเฉพาะจอที่ไม่สำเร็จขึ้นมาพร้อมเหตุผล แก้โค้ดหรือกดส่งกรอกใหม่เฉพาะตัวที่เลือกได้ทันที</div>
              </div>
            </div>
          `
        }
      ],
      features: [
        'เพิ่มปุ่ม "🎁 Redeem Code" บนแถบเครื่องมือหน้า Manager สำหรับกรอกและส่งโค้ดรับของรางวัลให้ทุกจอที่เปิดอยู่พร้อมกันได้ในคลิกเดียว (หรือเลือกเฉพาะบางจอก็ได้)',
        'แสดงความคืบหน้าและผลลัพธ์ของแต่ละจอแบบเรียลไทม์ พร้อมเก็บประวัติโค้ดล่าสุดไว้กดเลือกใช้ซ้ำได้สะดวก',
        'เมื่อส่งครบแล้วหากมีจอใดผิดพลาด จะเปิดหน้าต่างรวมเฉพาะจอที่กรอกไม่สำเร็จขึ้นมาให้อัตโนมัติ สามารถดูเหตุผล แก้โค้ดใหม่ หรือกดส่งซ้ำเฉพาะรายตัว/หลายจอที่เลือกได้ทันทีโดยไม่รบกวนจอที่รับสำเร็จแล้ว'
      ],
      fixes: []
    },
    {
      version: 'v2.3.81',
      date: '2026-12-01 22:50',
      type: 'bugfix',
      title: 'แก้ระบบเทรดตรงให้ลูกค้าค้างหน้าเตรียมค่าย (aborted) และปรับให้เดินหา วางเงินโชว์ และกดยืนยันเทรดแม่นยำครบทุกจังหวะ',
      badge: 'DIRECT TRADE ABORTED FIX · WALK & OFFER SYNC · SAFE CONFIRM',
      uiPreviews: [
        {
          label: 'ยกระดับระบบเทรดตรงให้ลูกค้าครบทั้ง 4 ขั้นตอน — ไม่ค้าง วางเงินตรงยอด ยืนยันปลอดภัย',
          title: 'เดินชิดลูกค้า + วางเงินโชว์ตรงยอด 100% + ยืนยันเงินไม่พลาด',
          desc: 'แก้ไขปัญหารอบเทรดก่อนหน้าไปสั่งยกเลิกรอบถัดไปล่วงหน้าจนขึ้นข้อความผิดพลาดตั้งแต่ขั้นตอนเตรียมตัว พร้อมปรับการเดินชิดเป้าหมาย การวางเงินโชว์บนหน้าเทรด และการกดยืนยันเงินให้ครบถ้วนทุกจังหวะ',
          img: 'assets/updates/ui_v2381_direct_trade_stability.svg',
          mockupHtml: `
            <div style="display:grid;grid-template-columns:repeat(3,1fr);gap:8px;font-family:'Prompt',sans-serif;">
              <div style="background:rgba(127,29,29,0.28);border:1px solid rgba(248,113,113,0.55);border-radius:9px;padding:7px 9px;">
                <div style="font-size:10.5px;font-weight:800;color:#fecaca;">🛡️ ขั้น 2 ไม่ค้าง aborted</div>
                <div style="font-size:10px;color:#fee2e2;margin-top:3px;">เทรดจบแล้วเริ่มรายการใหม่ต่อได้ทันที ไม่โดนคำสั่งยกเลิกย้อนหลัง</div>
              </div>
              <div style="background:rgba(30,58,138,0.32);border:1px solid rgba(96,165,250,0.55);border-radius:9px;padding:7px 9px;">
                <div style="font-size:10.5px;font-weight:800;color:#bfdbfe;">💰 ขั้น 3 เดินชิด &amp; โชว์เงิน</div>
                <div style="font-size:10px;color:#dbeafe;margin-top:3px;">เดินตามลูกค้าจนชิด รอตำแหน่งนิ่งแล้วชวนเทรด วางเงินซ้ำจนยอดโชว์ตรง 100%</div>
              </div>
              <div style="background:rgba(6,95,70,0.34);border:1px solid rgba(52,211,153,0.5);border-radius:9px;padding:7px 9px;">
                <div style="font-size:10.5px;font-weight:800;color:#a7f3d0;">✅ ขั้น 4 ยืนยันเงินแม่นยำ</div>
                <div style="font-size:10px;color:#d1fae5;margin-top:3px;">ตรวจยอดบนโต๊ะให้ตรงก่อนกดยืนยันเสมอ พร้อมกดซ้ำอัตโนมัติหากอีกฝั่งแก้ช่องเทรด</div>
              </div>
            </div>
          `
        }
      ],
      features: [
        'ขณะรอพ่อค้ากดยืนยัน ระบบจะตรวจยอดเงินที่วางโชว์บนหน้าเทรดตลอดเวลา หากยอดหลุดจะเติมให้ตรงยอดเดิมทันทีพร้อมอัปเดตตัวเลขบนหน้าจอเกมให้เห็นชัดเจน',
        'รองรับการรับคำขอเทรดที่ลูกค้ากดส่งมาให้ตัวถือเงินก่อนล่วงหน้าได้ทันทีโดยไม่พลาดรอบ'
      ],
      fixes: [
        'แก้บั๊กหลังจบเทรดครั้งก่อนแล้วพอกดส่งเงินให้ลูกค้ารายใหม่ขึ้นข้อความผิดพลาดตั้งแต่ขั้นตอนเตรียมค่าย (ทำให้ตัวละครยืนนิ่งไม่เดินไปหาลูกค้า)',
        'ปรับตัวถือเงินให้ลุกขึ้นยืน หยุดตีอัตโนมัติ เดินติดตามลูกค้าที่ขยับตัว และรอตำแหน่งนิ่งก่อนส่งคำขอเทรด พร้อมบอกระยะและเหตุผลทันทีหากอยู่ห่างเกินไป',
        'ป้องกันการส่งภาพสรุปให้พ่อค้าก่อนที่เงินบนหน้าเทรดจะโชว์ตรงตามยอดจริง และนับเฉพาะเงินไม่ผูกตัวที่สามารถเทรดได้จริงเท่านั้น',
        'ตรวจยอดเงินบนโต๊ะเทรดก่อนกดยืนยันทุกครั้ง เพิ่มจำนวนครั้งการกดยืนยันซ้ำเมื่ออีกฝั่งขยับช่องเทรด และอ่านแชนแนลปัจจุบันให้ตรงตามจริง'
      ]
    },
    {
      version: 'v2.3.80',
      date: '2026-12-01 22:25',
      type: 'bugfix',
      title: 'แก้บอทยืนค้างในค่ายกลางป่า: ซ่อมอาวุธ 0% ให้ตรงเวลา, หยุดลูปสลับการ์ดวิชามอนช่อง #1, และหยุดสลับเครื่องประดับซ้ำวนไปมา',
      badge: 'AUTO REPAIR 0% FIX · SET GEAR CARD SLOTS · SMART GEAR ANTI-LOOP',
      uiPreviews: [
        {
          label: 'แก้ปัญหาค้างในเมืองครบทั้งระบบซ่อมอาวุธ การ์ดวิชามอน และสลับเครื่องประดับ',
          title: 'ซ่อมของตรงเวลา + เลิกสลับการ์ด/ของสวมใส่ค้างในค่าย',
          desc: 'ตรวจจับอาวุธทน 0% ได้แม่นยำขึ้นและเดินไปซ่อมที่ป๋าหมูหริ่งทันที พร้อมยืนยันผลการซ่อมจริง ปรับระบบจัดช่องการ์ดวิชามอนไม่ให้ใส่ทับช่อง #1 สลับกันไปมา และป้องกันการสลับเครื่องประดับชนิดเดียวกันซ้ำวนลูป',
          img: 'assets/updates/ui_v2380_repair_and_setgear_fix.svg',
          mockupHtml: `
            <div style="display:grid;grid-template-columns:repeat(3,1fr);gap:8px;font-family:'Prompt',sans-serif;">
              <div style="background:rgba(120,53,15,0.28);border:1px solid rgba(251,191,36,0.55);border-radius:9px;padding:7px 9px;">
                <div style="font-size:10.5px;font-weight:800;color:#fde68a;">🔨 ซ่อมอาวุธอัตโนมัติ</div>
                <div style="font-size:10px;color:#fef3c7;margin-top:3px;">พบทน 0% วิ่งตรงหาป๋าหมูหริ่ง รอตำแหน่งนิ่งแล้วซ่อม พร้อมตรวจซ้ำสูงสุด 3 ครั้ง</div>
              </div>
              <div style="background:rgba(49,46,129,0.32);border:1px solid rgba(129,140,248,0.55);border-radius:9px;padding:7px 9px;">
                <div style="font-size:10.5px;font-weight:800;color:#c7d2fe;">🃏 การ์ดวิชามอนแยกช่อง</div>
                <div style="font-size:10px;color:#e0e7ff;margin-top:3px;">ผีดวงไฟกับอัศวินกระดูกไม่แย่งช่อง #1 กันเอง ไม่ลูปสลับการ์ดค้างในค่าย</div>
              </div>
              <div style="background:rgba(6,78,59,0.34);border:1px solid rgba(52,211,153,0.5);border-radius:9px;padding:7px 9px;">
                <div style="font-size:10.5px;font-weight:800;color:#6ee7b7;">⚔️ กันสลับประดับวนลูป</div>
                <div style="font-size:10px;color:#d1fae5;margin-top:3px;">เทียบกับเครื่องประดับที่ใส่อยู่จริง ป้องกันการสลับชิ้นเดิมไปมารัวๆ ในเมือง</div>
              </div>
            </div>
          `
        }
      ],
      features: [
        'เมื่อต้องกลับค่ายเพื่อซ่อมอุปกรณ์อย่างเดียว ตัวละครจะเดินตรงไปหาป๋าหมูหริ่งทันทีโดยไม่ต้องแวะลุงโกโก้ก่อน และปิดหน้าต่างสรุปคืนที่ผ่านมาให้อัตโนมัติ',
        'จัดลำดับช่องการ์ดวิชามอนในแผนปาร์ตี้ 5 คนให้แยกช่อง #1 และช่อง #2 ชัดเจน ไม่ทับกันเอง'
      ],
      fixes: [
        'แก้บั๊กอาวุธเหลือความทน 0% แล้วยืนค้างในเมืองไม่ยอมซ่อม โดยตรวจจากความทนทุกชิ้นและยืนยันหลังซ่อมว่าความทนกลับเต็มจริง (ลองขยับเข้าใกล้และซ่อมใหม่สูงสุด 3 ครั้ง)',
        'แก้บั๊กบอทยืนสลับการ์ดวิชามอนช่อง #1 ไปมาระหว่างการ์ดผีดวงไฟและการ์ดอัศวินกระดูกทุกวินาทีจนค้างอยู่ในค่ายกลางป่า',
        'แก้บั๊ก Smart Gear สลับเครื่องประดับชนิดเดียวกันซ้ำวนไปมาเมื่อช่องประดับที่ 2 ยังว่าง',
        'ป้องกันสถานะรอย้ายแชนแนลค้างผิดปกติทำให้ตัวละครถูกดึงให้อยู่ในค่ายกลางป่าไม่ยอมออกแมพฟาร์ม'
      ]
    },
    {
      version: 'v2.3.79',
      date: '2026-12-01 21:40',
      type: 'improvement',
      title: 'หน้าระบบรวมเงิน: คลิกตรงไหนก็ได้ในแถวรายชื่อเพื่อเลือกหรือยกเลิกตัวส่งเงิน ไม่ต้องเล็งเฉพาะช่องติ๊กด้านหน้า',
      badge: 'CLICK ANYWHERE ROW SELECT · HOVER & SELECTED HIGHLIGHT',
      uiPreviews: [
        {
          label: 'คลิกได้ทั้งแถวในรายชื่อจอรวมเงิน พร้อมแถบสีแสดงแถวที่ถูกเลือกชัดเจน',
          title: 'เลือก/ยกเลิกตัวส่งเงินได้สะดวกขึ้นด้วยการคลิกทั้งแถว',
          desc: 'ปรับปรุงตารางรายชื่อจอเกมในหน้าระบบรวมเงินให้สามารถคลิกตรงส่วนใดก็ได้ของแถว (ชื่อจอ ตัวละคร แมพ ยอดเงิน หรือสถานะ) เพื่อติ๊กเลือกหรือเอาออกได้ทันที พร้อมไฮไลต์แถวที่เลือกและแจ้งเตือนสาเหตุทันทีหากคลิกแถวที่ยังไม่พร้อมโอน',
          img: 'assets/updates/ui_v2379_zeny_row_click_select.svg',
          mockupHtml: `
            <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;font-family:'Prompt',sans-serif;">
              <div style="background:rgba(14,165,233,0.16);border:1px solid rgba(56,189,248,0.55);border-radius:9px;padding:7px 9px;">
                <div style="font-size:10.5px;font-weight:800;color:#7dd3fc;">🖱️ คลิกตรงไหนในแถวก็ได้</div>
                <div style="font-size:10px;color:#e0f2fe;margin-top:3px;">คลิกบนชื่อจอ ตัวละคร แมพ ยอดเงิน หรือสถานะ เพื่อสลับเลือก/ยกเลิกได้ทันที</div>
              </div>
              <div style="background:rgba(6,78,59,0.34);border:1px solid rgba(52,211,153,0.5);border-radius:9px;padding:7px 9px;">
                <div style="font-size:10.5px;font-weight:800;color:#6ee7b7;">✨ ไฮไลต์ &amp; แจ้งเหตุผลชัดเจน</div>
                <div style="font-size:10px;color:#d1fae5;margin-top:3px;">แถวที่เลือกมีแสงไฮไลต์ชัดเจน และถ้าคลิกแถวที่ยังเทรดไม่ได้จะขึ้นบอกสาเหตุทันที</div>
              </div>
            </div>
          `
        }
      ],
      features: [
        'คลิกตรงตำแหน่งใดก็ได้บนแถวรายชื่อจอเกมในหน้าระบบรวมเงินเพื่อสลับติ๊กเลือก/ยกเลิกได้ทันที',
        'เพิ่มสีไฮไลต์เมื่อวางเมาส์และเมื่อแถวถูกเลือก เพื่อให้เห็นรายการที่พร้อมโอนได้ชัดเจนขึ้น'
      ],
      fixes: [
        'แจ้งสาเหตุทันทีเมื่อคลิกแถวที่ยังไม่เข้าเงื่อนไขการโอน (เช่น คนละเซิร์ฟเวอร์ ออฟไลน์ เลเวลไม่ถึง หรือกำลังฟาร์มเพชร)'
      ]
    },
    {
      version: 'v2.3.78',
      date: '2026-12-01 21:30',
      type: 'fix',
      title: 'แก้ปัญหาค้างหน้าเลือกตัวละคร ("ไม่พบตัวละคร" ทั้งที่มีตัวเดียว) + ปุ่มดึงเมล SmailPro ใหม่ไม่ดึงเมลเก่ากลับ และตั้ง Outlook ล้วนแล้วจะไม่สลับไป Gmail',
      badge: 'CHAR SELECT AUTO-HEAL · SMAILPRO NEW MAIL · STRICT OUTLOOK',
      uiPreviews: [
        {
          label: 'เข้าตัวละครอัตโนมัติไม่ติดชื่อสุ่มค้าง + ดึงเมล SmailPro ใหม่ตรงใจ & ล็อกสาย Outlook ล้วน',
          title: 'แก้ 2 ปัญหาหลัก: ค้างหน้าเลือกตัวละคร และดึงเมลใหม่จาก SmailPro ไม่ตรงที่ตั้งค่า',
          desc: 'ปรับปรุงความแม่นยำ 2 ส่วน: (1) บอทไม่จำชื่อสุ่มระหว่างสร้างตัวละครเป็นชื่อหลัก และหากบัญชีมีตัวละครเดียวแต่มีชื่อค้าง ระบบจะล้างชื่อค้างและกดเข้าตัวละครให้ทันทีโดยไม่ติดเตือน (ไอดีที่มีหลายตัวยังตรวจชื่อตามตั้งค่าเดิม) (2) เมื่อกด "ดึงเมล SmailPro ใหม่" ระบบจะขอเมลใหม่จริงไม่ดึงเมลเดิมจากประวัติคลาวด์กลับมาทับ พร้อมแจ้งสาเหตุชัดเจนหากบัญชีนั้นยืนยันอีเมลไปแล้ว และเมื่อตั้งค่าเป็น "Outlook ล้วน" ระบบจะสร้างเฉพาะเมล Outlook โดยไม่แอบสลับไปใช้ Gmail',
          img: 'assets/updates/ui_v2378_char_select_and_smailpro_fix.svg',
          mockupHtml: `
            <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;font-family:'Prompt',sans-serif;">
              <div style="background:rgba(12,28,54,0.62);border:1px solid rgba(56,189,248,0.5);border-radius:9px;padding:7px 9px;">
                <div style="font-size:10.5px;font-weight:800;color:#7dd3fc;">🧙 เข้าตัวละครเดียวอัตโนมัติ</div>
                <div style="font-size:10px;color:#e0f2fe;margin-top:3px;">ล้างชื่อสุ่มเก่าที่ค้างอยู่และกดเข้าตัวละครให้ทันที ไม่ติดค้างหน้าเลือกตัว</div>
              </div>
              <div style="background:rgba(6,78,59,0.38);border:1px solid rgba(52,211,153,0.55);border-radius:9px;padding:7px 9px;">
                <div style="font-size:10.5px;font-weight:800;color:#6ee7b7;">📨 เมล SmailPro ใหม่ + Outlook ล้วน</div>
                <div style="font-size:10px;color:#d1fae5;margin-top:3px;">กดดึงเมลใหม่แล้วได้เมลใหม่จริงไม่ซ้ำเดิม และล็อกเฉพาะ Outlook ไม่สลับเป็น Gmail</div>
              </div>
            </div>
          `
        }
      ],
      features: [
        'แสดงเหตุผลที่หน้าต่างแก้ไขโปรไฟล์ทันทีหากบัญชีนั้นยืนยันอีเมลไปแล้วหรือใช้สิทธิ์เปลี่ยนอีเมลในเกมครบ 1 ครั้งแล้ว (เกมไม่อนุญาตให้เปลี่ยนเมลเพิ่ม)',
        'บังคับสร้างอีเมลตรงตามสายที่ผู้ใช้เลือกในตั้งค่า SmailPro อย่างเคร่งครัด เมื่อเลือก "Outlook ล้วน" หรือ "Gmail ล้วน" ระบบจะไม่แอบสลับไปสร้างอีกฝั่งแทน'
      ],
      fixes: [
        'แก้ปัญหาบอทค้างหน้าเลือกตัวละครพร้อมข้อความ "ไม่พบตัวละคร ..." ทั้งที่ไอดีนั้นเพิ่งสมัครใหม่และมีตัวละครอยู่เพียงตัวเดียว รวมถึงล้างชื่อสุ่มที่เคยค้างในโปรไฟล์ให้อัตโนมัติ',
        'แก้ปัญหาระหว่างสร้างตัวละครที่ระบบสุ่มชื่อใหม่ระหว่างรอสร้างจนชื่อในตั้งค่าไม่ตรงกับตัวละครที่ถูกสร้างจริงบนเซิร์ฟเวอร์',
        'แก้ปัญหากดปุ่ม "ดึงเมล SmailPro ใหม่" แล้วระบบประวัติคลาวด์แอบดึงอีเมลเดิมกลับมาทับหรือสุ่มได้อีเมลเดิมซ้ำ ให้ขออีเมลใหม่ที่ไม่ซ้ำเมลเดิมแทนเสมอ'
      ]
    },
    {
      version: 'v2.3.77',
      date: '2026-12-01 20:50',
      type: 'improvement',
      title: 'อัปเกรดความเสถียรระบบเทรดดึงเอมข้ามเครื่อง: รองรับย้าย CH เซิร์ฟใหญ่ & สลับฝั่งย้ายอัตโนมัติ, ปลดล็อกค้างไม่ต้องรีเว็บ, ปิดหน้าเทรดสำเร็จไม่เด้งซ้ำ และเตะชื่อออกจาก List แล้วหายทันที',
      badge: 'STABLE CROSS-TRADE · AUTO CH SWAP · SELF-HEAL LOCK · INSTANT KICK REFRESH',
      uiPreviews: [
        {
          label: 'เทรดดึงเอมเสถียรขึ้น + สลับ CH อัตโนมัติ + ปิดหน้าสำเร็จครั้งเดียวจบ + เตะแล้วหายทันที',
          title: 'แก้ปัญหาระบบเทรดดึงเงินค้างและเตะชื่อแล้วไม่อัปเดตครบทุกจุด',
          desc: 'ปรับปรุงความเสถียรทั้งระบบฝากขายเอมตั้งแต่ขั้นตอนเตรียมตัว จนถึงหลังเทรดจบและจัดการ List: (1) รองรับการย้ายแชนแนลเลขสูงและหากตัวฝากขายติดคูลดาวน์ย้าย CH ระบบจะสลับให้ตัวพ่อค้าย้ายไปหาแทนอัตโนมัติ (2) ปลดล็อกสถานะค้างเมื่อเทรดสะดุดหรือยกเลิกทันที ไม่ต้องรีเฟรชหน้าเว็บ (3) หน้าต่าง "เทรดสำเร็จ" ปิดแล้วไม่เด้งกลับมาซ้ำ และ (4) กดเตะ User หรือรายจอแล้วชื่อหายจากตลาดทันทีโดยไม่ต้องกดรีเฟรช',
          img: 'assets/updates/ui_v2377_stock_trade_stability.svg',
          mockupHtml: `
            <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;font-family:'Prompt',sans-serif;">
              <div style="background:rgba(120,53,15,0.34);border:1px solid rgba(251,191,36,0.52);border-radius:9px;padding:7px 9px;">
                <div style="font-size:10.5px;font-weight:800;color:#fde68a;">🔄 ย้าย CH ฉลาดขึ้น &amp; ปลดล็อกไว</div>
                <div style="font-size:10px;color:#fef3c7;margin-top:3px;">รองรับ CH เซิร์ฟใหญ่ + สลับตัวรับย้ายแทนเมื่อติดคูลดาวน์ และล้างสถานะค้างอัตโนมัติ ไม่ต้องรีเว็บ</div>
              </div>
              <div style="background:rgba(6,78,59,0.34);border:1px solid rgba(52,211,153,0.55);border-radius:9px;padding:7px 9px;">
                <div style="font-size:10.5px;font-weight:800;color:#6ee7b7;">✅ ปิดหน้าเทรดจบไว &amp; เตะหายทันที</div>
                <div style="font-size:10px;color:#d1fae5;margin-top:3px;">กดปิดหน้าต่างเทรดสำเร็จครั้งเดียวจบไม่เด้งซ้ำ และกดเตะออกจาก List แล้วชื่อหายทันที</div>
              </div>
            </div>
          `
        }
      ],
      features: [
        '🔄 ระบบย้ายแชนแนลระหว่างดึงเอมเสถียรขึ้น: รองรับแชนแนลหมายเลขสูงบนเซิร์ฟเวอร์ขนาดใหญ่ ลดปัญหาบอทหยุดรอนาน และหากผู้ฝากขายติดคูลดาวน์ย้าย CH หรือ CH ปลายทางเต็ม ระบบจะสลับให้ตัวรับฝั่งพ่อค้าย้ายไปหาแทนโดยอัตโนมัติพร้อมรายงานความคืบหน้าทุกจังหวะ',
        '🛡️ ระบบปลดล็อกสถานะค้างอัตโนมัติ: เมื่อการเทรดสะดุด ขาดการติดต่อ หรือกดยกเลิก ระบบจะปลดล็อกทั้งตัวผู้ฝากขายและตัวรับฝั่งพ่อค้าให้กลับมาพร้อมดึงจอรอบใหม่ทันทีโดยไม่ต้องรีเฟรชหน้าเว็บ'
      ],
      fixes: [
        '✅ แก้ปัญหาหน้าต่าง "เทรดข้ามเครื่องสำเร็จ" เด้งซ้ำหลังผู้ใช้กดปิดแล้ว: หยุดดึงสถานะทันทีเมื่อปิดหน้าต่างหรือจบรายการ ทำให้กดปิดครั้งเดียวหายสนิท',
        '🚫 แก้ปัญหากด "เตะ User / เตะจอ" แล้วต้องกดรีเฟรชถึงจะหาย: อัปเดตนำรายชื่อที่ถูกเตะออกจากหน้าตลาดฝากขายและปรับยอดรวมให้หายทันทีหลังเตะสำเร็จ'
      ]
    },
    {
      version: 'v2.3.76',
      date: '2026-12-01 20:15',
      type: 'feature',
      title: 'เพิ่มปุ่มให้พ่อค้าเตะผู้ฝากขายออกจาก List ได้ทั้งแบบรายจอและทั้ง User + ปรับเสียงประกาศรับเอมให้เล่นอัตโนมัติเพียง 1 ครั้งเท่านั้น',
      badge: 'MERCHANT KICK USER / SCREEN · PLAY-ONCE BROADCAST AUDIO',
      uiPreviews: [
        {
          label: 'ปุ่มเตะ User / เตะจอสำหรับพ่อค้า + เสียงประกาศเล่นแค่ 1 ครั้ง',
          title: 'พ่อค้าเตะผู้ฝากขายออกจาก List ได้ทั้ง User และรายจอ + เสียงประกาศไม่เล่นซ้ำ',
          desc: 'เพิ่มความสะดวกในการจัดการตลาดฝากขายและปรับปรุงเสียงประกาศ: (1) พ่อค้าสามารถกด "🚫 เตะ User" (เลือกเฉพาะเซิร์ฟนี้หรือทุกเซิร์ฟเวอร์) หรือกด "🚫 เตะจอ" เฉพาะตัวละครที่ไม่พร้อมเทรดได้ทันทีพร้อมใส่เหตุผล (2) เสียงประกาศรับเอมจากพ่อค้าจะเล่นอัตโนมัติเพียง 1 ครั้งต่อประกาศ แม้รีเฟรชหน้า เปิดหลายแท็บ หรือรีสตาร์ทโปรแกรมก็ไม่เล่นซ้ำอีก',
          img: 'assets/updates/ui_v2376_merchant_kick_consignment.svg',
          mockupHtml: `
            <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;font-family:'Prompt',sans-serif;">
              <div style="background:rgba(127,29,29,0.34);border:1px solid rgba(239,68,68,0.55);border-radius:9px;padding:7px 9px;">
                <div style="font-size:10.5px;font-weight:800;color:#fecaca;">🚫 พ่อค้าเตะ User / เตะรายจอ</div>
                <div style="font-size:10px;color:#fee2e2;margin-top:3px;">เตะทั้ง User (เลือกเซิร์ฟหรือทุกเซิร์ฟ) หรือเตะเฉพาะจอ พร้อมแจ้งเตือนผู้ฝากขายอัตโนมัติ</div>
              </div>
              <div style="background:rgba(14,116,144,0.28);border:1px solid rgba(56,189,248,0.55);border-radius:9px;padding:7px 9px;">
                <div style="font-size:10.5px;font-weight:800;color:#7dd3fc;">🔊 เสียงประกาศเล่นแค่ 1 ครั้ง</div>
                <div style="font-size:10px;color:#e0f2fe;margin-top:3px;">เล่นเสียงอัตโนมัติครั้งเดียวเมื่อมีประกาศใหม่ ไม่เล่นซ้ำเวลารีเฟรชหรือเปิดโปรแกรมใหม่</div>
              </div>
            </div>
          `
        }
      ],
      features: [
        '🚫 พ่อค้าเตะออกจาก List ฝากขาย (ทั้ง User และรายจอ): ในหน้าตลาดฝากขาย (แยกเซิร์ฟ) เพิ่มปุ่ม "🚫 เตะ User" (เลือกนำออกเฉพาะเซิร์ฟเวอร์นี้หรือทุกเซิร์ฟเวอร์ของ User นั้น) และปุ่ม "🚫 เตะจอ" ข้างปุ่มดึงเงินข้ามเครื่อง พร้อมช่องกรอกเหตุผลและส่งแจ้งเตือนไปยังแชทผู้ฝากขาย',
        '🛡️ ระบบซิงค์ไม่ดึงกลับอัตโนมัติ: จอที่ถูกพ่อค้าเตะออกจะถูกลบจาก List ทันทีโดยระบบอัตโนมัติไม่เพิ่มกลับเข้ามาเอง (ผู้ฝากขายสามารถกดเปิดฝากขายใหม่เองได้ภายหลัง)'
      ],
      fixes: [
        '🔊 เสียงประกาศรับเอมเล่นอัตโนมัติแค่ 1 ครั้ง: จดจำรายการประกาศที่เล่นเสียงแล้วลงบนเครื่องอย่างถาวร เพื่อไม่ให้เล่นซ้ำเมื่อรีเฟรชหน้าเว็บ เปิดหลายหน้าต่างพร้อมกัน หรือเปิดโปรแกรมใหม่ (ยังสามารถกดปุ่ม ▶ บนการ์ดประกาศเพื่อฟังซ้ำด้วยตัวเองได้)'
      ]
    },
    {
      version: 'v2.3.75',
      date: '2026-12-01 20:00',
      type: 'improvement',
      title: 'แก้เมนูส่วนกลางเปลี่ยนค่าแล้วสคริปต์ทุกจอในเกมอัปเดตตามทันที + ตั้งค่าเริ่มต้นโปรไฟล์ใหม่ให้ขายของระดับมหากาพย์ลงไป (รวมเครื่องประดับ) และเปิด Auto-Sell ตลาดกลางอัตโนมัติ',
      badge: 'CENTRAL MENU LIVE SYNC · EPIC+SELL & MARKET AUTO-SELL DEFAULTS',
      uiPreviews: [
        {
          label: 'เมนูส่วนกลางซิงค์สคริปต์ทุกจอทันที & ค่าเริ่มต้นโปรไฟล์ใหม่ครบชุด',
          title: 'เปลี่ยนค่าจากเมนูส่วนกลางแล้วเข้าสคริปต์ทุกจอทันที + ค่าเริ่มต้นโปรไฟล์ใหม่พร้อมใช้งาน',
          desc: 'ปรับปรุงความเสถียรของเมนูส่วนกลางและกำหนดค่าเริ่มต้นของโปรไฟล์ใหม่ให้พร้อมฟาร์ม: (1) เมื่อแก้การตั้งค่าในเมนูส่วนกลาง ระบบจะส่งคำสั่งเข้าสคริปต์ทุกจอแบบจัดคิวพร้อมทวนซ้ำ ล้างข้อมูลค้างเก่า บันทึกลงโปรไฟล์ทันที และรายงานจำนวนจอที่อัปเดตสำเร็จตามจริง (2) โปรไฟล์ใหม่จะตั้งค่าขายอุปกรณ์ตั้งแต่ระดับมหากาพย์ (Epic) ลงไปทั้งอาวุธ ชุดเกราะ และเครื่องประดับ พร้อมเปิดระบบขายตลาดกลางอัตโนมัติให้ทันทีโดยไม่กระทบโปรไฟล์เดิม',
          img: 'assets/updates/ui_v2375_central_menu_sync_and_new_profile_defaults.svg',
          mockupHtml: `
            <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;font-family:'Prompt',sans-serif;">
              <div style="background:rgba(120,53,15,0.34);border:1px solid rgba(251,191,36,0.52);border-radius:9px;padding:7px 9px;">
                <div style="font-size:10.5px;font-weight:800;color:#fde047;">🎛️ เมนูส่วนกลางซิงค์ทุกจอทันที</div>
                <div style="font-size:10px;color:#fef3c7;margin-top:3px;">ส่งเข้าสคริปต์ในเกมครบทุกจอ บันทึกถาวร ล้างข้อมูลค้าง และแจ้งผลตรงตามจริง</div>
              </div>
              <div style="background:rgba(19,78,74,0.34);border:1px solid rgba(45,212,191,0.55);border-radius:9px;padding:7px 9px;">
                <div style="font-size:10.5px;font-weight:800;color:#5eead4;">🆕 ค่าเริ่มต้นโปรไฟล์ใหม่พร้อมใช้</div>
                <div style="font-size:10px;color:#ccfbf1;margin-top:3px;">ขายอาวุธ/เกราะ/เครื่องประดับ Epic ลงไป + เปิด Auto-Sell ตลาดกลางอัตโนมัติ</div>
              </div>
            </div>
          `
        }
      ],
      features: [
        '🟣 ค่าเริ่มต้นขายของอัตโนมัติสำหรับโปรไฟล์ใหม่: ตั้งค่าแยกขายร้านลุงโกโก้เป็นระดับ "มหากาพย์ (Epic) ลงไป" ครบทั้ง 3 หมวด (อาวุธ, ชุดเกราะ/หมวก/โล่ และเครื่องประดับ) พร้อมเปิดปุ่มขายวัสดุอัตโนมัติและล็อกความปลอดภัยครบทุกช่อง',
        '🏪 เปิด Auto-Sell ตลาดกลางเป็นค่าเริ่มต้นสำหรับโปรไฟล์ใหม่: สร้างโปรไฟล์ใหม่แล้วพร้อมนำรูนและการ์ดตามรายการตั้งขายตลาดกลางอัตโนมัติทันที (ไม่เขียนทับค่าเดิมของโปรไฟล์ที่มีอยู่แล้ว)'
      ],
      fixes: [
        '🎛️ แก้บั๊กเมนูส่วนกลางอัปเดตแล้วสคริปต์ในเกมไม่เปลี่ยน: จัดคิวการส่งคำสั่งทีละชุดพร้อมทวนซ้ำเมื่อจอเกมกำลังโหลด ล้างข้อมูลสถานะค้างเดิมทันที บันทึกลงหน่วยความจำโปรไฟล์ต่อเนื่องเพื่อกันค่าเด้งกลับ และรองรับหน้าจอที่ยังอยู่ในหน้าล็อกอิน',
        '📊 รายงานผลเมนูส่วนกลางตามจริง: นับเฉพาะจอที่สคริปต์รับค่าและอัปเดตสำเร็จจริง พร้อมแจ้งเตือนชื่อจอที่ยังไม่พร้อมแทนการขึ้นเขียวทั้งหมด'
      ]
    },
    {
      version: 'v2.3.74',
      date: '2026-12-01 19:25',
      type: 'fix',
      title: 'แก้ไข 2 จุดสำคัญระบบยืนยันอีเมล: ปิดระบบแล้วบอทจะไม่ไปปิดหน้าต่างยืนยันเมลในเกมอีก + กดกู้คืน (Restore) อีเมล Gmail/Outlook จาก History Cloud อัตโนมัติเพื่อรับ OTP',
      badge: 'NO AUTO-CLOSE WHEN OFF · SMAILPRO CLOUD HISTORY AUTO-RESTORE',
      uiPreviews: [
        {
          label: 'ไม่รบกวนหน้าต่างยืนยันอีเมลเมื่อปิดระบบ + กู้คืนอีเมล Gmail & Outlook จาก History Cloud เพื่อรับ OTP อัตโนมัติ',
          title: 'ไม่ปิดหน้าต่างยืนยันอีเมลเองเมื่อปิดระบบ + กด Restore อีเมลจาก Cloud History อัตโนมัติ',
          desc: 'แก้ปัญหาการใช้งานจริงทั้งสองส่วน: (1) หากปิดระบบยืนยันอีเมลอัตโนมัติไว้ แล้วผู้เล่นเปิดหน้าต่างยืนยันอีเมลในเกมขึ้นมาจัดการเอง บอทจะไม่สั่งปิดหน้าต่างหรือสลับอีเมลให้เองอีกต่อไป (2) สำหรับไอดีที่สมัครด้วย Gmail หรือ Outlook (ทั้งเมลปกติและเมล +alias / จุดคั่น) แล้วกล่องจดหมายหลุดไปอยู่ในแท็บ History Cloud ระบบจะซิงก์ข้อมูลจาก Cloud และกดกู้คืน (Restore) กล่องเมลกลับมาเปิดรับรหัส OTP 6 หลักให้โดยอัตโนมัติ',
          img: 'assets/updates/ui_v2374_email_verify_respect_and_cloud_restore.svg',
          mockupHtml: `
            <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;font-family:'Prompt',sans-serif;">
              <div style="background:rgba(6,78,59,0.3);border:1px solid rgba(52,211,153,0.52);border-radius:9px;padding:7px 9px;">
                <div style="font-size:10.5px;font-weight:800;color:#6ee7b7;">🛡️ ปิดระบบยืนยันเมล = ไม่ไปยุ่ง</div>
                <div style="font-size:10px;color:#d1fae5;margin-top:3px;">เปิดหน้าต่างยืนยันอีเมลในเกมจัดการเองได้ตามปกติ บอทไม่สั่งปิดหน้าต่างทิ้งอีกต่อไป</div>
              </div>
              <div style="background:rgba(14,116,144,0.28);border:1px solid rgba(56,189,248,0.55);border-radius:9px;padding:7px 9px;">
                <div style="font-size:10.5px;font-weight:800;color:#bae6fd;">☁️ Restore Gmail/Outlook จาก Cloud</div>
                <div style="font-size:10px;color:#e0f2fe;margin-top:3px;">เมลที่หลุดไปอยู่ History Cloud จะถูกกู้คืนกลับมารับ OTP 6 หลักให้อัตโนมัติทั้งแบบปกติและ +alias</div>
              </div>
            </div>
          `
        }
      ],
      features: [
        '☁️ กู้คืน (Restore) กล่องเมลจากแท็บ Cloud History อัตโนมัติ: เมื่อเปิดรับ OTP แล้วเมลเดิมของโปรไฟล์ (ทั้ง Gmail และ Outlook รวมถึงเมลรูปแบบมีเครื่องหมาย + หรือจุดคั่น) หลุดจาก 20 ช่องใช้งานไปอยู่ใน History Cloud ระบบจะดึงคืนกลับมาเปิดรับรหัส OTP 6 หลักให้อัตโนมัติทันที',
        '🔄 ซิงก์รายชื่อจากแท็บ Cloud History ก่อนเช็กสถานะเมล: ป้องกันการเข้าใจผิดว่าอีเมลของโปรไฟล์เป็นเมลภายนอกเมื่อลิสต์ใช้งานเต็มหรือเปิดบนเครื่องใหม่'
      ],
      fixes: [
        '🛡️ แก้ไขปัญหาบอทปิดหน้าต่างยืนยันอีเมลในเกมเองทั้งที่ผู้ใช้ปิดระบบยืนยันเมลอยู่: เมื่อปิดระบบยืนยันอีเมลไว้ บอทจะไม่ยุ่ง ไม่สั่งปิดหน้าต่าง และไม่เปลี่ยนอีเมลของผู้ใช้โดยพลการ',
        '📨 แก้ปัญหาเมล Gmail และ Outlook แบบ +alias (เช่น ชื่อ+ต่อท้าย@outlook.com) กู้คืนกล่องจดหมายไม่ติดเนื่องจากเลือกประเภทและเซิร์ฟเวอร์ไม่ตรง ให้รองรับครบทั้ง 3 เซิร์ฟเวอร์และทั้งแบบปกติ/Alias'
      ]
    },
    {
      version: 'v2.3.73',
      date: '2026-12-01 16:10',
      type: 'major',
      title: 'อัปเกรดระบบแจ้งเตือนฝากขายเอม: เด้งรายการสลิปพร้อมปุ่มกดรับทราบเหนือปุ่มฝากขายเอม + เพิ่มระบบพ่อค้าประกาศหารับเอมพร้อมปุ่มโทรโข่งและอัดเสียงพูดได้',
      badge: 'SLIP NOTIFY STACK · MERCHANT VOICE BROADCAST · DOCK MEGAPHONE',
      uiPreviews: [
        {
          label: 'กล่องแจ้งเตือนสลิป & ประกาศรับเอมเหนือปุ่มฝากขายเอม + ปุ่มโทรโข่งสำหรับพ่อค้าอัดเสียงประกาศ',
          title: 'แจ้งเตือนสลิปพร้อมรูปย่อ & ปุ่มรับทราบ + ปุ่มโทรโข่งอัดเสียงประกาศรับเอม',
          desc: 'เพิ่ม 2 ระบบแจ้งเตือนแบบเรียลไทม์ที่ตำแหน่งเหนือปุ่ม "💰 ฝากขายเอม" ด้านล่างจอ: (1) เมื่อพ่อค้าโอนเงินและอัปโหลดสลิปให้แล้ว ระบบจะเด้งการ์ดสลิปพร้อมรูปตัวอย่างและปุ่ม "✅ รับทราบ" ให้ผู้ฝากกดดูสลิปขยายใหญ่และยืนยันรับทราบได้ทันที (2) เพิ่มแท็บและปุ่มโทรโข่ง 📢 ข้างปุ่มฝากขายเอม (แสดงเฉพาะบัญชีพ่อค้า) ให้พ่อค้าพิมพ์ประกาศและกดอัดเสียงพูด (กดอัด 1 ครั้ง · พัก/อัดต่อ · ฟังตัวอย่าง · ส่งเลย) เพื่อส่งแจ้งเตือนพร้อมเสียงไปยังทุกเครื่อง',
          img: 'assets/updates/ui_v2373_slip_notify_and_voice_broadcast.svg',
          mockupHtml: `
            <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;font-family:'Prompt',sans-serif;">
              <div style="background:rgba(6,78,59,0.3);border:1px solid rgba(52,211,153,0.52);border-radius:9px;padding:7px 9px;">
                <div style="font-size:10.5px;font-weight:800;color:#6ee7b7;">🔔 แจ้งเตือนสลิปโอนเงิน + ปุ่มรับทราบ</div>
                <div style="font-size:10px;color:#d1fae5;margin-top:3px;">เด้งการ์ดสลิปเหนือปุ่มฝากขายเอม กดดูสลิปใหญ่หรือกด "✅ รับทราบ" ปิดรายการได้ทันที</div>
              </div>
              <div style="background:rgba(14,116,144,0.28);border:1px solid rgba(56,189,248,0.55);border-radius:9px;padding:7px 9px;">
                <div style="font-size:10.5px;font-weight:800;color:#bae6fd;">📢 ปุ่มโทรโข่ง &amp; ประกาศเสียง (เฉพาะพ่อค้า)</div>
                <div style="font-size:10px;color:#e0f2fe;margin-top:3px;">กดอัดเสียง 1 ครั้ง พัก/อัดต่อ ฟังตัวอย่าง หรือส่งประกาศรับเอมพร้อมเสียงขึ้นทุกเครื่อง</div>
              </div>
            </div>
          `
        }
      ],
      features: [
        '🧾 การ์ดแจ้งเตือนสลิปโอนเงินพร้อมปุ่ม "รับทราบ": ทันทีที่พ่อค้าเคลียร์ยอดพร้อมสลิป จะเด้งการ์ดสรุปยอดเงินบาท รูปสลิปย่อ (กดขยายเต็มจอได้) และปุ่ม "✅ รับทราบ" เหนือปุ่มฝากขายเอม รวมถึงแบนเนอร์รับทราบในแท็บประวัติโดนดึง',
        '📢 ปุ่มโทรโข่งด่วนข้างปุ่ม "ฝากขายเอม" (เฉพาะบัญชีพ่อค้า): กดเพื่อเข้าหน้าประกาศหารับเอมได้ในคลิกเดียว ผู้ใช้งานทั่วไปจะไม่เห็นปุ่มนี้',
        '🎙️ อัดเสียงประกาศพูดได้ทันที: พ่อค้ากดปุ่มอัดเสียง 1 ครั้งเพื่ออัด (สูงสุด 30 วินาที), มีแถบคลื่นเสียงสด, กดพัก/อัดต่อ, ยกเลิก, ฟังตัวอย่างก่อนส่ง หรือกด "หยุด & ส่งประกาศเลย" ได้ทันที รวมถึงแนบไฟล์เสียงแทนได้',
        '🔊 แจ้งเตือนประกาศรับเอมพร้อมเล่นเสียงอัตโนมัติ: เมื่อมีประกาศใหม่จะเด้งการ์ดในตำแหน่งเดียวกับสลิป พร้อมเล่นเสียงที่พ่อค้าอัดไว้ให้ผู้ฝากขายฟังได้ทันที (มีปุ่มปิดเสียงแจ้งเตือนและปุ่ม "ฝากขายเลย" เข้าหน้าวางตัวในคลิกเดียว)'
      ],
      fixes: [
        '🔔 ปรับปรุงการนับแจ้งเตือนสลิป: แค่เปิดเข้าไปดูประวัติโดนดึงจะยังไม่ล้างสถานะสลิปใหม่จนกว่าผู้ฝากขายจะกดปุ่ม "✅ รับทราบ" เอง ป้องกันการพลาดตรวจสอบสลิปโอนเงิน',
        '🔇 ป้องกันเสียงประกาศซ้อนกันหรือดังซ้ำเมื่อรีเฟรช: จดจำประกาศที่เล่นเสียงแล้วบนเครื่อง และสลับหยุดเสียงเก่าอัตโนมัติเมื่อกดฟังรายการอื่น'
      ]
    },
    {
      version: 'v2.3.72',
      date: '2026-12-01 15:40',
      type: 'major',
      title: 'อัปเกรดระบบฝากขายเอม: ดึงยอดโอนจากรูปสลิปให้อัตโนมัติทันทีไม่ต้องพิมพ์เอง (ฟรี) และเพิ่มปุ่มให้ผู้ฝากขายกด "บังคับเคลียร์เอง" พร้อมใส่หมายเหตุได้',
      badge: 'AUTO SLIP OCR AMOUNT · CONSIGNOR SELF FORCE-SETTLE WITH NOTE',
      uiPreviews: [
        {
          label: 'หน้าต่างเคลียร์ยอดสลิป (อ่านยอดโอนอัตโนมัติ) และหน้าต่างบังคับเคลียร์ยอดพร้อมหมายเหตุสำหรับผู้ฝากขาย',
          title: 'อ่านยอดจากรูปสลิปอัตโนมัติ + ปุ่มผู้ฝากกดบังคับเคลียร์ยอดเองพร้อมใส่หมายเหตุ',
          desc: 'เพิ่มความสะดวกครบทั้งฝั่งพ่อค้าและฝั่งผู้ฝากขาย: (1) เมื่อพ่อค้าแนบสลิป ลากวาง หรือกด Ctrl+V วางรูปสลิปในหน้า "เคลียร์ยอด & สลิป" ระบบจะอ่านยอดเงินโอนจากรูปสลิปแล้วเติมลงช่องบาทให้โดยอัตโนมัติทันที แยกเวลาโอน ค่าธรรมเนียม และยอดเอมออกให้แม่นยำ (แก้ไขตัวเลขเองได้ตลอด) (2) ในหน้า "ประวัติโดนดึง & สลิป" ผู้ฝากขายสามารถกดปุ่ม "✅ บังคับเคลียร์เอง" ที่รายการค้างเคลียร์ได้ทันทีแม้พ่อค้ายังไม่กดเคลียร์ พร้อมใส่หมายเหตุและยอดเงินอ้างอิงเพื่อปิดยอดทั้งสองฝั่งอย่างเรียบร้อย',
          img: 'assets/updates/ui_v2372_slip_ocr_and_self_clear.svg',
          mockupHtml: `
            <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;font-family:'Prompt',sans-serif;">
              <div style="background:rgba(6,78,59,0.3);border:1px solid rgba(52,211,153,0.52);border-radius:9px;padding:7px 9px;">
                <div style="font-size:10.5px;font-weight:800;color:#6ee7b7;">🧾 อ่านยอดโอนจากรูปสลิปอัตโนมัติ</div>
                <div style="font-size:10px;color:#d1fae5;margin-top:3px;">วางรูปสลิป (Ctrl+V) ➔ เติมยอด <b>฿1,062.00</b> อัตโนมัติทันที ไม่ต้องพิมพ์เอง</div>
              </div>
              <div style="background:rgba(146,64,14,0.28);border:1px solid rgba(251,191,36,0.52);border-radius:9px;padding:7px 9px;">
                <div style="font-size:10.5px;font-weight:800;color:#fde68a;">✅ บังคับเคลียร์ยอดเอง + หมายเหตุ</div>
                <div style="font-size:10px;color:#fef3c7;margin-top:3px;">ผู้ฝากกดเคลียร์รายการที่ค้างอยู่ได้เอง พร้อมระบุหมายเหตุ เช่น รับโอนผ่านไลน์แล้ว</div>
              </div>
            </div>
          `
        }
      ],
      features: [
        '🧾 ดึงยอดเงินโอนจากรูปสลิปอัตโนมัติ (ฟรี ไม่มีค่าใช้จ่าย): เมื่อพ่อค้าแนบรูป ลากวาง หรือกด Ctrl+V วางสลิปโอนเงินในแท็บ "เคลียร์ยอด & สลิป" ระบบจะอ่านตัวเลขยอดโอนจากภาพแล้วเติมลงช่องบาทให้อัตโนมัติทันที พร้อมป้ายบอกยอดที่อ่านได้และปุ่มอ่านซ้ำหรือแก้ไขเองได้ตลอด',
        '✅ ผู้ฝากขายกด "บังคับเคลียร์เอง" ได้ในหน้าประวัติโดนดึง: เพิ่มปุ่มจัดการสำหรับรายการที่ยังรอพ่อค้าโอน/เคลียร์ ให้ผู้ฝากขายสามารถกดปิดยอดด้วยตัวเองได้ทันทีแม้พ่อค้ายังไม่เคลียร์',
        '📝 ใส่หมายเหตุและยอดเงินอ้างอิงตอนบังคับเคลียร์: สามารถบันทึกหมายเหตุ (เช่น รับโอนทางไลน์แล้ว / ตกลงปิดยอดนอกระบบ) และยอดบาทที่ได้รับ ซึ่งจะบันทึกล้างยอดค้างทั้งฝั่งผู้ฝากและฝั่งพ่อค้าพร้อมแสดงป้าย "ผู้ฝากเคลียร์เอง" อย่างชัดเจน'
      ],
      fixes: [
        '🛡️ ป้องกันการอ่านตัวเลขผิดพลาดจากภาพสลิป: คัดกรองเวลาโอน ค่าธรรมเนียม ยอดคงเหลือ และตัวเลขอื่นที่ไม่ใช่ยอดโอนจริงออกจากรูปสลิปโดยอัตโนมัติ พร้อมระบบช่วยอ่านสำรองเมื่อเผลอกดยืนยันโดยยังไม่ได้กรอกยอดบาท',
        '🔔 ปรับปรุงการเคลียร์แจ้งเตือนเมื่อผู้ฝากขายบังคับเคลียร์ยอดเอง: ล้างสถานะแจ้งเตือนค้างและย้ายรายการเข้าประวัติเคลียร์ยอดเรียบร้อยทันที'
      ]
    },
    {
      version: 'v2.3.71',
      date: '2026-12-01 14:25',
      type: 'major',
      title: 'อัปเกรดหน้าฝากขายเอม: แก้ไขแถบเลื่อนลงไม่ได้, ย่อรายชื่อผู้ฝากเหลือเฉพาะชื่อ User เป็นค่าเริ่มต้น, เพิ่มปุ่มให้พ่อค้าสั่ง "รวมเงิน User นี้ก่อน" และแก้ไขช่อง "เก็บติดตัว" ไม่ให้เด้งกลับเป็น 0',
      badge: 'STOCK MONEY SCROLLBAR · COLLAPSED USER ROWS · REMOTE USER CONSOLIDATE · DRAFT SAVE',
      uiPreviews: [
        {
          label: 'หน้าต่าง "ตลาดฝากขาย (แยกเซิร์ฟ)" และ "ฝากขายของฉัน" โฉมใหม่หลังปรับปรุงทั้ง 4 จุด',
          title: 'เลื่อนดูรายชื่อได้ลื่น + ย่อรายชื่อ User อัตโนมัติ + ปุ่มรวมเงินผู้ฝากตาม Keep + พิมพ์ค่าทิ้งไว้หลายตัวไม่หาย',
          desc: 'ปรับปรุงประสบการณ์ใช้งานระบบฝากขายเอมทั้งฝั่งพ่อค้าและฝั่งผู้ฝากขาย: (1) แก้ไขหน้าต่างหลักให้มีแถบเลื่อน (Scrollbar) สามารถเลื่อนขึ้น-ลงได้ทุกหน้าและทุกขนาดจอ (2) หน้า "ตลาดฝากขาย (แยกเซิร์ฟ)" ย่อรายการเหลือเฉพาะแถบชื่อผู้ฝากขายเป็นค่าเริ่มต้น กดที่แถบเพื่อกางดูรายตัวหรือใช้ปุ่มขยาย/ย่อทั้งหมดได้ (3) เพิ่มปุ่ม "💰 รวมเงิน User นี้ก่อน" หลังชื่อผู้ฝากขาย เพื่อสั่งเครื่องของผู้ฝากให้ทยอยรวมเงินเหลือตัวถือเงินหลักตัวเดียวโดยเคารพยอด "เก็บติดตัว" ของแต่ละตัวละครอย่างครบถ้วน (4) หน้า "ฝากขายของฉัน" จำค่าที่พิมพ์ค้างไว้ในทุกแถวและเพิ่มปุ่มบันทึกทั้งหมดทีเดียว ไม่เด้งกลับเป็น 0 เมื่ออัปเดตตัวอื่น',
          img: 'assets/updates/ui_v2371_stock_money_scroll_collapse_consolidate_drafts.svg',
          mockupHtml: `
            <div style="display:flex;flex-direction:column;gap:8px;font-family:'Prompt',sans-serif;">
              <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;background:rgba(30,41,59,0.75);border:1px solid rgba(56,189,248,0.45);border-radius:9px;padding:7px 10px;">
                <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">
                  <span style="font-size:11.5px;font-weight:800;color:#f8fafc;">▸ 👤 meekaizer3</span>
                  <span style="padding:2px 8px;border-radius:6px;background:#0284c7;color:#fff;font-size:10px;font-weight:800;">💰 รวมเงิน User นี้ก่อน (37 ตัว)</span>
                </div>
                <span style="font-size:11.5px;font-weight:900;color:#fde68a;font-family:monospace;">7,729,467 Z</span>
              </div>
              <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;">
                <div style="background:rgba(16,185,129,0.14);border:1px solid rgba(52,211,153,0.45);border-radius:8px;padding:6px 9px;font-size:10px;color:#d1fae5;">
                  ✅ แถบเลื่อนหน้าต่างใช้งานได้ครบทุกแท็บ + ย่อ User อัตโนมัติไม่รกหน้าจอ
                </div>
                <div style="background:rgba(245,158,11,0.14);border:1px solid rgba(251,191,36,0.5);border-radius:8px;padding:6px 9px;font-size:10px;color:#fde68a;">
                  💾 พิมพ์เก็บติดตัวไว้ 3 ตัว กดอัปเดตตัวแรก อีก 2 ตัวไม่รีเซ็ตเป็น 0 + ปุ่มบันทึกทั้งหมด
                </div>
              </div>
            </div>
          `
        }
      ],
      features: [
        '📁 ย่อรายชื่อผู้ฝากขายเหลือเฉพาะแถบ User เป็นค่าเริ่มต้น: เข้าหน้า "ตลาดฝากขาย (แยกเซิร์ฟ)" จะเห็นชื่อ User, สถานะ QR และยอดรวมทันที (คลิกที่แถบ User เพื่อกางดูรายตัวละคร หรือใช้ปุ่ม "📂 ขยายทั้งหมด / ย่อทั้งหมด" และกางอัตโนมัติเมื่อค้นหาชื่อตัวละคร)',
        '💰 ปุ่ม "รวมเงิน User นี้ก่อน" สำหรับพ่อค้า: เมื่อผู้ฝากขายวางตัวละครไว้หลายตัว พ่อค้าสามารถกดสั่งรวมเงินให้ผู้ฝากขายเหลือตัวถือเงินหลักตัวเดียวก่อนได้ทันที ระบบจะสั่งงานไปยังเครื่องผู้ฝากขายโดยอัตโนมัติ (ข้ามเครื่องก็ได้) และหัก/เหลือเงินตามเงื่อนไข "เก็บติดตัว" ที่ผู้ฝากขายตั้งไว้ของแต่ละตัวอย่างแม่นยำ โดยไม่สร้างรายการหนี้ค้างเคลียร์',
        '💾 ปุ่ม "บันทึกทั้งหมดที่แก้" ในหน้าฝากขายของฉัน: แก้ไขยอดเก็บติดตัวหรือหมายเหตุหลายตัวละครพร้อมกันแล้วกดบันทึกทีเดียวได้เลย พร้อมไฮไลต์ช่องที่ยังไม่บันทึกและคำนวณยอดขายได้ล่วงหน้าทันที'
      ],
      fixes: [
        '📜 แก้ไขแถบเลื่อน (Scrollbar) ในหน้าต่างฝากขายเอมที่เดิมเลื่อนลงดูรายการด้านล่างไม่ได้ ให้เลื่อนขึ้น-ลงได้ลื่นไหลครบทุกแท็บและหน้าต่างย่อย พร้อมรักษาตำแหน่งการเลื่อนหลังอัปเดต',
        '🛟 แก้ไขบั๊กหน้า "ฝากขายของฉัน" ที่เมื่อพิมพ์ยอด "เก็บติดตัว" หรือหมายเหตุค้างไว้หลายตัวแล้วกดอัปเดตตัวแรก ระบบรีเซ็ตค่าที่พิมพ์ค้างไว้ในตัวอื่นกลับเป็น 0 — ตอนนี้ระบบจดจำค่าที่พิมพ์ไว้ทุกแถวจนกว่าคุณจะกดบันทึกหรือถอนตัวนั้น'
      ]
    },
    {
      version: 'v2.3.70',
      date: '2026-12-01 12:55',
      type: 'major',
      title: 'แก้ไขปัญหาแท็บ SmailPro ตอบสนองช้า/ค้าง และแก้ไขอาการสมัครได้ไม่กี่จอแล้วหยุดค้างยาว — รีเฟรชแท็บค้างอัตโนมัติ จัดสมดุลคิว OTP กับคิวสมัครใหม่ และส่งไม้ต่อทุกจอต่อเนื่องไม่มีสะดุด',
      badge: 'SMAILPRO SELF-HEAL TAB · FAIR OTP/CREATE QUEUE · CONTINUOUS PIPELINE',
      uiPreviews: [
        {
          label: 'เปรียบเทียบปัญหาเดิมที่แท็บ SmailPro ค้างและหยุดสมัครหลังเปิดหลายจอ กับระบบใหม่ที่ฟื้นตัวเองและเดินคิวต่อเนื่อง',
          title: 'รีเฟรชแท็บค้างอัตโนมัติ + จัดสมดุลคิวเช็ก OTP กับคิวสร้างเมล + ส่งไม้ต่อทุกจอทันที',
          desc: 'แก้ไขทั้ง 2 ต้นตอที่ทำให้ผู้ใช้งานพบอาการสมัครได้ไม่กี่จอแล้วหยุดค้างยาวพร้อมข้อความเตือนหน้าต่าง SmailPro ตอบสนองช้า: (1) จำกัดเวลาการทำงานภายในแท็บ SmailPro ทุกขั้นตอน เมื่อระบบตรวจพบว่าแท็บค้างหรือช้าจะรีเฟรชแท็บสะอาดให้ใหม่อัตโนมัติโดยไม่เสียโควต้า และคืนอีเมลที่สร้างได้ทันทีโดยไม่ต้องรอจัดเก็บรายการย้อนหลัง (2) จัดสมดุลให้คิวเช็ก OTP ไม่แซงจนคิวสร้างเมลใหม่หยุดนิ่ง พร้อมส่งไม้ต่อให้จอถัดไปทันทีที่จอหนึ่งรับเมลเสร็จ',
          img: 'assets/updates/ui_v2370_smailpro_cdp_timeout_and_stall_fix.svg',
          mockupHtml: `
            <div style="display:flex;flex-direction:column;gap:8px;font-family:'Prompt',sans-serif;">
              <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;">
                <div style="background:rgba(127,29,29,0.28);border:1px solid rgba(248,113,113,0.52);border-radius:9px;padding:7px 9px;">
                  <div style="font-size:10.5px;font-weight:800;color:#fecaca;">❌ อาการเดิม:</div>
                  <div style="font-size:10px;color:#fee2e2;margin-top:3px;">• แท็บ SmailPro ค้างเกินกำหนดเวลาแล้วไม่รีเซ็ตตัวเอง<br>• คิวเช็ก OTP แย่งคิวทั้งหมดจนคิวสร้างเมลหยุดค้างยาว</div>
                </div>
                <div style="background:rgba(6,78,59,0.34);border:1px solid rgba(52,211,153,0.55);border-radius:9px;padding:7px 9px;">
                  <div style="font-size:10.5px;font-weight:800;color:#6ee7b7;">✅ หลังแก้ไข (v2.3.70):</div>
                  <div style="font-size:10px;color:#d1fae5;margin-top:3px;">• แท็บช้า/ค้างรีเฟรชแท็บใหม่อัตโนมัติและลองใหม่ใน 5 วิ<br>• สลับคิว OTP กับสร้างเมลสมดุล + ส่งไม้ต่อทุกจออัตโนมัติ</div>
                </div>
              </div>
            </div>
          `
        }
      ],
      features: [
        '🔄 ระบบฟื้นฟูแท็บเชื่อมเมล SmailPro อัตโนมัติ: จำกัดเวลาขั้นตอนภายในแท็บ SmailPro ทุกจุด หากแท็บช้าหรือค้างระบบจะปิดและเปิดแท็บสะอาดให้ใหม่อัตโนมัติพร้อมลองดึงเมลต่อให้ใน ~5 วินาที โดยไม่หักโควต้าสร้างเมลฟรี',
        '⚖️ คิวสมดุลระหว่างการเช็ก OTP กับการสร้างเมลใหม่: เปิดให้จอที่รอ OTP ดึงรหัสได้อย่างรวดเร็ว ขณะเดียวกันจะกันช่องให้คิวสร้างเมลใหม่ได้ทำงานสลับต่อเนื่องเสมอ ไม่โดนคิว OTP แซงจนค้างยาวอีกต่อไป',
        '⚡ ส่งไม้ต่อแบบไม่บล็อกจออื่น: จอที่ต้องสร้างเมลใหม่จะทยอยเข้าทำงานทีละจอ เมื่อจอหนึ่งได้รับเมลแล้วระบบจะปลุกจอที่รอคิวอยู่ถัดไปทันที พร้อมเปิดทางให้จอรอรับ OTP ทำงานแทรกได้ตลอดเวลา'
      ],
      fixes: [
        '⏱️ แก้ไขการแจ้งเตือน SmailPro ตอบสนองช้าเกินกำหนดเวลา: คืนอีเมลที่สร้างสำเร็จให้เกมทันทีโดยแยกการจัดเก็บรายการลงประวัติเบราว์เซอร์ไปทำเบื้องหลัง และป้องกันการเก็บกวาดคลังครบ 20 เมลไม่ให้ดึงหน้าเว็บค้าง',
        '🔁 แก้ไขอัตราการค้างหลังสมัครผ่านไปได้ไม่กี่จอ: ลดงานตรวจสอบประวัติ/รีเช็กแท็บซ้ำซ้อนระหว่างสร้างเมลแต่ละจอ ตัดวงจรการวนตรวจแท็บค้างยาวนาน และปลุกจอที่ฟอร์มสมัครค้างเงียบให้ส่งซ้ำอัตโนมัติ',
        '⏰ แก้ไขตัวปลุกคิวทำงาน: หากมีกำหนดการลองใหม่ที่เร็วกว่าเดิม ระบบจะอัปเดตให้ตื่นตามเวลาที่เร็วกว่าทันทีไม่ติดค้างรอตัวจับเวลาเก่า'
      ]
    },
    {
      version: 'v2.3.69',
      date: '2026-12-01 11:55',
      type: 'major',
      title: 'แก้ไขปัญหา SmailPro วนลูปค้าง "ติดคูลดาวน์สร้างเมลถี่เกินไป" ทุกจอแม้ยังไม่ได้สมัคร — ตัดคำขอซ้ำซ้อน กระจายคิวทั้ง 40 จอ และแยกคูลดาวน์เช็ก OTP ออกจากการสร้างเมล',
      badge: 'SMAILPRO ANTI-COOLDOWN · ZERO RETRY STORM · CLEAN SINGLE REQUEST · 40-SCREEN PIPELINE',
      uiPreviews: [
        {
          label: 'เปรียบเทียบกลไกเดิมที่ทำให้ 40 จอวนลูปติดคูลดาวน์ กับระบบใหม่ที่ทยอยดึงเมลจริงจนครบทุกจอ',
          title: 'หยุดยิงคำขอเบิ้ล & หยุดพายุรีไทร์ทุก 5 วินาทีทั้ง 40 จอ — พักรอจริงแล้วทยอยสร้างเมลให้ทีละจออย่างลื่นไหล',
          desc: 'แก้ไขสาเหตุที่ผู้ใช้งานเปิดหลายสิบจอแล้วระบบขึ้นข้อความ "SmailPro ติดคูลดาวน์สร้างเมลถี่เกินไป" ค้างพร้อมกันทุกจอทั้งที่ยังไม่มีจอไหนสมัครสำเร็จ: ตัดการส่งคำขอสร้างเมลเบิ้ลหลายครั้งต่อ 1 จอ, งดส่งคำขอเช็กประวัติหรือลองสร้างซ้ำระหว่างติดคูลดาวน์โดยเด็ดขาด, ยกเลิกการปลุกรุมลองใหม่พร้อมกันทุก 5 วินาทีทั้ง 40 จอ มาเป็นการรอจนครบเวลาจริงแล้วค่อยทยอยปลุกทีละจอ (เว้นจังหวะ 6.5–12 วินาที) และแยกคูลดาวน์ฝั่งอ่านข้อความ OTP ออกจากการสร้างเมลใหม่',
          img: 'assets/updates/ui_v2369_smailpro_anti_cooldown_fix.svg',
          mockupHtml: `
            <div style="display:flex;flex-direction:column;gap:8px;font-family:'Prompt',sans-serif;">
              <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;">
                <div style="background:rgba(127,29,29,0.28);border:1px solid rgba(248,113,113,0.52);border-radius:9px;padding:7px 9px;">
                  <div style="font-size:10.5px;font-weight:800;color:#fecaca;">❌ อาการเดิม:</div>
                  <div style="font-size:10px;color:#fee2e2;margin-top:3px;">• แอบยิงสร้างเมลเบิ้ล 2–3 ครั้ง/จอ<br>• ทั้ง 40 จอปลุกซ้ำทุก 5 วิ ต่อเวลาคูลดาวน์ไม่รู้จบ</div>
                </div>
                <div style="background:rgba(6,78,59,0.34);border:1px solid rgba(52,211,153,0.55);border-radius:9px;padding:7px 9px;">
                  <div style="font-size:10.5px;font-weight:800;color:#6ee7b7;">✅ หลังแก้ไข (v2.3.69):</div>
                  <div style="font-size:10px;color:#d1fae5;margin-top:3px;">• ช่วงพักหยุดยิง 100% + กระจายคิวตื่นทีละจอ<br>• แยกคูลดาวน์เช็ก OTP ไม่อั้นสร้างเมล</div>
                </div>
              </div>
            </div>
          `
        }
      ],
      features: [
        '🛡️ ระบบเว้นระยะและกระจายคิวสร้างเมล SmailPro อัตโนมัติ: จำกัดคำขอสร้างเมลไม่เกิน 8 ครั้ง/นาที และเว้นระยะปรับตัวอัตโนมัติ (6.5–12 วินาที/จอ) พร้อมกระจายลำดับเซิร์ฟเวอร์และโดเมนให้ทุกจอไม่ต้องแย่งพูลเดียวกัน',
        '⏳ แยกข้อความสถานะชัดเจนระหว่าง "รอคิวทยอยดึงเมล (เพื่อกันติดคูลดาวน์)" กับ "SmailPro จำกัดความถี่ชั่วคราว" ให้ผู้เล่นเห็นความคืบหน้าชัดเจนและไม่ต้องรุมกดซ้ำ'
      ],
      fixes: [
        '🔥 แก้ไขต้นตอพายุรีไทร์ทุก 5 วินาทีทั้ง 40 จอ: เมื่อติดคูลดาวน์ ระบบจะรอตามเวลาจริงบวกเวลาสุ่มเหลื่อมกันในแต่ละจอ และหยุดส่งคำขอซ้ำระหว่างช่วงพักโดยสมบูรณ์ ไม่ต่ออายุคูลดาวน์ซ้ำซ้อนอีก',
        '🔁 ตัดการยิงคำขอสร้างเมลเบิ้ล 2–3 ครั้งต่อ 1 จอ: ส่งคำขอเพียงครั้งเดียวที่ผ่านการยืนยันความปลอดภัยตั้งแต่ต้น ไม่เสียโควต้าฟรีไปกับการลองซ้ำ',
        '📬 แยกคูลดาวน์การเช็กประวัติและอ่านรหัส OTP ออกจากการสร้างเมลใหม่: จอที่รอรับ OTP ไม่ทำให้จอที่รอสมัครใหม่ติดคูลดาวน์ไปด้วย และงดการขอกุญแจกล่องเมลซ้ำในช่วงที่กำลังรอคิวสร้างเมล',
        '🚫 ป้องกันการซ้อนคำขอซ้ำภายในจอเดียวกัน: หากจอนั้นกำลังขอเมลอยู่แล้ว ระบบจะรอรับผลจากคำขอเดิมแทนการส่งซ้ำ'
      ]
    },
    {
      version: 'v2.3.68',
      date: '2026-12-01 11:25',
      type: 'patch',
      title: 'จัดระเบียบหน้าต่าง "เทรดตรงให้ลูกค้า (ยืนยัน 2 ชั้น)" ใหม่ — แก้ไขช่องกรอกชื่อตัวละครและช่องกรอก Channel ไม่ให้เบียดซ้อนกับกล่องคำอธิบาย',
      badge: 'UI FIX · DIRECT CUSTOMER TRADE MODAL · CLEAN LAYOUT',
      uiPreviews: [
        {
          label: 'หน้าต่าง "ดึงเอมข้ามเครื่อง / เทรดตรงให้ลูกค้า" หลังจัดแถวใหม่ ช่องกรอก Channel กว้างชัดเจน ไม่ถูกกล่องสีเขียวทับ',
          title: 'ช่องกรอกชื่อตัวละครลูกค้า + ช่องกรอก Channel แยกแถวชัดเจนด้านบน และกล่องคำอธิบาย 2 ชั้นเรียงเต็มความกว้างด้านล่าง',
          desc: 'แก้ไขการจัดวางหน้าต่าง "เทรดตรงให้ลูกค้า (ยืนยัน 2 ชั้น)" ที่เดิมเมื่อกดสลับแท็บแล้วช่องกรอก Channel ถูกบีบแคบและข้อความถูกกล่องคำอธิบายสีเขียวซ้อนทับ ให้เรียงเป็นแนวตั้งอย่างเป็นระเบียบ ช่องกรอก Channel กว้างพอเห็นตัวเลขครบถ้วน คู่กับปุ่มเลือก CH ปัจจุบัน และกล่องคำอธิบายความปลอดภัยเรียงอยู่ด้านล่างอย่างสวยงามอ่านง่ายทุกขนาดหน้าจอ',
          img: 'assets/updates/ui_v2368_direct_trade_modal_layout_fix.svg',
          mockupHtml: `
            <div style="display:flex;flex-direction:column;gap:8px;font-family:'Prompt',sans-serif;">
              <div style="display:grid;grid-template-columns:1.35fr 1fr;gap:8px;">
                <div style="background:rgba(9,14,26,0.9);border:1px solid rgba(52,211,153,0.55);border-radius:8px;padding:6px 9px;">
                  <div style="font-size:10px;color:#a7f3d0;font-weight:800;">🎯 ชื่อตัวละครลูกค้าในเกม *</div>
                  <div style="font-size:11.5px;color:#cbd5e1;margin-top:2px;">เช่น Nasuk</div>
                </div>
                <div style="background:rgba(9,14,26,0.9);border:1px solid rgba(251,191,36,0.65);border-radius:8px;padding:6px 9px;display:flex;align-items:center;justify-content:space-between;gap:6px;">
                  <div>
                    <div style="font-size:10px;color:#7dd3fc;font-weight:800;">📡 Channel ที่ลูกค้ารอ</div>
                    <div style="font-size:12px;color:#fff;font-weight:900;font-family:monospace;">37</div>
                  </div>
                  <span style="padding:2px 7px;border-radius:6px;background:rgba(30,41,59,0.9);border:1px solid rgba(148,163,184,0.35);color:#cbd5e1;font-size:10px;font-weight:800;">CH 37</span>
                </div>
              </div>
              <div style="background:rgba(6,78,59,0.3);border:1px solid rgba(52,211,153,0.48);border-radius:8px;padding:7px 9px;font-size:10px;color:#d1fae5;">
                🛡️ <b>ระบบปลอดภัย 2 ชั้น (โชว์เงินก่อน ยังไม่กดยืนยัน):</b> แยกแถวเต็มความกว้างด้านล่าง ไม่ทับช่องกรอกข้อมูลแล้ว
              </div>
            </div>
          `
        }
      ],
      features: [
        '🎯 จัดสัดส่วนแถวกรอก "ชื่อตัวละครลูกค้าในเกม" และ "Channel ที่ลูกค้ารอ" ให้กว้างสมดุล มองเห็นเลข Channel เต็มตัวเลขพร้อมปุ่มเลือก CH ปัจจุบันขนาดพอดีมือ',
        '📱 รองรับการย่อขนาดหน้าต่าง Manager แคบลง โดยจะปรับเรียงช่องกรอกให้พอดีโดยอัตโนมัติไม่ล้นขอบ'
      ],
      fixes: [
        '🛠️ แก้ไขบั๊กเลย์เอาต์ในหน้าต่าง "ดึงเอมข้ามเครื่อง / เทรดตรงให้ลูกค้า" เมื่อกดสลับมาที่แท็บ "🎯 เทรดตรงให้ลูกค้า" แล้วกล่องคำอธิบายสีเขียวกระโดดขึ้นไปซ้อนทับข้อความ "Channel ที่ลูกค้ารอ" และบีบช่องกรอกเลข Channel จนอ่านไม่ชัด'
      ]
    },
    {
      version: 'v2.3.67',
      date: '2026-12-01 11:05',
      type: 'major',
      title: 'เพิ่มปุ่มเปิด/ปิด "คิวหน่วงสมัคร" (ค่าเริ่มต้นปิด = ไล่สมัครต่อเนื่องทันทีไม่รอ Delay) + แก้ไขปัญหาหน้าจอสมัครสมาชิกค้างและกดปุ่ม "⚡ สมัครเลย" แล้วไม่เริ่มสมัคร',
      badge: 'REGISTER QUEUE TOGGLE · INSTANT REGISTER · FORCE-REGISTER FIX · ANTI-STUCK',
      uiPreviews: [
        {
          label: 'ปุ่มเปิด/ปิด "คิวหน่วงสมัคร" บนแถบเครื่องมือหลักและในหน้าตั้งค่าสมัครเมล พร้อมแก้ปัญหาหน้าสมัครค้าง',
          title: 'ปิดคิวหน่วง = ไล่สมัครต่อเนื่องทันทีไม่รอ Delay · เปิดคิวหน่วง = ทยอยสมัครเป็นชุดแล้วสุ่มพัก + แก้บั๊กกด "สมัครเลย" ไม่ทำงาน',
          desc: 'เพิ่มปุ่มสลับเปิด/ปิดระบบคิวหน่วงเวลาสมัครไว้บนแถบเครื่องมือหน้าหลักและในหน้าตั้งค่าสมัครเมล (ตั้งค่าเริ่มต้นเป็น "ปิด" เพื่อให้บอทไล่สมัครต่อเนื่องได้ทันทีโดยไม่รอ Delay 1–30 นาที และเมื่อต้องการลดความเสี่ยงสามารถกดเปิดและปรับจำนวนจอต่อรอบ/เวลาพักสุ่มเองได้ตลอดเวลา) พร้อมแก้ไขปัญหาที่ทำให้บางหน้าจอค้างอยู่หน้าสมัครสมาชิกแบบช่องว่างๆ หรือกดปุ่ม "⚡ สมัครเลย" แล้วสัญญาณหายกลางทางจนไม่เริ่มสมัคร',
          img: 'assets/updates/ui_v2367_register_queue_toggle_and_fix.svg',
          mockupHtml: `
            <div style="display:flex;flex-direction:column;gap:8px;font-family:'Prompt',sans-serif;">
              <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;">
                <span style="padding:4px 10px;border-radius:8px;background:rgba(16,185,129,0.22);border:1px solid rgba(52,211,153,0.6);color:#6ee7b7;font-size:11px;font-weight:800;">⚡ คิวหน่วงสมัคร: ปิด (สมัครต่อเนื่อง)</span>
                <span style="font-size:10.5px;color:#94a3b8;font-weight:700;">⇄ สลับ 1 คลิก ⇄</span>
                <span style="padding:4px 10px;border-radius:8px;background:rgba(245,158,11,0.2);border:1px solid rgba(251,191,36,0.55);color:#fde68a;font-size:11px;font-weight:800;">⏳ คิวหน่วงสมัคร: เปิด (1–3 จอ / 1–30 น.)</span>
              </div>
              <div style="display:grid;grid-template-columns:1fr 1fr;gap:7px;">
                <div style="background:rgba(6,78,59,0.32);border:1px solid rgba(52,211,153,0.5);border-radius:9px;padding:7px 9px;">
                  <div style="font-size:10.5px;font-weight:800;color:#6ee7b7;">⚡ ปิดคิว (ค่าเริ่มต้น):</div>
                  <div style="font-size:10px;color:#d1fae5;margin-top:3px;">• ไล่สมัครต่อเนื่องทุกจอทันที ไม่รอหน่วงเวลา<br>• ปิดคิวตอนมีจอรออยู่ ➔ ปลดล็อกสมัครทันที</div>
                </div>
                <div style="background:rgba(30,27,75,0.45);border:1px solid rgba(129,140,248,0.5);border-radius:9px;padding:7px 9px;">
                  <div style="font-size:10.5px;font-weight:800;color:#c7d2fe;">🛠️ แก้หน้าสมัครค้าง 100%:</div>
                  <div style="font-size:10px;color:#e0e7ff;margin-top:3px;">• กด "⚡ สมัครเลย" ทำงานทันทีไม่หลุด<br>• แสดงสาเหตุจริงบนจอเกม + ทำงานเร็วขึ้นหลายเท่า</div>
                </div>
              </div>
            </div>
          `
        }
      ],
      features: [
        '⚡ เพิ่มปุ่มเปิด/ปิด "คิวหน่วงสมัคร" บนแถบเครื่องมือหน้าหลัก (คลิกสลับได้ทันที 1 คลิก): ค่าเริ่มต้นเป็น "ปิด (สมัครต่อเนื่อง)" ทำให้บอทไล่สมัครทุกจอที่เปิดอยู่ต่อเนื่องทันทีโดยไม่รอหน่วงเวลา 1–30 นาที และหากกดปิดขณะมีจอกำลังรอคิวอยู่ ระบบจะปลดล็อกให้สมัครทันทีทุกจอ',
        '⚙️ ปรับแต่งรอบคิวหน่วงเวลาได้อิสระในหน้า "ตั้งค่าสมัครเมล": เมื่อต้องการเปิดโหมดทยอยสมัคร สามารถกำหนดจำนวนจอต่อรอบ (เช่น 1–3 จอ) และช่วงเวลาสุ่มพัก (เช่น 1–30 นาที) พร้อมปุ่ม "⚡ สมัครทุกจอที่รออยู่ทันที" สำหรับปล่อยคิวทั้งหมดในคลิกเดียว',
        '🚀 เร่งความเร็วการตรวจจับและส่งข้อมูลสมัครเข้าจอเกมหลายเท่า: ข้ามจอที่ไม่ได้เปิดอยู่และส่งข้อมูลให้หลายจอพร้อมกันได้ ทำให้จอที่กำลังรอสมัครไม่ต้องรอคิวจากจอที่ปิดอยู่หรือจอที่กำลังโหลดช้า'
      ],
      fixes: [
        '🛠️ แก้ไขบั๊กกดปุ่ม "⚡ สมัครเลย" บนหน้าต่างคิวในจอเกมแล้วคำสั่งหายกลางทาง: รับคำสั่งลัดคิวทันทีจากทุกช่องทาง เปิดระบบล็อกอินอัตโนมัติให้พร้อม และลองส่งข้อมูลซ้ำให้อัตโนมัติหากจังหวะนั้นหน้าเกมกำลังโหลดอยู่',
        '🔧 แก้ไขบั๊กหน้าจอสมัครสมาชิกค้างที่ข้อความ "รอรับข้อมูล ID / Password" ตลอดเวลา: แยกแยะบัญชีผู้เยี่ยมชมชั่วคราวออกจากบัญชีจริงอย่างแม่นยำ เพื่อไม่ให้ระบบเข้าใจผิดว่ามีไอดีอยู่แล้วจนไม่ยอมส่งคำสั่งสมัคร',
        '💬 แสดงสถานะและสาเหตุการรอที่แท้จริงบนหน้าจอบอทในเกมทันที (เช่น รอจับคู่แยก IP, รอเซสชันสมัครเมล หรือกำลังลัดคิวสมัคร) แทนการค้างข้อความรอรับ ID/Password แบบไม่รู้สาเหตุ',
        '⏱️ แก้ไขบั๊กคิวหน่วงเวลาตอนเปิดใช้งานไม่ให้บวกเวลาพักรอบใหม่ซ้ำซ้อนหลังจบรอบ และลดเวลาปลดล็อกช่องค้างจาก 10 นาทีเหลือ 4 นาที'
      ]
    },
    {
      version: 'v2.3.66',
      date: '2026-12-01 10:45',
      type: 'major',
      title: 'อัปเกรดระบบ Renew ตัวละคร — เช็กของราคาแพงจากราคาตลาดจริงแล้วฝากเข้าคลังร่วมไอดีอัตโนมัติก่อนลบตัวเก่าหรือสร้างตัวใหม่ + ระบบป้องกันของแพงสูญหายสำหรับไอดีฟรีและคลังเต็ม',
      badge: 'RENEW VAULT SAVER · LIVE MARKET SCAN · RUNES & CARDS · FREE ACCOUNT SHIELD',
      uiPreviews: [
        {
          label: 'หน้าต่าง Renew พร้อมระบบสแกนของแพงจากราคาตลาดจริงก่อนยืนยัน + ฝากคลังร่วมอัตโนมัติที่ลุงโคโค่ และระบบกันลบตัวเก่าเมื่อฝากไม่ได้',
          title: 'สแกนรูน การ์ด อุปกรณ์แพง และเหรียญไม่ผูกตัว ➔ ฝากเข้าคลังร่วมไอดีอัตโนมัติก่อน Renew (ทั้งแบบลบตัวเก่าและแบบสร้างตัวใหม่)',
          desc: 'ก่อนที่ระบบจะออกจากโลกไปสร้างตัวละครใหม่หรือลบตัวละครเก่า (รองรับทั้งการกด Renew เองรายจอ และระบบ Auto Renew อัตโนมัติ) ตัวละครปัจจุบันจะสแกนกระเป๋าและของที่สวมใส่อยู่ทั้งหมดพร้อมเช็กราคาซื้อขายล่าสุดจากตลาดกลางจริง (ทั้งรูน, การ์ด, อุปกรณ์ตีบวก/ฝังการ์ด, สัตว์เลี้ยง, แฟชั่นซ้ำ, วัตถุดิบราคาแพง และเหรียญไม่ผูกตัว) จากนั้นวาร์ปกลับค่ายไปหา NPC ลุงโคโค่ ถอดของแพงที่ใส่อยู่ และเรียงฝากเข้าคลังร่วมไอดีตั้งแต่ชิ้นที่แพงที่สุดก่อนทันที พร้อมแสดงรายการของแพงที่ตรวจพบให้ดูสดๆ ในหน้าต่างกด Renew ก่อนยืนยัน และหากเป็นไอดีฟรี (ที่เกมไม่อนุญาตให้ฝากคลังร่วม) หรือคลังร่วมเต็ม ระบบจะป้องกันไม่ให้เผลอลบตัวเก่าที่มีของแพงทิ้งโดยอัตโนมัติ',
          img: 'assets/updates/ui_v2366_renew_vault_saver.svg',
          mockupHtml: `
            <div style="display:flex;flex-direction:column;gap:8px;font-family:'Prompt',sans-serif;">
              <div style="display:flex;align-items:center;justify-content:space-between;gap:6px;flex-wrap:wrap;background:rgba(120,53,15,0.28);border:1px solid rgba(251,191,36,0.52);border-radius:9px;padding:7px 10px;">
                <span style="font-size:11px;font-weight:800;color:#fef3c7;">🏦 เช็กของราคาแพง &amp; ฝากเข้าคลังร่วมก่อน Renew</span>
                <span style="font-size:10px;font-weight:800;color:#6ee7b7;background:rgba(16,185,129,0.22);border:1px solid rgba(52,211,153,0.5);padding:2px 8px;border-radius:999px;">เกณฑ์ ≥ 10,000 g</span>
              </div>
              <div style="display:grid;grid-template-columns:1fr 1fr;gap:7px;">
                <div style="background:rgba(30,27,75,0.45);border:1px solid rgba(129,140,248,0.5);border-radius:9px;padding:7px 9px;">
                  <div style="font-size:10.5px;font-weight:800;color:#e0e7ff;">🔍 สแกนสดจากราคาตลาดจริง:</div>
                  <div style="font-size:10px;color:#fde68a;margin-top:3px;">• 🔮 รูนขยาย I +6.5% (~189,999g)<br>• 🃏 การ์ดมอนสเตอร์ (~18,500g)<br>• 🪙 เหรียญไม่ผูกตัว (42,100g)</div>
                </div>
                <div style="background:rgba(6,78,59,0.34);border:1px solid rgba(52,211,153,0.55);border-radius:9px;padding:7px 9px;">
                  <div style="font-size:10.5px;font-weight:800;color:#6ee7b7;">🛡️ ฝากคลังร่วม + กันของหาย:</div>
                  <div style="font-size:10px;color:#d1fae5;margin-top:3px;">• วาร์ปหาลุงโคโค่ เรียงฝากชิ้นแพงสุดก่อน<br>• ไอดีฟรี/คลังเต็ม ➔ เก็บตัวเก่าไว้ไม่ลบ!</div>
                </div>
              </div>
            </div>
          `
        }
      ],
      features: [
        '🏦 ฝากของแพงเข้าคลังร่วมไอดีอัตโนมัติก่อน Renew ทุกโหมด: ทำงานทันทีก่อนออกจากโลกทั้งกรณี "ลบตัวเก่าแล้วสร้างตัวใหม่" และ "สร้างตัวใหม่เพิ่มเลย" รองรับครบทั้งการกด Renew รายจอและระบบ Auto Renew อัตโนมัติ',
        '📈 เช็กราคาตลาดกลางจริงครบทุกหมวดหมู่: สแกนรูน (ทุกเม็ดในกระเป๋ารูน), การ์ดทุกใบ, อุปกรณ์ในกระเป๋าและอุปกรณ์แพงที่สวมใส่อยู่ (เช่น +5 ขึ้นไป / ฝังการ์ด / ระดับตำนาน), สัตว์เลี้ยง, แฟชั่นซ้ำ, วัตถุดิบราคาแพง และเหรียญไม่ผูกตัว โดยดึงราคาซื้อขายจริงจากตลาดกลางมาเทียบกับเกณฑ์ที่ตั้งไว้ (ค่าเริ่มต้น 10,000g)',
        '⚡ เรียงฝากชิ้นที่แพงที่สุดก่อน + ถอดของสวมใส่อัตโนมัติ: วาร์ปกลับค่ายเดินไปหาลุงโคโค่ ถอดอุปกรณ์ราคาแพงที่ใส่อยู่ แล้วฝากเข้าคลังร่วมไอดีเรียงจากมูลค่าสูงสุดลงมา พร้อมโอนเหรียญไม่ผูกตัวทั้งหมดเข้าคลังร่วมให้เรียบร้อยก่อนออกจากโลก',
        '🔍 แสดงรายการของแพงแบบสดๆ ในหน้าต่างกด Renew: เมื่อเปิดหน้าต่าง Renew รายจอ ระบบจะสแกนกระเป๋าให้เห็นทันทีว่าตัวนี้มีรูน การ์ด ของแพง หรือเหรียญเท่าไหร่ที่จะถูกฝาก พร้อมปุ่มเลือกเกณฑ์ราคาด่วน (5K / 10K / 50K / 100K) และสถานะความพร้อมคลังร่วม',
        '🛡️ ระบบป้องกันของแพงหายสำหรับไอดีฟรีและคลังเต็ม: หากเป็นไอดีที่ไม่มี Premium (ซึ่งเกมไม่อนุญาตให้ฝากเข้าคลังร่วม) หรือคลังร่วมเต็มจนมีของแพงตกค้าง ระบบจะช่วยปกป้องตัวละครเก่าไม่ให้ถูกลบทิ้ง — ถ้ายังมีช่องว่างจะสร้างตัวใหม่โดยเก็บตัวเก่าไว้ และถ้าช่องเต็ม 3/3 แล้วจะหยุดการลบพร้อมแจ้งเตือนให้ผู้เล่นมาจัดการก่อน',
        '⚙️ ตั้งค่าแยกได้ครบในหน้า Auto Renew: กำหนดเปิด/ปิดระบบฝากของแพง, ตั้งเกณฑ์ราคาขั้นต่ำ, เลือกฝากการ์ดและรูนหายากทุกชิ้น, เลือกฝากเหรียญไม่ผูกตัว และเปิด/ปิดเกราะกันลบตัวเก่าได้ตามต้องการ'
      ],
      fixes: [
        '⏱️ ขยายเวลารอการทำงานของระบบ Renew จาก 3 นาทีเป็น 4 นาที เพื่อให้มีเวลาเพียงพอสำหรับขั้นตอนการวาร์ปกลับค่าย เดินหาลุงโคโค่ สแกนราคาตลาด และทยอยฝากของแพงหลายชิ้นเข้าคลังร่วมอย่างครบถ้วนไม่ติดหมดเวลาก่อน',
        '✨ ปรับให้การสุ่มชื่อตัวละครตอน Renew ใช้ชุดชื่อภาษาอังกฤษและภาษาไทยที่เป็นธรรมชาติเหมือนผู้เล่นจริงเช่นเดียวกับระบบสมัครใหม่'
      ]
    },
    {
      version: 'v2.3.65',
      date: '2026-12-01 10:20',
      type: 'major',
      title: 'อัปเกรด "🛡️ Newรวมเงิน (Beta)" — เพิ่มแผงภาพรวมสรุป "เงินที่ได้สุทธิ · ภาษีตลาดที่เสียทั้งหมด · ของที่ซื้อแบบสุ่ม" แยกตามตัวรับ + ปรับปรุงความเนียนและความเสถียร 5 จุดจากการใช้งานจริง',
      badge: 'NEWรวมเงิน (BETA) · TAX & NET OVERVIEW · DECOY HISTORY · SMART SLOT CANCEL · CONCURRENT LOCK',
      uiPreviews: [
        {
          label: 'แผงภาพรวมสรุปยอดเงินสุทธิ ภาษีตลาดที่เสียทั้งหมด รายการของที่ซื้อแบบสุ่ม แถบสัดส่วน และตารางแยกตามตัวรับเงิน พร้อมอัปเกรดความเสถียร 5 จุด',
          title: 'ดูภาพรวม "เงินสุทธิ vs ภาษีตลาด vs ของที่ซื้อสุ่ม" ครบจบในหน้าเดียว + ปรับความเนียนและลดต้นทุนมัดจำ 2% อัตโนมัติ',
          desc: 'เพิ่มการ์ดสรุปภาพรวมแบบเรียลไทม์บนหน้า "🛡️ Newรวมเงิน (Beta)" แสดงตัวเลขเด่นชัดทั้ง เงินที่ได้สุทธิทั้งหมด, ภาษีตลาดที่เสียทั้งหมด, จำนวนและยอดซื้อของสุ่มทั้งหมด, ต้นทุนรวม พร้อมแถบสัดส่วนสีแยกชัดเจน และ 3 แท็บย่อยสำหรับดูยอดแยกตามตัวรับเงินแต่ละตัว, รายการของที่ซื้อแบบสุ่มพร้อมชื่อภาษาไทยและผู้ขาย, และประวัติการโอนอาวุธทั้งหมด นอกจากนี้ยังปรับปรุงจุดสำคัญ 5 จุดจากการทดสอบจริง ทั้งการจัดลำดับยกเลิกของหมดเวลา/ของถูกสุดก่อนเมื่อช่องตลาดเต็ม, กัน 2 คิวชนกันที่ตัวรับตัวเดียวกัน, สุ่มซื้อของพรางตัวในช่วงราคาสมจริง 300–2,500g, กรองชื่อเซิร์ฟเวอร์จริงให้แม่นยำ และเพิ่มระบบลองรับจดหมายซ้ำอัตโนมัติ',
          img: 'assets/updates/ui_v2365_stealth_overview_and_fixes.svg',
          mockupHtml: `
            <div style="display:flex;flex-direction:column;gap:8px;font-family:'Prompt',sans-serif;">
              <div style="display:grid;grid-template-columns:1fr 1fr 1fr;gap:6px;">
                <div style="background:rgba(6,78,59,0.34);border:1px solid rgba(52,211,153,0.55);border-radius:8px;padding:7px 9px;">
                  <div style="font-size:10px;color:#a7f3d0;font-weight:700;">💰 เงินที่ได้สุทธิทั้งหมด</div>
                  <div style="font-size:13px;color:#6ee7b7;font-weight:900;font-family:monospace;">+1,339,807 g</div>
                </div>
                <div style="background:rgba(127,29,29,0.28);border:1px solid rgba(248,113,113,0.52);border-radius:8px;padding:7px 9px;">
                  <div style="font-size:10px;color:#fecaca;font-weight:700;">🧾 ภาษีที่เสียทั้งหมด</div>
                  <div style="font-size:13px;color:#fca5a5;font-weight:900;font-family:monospace;">-236,436 g</div>
                </div>
                <div style="background:rgba(120,53,15,0.32);border:1px solid rgba(251,191,36,0.5);border-radius:8px;padding:7px 9px;">
                  <div style="font-size:10px;color:#fef3c7;font-weight:700;">🎭 ของที่ซื้อแบบสุ่ม</div>
                  <div style="font-size:13px;color:#fde68a;font-weight:900;font-family:monospace;">45 ชิ้น · 28,450 g</div>
                </div>
              </div>
              <div style="height:8px;border-radius:999px;overflow:hidden;display:flex;background:rgba(148,163,184,0.18);">
                <div style="width:83%;background:#10b981;"></div>
                <div style="width:15%;background:#ef4444;"></div>
                <div style="width:2%;background:#f59e0b;"></div>
              </div>
            </div>
          `
        }
      ],
      features: [
        '📊 เพิ่มแผง "ภาพรวมสรุปยอด" ด้านบนสุดของหน้า Newรวมเงิน (Beta): แสดงครบทั้ง เงินที่ได้สุทธิทั้งหมด (พร้อม % ประสิทธิภาพสุทธิ), ภาษีตลาดกลางที่เสียทั้งหมด, ยอดและจำนวนของที่ซื้อแบบสุ่มทั้งหมด และต้นทุนรวม พร้อมแถบสัดส่วนสีอ่านง่ายในพริบตา',
        '👑 แท็บสรุปยอดแยกตามตัวรับเงินแต่ละตัว: ดูได้ทันทีว่าตัวรับแต่ละตัวรับไปแล้วกี่ครั้ง ยอดตั้งขายเท่าไหร่ เสียภาษีเท่าไหร่ ได้เงินสุทธิเท่าไหร่ และคิดเป็นกี่ % ของยอดรวม พร้อมปุ่มรีเซ็ตยอดสะสมเมื่อต้องการเริ่มนับรอบใหม่',
        '🎭 แท็บรายการของที่ซื้อแบบสุ่ม: บันทึกและแสดงรายละเอียดทุกชิ้นที่ตัวเด็กสุ่มซื้อพรางตัว (เวลา, ตัวเด็กที่ซื้อ, ชื่อไอเทมภาษาไทย, จำนวน, ราคาที่จ่าย และชื่อผู้ขาย) พร้อมค่าเฉลี่ยราคาต่อชิ้น',
        '💸 จัดลำดับการยกเลิกของเก่าเมื่อช่องตลาดตัวรับเต็มอย่างฉลาด: เลือกยกเลิกของที่หมดเวลาแล้วก่อน ตามด้วยรายการที่ราคารวมถูกที่สุดก่อน เพื่อหลีกเลี่ยงการไปยกเลิกรูนหรือการ์ดราคาหลักแสนและลดการเสียค่ามัดจำ 2% โดยไม่จำเป็น',
        '🎭 ปรับระบบซื้อสุ่มพรางตัวให้สมจริงยิ่งขึ้น: สุ่มช่วงราคาให้กระจายระหว่าง 300g–2,500g และซื้อแบบคละจำนวนอย่างเป็นธรรมชาติ แทนที่จะกวาดเฉพาะของราคาถูกสุด 50–100g อย่างเดียว'
      ],
      fixes: [
        '🔒 ป้องกัน 2 คิวพร้อมกันเรียกใช้งานตัวรับเงินตัวเดียวกันในวินาทีเดียวกัน: หากตัวรับกำลังติดคิวอีกตัวอยู่ คิวถัดไปจะหน่วงรออัตโนมัติ 7–14 วินาทีแทนการชนกันหรือข้ามขั้นตอน',
        '🧪 แก้ไขการแสดงชื่อยาในตลาดกลางให้แสดงเป็นชื่อยาภาษาไทยแท้ (เช่น ยาฟ้าขวดกลาง, ยาแดงขวดใหญ่) แทนรหัสภาษาอังกฤษ',
        '🌐 คัดกรองชื่อเซิร์ฟเวอร์ให้แม่นยำขึ้น ป้องกันกรณีชื่อเซิร์ฟเวอร์หลุดเป็นชื่อโดเมนชั่วคราวตอนตัวละครเพิ่งเข้าเกม',
        '📬 เพิ่มระบบลองรับเงินจากจดหมายซ้ำอัตโนมัติ (สูงสุด 3 รอบ) หากจังหวะครบเวลารับจดหมายตัวรับกำลังติดภารกิจอื่นอยู่ พร้อมอ่านยอดรับเงินจริงมาบันทึกครบถ้วน'
      ]
    },
    {
      version: 'v2.3.64',
      date: '2026-12-01 09:40',
      type: 'major',
      title: 'อัปเกรด "🛡️ Newรวมเงิน (Beta)" — เพิ่มปุ่มเลือกตัวรับเงินและรายชื่อตัวรับไว้ด้านบนสุด + เปิดระบบออโต้ค้างไว้จนกว่าจะปิด + เริ่มทำงานเมื่อกด Start Bot + ตัวรับยกเลิกของเก่าทิ้งอัตโนมัติเมื่อช่องตลาดเต็ม',
      badge: 'NEWรวมเงิน (BETA) · TOP RECEIVER PICKER · PERSISTENT AUTO · START BOT GATE · AUTO-CANCEL FULL SLOTS',
      uiPreviews: [
        {
          label: 'ปุ่มเลือกตัวรับเงินจากแถบด้านบน + แถบรายชื่อตัวรับเงินด้านบนสุด + ระบบเปิดออโต้ค้างไว้รอ Start Bot และยกเลิกของเก่าอัตโนมัติเมื่อช่องเต็ม',
          title: 'เลือกตัวรับจากแถบด้านบนได้เลย (ขึ้นโชว์ด้านบนสุด) · เปิดออโต้ทิ้งไว้ยาวๆ ทำงานเมื่อกด Start Bot · ช่องตลาดเต็มยกเลิกของเก่าก่อนทันที',
          desc: 'ปรับปรุงหน้าจอ "🛡️ Newรวมเงิน (Beta)" ให้ใช้งานง่ายและลื่นไหลยิ่งขึ้น: เพิ่มปุ่ม "👑 + เลือกตัวรับเงิน" ไว้บนแถบควบคุมด้านบนสุด (ค้นหา/กรองตามเซิร์ฟเวอร์และคลิกเพิ่มได้ทันที ไม่ต้องไล่ติ๊กด้านล่าง) พร้อมแสดงรายชื่อตัวรับเงินทั้งหมดไว้ด้านบนสุดให้ดูและนำออกได้ในคลิกเดียว เมื่อกดเปิดระบบออโต้ ระบบจะจำสถานะเปิดค้างไว้และทำงานอัตโนมัติต่อเนื่องจนกว่าจะกดปิดเอง โดยจะเริ่มทำงานเฉพาะเมื่อกด Start Bot แล้วเท่านั้น นอกจากนี้หากช่องวางขายตลาดกลางของตัวรับเงินเต็ม ระบบจะยกเลิกรายการเก่าหรือของหมดเวลาออกให้อัตโนมัติก่อนวางขายอาวุธทันที',
          img: 'assets/updates/ui_v2364_stealth_consolidate_ux_auto.svg',
          mockupHtml: `
            <div style="display:flex;flex-direction:column;gap:8px;font-family:'Prompt',sans-serif;">
              <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;">
                <span style="padding:4px 10px;border-radius:8px;background:linear-gradient(135deg,#10b981,#059669);color:#fff;font-size:11px;font-weight:800;">🚀 เปิดระบบออโต้ค้างไว้</span>
                <span style="padding:4px 10px;border-radius:8px;background:linear-gradient(135deg,#6366f1,#7c3aed);color:#fff;font-size:11px;font-weight:800;border:1px solid #a5b4fc;">👑 + เลือกตัวรับเงิน (3)</span>
                <span style="padding:4px 10px;border-radius:8px;background:rgba(245,158,11,0.2);color:#fde68a;font-size:10.5px;font-weight:800;border:1px solid rgba(251,191,36,0.45);">🤖 เริ่มทำงานเมื่อกด Start Bot</span>
              </div>
              <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;">
                <div style="background:rgba(30,27,75,0.48);border:1px solid rgba(129,140,248,0.5);border-radius:9px;padding:8px 10px;">
                  <div style="font-size:11px;font-weight:800;color:#c7d2fe;">👑 เลือกตัวรับจากแถบด้านบน:</div>
                  <div style="font-size:10px;color:#e0e7ff;margin-top:3px;">• กดเลือกและค้นหาตัวรับได้ทันที ไม่ต้องเลื่อนไล่ติ๊ก<br>• แสดงการ์ดรายชื่อตัวรับทั้งหมดไว้ด้านบนสุดพร้อมปุ่ม ✕ นำออก</div>
                </div>
                <div style="background:rgba(6,78,59,0.34);border:1px solid rgba(52,211,153,0.55);border-radius:9px;padding:8px 10px;">
                  <div style="font-size:11px;font-weight:800;color:#6ee7b7;">🤖 ออโต้ค้างไว้ + เคลียร์ช่องตลาดเต็ม:</div>
                  <div style="font-size:10px;color:#d1fae5;margin-top:3px;">• เปิดทิ้งไว้ทำงานออโต้จนกว่าจะปิด (จำค่าแม้รีสตาร์ตโปรแกรม)<br>• ทำงานเมื่อกด Start Bot · ช่องตลาดตัวรับเต็มยกเลิกของเก่าก่อนทันที</div>
                </div>
              </div>
            </div>
          `
        }
      ],
      features: [
        '👑 เพิ่มปุ่ม "👑 + เลือกตัวรับเงิน" บนแถบควบคุมด้านบนสุดของหน้า "Newรวมเงิน (Beta)": กดเปิดหน้าต่างค้นหาชื่อตัวละคร กรองตามเซิร์ฟเวอร์หรือสถานะออนไลน์ แล้วคลิกเพิ่มเป็นตัวรับเงินได้ทันทีโดยไม่ต้องเลื่อนลงไปไล่ติ๊กด้านล่าง',
        '📋 แสดงรายชื่อตัวรับเงินที่เลือกไว้ด้านบนสุดทันที: โชว์การ์ดตัวรับเงินทั้งหมดพร้อมชื่อตัวละคร เซิร์ฟเวอร์ ยอดเงิน สถานะ VIP/Free และปุ่ม ✕ นำออกในคลิกเดียว พร้อมช่องค้นหาและปุ่ม 👑 ยกตัวเด็กขึ้นเป็นตัวรับในตารางด้านล่าง',
        '♾️ เปิดระบบออโต้ทิ้งไว้ได้ยาวๆ จนกว่าจะกดปิด: ระบบจะจดจำสถานะเปิดใช้งานไว้ตลอด (ไม่ปิดตัวเองเมื่อจบรอบหรือเมื่อเปิดโปรแกรมใหม่) และคอยเฝ้าจัดคิวทยอยโยกเงินให้ต่อเนื่องจนกว่าผู้ใช้จะกดปิดเอง',
        '🤖 เริ่มทำงานเฉพาะเมื่อกด Start Bot แล้วเท่านั้น: หากเปิดระบบออโต้ค้างไว้แต่ยังไม่ได้กด Start Bot ระบบจะขึ้นสถานะ "🟡 เปิดออโต้ค้างไว้แล้ว · รอกด Start Bot" และจะเริ่มดึงตัวเด็กเข้าคิวให้อัตโนมัติทันทีที่กด Start Bot (และหากกด Stop Bot ตัวนั้น ระบบจะไม่ดึงไปตลาด)',
        '🗑️ ตัวรับเงินยกเลิกของเก่าทิ้งให้อัตโนมัติเมื่อช่องตลาดเต็ม: ก่อนวางขายอาวุธ หากช่องวางขายตลาดกลางของตัวรับเงินเต็ม (3/3 หรือ 20/20) ระบบจะเลือกรายการที่หมดเวลาหรือรายการเก่าที่สุดออกให้ก่อนอัตโนมัติ (โดยไม่แตะต้องรายการที่คิวอื่นกำลังรอซื้ออยู่) แล้วลงขายต่อได้ทันทีไม่สะดุด'
      ],
      fixes: [
        '🔧 แก้ปัญหาเดิมที่เมื่อช่องวางขายของตัวรับเงินเต็ม ระบบจะข้ามรอบไปเฉยๆ ให้ยกเลิกของเก่าเพื่อเปิดช่องว่างแล้วดำเนินการต่อจนสำเร็จแทน',
        '🔄 แก้ปัญหาเปิดโปรแกรมใหม่แล้วสถานะเปิดระบบออโต้ถูกสลับกลับเป็นปิด ให้จดจำสถานะเดิมที่ผู้ใช้ตั้งไว้เสมอ'
      ]
    },
    {
      version: 'v2.3.63',
      date: '2026-12-01 01:50',
      type: 'major',
      title: 'ยกเครื่องระบบสุ่มชื่อตัวละครตอนสมัครใหม่ — สมจริงเหมือนผู้เล่นตัวจริง 100% ไร้เลขสุ่มต่อท้าย (DarkLord, ShadowReign, คมดาบราตรี, หมูกรอบ, พรีสสายทุบ) พร้อมระบบเช็คชื่อว่างบนเซิร์ฟเวอร์อัตโนมัติ',
      badge: 'AUTHENTIC CHAR NAMES · 10,000+ ENGLISH & THAI POOL · ZERO RANDOM DIGITS · BOT v2.3.100',
      uiPreviews: [
        {
          label: 'อัปเกรดคลังชื่อตัวละครใหม่กว่า 10,000+ รูปแบบ — ทั้งชื่ออังกฤษแนว RPG/แฟนตาซี/อนิเมะ และชื่อไทยสายเท่ สายฮา ของกิน ชื่อเล่นจริง พร้อมเช็คชื่อว่างบนเซิร์ฟเวอร์อัตโนมัติ',
          title: 'เปลี่ยนจากชื่อแบบ "คำอังกฤษ + ตัวเลขสุ่ม" เป็นชื่อเกมเมอร์ตัวจริงที่มีเอกลักษณ์ทั้งไทยและอังกฤษ',
          desc: 'ยกเลิกรูปแบบชื่อเดิมที่ลงท้ายด้วยตัวเลขสุ่มดูออกง่ายทั้งหมด และเปลี่ยนมาใช้คลังชื่อที่คนเล่นเกม MMORPG นิยมใช้จริงกว่า 10,000+ รูปแบบ ครบทุกสไตล์ ทั้งสายอังกฤษ RPG เท่ๆ (เช่น DarkLord, ShadowReign, BloodRaven, CrimsonEdge), สายแฟนตาซีและอนิเมะ (เช่น Noctis, KuroKaze, Masamune, Jinwoo), สายไทยเท่ (เช่น อัศวินทมิฬ, คมดาบราตรี), สายฮาเกมเมอร์ (เช่น พรีสสายทุบ, ฮีลไม่ทัน, ตีบวกแตกอีก), สายของกินและน่ารัก (เช่น ชานมไข่มุก, หมูกรอบ) รวมถึงชื่อเล่นคนไทยสมจริง (เช่น พี่บาสสายฟาร์ม, น้องมิ้นท์, RealBank) พร้อมระบบตรวจเช็คชื่อว่างบนเซิร์ฟเวอร์จริงแบบชุดเดียวอัตโนมัติในตอนสร้างตัวละคร',
          img: 'assets/updates/ui_v2363_authentic_char_names.svg',
          mockupHtml: `
            <div style="display:flex;flex-direction:column;gap:8px;font-family:'Prompt',sans-serif;">
              <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;">
                <div style="background:rgba(127,29,29,0.28);border:1px solid rgba(248,113,113,0.48);border-radius:9px;padding:8px 10px;">
                  <div style="font-size:11px;font-weight:800;color:#fca5a5;">❌ แบบเดิม (ดูเหมือนบอท):</div>
                  <div style="font-size:10px;color:#fecaca;margin-top:3px;">Shadow47 · PixelBow33 · ราชันย์57 · BankPro82<br>ต่อท้ายตัวเลข 2 หลักสุ่มดูออกง่าย</div>
                </div>
                <div style="background:rgba(6,78,59,0.34);border:1px solid rgba(52,211,153,0.55);border-radius:9px;padding:8px 10px;">
                  <div style="font-size:11px;font-weight:800;color:#6ee7b7;">✅ แบบใหม่ (10,000+ ชื่อสมจริง):</div>
                  <div style="font-size:10px;color:#d1fae5;margin-top:3px;">DarkLord · ShadowReign · KuroKaze · คมดาบราตรี<br>พรีสสายทุบ · ชานมไข่มุก · พี่บาสสายฟาร์ม (ไร้เลขต่อท้าย)</div>
                </div>
              </div>
            </div>
          `
        }
      ],
      features: [
        '🎭 ยกเครื่องระบบตั้งชื่อตัวละครตอนสมัครใหม่ทั้งหมด: ยกเลิกการต่อตัวเลขสุ่มท้ายชื่อ (เช่น Shadow47, ราชันย์57) ให้กลายเป็นชื่อเกมเมอร์สมจริงที่มีเอกลักษณ์เหมือนคนเล่นจริงสมัครเอง',
        '⚔️ คลังชื่อภาษาอังกฤษแนว RPG, แฟนตาซี และอนิเมะกว่า 8,500+ รูปแบบ: เช่น DarkLord, ShadowReign, BloodRaven, CrimsonEdge, NightBlade, Noctis, Zephyrus, KuroKaze, Masamune, Jinwoo, Shinigami และคำผสมแนว MMORPG คลาสสิกอีกมากมาย',
        '🇹🇭 คลังชื่อภาษาไทยยอดนิยมครบทุกสไตล์กว่า 2,000+ รูปแบบ: ทั้งชื่อไทยสายเท่ (อัศวินทมิฬ, คมดาบราตรี, ราชันย์เงา), สายฮาเกมเมอร์ (พรีสสายทุบ, ฮีลไม่ทัน, ตีบวกแตกอีก, ยืนงงในดงมอน), สายของกิน/น่ารัก (หมูกรอบ, ชานมไข่มุก, ต้าวแมวส้ม) และชื่อเล่นคนไทย (พี่บาสสายฟาร์ม, น้องมิ้นท์, เฮียแบงค์, RealBank)',
        '⚡ ระบบตรวจชื่อว่างบนเซิร์ฟเวอร์อัตโนมัติตอนสร้างตัวละคร: สุ่มชุดชื่อหลายชื่อและเช็คชื่อที่ว่างจริงบนเซิร์ฟเวอร์ในรอบเดียว ทำให้ได้ชื่อเท่ๆ ที่ไม่ซ้ำใครทันทีโดยไม่ต้องเติมตัวเลขสุ่มต่อท้าย',
        '🔄 ปรับปรุงระบบรีนิวตัวละคร (สร้างตัวใหม่แทนตัวเดิม) ให้ใช้ชื่อตัวละครสไตล์สมจริงไร้ตัวเลขต่อท้ายเช่นเดียวกันทุกจุด'
      ],
      fixes: [
        '✨ แก้ไขต้นตอที่ทำให้ตัวละครที่สมัครใหม่ยังคงได้ชื่อภาษาอังกฤษต่อท้ายตัวเลข 2 หลักแม้ระบบสุ่มชื่อฝั่งบอทจะมีชื่อไทยแล้ว ให้ทุกช่องทางการสมัครและการสร้างตัวใช้คลังชื่อสมจริงชุดเดียวกันทั้งหมด'
      ]
    },
    {
      version: 'v2.3.62',
      date: '2026-12-01 01:35',
      type: 'major',
      title: 'อัปเกรดระบบ "💰 ฝากขายเอม" — เพิ่มแถบ "🎯 เทรดตรงให้ลูกค้า (ยืนยัน 2 ชั้น)" ใส่ชื่อตัวละครลูกค้า + Channel ได้เลย สแกนเรดาร์หาลูกค้าต่อเนื่อง พร้อมวางเงินโชว์ก่อน ส่งภาพหน้าจอสดให้พ่อค้ากดยืนยันเทรดจริง',
      badge: 'ฝากขายเอม · DIRECT CUSTOMER TRADE · 2-STAGE CONFIRM · LIVE RADAR & SCREENSHOT',
      uiPreviews: [
        {
          label: 'แถบใหม่ "🎯 เทรดตรงให้ลูกค้า (ยืนยัน 2 ชั้น)" ในหน้าดึงเอมข้ามเครื่อง พร้อมเรดาร์สแกนลูกค้าต่อเนื่อง ข้อมูลตัวถือเงินสด และหน้าจอยืนยันเทรด 2 ชั้นพร้อมภาพหน้าจอสด',
          title: 'เทรดตรงจากตัวฝากขายให้ลูกค้าได้เลย (โชว์เงินก่อน ยังไม่กดยืนยัน ➔ ส่งภาพหน้าจอให้พ่อค้ากดยืนยันอีกรอบ)',
          desc: 'พ่อค้าแม่ค้าสามารถสลับแถบเป็น "🎯 เทรดตรงให้ลูกค้า (ยืนยัน 2 ชั้น)" ในหน้าต่างดึงเอมข้ามเครื่อง กรอกชื่อตัวละครลูกค้าและแชนเนลเป้าหมายได้ทันที ตัวถือเงินจะวาร์ปเข้าค่ายและสแกนเรดาร์หาลูกค้าตลอดเวลา (แม้กำลังรอคูลดาวน์ย้ายแชนเนล หากพ่อค้าแจ้งให้ลูกค้าเดินมาแชนเนลของตัวถือเงินก็จะเทรดทันที) เมื่อเปิดหน้าเทรด ระบบจะวางเงินโชว์บนโต๊ะอย่างเดียวโดยยังไม่กดยืนยัน พร้อมส่งชื่อคู่เทรด ยอดเงินที่วาง สถานะฝั่งลูกค้า และภาพหน้าจอสดจากเครื่องผู้ฝากขายกลับมาให้พ่อค้าตรวจสอบก่อนกดปุ่ม "✅ ยืนยันกดเทรดจริง" อีกรอบเพื่อความปลอดภัยสูงสุด',
          img: 'assets/updates/ui_v2362_stock_money_direct_trade.svg',
          mockupHtml: `
            <div style="display:flex;flex-direction:column;gap:8px;font-family:'Prompt',sans-serif;">
              <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;">
                <div style="background:rgba(12,74,110,0.34);border:1px solid rgba(56,189,248,0.5);border-radius:9px;padding:8px 10px;">
                  <div style="font-size:11px;font-weight:800;color:#7dd3fc;">🎯 สลับโหมดในหน้าดึงเอม:</div>
                  <div style="font-size:10px;color:#e0f2fe;margin-top:3px;">• ใส่ชื่อตัวละครลูกค้า + Channel เป้าหมาย (หรือเว้นว่างใช้ CH ตัวถือเงิน)<br>• โชว์ชื่อตัวถือเงิน &amp; CH สด + ปุ่มคัดลอกส่งลูกค้า + เปลี่ยน CH ระหว่างรอได้</div>
                </div>
                <div style="background:rgba(6,78,59,0.34);border:1px solid rgba(52,211,153,0.55);border-radius:9px;padding:8px 10px;">
                  <div style="font-size:11px;font-weight:800;color:#6ee7b7;">🛡️ ปลอดภัย 2 ชั้น (โชว์เงินก่อน):</div>
                  <div style="font-size:10px;color:#d1fae5;margin-top:3px;">• เทรดแล้ววางเงินโชว์อย่างเดียว ยังไม่กดยืนยัน<br>• ส่งภาพหน้าจอสด + ชื่อคู่เทรด ให้พ่อค้ากด "✅ ยืนยันกดเทรดจริง" อีกรอบ</div>
                </div>
              </div>
            </div>
          `
        }
      ],
      features: [
        '🎯 เพิ่มแถบ "เทรดตรงให้ลูกค้า (ยืนยัน 2 ชั้น)" ในหน้าต่างดึงเอมข้ามเครื่อง: พ่อค้าแม่ค้าสามารถกรอกชื่อตัวละครลูกค้าในเกมและ Channel ที่ลูกค้ารออยู่ เพื่อให้ตัวถือเงินของผู้ฝากขายเดินไปเทรดตรงให้ลูกค้าได้ทันทีโดยไม่ต้องดึงเข้าตัวพ่อค้าก่อน',
        '🧭 แสดงข้อมูลตัวถือเงินสด & เรดาร์สแกนตลอดเวลา: แสดงชื่อตัวละครตัวถือเงิน, เลเวล, แมพ, แชนเนลปัจจุบัน, พิกัด และจำนวนผู้เล่นในค่ายแบบเรียลไทม์ พร้อมปุ่ม "📋 คัดลอกชื่อ & CH ส่งลูกค้า" และปุ่มเปลี่ยนแชนเนลเป้าหมายระหว่างรอได้ทันที',
        '📡 สแกนเรดาร์หาลูกค้าต่อเนื่องแม้ระหว่างรอคูลดาวน์ย้ายแชนเนล: หากตัวถือเงินติดคูลดาวน์ย้าย CH ระบบจะสแกนหาลูกค้าบน CH ปัจจุบันควบคู่ไปด้วยทันที หากพ่อค้าให้ลูกค้าเดินมาหาตัวถือเงินที่ CH ปัจจุบัน หรือลูกค้าเป็นฝ่ายกดขอเทรดมาก่อน บอทจะเดินไปรับเทรดให้ทันทีโดยไม่ต้องรอคูลดาวน์',
        '🛡️ ระบบยืนยันเทรด 2 ชั้นสุดปลอดภัย + ภาพหน้าจอสด: เมื่อเปิดหน้าต่างเทรดกับลูกค้าได้แล้ว ระบบจะวางเงินโชว์บนโต๊ะอย่างเดียวและยังไม่กดยืนยัน พร้อมส่งชื่อคู่เทรดจริง ยอดเงินที่วาง สถานะการกดยืนยันของลูกค้า และภาพหน้าจอสดจากเครื่องผู้ฝากขาย (คลิกขยายเต็มจอและกดรีเฟรชภาพได้) มาให้พ่อค้าตรวจสอบก่อนกดปุ่ม "✅ ยืนยันกดเทรดจริง" หรือ "🛑 ยกเลิก"',
        '📊 บันทึกบัญชีค้างเคลียร์และกราฟยอดขายอัตโนมัติ: เมื่อพ่อค้ากดยืนยันและเทรดสำเร็จ ระบบจะตรวจสอบส่วนต่างยอดเงินจริงของตัวถือเงิน อัปเดตยอดคงเหลือ บันทึกชื่อลูกค้าเข้ากราฟยอดขาย และส่งแจ้งเตือนตัวเลขสีแดงให้ผู้ฝากขายทราบทันทีเหมือนการดึงเอมปกติ'
      ],
      fixes: [
        '🔒 หากลูกค้าปิดหน้าต่างเทรดก่อนที่พ่อค้าจะกดยืนยัน ระบบจะไม่หักยอดและจะวนกลับไปสแกนรอเทรดใหม่ให้อัตโนมัติทันที (และหากพ่อค้ากดยกเลิกจะปิดหน้าต่างเทรดคืนสถานะให้ตัวถือเงินกลับไปฟาร์มต่ออย่างปลอดภัย)'
      ]
    },
    {
      version: 'v2.3.61',
      date: '2026-12-01 01:15',
      type: 'major',
      title: 'เปิดตัวแถบใหม่ "🛡️ Newรวมเงิน (Beta)" ทยอยโอนเงินแบบเนียนผ่านตลาดกลาง + แก้บั๊กหน้าสมัครสมาชิกค้าง/กด "สมัครเลย" ไม่ไป + กู้คืนระบบ Plan Cloud ใช้งานได้ปกติแล้ว',
      badge: 'NEWรวมเงิน (BETA) · STEALTH MARKET FLOW · REGISTRATION FIX · BOT v2.3.99 · CLOUD PLANS RESTORED',
      uiPreviews: [
        {
          label: 'แถบใหม่ "🛡️ Newรวมเงิน (Beta)" ข้างแถบระบบรวมเงิน — เลือกตัวรับได้ไม่จำกัด, สลับซื้อของสุ่มพรางตัว, คำนวณภาษีตลาดอัตโนมัติ และแก้ปัญหาหน้าสมัครสมาชิกค้าง',
          title: 'ทยอยรวมเงินผ่านตลาดกลางแบบเนียน (สลับซื้อของสุ่ม + อาวุธเวลสูงราคาถูก + หน่วง 1–30 นาที) & แก้บั๊กสมัครสมาชิกค้างทุกกรณี',
          desc: 'เพิ่มแถบ "🛡️ Newรวมเงิน (Beta)" ข้างๆ แถบ "💰 ระบบรวมเงิน" ให้เลือกตัวรับเงินกี่ตัวก็ได้ ส่วนตัวละครที่เหลือในเซิร์ฟเดียวกันจะคอยทยอยโอนเงินเมื่อยอดเงินถึงเกณฑ์ที่ตั้งไว้โดยเหลือเงินติดตัวตามกำหนด ระบบจะสลับซื้อของสุ่มราคาถูกจากผู้เล่นอื่น 4–5 ชิ้น คละกับการซื้ออาวุธที่ตัวรับวางขาย (หากตัวรับไม่มีอาวุธจะไปสุ่มหาซื้ออาวุธเลเวลสูงราคาถูกจากตลาดกลางมาวางขายให้เอง) พร้อมคำนวณภาษีและแบ่งยอดสุ่มเลขไม่กลมให้ตัวรับแต่ละตัวอัตโนมัติ ระหว่างรอจังหวะหน่วงเวลานาน บอทจะกลับไปฟาร์มต่อไม่เสียเวลา นอกจากนี้ยังแก้บั๊กหน้าจอสมัครสมาชิกค้างรอรับข้อมูลและค้างหน้าสมัครเมล Outlook พร้อมปรับปรุงปุ่ม "⚡ สมัครเลย" ให้กดติดทันที',
          img: 'assets/updates/ui_v2361_stealth_consolidate_and_reg_fix.svg',
          mockupHtml: `
            <div style="display:flex;flex-direction:column;gap:8px;font-family:'Prompt',sans-serif;">
              <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;">
                <span style="padding:4px 10px;border-radius:8px;background:rgba(30,41,59,0.75);color:#94a3b8;font-size:11px;font-weight:700;">💰 ระบบรวมเงิน</span>
                <span style="padding:4px 12px;border-radius:8px;background:linear-gradient(135deg,#10b981,#059669);color:#fff;font-size:11.5px;font-weight:800;border:1px solid #6ee7b7;">🛡️ Newรวมเงิน <span style="background:rgba(6,78,59,0.65);border-radius:999px;padding:0 6px;font-size:10px;margin-left:3px;">Beta</span></span>
              </div>
              <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;">
                <div style="background:rgba(6,78,59,0.3);border:1px solid rgba(52,211,153,0.48);border-radius:9px;padding:8px 10px;">
                  <div style="font-size:11px;font-weight:800;color:#6ee7b7;">🛡️ Newรวมเงิน (Beta):</div>
                  <div style="font-size:10px;color:#d1fae5;margin-top:3px;">• เลือกตัวรับเงินกี่ตัวก็ได้ + แบ่งยอดแบบสุ่มไม่ลงตัว<br>• สลับซื้อของสุ่มพรางตัว + วางอาวุธคำนวณภาษี 10%/15% อัตโนมัติ<br>• หน่วงเวลา 1–30 นาที ระหว่างรอปล่อยบอทฟาร์มต่อปกติ</div>
                </div>
                <div style="background:rgba(12,74,110,0.34);border:1px solid rgba(56,189,248,0.5);border-radius:9px;padding:8px 10px;">
                  <div style="font-size:11px;font-weight:800;color:#7dd3fc;">⚡ แก้บั๊กสมัครสมาชิก &amp; Plan Cloud:</div>
                  <div style="font-size:10px;color:#e0f2fe;margin-top:3px;">• แก้หน้าสมัครค้างรอ ID/รหัส และค้างหน้าเมล Outlook<br>• แก้ปุ่ม "⚡ สมัครเลย" วนซ้ำ/กดไม่ไป ให้เริ่มสมัครทันที<br>• กู้คืนคลัง Plan Cloud ชุมชนกลับมาใช้งานได้ปกติ 100%</div>
                </div>
              </div>
            </div>
          `
        }
      ],
      features: [
        '🛡️ เปิดตัวแถบใหม่ "Newรวมเงิน (Beta)" ข้างๆ แถบ "ระบบรวมเงิน" — ระบบทยอยโยกเงินแบบเนียนผ่านตลาดกลาง เหมาะสำหรับลดรูปแบบการเทรดตรงที่ซ้ำซาก',
        '👑 เลือกตัวรับเงินได้กี่ตัวก็ได้ในแต่ละเซิร์ฟเวอร์ ส่วนตัวละครที่เหลือในเซิร์ฟเดียวกันจะทำหน้าที่เป็นตัวทยอยโอนเงินอัตโนมัติเมื่อเงินติดตัวถึงเกณฑ์ที่ตั้งไว้ (เช่น เริ่มเมื่อครบ 200,000g และเหลือเงินติดตัวไว้ 30,000g)',
        '🎭 สลับซื้อของสุ่มพรางตัวในตลาดกลางอัตโนมัติ: ทุกรอบการโอน ตัวเด็กจะสุ่มซื้อของราคาถูกจากผู้เล่นอื่น (ปรับจำนวนชิ้นและเพดานราคาได้ เช่น 3–5 ชิ้น ราคาไม่เกิน 2,500g) คละจังหวะกับการซื้อของตัวรับเพื่อความเนียนสูงสุด',
        '⚔️ วางขายอาวุธและคำนวณภาษีให้อัตโนมัติ: ระบบแบ่งยอดเงินที่เหลือแบบสุ่มไม่ลงท้ายเลขกลมให้ตัวรับแต่ละตัว (เช่น 1–3 ชิ้นต่อตัวรับ) คำนวณภาษีตลาดกลาง (10% สำหรับพรีเมียม / 15% สำหรับปกติ) และค่ามัดจำวางขาย 2% ให้เสร็จสรรพ พร้อมสุ่มหาซื้ออาวุธเลเวลสูงราคาถูกจากตลาดกลางให้ทันทีหากตัวรับไม่มีอาวุธสำรองในกระเป๋า',
        '⏳ ระบบคิวและหน่วงเวลาสุ่ม 1–30 นาทีต่อรอบ พร้อมปล่อยบอทกลับไปฟาร์มต่อในช่วงเว้นจังหวะยาว ไม่ทำให้ตัวละครยืนนิ่งเสียเวลาฟาร์ม และมีระบบถอนรายการขายคืนอัตโนมัติหากเกิดเหตุขัดข้องระหว่างซื้อ'
      ],
      fixes: [
        '⚡ แก้ปัญหาหน้าสมัครสมาชิกค้างอยู่ที่ข้อความ "รอรับข้อมูล ID / Password จาก Manager" โดยไม่มีคิวรอ — ระบบจะตรวจจับหน้าจอที่ค้างและสั่งเริ่มสมัครให้อัตโนมัติ พร้อมแสดงปุ่ม "⚡ สมัครเลย" บนการ์ดทันที',
        '📧 แก้ปัญหาหน้าสมัครสมาชิกค้างข้อความ "กำลังสมัครเมล ...@outlook.com ในแท็บ Outlook ก่อนเข้าเกม..." ทั้งที่ไม่ได้เปิดระบบยืนยันเมล หรือระหว่างที่ระบบเมลชั่วคราวติดคูลดาวน์',
        '🚀 แก้ปัญหาปุ่ม "⚡ สมัครเลย" ที่เคยส่งคำสั่งซ้ำวนลูปจนกดไม่ไป ให้ลัดคิวและเริ่มกรอกสมัครได้ทันทีทั้งจากปุ่มบนการ์ดและปุ่มในหน้าต่างเกม',
        '☁️ กู้คืนระบบคลัง Plan Cloud ของชุมชนผู้เล่น (ค้นหา โหลดแผน แชร์แผน และกดถูกใจ) ที่ขึ้นข้อความปฏิเสธคำขอ ให้กลับมาใช้งานได้ปกติ 100% แล้ว'
      ]
    },
    {
      version: 'v2.3.60',
      date: '2026-12-01 00:12',
      type: 'major',
      title: 'เปิดตัวระบบ "💰 ฝากขายเอม" ครบวงจร — ปุ่มลอยกลางจอด้านล่างพร้อมตัวเลขแดงแจ้งเตือน, แยกสิทธิ์พ่อค้าแม่ค้าดูสต็อกแยกเซิร์ฟ, เทรดดึงเอมข้ามเครื่องอัตโนมัติ, โอนผ่าน QR พร้อมอัปโหลดสลิปเคลียร์ยอด และกราฟสรุปยอดขายรายวัน',
      badge: 'ฝากขายเอม · CROSS-MACHINE TRADE · QR & SLIP CLEARANCE · RED NOTIFY BADGE · MERCHANT CHARTS',
      uiPreviews: [
        {
          label: 'ปุ่มลอย "💰 ฝากขายเอม" กลางจอด้านล่างสุด พร้อมตัวเลขสีแดงแจ้งเตือนทันทีเมื่อตัวที่ฝากขายออกแล้ว และระบบพ่อค้าแม่ค้าแบบครบวงจร',
          title: 'ฝากขายเอมแยกเซิร์ฟ · ดึงเอมข้ามเครื่องอัตโนมัติ · โอน QR & สลิป · กราฟสรุปยอดขายพ่อค้า',
          desc: 'ผู้ใช้งานทั่วไปสามารถเลือกตัวละครที่มีเอมมาวางฝากขาย อัปโหลด QR Code รับเงิน และรับแจ้งเตือนตัวเลขสีแดงบนปุ่ม "💰 ฝากขายเอม" ทันทีที่มีพ่อค้าดึงเอมออกหรืออัปโหลดสลิปเคลียร์ยอดให้ ส่วนบัญชีที่ได้รับยศ "พ่อค้าแม่ค้า" จากแอดมินจะเห็นตลาดรวมแยกตามเซิร์ฟเวอร์พร้อมยอดเงินรวมด้านหลัง กดเข้าไปดูรายชื่อผู้ฝากขาย สั่งดึงเอมข้ามเครื่องอัตโนมัติได้ทันที สแกน QR โอนเงินแนบสลิปเคลียร์ยอด และดูกราฟสรุปยอดขายรายวันว่าขายให้ใครเยอะสุดและดึงจากใครเท่าไหร่บ้าง',
          img: 'assets/updates/ui_v2360_stock_money_consignment.svg',
          mockupHtml: `
            <div style="display:flex;flex-direction:column;gap:8px;font-family:'Prompt',sans-serif;">
              <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;">
                <div style="background:rgba(12,74,110,0.34);border:1px solid rgba(56,189,248,0.5);border-radius:9px;padding:8px 10px;">
                  <div style="font-size:11px;font-weight:800;color:#7dd3fc;">📦 สำหรับผู้ฝากขาย:</div>
                  <div style="font-size:10px;color:#e0f2fe;margin-top:3px;">• เลือกตัวละครวางฝากขาย + ตั้งเงินเก็บติดตัว<br>• อัปโหลด QR ธนาคาร + เช็กชื่อพ่อค้าที่ดึง &amp; เปิดดูสลิปโอนเงิน</div>
                </div>
                <div style="background:rgba(120,53,15,0.32);border:1px solid rgba(251,191,36,0.55);border-radius:9px;padding:8px 10px;">
                  <div style="font-size:11px;font-weight:800;color:#fde68a;">🏪 สำหรับยศพ่อค้าแม่ค้า:</div>
                  <div style="font-size:10px;color:#fef3c7;margin-top:3px;">• ดูตลาดแยกเซิร์ฟ + ยอดฝากรวม + ดึงเอมข้ามเครื่องอัตโนมัติ<br>• โอน QR แนบสลิปเคลียร์ยอด + กราฟสรุปยอดขาย &amp; ลูกค้าประจำ</div>
                </div>
              </div>
              <div style="display:flex;justify-content:center;padding-top:2px;">
                <span style="position:relative;display:inline-flex;align-items:center;gap:7px;background:linear-gradient(135deg,#1b283f,#101c30);border:1.5px solid rgba(251,191,36,0.7);border-radius:12px;padding:6px 16px;color:#fef3c7;font-size:12px;font-weight:800;">
                  💰 ฝากขายเอม
                  <span style="background:#ef4444;color:#fff;border-radius:999px;padding:1px 7px;font-size:10.5px;font-weight:900;">3</span>
                </span>
              </div>
            </div>
          `
        }
      ],
      features: [
        '💰 เพิ่มปุ่ม "ฝากขายเอม" แบบลอยไว้กลางจอด้านล่างสุด พร้อมตัวเลขแจ้งเตือนสีแดงอัตโนมัติเมื่อตัวละครที่ฝากขายโดนดึงออกไปแล้ว หรือเมื่อพ่อค้าอัปโหลดสลิปโอนเงินเคลียร์ยอดให้',
        '📦 ระบบฝากขายสำหรับผู้ใช้งานทั่วไป: เลือกตัวละครที่มีเอมมาวางฝากขายและตั้งจำนวนเงินเก็บติดตัวได้ทันที ซิงก์ยอดเอมและสถานะออนไลน์อัตโนมัติ พร้อมพื้นที่อัปโหลดรูป QR Code ธนาคาร (รองรับลากวางและกด Ctrl+V) และหน้าประวัติที่บอกชัดเจนว่าพ่อค้าคนไหนดึงไปเท่าไหร่ พร้อมปุ่มเปิดดูหลักฐานสลิปโอนเงิน',
        '🔐 ระบบแยกสิทธิ์และยศ "พ่อค้าแม่ค้า" จากหลังบ้านแอดมิน: ผู้ใช้งานทั่วไปจะเห็นเฉพาะหน้าจอและรายการฝากขายของตัวเองเท่านั้น ไม่สามารถเข้าดูตลาดรวมหรือสต็อกของคนอื่นได้',
        '🌐 ตลาดฝากขายแยกตามเซิร์ฟเวอร์ (เฉพาะพ่อค้าแม่ค้า): แสดงรายชื่อเซิร์ฟเวอร์พร้อมยอดเงินฝากขายทั้งหมดด้านหลัง กดเข้าไปดูรายชื่อผู้ฝากขายแต่ละคนและตัวละครที่ออนไลน์พร้อมดึงได้ทันที',
        '🤝 ระบบดึงเอมข้ามเครื่องอัตโนมัติระหว่างเครื่องพ่อค้ากับเครื่องผู้ฝากขาย: เซิร์ฟเวอร์กลางควบคุมขั้นตอนทั้งหมดอัตโนมัติ ทั้งการสลับแชนแนลอย่างปลอดภัยเมื่อติดคูลดาวน์ 5 นาที ทนอาการจอแลคหรือค้าง ยืนยันยอดรับจริงทั้ง 2 ฝั่งก่อนบันทึกบัญชี และส่งตัวผู้ฝากกลับไปฟาร์มต่อโดยไม่เสียจังหวะ',
        '🧾 ระบบสแกน QR โอนเงิน & อัปโหลดสลิปเคลียร์ยอด: พ่อค้าสามารถกดขยายดู QR ของผู้ฝากขาย เลือกรายการที่ต้องการเคลียร์ อัปโหลดรูปสลิปโอนเงิน (หรือกด Ctrl+V วางรูป) แล้วกดเคลียร์ยอดเพื่อให้ผู้ฝากเห็นหลักฐานทันที',
        '📊 ระบบสรุปยอดขายของพ่อค้าพร้อมกราฟ: ดูสรุปยอดขายแยกตามวัน (วันนี้ / 7 วัน / 30 วัน / เลือกวันเจาะจง) แยกดูว่าดึงเอมมาจากผู้ฝากคนไหนเท่าไหร่บ้าง และกราฟจัดอันดับว่าขายให้ลูกค้าคนไหนเยอะสุด พร้อมปุ่มแก้ไขชื่อลูกค้าและราคาขายย้อนหลังได้ตลอดเวลา'
      ],
      fixes: [
        '🛡️ ป้องกันการอัปเดตบอทหรือระบบอัตโนมัติอื่นเข้ามาขัดจังหวะระหว่างที่ตัวละครกำลังเทรดดึงเอมข้ามเครื่องอยู่ในระบบฝากขายเอม'
      ]
    },
    {
      version: 'v2.3.59',
      date: '2026-11-30 22:56',
      type: 'minor',
      title: 'ตั้งค่าเริ่มต้น "🔵 แสดงตัวละครเรา & ตี้เป็น จุดฟ้า + ชื่อ (ประหยัดสูงสุด)" เป็นเปิด (ON) อัตโนมัติสำหรับโปรไฟล์ใหม่ทุกจอ',
      badge: 'ULTRA-SPEC SAVER · PLAYER BLUE DOT DEFAULT ON · BOT v2.3.98',
      uiPreviews: [
        {
          label: 'เปิดใช้งานตัวเลือก "🔵 แสดงตัวละครเรา & ตี้เป็น จุดฟ้า + ชื่อ (ประหยัดสูงสุด)" เป็นค่าเริ่มต้นอัตโนมัติเมื่อสร้างโปรไฟล์ใหม่',
          title: 'โปรไฟล์ใหม่เปิดโหมดจุดฟ้าประหยัดสเปคสูงสุดให้อัตโนมัติทันที (ไม่กระทบการตั้งค่าที่บันทึกไว้ในโปรไฟล์เก่า)',
          desc: 'เมื่อสร้างโปรไฟล์ใหม่ ระบบจะติ๊กเปิด "🔵 แสดงตัวละครเรา & ตี้เป็น จุดฟ้า + ชื่อ (ประหยัดสูงสุด)" ไว้ให้ทันทีเพื่อลดภาระ CPU และการ์ดจอสูงสุดตั้งแต่เปิดจอแรก ส่วนโปรไฟล์เก่าที่เคยกดปรับปิดหรือเปิดไว้แล้วจะยังคงจำค่าเดิมของผู้ใช้งานตามปกติ และซิงก์สถานะช่องติ๊กระหว่างเมนูบอทในเกมกับหน้า Manager ให้ตรงกันเสมอ',
          img: 'assets/updates/ui_v2359_dot_player_default_on.svg',
          mockupHtml: `
            <div style="background:rgba(12,74,110,0.42);border:1.5px solid rgba(56,189,248,0.65);border-radius:9px;padding:9px 12px;display:flex;align-items:center;justify-content:space-between;gap:10px;font-family:'Prompt',sans-serif;">
              <div style="display:flex;align-items:center;gap:8px;">
                <span style="display:inline-flex;align-items:center;justify-content:center;width:18px;height:18px;border-radius:4px;background:#0ea5e9;color:#082f49;font-size:12px;font-weight:900;">✓</span>
                <span style="font-size:11.5px;font-weight:800;color:#e0f2fe;">🔵 แสดงตัวละครเรา &amp; ตี้เป็น "จุดฟ้า + ชื่อ" (ประหยัดสูงสุด)</span>
              </div>
              <span style="background:#0284c7;color:#f0f9ff;border:1px solid #7dd3fc;border-radius:999px;padding:2px 9px;font-size:10px;font-weight:800;white-space:nowrap;">✨ ค่าเริ่มต้น: ON</span>
            </div>
          `
        }
      ],
      features: [
        '🔵 ตั้งค่าเริ่มต้นตัวเลือก "แสดงตัวละครเรา & ตี้เป็น จุดฟ้า + ชื่อ (ประหยัดสูงสุด)" เป็นเปิด (ON) อัตโนมัติสำหรับโปรไฟล์ที่สร้างใหม่ทุกจอ ช่วยลดกินสเปคตั้งแต่เริ่มโดยไม่ต้องไล่ติ๊กเอง (โปรไฟล์เดิมที่บันทึกค่าไว้แล้วยังคงจำค่าเดิมตามปกติ)'
      ],
      fixes: [
        '🔄 ซิงก์สถานะช่องติ๊ก "จุดฟ้า + ชื่อ" ระหว่างเมนูบอทในเกมกับแผงควบคุมบนหน้า Manager ให้แสดงตรงกันตลอดเวลา'
      ]
    },
    {
      version: 'v2.3.58',
      date: '2026-11-30 22:50',
      type: 'fix',
      title: 'ยกเครื่องความเสถียรระบบคิวสมัคร, ปุ่ม "⚡ สมัครเลย" และระบบยืนยันอีเมล SmailPro — แก้กดสมัครเลยไม่ได้/ค้างหน้าสมัครว่างเปล่า, ป้องกันไม่ให้ลบอีเมลที่กำลังรอ OTP ทิ้ง และจัดคิว SmailPro ไม่ให้รวนเมื่อทำพร้อมกันหลายจอ',
      badge: 'REGISTER-NOW FIX · PROTECT ACTIVE SMAILPRO INBOXES · PRIORITY OTP QUEUE · BOT v2.3.97',
      uiPreviews: [
        {
          label: 'อัปเกรดเสถียรภาพ 3 จุดหลัก: ปุ่มสมัครเลยติดทันที 100% + ล็อกปกป้องเมลที่กำลังรอ OTP + คิวจัดลำดับ SmailPro ไม่ชนกันหลายจอ',
          title: 'แก้ปัญหาระบบสมัครเลยและระบบยืนยันอีเมล SmailPro แบบครบวงจร',
          desc: 'แก้ข้อผิดพลาดตอนกดปุ่ม "⚡ สมัครเลย" บนการ์ดและอาการค้างหน้าสมัครสมาชิกว่างเปล่า พร้อมล็อกปกป้องอีเมลทุกฉบับที่กำลังรอรับรหัส 6 หลักไม่ให้ระบบเผลอไปลบออกในหน้า SmailPro และจัดคิวการทำงานกับ SmailPro ทีละคำสั่งโดยให้ความสำคัญกับการอ่านรหัส OTP ของจอที่รออยู่ก่อนการสร้างเมลใหม่ รวมถึงปรับระบบส่งรหัส OTP ซ้ำอัตโนมัติและจับคู่กล่องเมลให้ตรงกับอีเมลที่หน้าต่างยืนยันในเกมส่งไปจริง',
          img: 'assets/updates/ui_v2358_register_smailpro_stability.svg',
          mockupHtml: `
            <div style="display:grid;grid-template-columns:1fr 1fr 1fr;gap:8px;font-family:'Prompt',sans-serif;">
              <div style="background:rgba(6,78,59,0.28);border:1px solid rgba(52,211,153,0.5);border-radius:9px;padding:8px 10px;display:flex;flex-direction:column;gap:3px;">
                <div style="font-size:11px;font-weight:800;color:#6ee7b7;">⚡ สมัครเลยติดทันที:</div>
                <div style="font-size:10px;color:#d1fae5;">• แก้กดปุ่มสมัครเลยบนการ์ดแล้วขึ้นแจ้งเตือนผิดพลาด + แก้หน้าสมัครค้างว่างเปล่า</div>
              </div>
              <div style="background:rgba(12,74,110,0.34);border:1px solid rgba(56,189,248,0.55);border-radius:9px;padding:8px 10px;display:flex;flex-direction:column;gap:3px;">
                <div style="font-size:11px;font-weight:800;color:#7dd3fc;">🛡️ ป้องกันลบเมลรอ OTP:</div>
                <div style="font-size:10px;color:#e0f2fe;">• ล็อกปกป้องอีเมลที่กำลังรอโค้ด 6 หลัก ไม่ลบเมื่อจออื่นสุ่มชนหรือครบ 20 เมล</div>
              </div>
              <div style="background:rgba(120,53,15,0.28);border:1px solid rgba(251,191,36,0.5);border-radius:9px;padding:8px 10px;display:flex;flex-direction:column;gap:3px;">
                <div style="font-size:11px;font-weight:800;color:#fde68a;">📨 คิวด่วน OTP ไม่รวน:</div>
                <div style="font-size:10px;color:#fef3c7;">• อ่าน OTP ทีละคิวก่อนสร้างเมลใหม่ จับคู่กล่องเมลตรงหน้าเกม และส่งรหัสซ้ำได้หากเกมรับไม่ทัน</div>
              </div>
            </div>
          `
        }
      ],
      features: [
        '🛡️ ระบบล็อกปกป้องอีเมลที่กำลังรอยืนยันตัวบน SmailPro: อีเมลที่ยังรอรับรหัส 6 หลักจะถูกปกป้องไม่ให้ถูกกด Delete ออกทั้งตอนจออื่นสุ่มได้อีเมลซ้ำและตอนรายการครบ 20 เมล',
        '📨 คิวจัดลำดับความสำคัญ SmailPro (อ่าน OTP ก่อนสร้างเมลใหม่): เมื่อรันหลายจอพร้อมกัน ระบบจะเข้าคิวคุยกับหน้า SmailPro ทีละคำสั่งอย่างเป็นระเบียบ โดยลัดคิวอ่านรหัส OTP ให้จอที่รออยู่เสร็จก่อนสร้างเมลใหม่ ลดอาการรวนและติดคูลดาวน์'
      ],
      fixes: [
        '⚡ แก้ปุ่ม "สมัครเลย" บนการ์ดขึ้นแจ้งเตือนผิดพลาดและบางครั้งกดไม่ไป: ซ่อมคำสั่งกดลัดคิวบนหน้า Manager, ล้างสถานะติดขัดเดิมก่อนเริ่มสมัครใหม่ และไม่ให้การลัดคิว 1 จอไปขวางคิวสมัครปกติของจออื่น',
        '📝 แก้อาการจอเปิดหน้าต่าง "สมัครสมาชิก" ค้างว่างเปล่าไม่ยอมกรอกอีเมล: ปรับเงื่อนไขตรวจสถานะก่อนรอและไม่ปิดระบบสมัครอัตโนมัติเมื่อเจอแค่คูลดาวน์หรือเน็ตกระตุกชั่วคราว',
        '🗑️ แก้ปัญหาเมลที่กำลังรอยืนยันในเกมโดนกด Delete ทิ้งในหน้า SmailPro: ยกเลิกการสั่งลบอีเมลเมื่อจออื่นสุ่มชนเมลเดิม และหยุดพฤติกรรมลบ-เพิ่มเมลซ้ำในหน้าเว็บทุกรอบที่เช็ก OTP',
        '🔑 แก้ปัญหา OTP เข้ามาใน SmailPro แล้วแต่บอทยืนรอไม่ยอมกรอก: เลิกตัดทิ้งรหัส OTP ก่อนที่เกมจะรับจริง (ส่งซ้ำให้อัตโนมัติหากเกมกำลังยุ่งหรือรับไม่ทัน), จับคู่กล่องเมลให้ตรงกับอีเมลที่หน้าต่างยืนยันในเกมแสดงจริง และแก้บั๊กจำข้อความว่างค้างไว้ตอนอ่านเมลสะดุด'
      ]
    },
    {
      version: 'v2.3.57',
      date: '2026-11-30 22:25',
      type: 'major',
      title: 'อัปเกรดระบบรวมเงิน (Trade): เทรดเสร็จออกมารอหน้าเลือกตัวละคร 5 นาที แล้วเลือก Channel แยกจากหน้าเลือกตัวละครก่อนกลับเข้าเกมอัตโนมัติ (แก้ปัญหาย้าย CH แยกกันไม่ได้หลังเทรด + ไม่หน่วงคิวเทรดชุดถัดไป)',
      badge: 'POST-TRADE 5-MIN LOBBY WAIT · DIRECT LOBBY CHANNEL PICK · ZERO CH OVERLAP · BOT v2.3.96',
      uiPreviews: [
        {
          label: 'ตัวเลือก "🚪 เทรดเสร็จออกรอหน้าเลือกตัวละคร 5 นาที แล้วเลือก CH แยกเข้าเกมอัตโนมัติ" ในหน้าระบบรวมเงิน + ปุ่มลัด "⚡ เข้าเกมเลย" บนการ์ดระหว่างนับถอยหลัง',
          title: 'อัปเกรดระบบรวมเงิน 3 ขั้นตอน: เทรดเสร็จออกรอหน้าเลือกตัวละคร 5 นาที ➔ ครบเวลาเลือก CH ว่างไม่ทับจออื่นตั้งแต่หน้าเลือกตัวละคร ➔ กลับเข้าเกมฟาร์มต่อปกติ',
          desc: 'เพิ่มตัวเลือกใหม่ในหน้าระบบรวมเงิน (เปิดใช้งานเป็นค่าเริ่มต้น) เมื่อผู้โอนชุดละ 2 ตัวที่ย้าย CH มาเทรดเสร็จแล้ว ระบบจะพาออกมารอที่หน้าเลือกตัวละคร 5 นาที (เพื่อให้ครบคูลดาวน์ย้าย CH 5 นาทีของเกมและเงื่อนไขออฟไลน์เกิน 1 นาทีสำหรับเลือก CH) พร้อมปล่อยให้ชุดถัดไปอีก 2 ตัวเข้ามาเทรดต่อได้ทันทีโดยไม่ต้องรอ เมื่อครบ 5 นาที ระบบจะเลือก Channel ว่างจากเครื่องที่คนน้อยที่สุดและไม่ทับกับตัวรับหรือจออื่นๆ ตั้งแต่หน้าเลือกตัวละคร แล้วกดเข้าเกมกลับไปฟาร์มต่อตามปกติให้อัตโนมัติ พร้อมแสดงตัวนับถอยหลังและปุ่มลัด "⚡ เข้าเกมเลย" บนการ์ดกรณีต้องการข้ามเวลารอ',
          img: 'assets/updates/ui_v2357_post_trade_lobby_channel_pick.svg',
          mockupHtml: `
            <div style="display:grid;grid-template-columns:1fr 1fr 1fr;gap:8px;font-family:'Prompt',sans-serif;">
              <div style="background:rgba(6,78,59,0.28);border:1px solid rgba(52,211,153,0.5);border-radius:9px;padding:8px 10px;display:flex;flex-direction:column;gap:3px;">
                <div style="font-size:11px;font-weight:800;color:#6ee7b7;">1️⃣ เทรดเสร็จออกทันที:</div>
                <div style="font-size:10px;color:#d1fae5;">• ชุด 2 ตัวที่เทรดเสร็จออกหน้าเลือกตัวทันที ไม่ยืนซ้อนบน CH ตัวรับ และเรียกชุดถัดไปต่อทันที</div>
              </div>
              <div style="background:rgba(120,53,15,0.28);border:1px solid rgba(251,191,36,0.5);border-radius:9px;padding:8px 10px;display:flex;flex-direction:column;gap:3px;">
                <div style="font-size:11px;font-weight:800;color:#fde68a;">2️⃣ พักรอ 5 นาทีที่หน้าเลือกตัว:</div>
                <div style="font-size:10px;color:#fef3c7;">• นับถอยหลังรอคูลดาวน์ย้าย CH 5 นาที แสดงสดบนการ์ด พร้อมปุ่ม <b>⚡ เข้าเกมเลย</b> กดข้ามได้</div>
              </div>
              <div style="background:rgba(12,74,110,0.34);border:1px solid rgba(56,189,248,0.55);border-radius:9px;padding:8px 10px;display:flex;flex-direction:column;gap:3px;">
                <div style="font-size:11px;font-weight:800;color:#7dd3fc;">3️⃣ เลือก CH แยกตั้งแต่ Lobby:</div>
                <div style="font-size:10px;color:#e0f2fe;">• ครบเวลาเลือก CH ว่างที่คนน้อยและไม่ทับจออื่นตั้งแต่หน้าเลือกตัว แล้วเข้าฟาร์มปกติทันที</div>
              </div>
            </div>
          `
        }
      ],
      features: [
        '🚪 อัปเกรดระบบรวมเงิน (เปิดเป็นค่าเริ่มต้น): เมื่อผู้โอนที่ย้าย CH มาเทรดเสร็จแล้ว จะออกจากค่ายไปรอที่หน้าเลือกตัวละคร 5 นาทีแทนการกลับไปฟาร์มทับกันบน CH ของตัวรับ โดยไม่หน่วงคิวการเรียกผู้โอนชุดถัดไป',
        '🌐 เลือก Channel แยกตั้งแต่หน้าเลือกตัวละครอัตโนมัติ: เมื่อครบเวลารอ 5 นาที ระบบจะเลือก CH ว่างจากเครื่องที่คนน้อยและไม่ซ้ำกับ CH ตัวรับหรือจออื่นในเซิร์ฟเดียวกันผ่านเมนูเลือก CH หน้าเกม แล้วกดเข้าเกมและเริ่มบอทฟาร์มต่อตามปกติทันที',
        '⚡ แสดงเวลานับถอยหลังบนการ์ด + ปุ่มลัด "เข้าเกมเลย": ขณะรอครบ 5 นาทีที่หน้าเลือกตัวละคร การ์ดจะแสดงสถานะนับถอยหลังพร้อมเลข CH เป้าหมาย และมีปุ่ม "⚡ เข้าเกมเลย" กรณีต้องการข้ามเวลารอกลับเข้าเกมทันที',
        '🎛️ เพิ่มสวิตช์เปิด-ปิด "เทรดเสร็จออกรอหน้าเลือกตัวละคร 5 นาที" ในหน้าระบบรวมเงิน (เปิดเป็นค่าเริ่มต้น) สามารถเลือกปรับสลับโหมดได้ตามต้องการ'
      ],
      fixes: [
        '🛡️ ป้องกันระบบตรวจจับหลุดหมู่เข้าใจผิด: จอที่กำลังรอคูลดาวน์หลังเทรด 5 นาทีที่หน้าเลือกตัวละครจะถูกยกเว้นไม่ให้นับเป็นอาการหลุดหมู่หรือสั่งปิดจออัตโนมัติ',
        '🔑 กลับเข้าเกมได้แม้ออโต้ล็อกอินถูกปิดไว้: จอที่ระบบพาออกมารอหน้าเลือกตัวละครหลังเทรดจะกลับเข้าเกมและเริ่มบอทต่อให้อัตโนมัติเมื่อครบ 5 นาที ไม่ค้างอยู่หน้าเลือกตัวละคร'
      ]
    },
    {
      version: 'v2.3.56',
      date: '2026-11-30 22:08',
      type: 'fix',
      title: 'แก้บั๊กระบบ Renew กดแล้วกลับเข้าตัวเดิมหรือต้องกดซ้ำ 2–3 ครั้ง — ปรับลำดับเป็นสร้างตัวใหม่ ลบตัวเก่า และสลับช่องตัวละครให้เสร็จก่อนรีโหลด พร้อมล็อกชื่อตัวละครใหม่ป้องกันระบบซิงก์ชื่อตัวเก่าทับ และแก้ไอคอนสี่เหลี่ยม (☐) บนหน้าการ์ด Renew',
      badge: 'RENEW 1-CLICK RELIABILITY FIX · ATOMIC HERO CREATE & SLOT LOCK · ICON FIX · BOT v2.3.95',
      uiPreviews: [
        {
          label: 'แก้ไอคอนปุ่มและป้าย Renew จากสี่เหลี่ยม (☐) เป็นไอคอน 🕊️ คมชัดทุกเครื่อง Windows + ระบบ Renew ทำงานสำเร็จในคลิกเดียว',
          title: 'ปรับปรุงระบบ Renew สร้างตัวใหม่ให้สำเร็จในคลิกเดียว และแสดงไอคอน 🕊️ ชัดเจนไม่ขึ้นกล่องสี่เหลี่ยม',
          desc: 'เปลี่ยนขั้นตอนการ Renew ให้สร้างตัวละครใหม่ พยายามลบตัวเก่า และสลับช่องตัวละครบนเซิร์ฟเวอร์ให้เสร็จสมบูรณ์ก่อนรีโหลดเข้าเกม พร้อมอัปเดตชื่อตัวละครใหม่ทันทีเพื่อไม่ให้ระบบล็อกอินอัตโนมัติเด้งกลับเข้าตัวเก่า หากเซิร์ฟเวอร์ยังไม่ปล่อยตัวเก่าจะรอและลองซ้ำให้อัตโนมัติสูงสุด 5 รอบ และเปลี่ยนไอคอน Renew เป็น 🕊️ ที่รองรับการแสดงผลครบทุกเครื่อง Windows',
          img: 'assets/updates/ui_v2354_renew_trash_autorenew.svg',
          mockupHtml: `
            <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;font-family:'Prompt',sans-serif;">
              <div style="background:rgba(15,23,42,0.94);border:1.5px solid rgba(52,211,153,0.55);border-radius:9px;padding:9px 11px;display:flex;flex-direction:column;gap:4px;">
                <div style="font-size:11.5px;font-weight:900;color:#6ee7b7;">✅ แก้กด Renew แล้วเด้งกลับตัวเดิม:</div>
                <div style="font-size:10px;color:#d1fae5;">• สร้างตัวละครใหม่ + ลบตัวเก่า + สลับช่อง active ให้เสร็จก่อนรีโหลด</div>
                <div style="font-size:10px;color:#bae6fd;">• ล็อกชื่อตัวใหม่ทันทีและลองซ้ำอัตโนมัติสูงสุด 5 รอบเมื่อเซิร์ฟเวอร์ยังไม่ปล่อยตัวเก่า</div>
              </div>
              <div style="background:rgba(15,23,42,0.94);border:1.5px solid rgba(250,204,21,0.55);border-radius:9px;padding:9px 11px;display:flex;flex-direction:column;gap:4px;">
                <div style="font-size:11.5px;font-weight:900;color:#fef08a;">🕊️ แก้ไอคอนกล่องสี่เหลี่ยม (☐):</div>
                <div style="font-size:10px;color:#fef9c3;">• เปลี่ยนไอคอนบนปุ่ม Renew, แถบ Auto Renew และป้ายเอฟเฟกต์เป็น <b>🕊️</b> คมชัดไม่แตกบน Windows ทุกรุ่น</div>
              </div>
            </div>
          `
        }
      ],
      features: [
        '⚡ ปรับระบบ Renew ใหม่ให้สร้างตัวละครใหม่ ลบตัวเก่า และสลับช่องตัวละครให้เสร็จสมบูรณ์ตั้งแต่ก่อนรีโหลดหน้าเกม พร้อมรองรับการทำงานทันทีแม้จอเกมเพิ่งเปิดค้างไว้ก่อนอัปเดต'
      ],
      fixes: [
        '🔧 แก้ปัญหากด Renew แล้วเด้งกลับเข้าตัวละครเดิม: ล้างชื่อตัวละครเดิมและบันทึกชื่อตัวละครใหม่ลงโปรไฟล์ทันทีที่สร้างสำเร็จ ป้องกันระบบ Auto-Login ดึงกลับไปเข้าตัวเก่าหลังรีโหลด',
        '🔁 แก้ปัญหาต้องกด Renew ซ้ำ 2–3 ครั้งกว่าจะสร้างตัวใหม่ติด: เพิ่มระบบหน่วงรอเซิร์ฟเวอร์ปล่อยตัวเก่าและลองสร้างตัวใหม่/ลบตัวเก่าซ้ำอัตโนมัติสูงสุด 5 รอบ (ไม่ตัดจบทันทีเมื่อติดสถานะตัวเก่าเพิ่งออกจากแมพ)',
        '🎨 แก้ไอคอนปุ่มและป้าย Renew แสดงเป็นกล่องสี่เหลี่ยม (☐) บนเครื่อง Windows บางรุ่น เปลี่ยนเป็นไอคอน 🕊️ ที่แสดงผลสวยงามทุกเครื่อง'
      ]
    },
    {
      version: 'v2.3.55',
      date: '2026-11-30 21:46',
      type: 'major',
      title: 'เพิ่มเงื่อนไข "✨ ใช้ใบคูณอัตโนมัติ (X2 / Boost)" ใน Plan Script — ตั้งเปิดหรือปิดใบคูณ EXP, Job, Drop +25%, ไออุ่น (×2), และม้วนเก็บของป่าตามเลเวล (เช่น ถึง Lv.25 สั่งเปิด ON ให้จออัตโนมัติ)',
      badge: 'PLAN AUTO-BOOST TRIGGER · EXP / JOB / DROP +25% / WARMTH X2 / GATHER SCROLL · BOT v2.3.94',
      uiPreviews: [
        {
          label: 'ปุ่ม Action ใหม่ "✨ ใช้ใบคูณอัตโนมัติ (X2)" ในหน้าเพิ่มเงื่อนไข Plan เลือกเปิด/ปิดใบคูณทั้ง 5 ชนิดตาม Base Lv. / Job Lv. / เงิน',
          title: 'ตั้งเปิด-ปิดใบคูณอัตโนมัติใน Plan Script ได้ครบทั้ง 5 ชนิด (EXP, Job, Drop +25%, ไออุ่น ×2, ม้วนเก็บของป่า)',
          desc: 'ในหน้าเพิ่มเงื่อนไขของ Plan Script (Base Lv. / Job Lv. / เงิน) เพิ่มปุ่ม Action ใหม่ "✨ ใช้ใบคูณอัตโนมัติ (X2)" ให้เลือกติ๊กใบคูณได้ครบทั้ง 5 ชนิดคือ ⭐ EXP (Level), 📚 Job EXP, 🍀 Drop +25%, 🔥 ไออุ่น (×2) และ 🌿 ม้วนเก็บของป่า (+50% · 2 ชม.) พร้อมเลือกรูปแบบได้ 3 แบบคือ เปิดเฉพาะที่ติ๊ก (ON), ปิดเฉพาะที่ติ๊ก (OFF) หรือกำหนดเปิด/ปิดครบทุกช่องตามที่ติ๊ก เช่น ตั้งไว้ที่ Base Lv.25 ติ๊กเปิด ⭐ EXP + 🔥 ไออุ่น (×2) พอตัวละครเลเวลถึง 25 ระบบจะสั่งเปิดสวิตช์ใบคูณของจอนั้นให้ ON และเริ่มกดใช้ทีละใบเมื่อบัพหมดให้อัตโนมัติทันที',
          img: 'assets/updates/ui_v2355_plan_boost_trigger.svg',
          mockupHtml: `
            <div style="display:grid;grid-template-columns:1fr 1.25fr;gap:8px;font-family:'Prompt',sans-serif;">
              <div style="background:rgba(15,23,42,0.94);border:1.5px solid rgba(250,204,21,0.55);border-radius:9px;padding:9px 11px;display:flex;flex-direction:column;gap:4px;">
                <div style="font-size:11.5px;font-weight:900;color:#fef08a;">✨ Action ใหม่ใน Plan Script:</div>
                <div style="font-size:10.5px;color:#fef9c3;">• เลือกเงื่อนไข <b>Base Lv. / Job Lv. / เงิน</b> (เช่น Base Lv.25)</div>
                <div style="font-size:10.5px;color:#bae6fd;">• กดเพิ่ม <b>✨ ใช้ใบคูณอัตโนมัติ (X2)</b> แล้วติ๊กเปิดหรือปิดใบคูณที่ต้องการได้ทันที</div>
              </div>
              <div style="background:rgba(7,16,33,0.92);border:1.5px solid rgba(56,189,248,0.45);border-radius:9px;padding:9px 11px;display:flex;flex-direction:column;gap:4px;">
                <div style="font-size:11.5px;font-weight:900;color:#7dd3fc;">🎯 ครบทั้ง 5 ใบคูณ (กดใช้ทีละใบเมื่อบัพหมด):</div>
                <div style="display:flex;flex-wrap:wrap;gap:5px;font-size:10px;font-weight:700;">
                  <span style="padding:2px 7px;border-radius:6px;background:rgba(234,179,8,0.18);color:#fde047;border:1px solid rgba(234,179,8,0.5);">⭐ EXP (Level)</span>
                  <span style="padding:2px 7px;border-radius:6px;background:rgba(59,130,246,0.18);color:#93c5fd;border:1px solid rgba(59,130,246,0.45);">📚 Job EXP</span>
                  <span style="padding:2px 7px;border-radius:6px;background:rgba(34,197,94,0.18);color:#86efac;border:1px solid rgba(34,197,94,0.45);">🍀 Drop +25%</span>
                  <span style="padding:2px 7px;border-radius:6px;background:rgba(249,115,22,0.18);color:#fdba74;border:1px solid rgba(249,115,22,0.5);">🔥 ไออุ่น (×2)</span>
                  <span style="padding:2px 7px;border-radius:6px;background:rgba(16,185,129,0.18);color:#6ee7b7;border:1px solid rgba(16,185,129,0.45);">🌿 ม้วนเก็บของป่า (+50%)</span>
                </div>
              </div>
            </div>
          `
        }
      ],
      features: [
        '✨ เพิ่มปุ่ม Action ใหม่ "ใช้ใบคูณอัตโนมัติ (X2)" ในหน้าเพิ่มเงื่อนไข Plan Script: สามารถกำหนดให้เปิดหรือปิดใช้ใบคูณทั้ง 5 ชนิด (⭐ EXP, 📚 Job EXP, 🍀 Drop +25%, 🔥 ไออุ่น ×2, 🌿 ม้วนเก็บของป่า +50%) อัตโนมัติทันทีที่ตัวละครถึง Base Lv., Job Lv. หรือยอดเงินที่กำหนด (เช่น ตั้งเปิดตอน Lv.25 พอตัวถึง 25 จอจะสั่ง ON ให้เองทันที)',
        '🎛️ รองรับโหมดการทำงาน 3 แบบใน Action เดียว: (1) 🟢 เปิดเฉพาะที่ติ๊ก (ON) โดยไม่กระทบช่องอื่น, (2) 🔴 ปิดเฉพาะที่ติ๊ก (OFF) เช่น ปิดใบคูณ EXP ตอนเลเวลสูงแล้ว, และ (3) ⚙️ ตั้งค่าเปิด/ปิดทุกช่องตามที่ติ๊ก พร้อมปุ่มลัด "✓ เลือกทั้งหมด" และ "✕ ล้าง"',
        '🔄 ทำงานร่วมกับระบบ Renew ตัวละครใหม่อย่างลงตัว: หาก Plan มีเงื่อนไขเปิดใบคูณที่เลเวลสูงกว่า Lv.1 (เช่น Lv.25) เมื่อสร้างตัวละครใหม่ผ่าน Renew ระบบจะรีเซ็ตสวิตช์ใบคูณค้างจากตัวเก่าเป็นปิดให้ก่อน เพื่อไม่ให้เปลืองใบคูณตั้งแต่ Lv.1 แล้วค่อยสั่ง ON อัตโนมัติเมื่อถึงเลเวลที่ตั้งไว้'
      ],
      fixes: [
        '🛡️ ป้องกัน Plan ไปตีกับผู้ใช้: แต่ละเงื่อนไขใบคูณจะสั่งเปิด/ปิดให้ครั้งเดียวเมื่อถึงเกณฑ์ (หากผู้ใช้มากดปรับเองในเมนูบอทภายหลัง ระบบจะไม่บังคับเด้งกลับ และหากแก้ไขเงื่อนไขใน Plan ใหม่ระบบจะอัปเดตให้ทันที)'
      ]
    },
    {
      version: 'v2.3.54',
      date: '2026-11-30 21:05',
      type: 'major',
      title: 'เพิ่มปุ่ม Renew ตัวละคร (สร้างตัวใหม่ + ลบตัวเก่า พร้อมหน้าเลือก Plan), ระบบตรวจการตายแปะแสตมป์ "ขยะ" สีเขียวเหม็นเน่าพร้อมควันและแมลงวัน, และระบบ Auto Renew ในหน้าตั้งค่าที่วนสลับ Plan เฉลี่ยอัตโนมัติพร้อมเอฟเฟกต์แสงสว่างวาบ ปีกนางฟ้ากระพือ และเศษขนร่วงโรย',
      badge: 'CHARACTER RENEW + PLAN PICKER · DEATH-TO-TRASH STAMP VFX · AUTO RENEW ROUND-ROBIN PLANS · ANGEL WINGS VFX · BOT v2.3.93',
      uiPreviews: [
        {
          label: 'ปุ่ม [🕊️ Renew] บนการ์ดโปรไฟล์, แสตมป์ "ขยะ" สีเขียวควันพิษ+แมลงวัน, เอฟเฟกต์ Auto Renew แสงสว่างวาบ+ปีกนางฟ้า+ขนร่วง และหน้าตั้งค่า Auto Renew วน Plan เฉลี่ย',
          title: 'ครบชุด 3 ระบบใหม่: Renew สร้างตัวใหม่พร้อมเลือก Plan + ตรวจการตายแปะแสตมป์ "ขยะ" สีเขียวเหม็นเน่า + Auto Renew เฉพาะการ์ดขยะพร้อมวน Plan เฉลี่ยและเอฟเฟกต์ปีกนางฟ้า',
          desc: 'เพิ่มปุ่ม "🕊️ Renew" บนการ์ดทุกจอ เมื่อกดจะมีหน้าเลือก Plan ขึ้นมาให้กำหนดแผนสำหรับตัวละครใหม่ (พร้อมตั้งชื่อเองหรือสุ่มชื่ออัตโนมัติ) โดยระบบจะพากลับหน้าเลือกตัวละคร สร้างตัวละครใหม่ก่อน แล้วพยายามลบตัวเก่าทิ้ง (หากลบไม่ได้จะปล่อยไว้ตามเดิม) จากนั้นเข้าเกมสวม Plan และเริ่มบอทให้อัตโนมัติ พร้อมเพิ่มระบบตรวจการตายที่หากตัวละครตายครบเงื่อนไข (ค่าเริ่มต้น 5 รอบภายใน 5 นาที) การ์ดจะติดแสตมป์ "ขยะ" สีเขียวเหม็นเน่า มีควันเขียวลอยและแมลงวันบินว่อนกลางการ์ด สามารถกดปุ่ม "✕ ปิด" เองได้ทันที และในหน้าตั้งค่า "🕊️ Auto Renew" ด้านบนสามารถเปิด-ปิด ตั้งเงื่อนไขการตายเองได้อิสระ (เช่น 10 นาที ตาย 10 รอบ หรือ 5 นาที ตาย 5 รอบ) พร้อมกด "+ เพิ่ม Plan" ได้เรื่อยๆ เพื่อให้ระบบวนสลับ Plan เฉลี่ยกันทุกครั้งที่ Auto Renew ทำงานเฉพาะการ์ดที่เข้าเงื่อนไขขยะ โดยขณะ Renew การ์ดจะสว่างวาบมีปีกนางฟ้ากำลังกระพือและเศษขนสีทองร่วงโรยอย่างสวยงาม',
          img: 'assets/updates/ui_v2354_renew_trash_autorenew.svg',
          mockupHtml: `
            <div style="display:grid;grid-template-columns:1fr 1fr 1fr;gap:8px;font-family:'Prompt',sans-serif;">
              <div style="background:rgba(17,36,10,0.88);border:1.5px dashed #a3e635;border-radius:9px;padding:9px 10px;display:flex;flex-direction:column;gap:4px;">
                <div style="font-size:11.5px;font-weight:900;color:#bef264;">🗑️ แสตมป์ "ขยะ" (ตรวจการตาย):</div>
                <div style="font-size:10px;color:#d9f99d;">• ตายครบเงื่อนไข (เช่น <b>5 รอบ ใน 5 นาที</b>) ติดแสตมป์กลางการ์ดทันที</div>
                <div style="font-size:10px;color:#ecfccb;">• เอฟเฟกต์สีเขียวเหม็นเน่า ควันพิษลอย + แมลงวัน 🪰 พร้อมปุ่ม <b>✕ ปิด</b> และ <b>🕊️ Renew</b></div>
              </div>
              <div style="background:linear-gradient(135deg,rgba(250,204,21,0.18),rgba(15,23,42,0.92));border:1.5px solid #fef08a;border-radius:9px;padding:9px 10px;display:flex;flex-direction:column;gap:4px;">
                <div style="font-size:11.5px;font-weight:900;color:#fef08a;">🕊️ Renew &amp; เอฟเฟกต์ปีกนางฟ้า:</div>
                <div style="font-size:10px;color:#fef9c3;">• กดปุ่ม <b>🕊️ Renew</b> เลือก Plan ให้ตัวใหม่ ➔ สร้างตัวใหม่ก่อนแล้วลบตัวเก่า (ลบไม่ได้ปล่อยไว้)</div>
                <div style="font-size:10px;color:#bae6fd;">• ขณะทำงานการ์ดจะ<b>สว่างวาบๆ</b> มี<b>ปีกนางฟ้ากระพือ</b>และ<b>เศษขนร่วงโรย</b>สวยงาม</div>
              </div>
              <div style="background:rgba(15,23,42,0.94);border:1.5px solid rgba(56,189,248,0.55);border-radius:9px;padding:9px 10px;display:flex;flex-direction:column;gap:4px;">
                <div style="font-size:11.5px;font-weight:900;color:#7dd3fc;">⚙️ ตั้งค่า Auto Renew วน Plan:</div>
                <div style="font-size:10px;color:#e0f2fe;">• เปิด/ปิดได้ และกำหนดเงื่อนไขขยะเองได้ (เช่น <b>10 นาที ตาย 10 รอบ</b>)</div>
                <div style="font-size:10px;color:#fde68a;">• กด <b>➕ เพิ่ม Plan</b> ได้เรื่อยๆ ระบบจะวนสลับ Plan เฉลี่ยให้ทุกรอบเฉพาะการ์ดที่เป็น "ขยะ"</div>
              </div>
            </div>
          `
        }
      ],
      features: [
        '🕊️ เพิ่มปุ่ม "Renew" บนการ์ดทุกจอและในเมนูการ์ด: กดแล้วเปิดหน้าเลือก Plan สำหรับตัวละครใหม่ (ตั้งชื่อเองหรือสุ่มชื่ออัตโนมัติได้) ระบบจะพากลับหน้าเลือกตัวละคร สร้างตัวละครใหม่ก่อน แล้วพยายามลบตัวเก่าทิ้ง (หากลบตัวเก่าไม่ได้จะปล่อยตัวเก่าไว้ตามเดิม) จากนั้นเข้าเกมสวม Plan ที่เลือกและเริ่มบอทให้อัตโนมัติทันที',
        '🗑️ เพิ่มระบบตรวจการตาย & แสตมป์ "ขยะ" กลางการ์ด: เมื่อตัวละครตายครบจำนวนรอบภายในเวลาที่กำหนด (ค่าเริ่มต้น 5 รอบภายใน 5 นาที) การ์ดจะขึ้นแสตมป์ "ขยะ" สีเขียวเหม็นเน่าพร้อมเอฟเฟกต์ควันเขียวลอยและแมลงวันบินว่อน ผู้ใช้งานสามารถกดปุ่ม "✕ ปิด" เพื่อล้างสถานะหรือกด "🕊️ Renew" ได้ทันที',
        '⚙️ เพิ่มหน้าตั้งค่า "🕊️ Auto Renew" ด้านบน: สามารถเปิด/ปิดระบบ Auto Renew, ตั้งค่าเงื่อนไขการตายเข้าสถานะขยะเองได้อย่างอิสระ (เช่น 10 นาที ตาย 10 รอบ หรือ 5 นาที ตาย 5 รอบ พร้อมปุ่มตั้งค่าด่วน), และกด "➕ เพิ่ม Plan" ได้เรื่อยๆ เพื่อให้ระบบวนสลับ Plan เฉลี่ยกันทุกครั้งที่ Auto Renew ทำงาน',
        '✨ เพิ่มเอฟเฟกต์การ์ดขณะ Auto Renew / Renew: Auto Renew จะทำงานเฉพาะการ์ดที่เข้าเงื่อนไข "ขยะ" เท่านั้น และขณะทำงานการ์ดจะสว่างวาบๆ พร้อมปีกนางฟ้ากำลังกระพือและเอฟเฟกต์เศษขนสีทองร่วงโรยอย่างสวยงาม พร้อมป้ายบอกขั้นตอนและ Plan ที่กำลังสวมใส่แบบเรียลไทม์'
      ],
      fixes: [
        '🛡️ ป้องกันตัวละครที่เพิ่งตายค้างอยู่ตอน Auto Renew ทำงาน: ระบบจะสั่งกดเกิดกลับค่ายให้เรียบร้อยก่อนออกจากโลกไปหน้าเลือกตัวละคร เพื่อให้สร้างตัวใหม่และลบตัวเก่าได้อย่างราบรื่นไม่ติดสถานะต่อสู้',
        '🧹 รีเซ็ตสถิติการนับการตายและล้างสถานะแผนเดิมของตัวเก่าอัตโนมัติทันทีเมื่อสร้างตัวละครใหม่สำเร็จ เพื่อให้ตัวใหม่เริ่มต้นวิ่งตาม Plan ที่เลือกตั้งแต่เลเวล 1 อย่างแม่นยำ'
      ]
    },
    {
      version: 'v2.3.53',
      date: '2026-11-30 16:26',
      type: 'major',
      title: 'เพิ่มระบบกลุ่มแผนปาร์ตี้ 5 ตำแหน่ง (ระบบ Solo & ระบบตี้ ยัด 5 แผนและสร้างตี้อัตโนมัติในใบเดียว) + เปลี่ยนปุ่มสคริปต์เกมเป็น "เลือก Browser" แบบกระชับ + ล็อกระบบรวมเงินเฉพาะเซิร์ฟเดียวกับตัวรับ + เมต้าคอมโบธาตุ (ไฟ - พิษ - สายฟ้า) & พาราสายปาโล่ + กระจายจุดยืนในค่ายไม่ทับกัน',
      badge: 'PARTY GROUP 5-SLOT PLAN SYSTEM · BROWSER SELECTOR · SAME-SERVER ZENY CONSOLIDATION LOCK · CAMP ANTI-STACKING · ELEMENTAL COMBO · BOT v2.3.92',
      uiPreviews: [
        {
          label: 'ระบบ Plan 2 โหมด (👤 ระบบ Solo & 👑 ระบบตี้ 5 ตำแหน่งในใบเดียว) เลือก 5 จอ (หรืออีก 4 จอจากในการ์ด) ยัดแผนและสร้างตี้อัตโนมัติ + ปุ่ม [🌐 เลือก Browser] แทนสคริปต์เกม',
          title: 'รวมแผนปาร์ตี้ 5 อาชีพไว้ในการ์ดกลุ่มตี้ใบเดียว: กดใช้งานเลือก 5 จอ (หรือเลือกเพิ่มอีก 4 จอเมื่อกดจากในการ์ดโปรไฟล์) ยัดแผนแต่ละตำแหน่งและตั้งตี้อัตโนมัติเฉพาะครั้งแรก พร้อมเปลี่ยนปุ่มสคริปต์เกมเป็น "เลือก Browser"',
          desc: 'เมื่อกดสร้าง Plan ใหม่จะมีให้เลือก 2 ระบบคือ (1) 👤 ระบบ Solo สำหรับบิ้วลุยเดี่ยว 1 ตัวละคร และ (2) 👑 ระบบตี้ (กลุ่มปาร์ตี้ 5 ตำแหน่ง) ซึ่งเมื่อกดแก้ไขจะเป็นหน้าจัดกลุ่มใส่ Plan Profile ได้ครบ 5 ช่องตามตำแหน่งปาร์ตี้ (และกดเข้าไปแก้บิ้วของแต่ละช่องได้) โดยซ่อนแผนย่อยทั้ง 5 ช่องไม่ให้รกหน้าแรก เมื่อกดใช้งานจากในการ์ดโปรไฟล์ระบบจะล็อกจอนั้นและให้เลือกเพิ่มอีก 4 จอให้ครบ 5 จอ (หรือเลือก 5 จอเมื่อกดจากหน้าจัดการ Plan) แล้วจับคู่อาชีพยัดแผนเข้าแต่ละช่องพร้อมสร้างปาร์ตี้ให้อัตโนมัติเฉพาะครั้งแรกที่ใส่แผน หากภายหลังผู้ใช้งานกดแยกปาร์ตี้หรือเตะคนในตี้ออก ระบบจะไม่บังคับดึงกลับเข้าตี้และตัวที่ออกตี้จะยังคงฟาร์มตาม Plan ปกติ นอกจากนี้ยังเปลี่ยนปุ่ม "สคริปต์เกม" ด้านบนเป็น "🌐 เลือก Browser" ที่แสดงเฉพาะตัวเลือกเบราว์เซอร์อย่างกระชับ',
          img: 'assets/updates/ui_v2353_party_group_plan_and_browser_selector.svg',
          mockupHtml: `
            <div style="display:grid;grid-template-columns:0.85fr 1.15fr;gap:8px;font-family:'Prompt',sans-serif;">
              <div style="background:rgba(15,23,42,0.95);border:1px solid rgba(56,189,248,0.55);border-radius:9px;padding:9px 11px;display:flex;flex-direction:column;gap:4px;">
                <div style="font-size:11.5px;font-weight:800;color:#38bdf8;">🌐 ปุ่ม [เลือก Browser] แทนปุ่มสคริปต์เกม:</div>
                <div style="font-size:10.5px;color:#e0f2fe;">• เปลี่ยนชื่อปุ่มด้านบนเป็น <b>🌐 เลือก Browser</b> พร้อมป้ายแสดงเบราว์เซอร์ที่ใช้งานอยู่ (<b>Chrome / Edge</b>)</div>
                <div style="font-size:10.5px;color:#94a3b8;">• ตัดส่วนที่ไม่ใช้งานออกทั้งหมด เหลือเฉพาะหน้าเลือกเบราว์เซอร์หลักสำหรับรันจอเกมอย่างสะอาดตา</div>
              </div>
              <div style="background:rgba(30,27,75,0.65);border:1px solid rgba(251,191,36,0.55);border-radius:9px;padding:9px 11px;display:flex;flex-direction:column;gap:4px;">
                <div style="font-size:11.5px;font-weight:800;color:#fde68a;">👑 ระบบ Plan ปาร์ตี้ 5 ตำแหน่ง (Party Group) &amp; สร้างตี้ออโต้เฉพาะครั้งแรก:</div>
                <div style="font-size:10.5px;color:#fef3c7;">• <b>รวม 5 แผนตี้ไว้ในกลุ่มเดียว:</b> ช่อง 1 หัวตี้พาราปาโล่ · ช่อง 2 พระบิชอป · ช่อง 3 หุ่นเชิด · ช่อง 4 อาร์คเมจ · ช่อง 5 นักกวี ไม่รกหน้าแรก</div>
                <div style="font-size:10.5px;color:#6ee7b7;">• <b>กดจากการ์ดจอเลือกอีก 4 จอ (หรือเลือก 5 จอ):</b> ยัด Plan ตามช่อง 1–5 และสร้างปาร์ตี้ให้อัตโนมัติทันที</div>
                <div style="font-size:10.5px;color:#bae6fd;">• <b>แยกตี้/เตะออกอิสระ:</b> สร้างตี้ออโต้เฉพาะครั้งแรกที่ใส่ Plan หากภายหลังแยกตี้หรือเตะออกจะไม่บังคับดึงกลับ และรันตาม Plan ปกติ</div>
              </div>
            </div>
          `
        },
        {
          label: 'ล็อกระบบรวมเงินให้เลือกโอนได้เฉพาะตัวละครที่อยู่เซิร์ฟเวอร์เดียวกับตัวรับเงิน (เช่น เลือกตัวรับ S1 · Moonlight จะติ๊กได้เฉพาะ S1 · Moonlight ทั้งการติ๊กเองและปุ่มเลือกทั้งหมด)',
          title: 'ล็อกเซิร์ฟเวอร์ในระบบรวมเงินอัตโนมัติ: แสดงป้ายเซิร์ฟเวอร์ของตัวรับและทุกจอ พร้อมจำกัดการติ๊กเลือกเฉพาะตัวละครที่อยู่เซิร์ฟเวอร์เดียวกันกับตัวรับเงินเท่านั้น',
          desc: 'เมื่อเลือกตัวละครที่รับเงิน (Receiver) ในหน้าระบบรวมเงิน ระบบจะตรวจสอบเซิร์ฟเวอร์ของตัวรับ (เช่น 🌕 S1 · Moonlight, ✨ S2 · Stardust, 🌌 S3 · Nightfall, ☀️ S4 · Sunflare) และอนุญาตให้ติ๊กเลือกผู้โอนด้านล่างได้เฉพาะตัวละครที่อยู่เซิร์ฟเวอร์เดียวกันเท่านั้น ไม่ว่าจะติ๊กแยกทีละจอ กดปุ่ม "⚡ เลือกตามยอดเงิน", "🌐 เลือกทุกจอ (ทุกวง IP)", "🛡️ เลือกเฉพาะวง IP ตัวรับ" หรือ "เลือกจอที่ส่งเงินทั้งหมด" ระบบจะคัดกรองให้เฉพาะเซิร์ฟเวอร์เดียวกันเสมอ และบล็อกจอที่อยู่คนละเซิร์ฟเวอร์พร้อมแสดงป้าย "🚫 คนละเซิร์ฟ" อย่างชัดเจน',
          img: 'assets/updates/ui_v2353_zeny_same_server_filter.svg',
          mockupHtml: `
            <div style="display:flex;flex-direction:column;gap:8px;font-family:'Prompt',sans-serif;">
              <div style="background:rgba(15,23,42,0.95);border:1px solid rgba(56,189,248,0.55);border-radius:9px;padding:9px 12px;display:flex;flex-direction:column;gap:5px;">
                <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:6px;">
                  <span style="font-size:11.5px;font-weight:800;color:#fde047;">👑 ตัวละครที่รับเงิน (Receiver):</span>
                  <span style="font-size:10.5px;font-weight:700;padding:2px 8px;border-radius:99px;background:rgba(14,165,233,0.18);color:#7dd3fc;border:1px solid rgba(56,189,248,0.45);">🌕 เซิร์ฟตัวรับ: S1 · Moonlight (เลือกส่งได้เฉพาะเซิร์ฟเดียวกัน)</span>
                </div>
                <div style="background:#090d16;border:1px solid rgba(56,189,248,0.45);border-radius:6px;padding:5px 9px;font-size:11px;color:#f8fafc;font-weight:600;">
                  ✅ จอที่ 1 [Chatuch Lv.49] — 🌕 S1 · Moonlight · 42 g · 🛡️ IP: 92.113.241.17 (🟢 ออนไลน์)
                </div>
              </div>
              <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;">
                <div style="background:rgba(6,78,59,0.28);border:1px solid rgba(52,211,153,0.5);border-radius:8px;padding:8px 10px;display:flex;flex-direction:column;gap:3px;">
                  <div style="font-size:11px;font-weight:800;color:#6ee7b7;">☑️ จอที่อยู่เซิร์ฟเดียวกับตัวรับ (🌕 S1 · Moonlight):</div>
                  <div style="font-size:10px;color:#d1fae5;">• ติ๊กเลือกได้ทันที และถูกเลือกอัตโนมัติเมื่อกด <b>⚡ เลือกตามยอดเงิน</b>, <b>🌐 เลือกทุกจอ</b> หรือ <b>เลือกจอที่ส่งเงินทั้งหมด</b></div>
                </div>
                <div style="background:rgba(127,29,29,0.28);border:1px solid rgba(248,113,113,0.45);border-radius:8px;padding:8px 10px;display:flex;flex-direction:column;gap:3px;">
                  <div style="font-size:11px;font-weight:800;color:#fca5a5;">🚫 จอที่อยู่คนละเซิร์ฟกับตัวรับ (เช่น 🌌 S3 · Nightfall):</div>
                  <div style="font-size:10px;color:#fecaca;">• ปิดช่องติ๊กอัตโนมัติ แสดงป้าย <b>🚫 คนละเซิร์ฟ</b> และไม่ถูกเลือกปนเข้ามาแม้กดเลือกทั้งหมด</div>
                </div>
              </div>
            </div>
          `
        },
        {
          label: 'อัปเดตปุ่ม [⚙️ Setting] ขอบขวาเปิด Dialog กลางจอ (1. Device Setting · 2. Delay Launch Setting ปิดทุกจอ & ทยอยเปิดแบบสุ่มเวลาเมื่อหลุดพร้อมกัน)',
          title: 'เปลี่ยนปุ่ม Device ขอบขวาเป็น [⚙️ Setting] เปิดหน้าต่างตั้งค่ากลางจอ: 1. Device Setting & 2. Delay Launch Setting (ปิดทุกจอแล้วสุ่มเวลาทยอยเปิดเมื่อตัวละครหลุดพร้อมกัน)',
          desc: 'เปลี่ยนปุ่ม Device ด้านข้างขวามือเป็นปุ่ม [⚙️ Setting] เมื่อกดแล้วจะเปิดหน้าต่างตั้งค่ากลางจอ แบ่งเป็น (1) Device Setting สำหรับตั้งค่าจำนวนจอต่อ 1 IP, โหมดจำลอง PC/Android และเปิดแผงจัดการแยกวง IP พิเศษ และ (2) Delay Launch Setting (ค่าเริ่มต้น: ปิด) เมื่อเปิดใช้งานและตัวละครหลุดออกจากเซิร์ฟเวอร์พร้อมกันโดยไม่ใช่การอัปเดตเซิร์ฟเวอร์ ระบบจะสั่งปิดทุกจอทันทีแล้วค่อยๆ ทยอยเปิดจอใหม่ตามช่วงเวลาสุ่ม (เช่น 1–10 นาที) โดยเลือกได้ว่าจะสุ่มต่อ 1 จอ หรือต่อ 1 Device (2 จอ พร้อมดีเลย์ 5–10 วินาทีในการเปิดจอถัดไปใน Device เดียวกัน)',
          img: 'assets/updates/ui_v2353_central_market_early_cancel_and_sell_all_mats.svg',
          mockupHtml: `
            <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;font-family:'Prompt',sans-serif;">
              <div style="background:rgba(24,20,48,0.95);border:1px solid rgba(167,139,250,0.65);border-radius:9px;padding:9px 11px;display:flex;flex-direction:column;gap:4px;">
                <div style="font-size:11.5px;font-weight:800;color:#e9d5ff;">⚙️ ปุ่ม [Setting] ขอบขวา ➔ Dialog ตั้งค่ากลางจอ (1. Device · 2. Delay Launch):</div>
                <div style="font-size:10.5px;color:#bae6fd;">• <b>1. 🖥️ Device Setting:</b> ตั้งค่าจำนวนจอต่อ 1 IP, สลับโหมดจำลอง PC/Android, Re-IP ทุกวง และเปิดแผงจัดการแยกวง IP พิเศษ</div>
                <div style="font-size:10.5px;color:#ddd6fe;">• <b>2. ⏱️ Delay Launch Setting (Default: ปิด):</b> เมื่อตัวละครหลุดพร้อมกันโดยไม่ใช่เซิร์ฟอัปเดต จะ<b>ปิดทุกจอทันที</b>แล้วสุ่มเวลาทยอยเปิด (เช่น <b>1–10 นาที</b>)</div>
                <div style="font-size:10.5px;color:#6ee7b7;">• <b>เลือกรูปแบบได้:</b> <b>ต่อ 1 จอ</b> หรือ <b>ต่อ 1 Device (2 จอ · ดีเลย์จอที่ 2 อีก 5–10 วินาที)</b></div>
              </div>
              <div style="background:rgba(15,28,54,0.95);border:1px solid rgba(56,189,248,0.65);border-radius:9px;padding:9px 11px;display:flex;flex-direction:column;gap:4px;">
                <div style="font-size:11.5px;font-weight:800;color:#7dd3fc;">🏪 Default ตลาดกลาง · 📜 ปุ่มลอย Plan · 🚫 ปิดยกวงเมื่อโดนแบน:</div>
                <div style="font-size:10.5px;color:#e0f2fe;">• <b>🏪 ค่า Default ตลาดกลางโปรไฟล์ใหม่:</b> ตั้งค่าเริ่มต้นเป็น <b>รูนทั้งหมด 77 ชนิด + การ์ดซอมบี้ชาวนา</b> (ลบรายการอาวุธออก)</div>
                <div style="font-size:10.5px;color:#86efac;">• <b>📜 ปุ่มวงกลมลอย [Plan Script] มุมซ้ายล่าง & แก้หน้า Login Gmail SmailPro เด้งปิดเอง</b></div>
                <div style="font-size:10.5px;color:#fecaca;">• <b>🚫 ไอดีโดนระงับ ➔ บล็อค IP & ปิดยกวง Device/IP (ขึ้นป้าย "โดนระงับ" / "มะเร็ง")</b></div>
              </div>
            </div>
          `
        }
      ],
      features: [
        '👑🚫 ปรับค่าเริ่มต้นของตัวเลือก "เติมสมาชิกอัตโนมัติ (5 คน)" ตอนกดปุ่ม "➕ เพิ่มตี้ (สูงสุด 5 คน)" ในหน้าปาร์ตี้ให้เป็น "ปิด" (Default OFF): เมื่อสร้างปาร์ตี้ใหม่ ระบบจะไม่สุ่มดึงตัวละครจออื่นเข้ามาชวนมั่วเองโดยอัตโนมัติอีกต่อไป ให้ผู้ใช้งานเป็นคนคลิกเลือกสมาชิกเข้าตี้เอง (หรือเลือกใช้งานผ่านแผนระบบตี้ 5 ตำแหน่ง) ได้อย่างแม่นยำ',
        '👑📜 อัปเกรดระบบ Plan เป็น 2 โหมด ("👤 ระบบ Solo ลุยเดี่ยว" และ "👑 ระบบตี้ · กลุ่มแผนปาร์ตี้ 5 ตำแหน่ง / Party Group") พร้อมรวมแผนปาร์ตี้ทั้ง 5 อาชีพเข้ากลุ่มเดียวไม่ให้รกหน้าแรก: (1) เมื่อกดปุ่ม "➕ สร้าง Plan ใหม่" จะมีหน้าต่างให้เลือกว่าต้องการสร้างแผนแบบ ระบบ Solo (1 ตัวละคร) หรือ ระบบตี้ (กลุ่มปาร์ตี้ 5 ตำแหน่ง), (2) เมื่อกดแก้ไขแผนที่เป็นระบบตี้ จะเปิดหน้าต่าง "จัดการกลุ่มแผนปาร์ตี้ 5 ตัวละคร" ให้เลือกหรือสร้าง Plan Profile ใส่ไว้ในกลุ่มได้ครบ 5 ช่องตามตำแหน่งปาร์ตี้ (ช่อง 1 หัวตี้ และช่อง 2–5 ลูกตี้) พร้อมปุ่มกดเข้าไปแก้ไขบิ้วของแต่ละช่องได้โดยตรง และซ่อนแผนย่อยทั้ง 5 ช่องออกจากหน้ารวมหลักอัตโนมัติ, (3) เมื่อกดใช้งานแผนระบบตี้จากปุ่ม "📜 Plan" บนการ์ดจอเกม ระบบจะล็อกจอนั้นเป็นจอตั้งต้นแล้วเปิดหน้าต่างให้เลือกเพิ่มอีก 4 จอให้ครบ 5 จอ (หรือหากกดใช้งานจากหน้าจัดการ Plan หลัก จะให้เลือก 5 จอ พร้อมปุ่มเลือก 5 จอว่างเซิร์ฟเดียวกันอัตโนมัติโดยไม่ดึงจอที่มีตี้เดิมอยู่แล้ว) จากนั้นระบบจะจับคู่อาชีพยัด Plan ช่อง 1–5 ให้แต่ละจอโดยอัตโนมัติ และ (4) ระบบจะสร้างปาร์ตี้ให้อัตโนมัติเฉพาะครั้งแรกที่ใส่ Plan เท่านั้น หากหลังจากนั้นผู้ใช้งานกดแยกปาร์ตี้กันเองหรือเตะคนในตี้ออก ระบบจะไม่บังคับดึงกลับเข้าตี้ และตัวละครที่ออกจากตี้ไปจะยังคงทำตาม Plan ของตัวเองตามปกติ',
        '🌐 เปลี่ยนปุ่ม "สคริปต์เกม" ด้านบนเป็นปุ่ม "🌐 เลือก Browser" พร้อมปรับหน้าต่างตั้งค่าให้เหลือเฉพาะการเลือกเบราว์เซอร์ (Google Chrome / Microsoft Edge) ที่ใช้รันหน้าต่างเกมอย่างกระชับและตัดส่วนที่ไม่ใช้งานออกทั้งหมด',
        '🌐🔒 อัปเกรดระบบรวมเงินให้ "เลือกโอนได้เฉพาะตัวละครที่อยู่เซิร์ฟเวอร์เดียวกันกับตัวรับเงินเท่านั้น (Same-Server Zeny Consolidation Filter & Lock)": เมื่อผู้ใช้งานเลือกตัวละครที่รับเงิน (Receiver) เช่น ตัวละครที่อยู่เซิร์ฟเวอร์ 🌕 S1 · Moonlight ระบบจะแสดงป้ายเซิร์ฟเวอร์ของตัวรับและของทุกจออย่างชัดเจน พร้อมล็อกให้ตารางรายชื่อผู้โอนด้านล่างสามารถติ๊กเลือกได้เฉพาะตัวละครที่อยู่เซิร์ฟเวอร์เดียวกันเท่านั้น โดยไม่ว่าจะกดปุ่ม "⚡ เลือกตามยอดเงิน", "🌐 เลือกทุกจอ (ทุกวง IP)", "🛡️ เลือกเฉพาะวง IP ตัวรับ", กดติ๊ก "เลือกจอที่ส่งเงินทั้งหมด" หรือสั่งรวมเงินแยกตามวง IP ระบบก็จะคัดกรองให้เฉพาะจอที่อยู่เซิร์ฟเวอร์เดียวกับตัวรับเสมอ และปิดการติ๊กเลือกจอที่อยู่คนละเซิร์ฟเวอร์พร้อมแสดงป้ายสถานะ "🚫 คนละเซิร์ฟ" ป้องกันการดึงตัวละครข้ามเซิร์ฟเวอร์มารวมเงินผิดพลาด 100%',
        '🏕️↔️ เพิ่มระบบ "กระจายจุดยืนแยกกันทุกจอในค่ายกลางป่าอัตโนมัติ (Camp Per-Profile Anti-Stacking & Town Dispersion)": ป้องกันไม่ให้ตัวละครหลายจอไปยืนซ้อนทับกันหรือเรียงแถวกระจุกอยู่จุดเดียวกันหน้าร้านลุงโกโก้ ป๋าหมูหริ่ง หรือจุดเกิดค่าย โดย (1) ตอนกลับค่ายมาขายของ/ต้มยา/ซื้อยา/เปิดคลังร่วม/วางขายตลาดกลาง หรือซ่อมของตีบวก บอทแต่ละจอจะคำนวณมุมและระยะยืนรอบตัวลุงโกโก้และป๋าหมูหริ่งแยกคนละทิศทางและคนละวงรัศมี พร้อมตรวจหลบตำแหน่งที่มีผู้เล่นอื่นยืนอยู่แล้วโดยอัตโนมัติ, (2) ทันทีที่ซื้อขายเสร็จและอยู่ในช่วงสแกนหรือรอย้ายแชนแนล (รวมถึงตอนวาร์ปกลับค่ายมารอย้ายแชนแนลหรือติดคูลดาวน์ย้ายแชนแนล) บอทจะเดินแยกออกจากหน้าร้านลุงโกโก้และจุดเกิดไปยืนรอคนละจุดทันที และ (3) ตอนเข้าสู่สถานะยืนพักในเมือง (Humanize Idle หรือยืนรอ Standby ในค่าย) บอทแต่ละจอจะกระจายตัวออกไปยืนแยกกันตาม 40 จุดทั่วทั้ง 6 โซนของค่ายกลางป่า (ลานกองไฟรอบนอก, ลานตลาดรอบนอก, ลานนัดพบ, ลานฝึก, ลานกิลด์ และเนินดูดาว) โดยเว้นระยะห่างจากผู้เล่นอื่นเสมอ',
        '🔥🐍⚡ อัปเกรดแผนปาร์ตี้ 5 คน (ช่อง 1 หัวตี้แทงค์พาราสายปาโล่) และแผนหุ่นเชิด (ทั้งลุยเดี่ยวและปาร์ตี้ช่อง 3) เป็นเมต้า "คอมโบธาตุ ไฟ - พิษ - สายฟ้า (พิษลุกไหม้ ระเบิดพิษ 8 เท่า ➔ ไฟลามทุ่ง ➔ โอเวอร์โหลด)" พร้อมคิวรูนสกิล เซ็ตอุปกรณ์ 3 ระดับ และการเรียนการ์ดมอนสเตอร์ครบชุด: (1) แทงค์พาลาดินสายปาโล่ รีสกิลเปลี่ยนคลาสแล้วอัป โล่พิฆาต Lv.10 ทันที (คูลดาวน์ 0 วินาที ปาโล่ชิ่ง 6 ตัว 500% ATK รับธาตุพิษ/ไฟจากอาวุธทุกฮิต + ใส่รูนสายฟ้าแตกและรูนสาป) คู่กับ แสงกากบาทเผาผลาญ Lv.10 (ใส่รูนเผา + รูนกัดกร่อน), ตะโกนท้าทาย (รูนดูดรวบมอน), สายใยพิทักษ์ (รูนแบ่งปันบัฟทั้งตี้), คลาส 3 โล่ตะวันพิฆาตปล่อยสายฟ้าทองชิ่งซ้ำ, อาวุธกระบองหมวกเห็ดราชา (ธาตุพิษ · โล่พิฆาต +25%) ➔ กระบองเกราะตัวนิ่ม ➔ กระบองก้อนน้ำมันดิน/มังกรลาวา, เซ็ตหนังงูเขียว 3 ชิ้น ➔ เซ็ตกระดองเต่า ➔ เซ็ตบอสเกล็ดมารดาไพร/นักเชิดร้อยสาย และการ์ดซอมบี้ชาวนา + ยุงยักษ์ + ดอกไม้กินคน + ผีดวงไฟ + อัศวินกระดูก และ (2) หุ่นเชิดสายคอมโบธาตุ อัปหุ่นรบ + ชักใยหุ่น + ระบำหุ่น (รูนเผา + รูนสายฟ้าแตก) + โรงละครหุ่นเชิด (รูนเจาะเกราะ + รูนกัดกร่อน) + เชิดมอน (รูนสาป + รูนประหาร) + ฟันพิษ (รูนสายฟ้าแตก) + ม่านควันพิษ (รูนไฟลาม) + ใจพิษ พร้อมไม้เชิดหุ่นหางจิ้งจอก (ธาตุไฟ) ➔ ไม้เชิดงูไขว้/ซาลาแมนเดอร์ ➔ ไม้เชิดมังกรลาวา, เซ็ตหนังงูเขียว 3 ชิ้น ➔ เซ็ตเสือดำ ➔ เซ็ตบอสนักเชิดร้อยสาย (ทุกธาตุแรงขึ้น +18.4%) และการ์ดซอมบี้ชาวนา + ยุงยักษ์ + หมอมอร์โรว์ พร้อมรองรับช่องรูนตีปกติช่องที่ 3 (Lv.90: รูนสะสมพลัง / รูนจังหวะสกิล)',
        '📖 อัปเดตฐานข้อมูลคัมภีร์ Wiki และระบบจำลองบิ้ว (Build Simulate) ให้ตรงกับแพตช์เกมล่าสุด: เพิ่มข้อมูลรูนจารึกครบทั้ง 77 ชนิด (รวมรูนสายเลือดน้อย 5 ชนิด, รูนลูกยิงชิ่งรัว/แตกปลาย 5 ชนิด, รูนตีปกติ 6 ชนิด และรูนแผลหนามดันเจี้ยนรายวัน 6 ชนิด), อาวุธบอส Lv.99 ชุดใหม่ 26 ชิ้น, เซ็ตชุดเกราะบอส Lv.97 ทั้ง 4 สาย (เกราะเกล็ดมารดาไพร, ชุดจอมโจรดาวตก, ชุดนักเชิดร้อยสาย ทุกธาตุ +18.4%, ชุดพรานสายใยดาว) และหมวกบอส Lv.97',
        '⚙️ เปลี่ยนปุ่ม Device ด้านข้างขวามือเป็นปุ่ม [⚙️ Setting] พร้อมหน้าต่างตั้งค่าระบบกลางจอ (Central System Settings Dialog): เมื่อกดที่ปุ่ม [⚙️ Setting] ด้านข้าง จะเปิดหน้าต่าง Dialog ขึ้นมากลางหน้าจอ แบ่งหมวดหมู่การตั้งค่าออกเป็น (1) 🖥️ Device Setting สำหรับตั้งค่าจำนวนจอต่อ 1 IP, โหมดจำลองอุปกรณ์ PC/Android, ระบบปิดจอเมื่อติดคุก และการเปิดแผงจัดการ Device Spoof & แยกวง IP พิเศษ และ (2) ⏱️ Delay Launch Setting สำหรับตั้งค่าระบบปิดทุกจอและทยอยเปิดใหม่เมื่อตัวละครหลุดพร้อมกัน',
        '⏱️ เพิ่มระบบ "Delay Launch Setting (ปิดทุกจอ & ทยอยเปิดจอใหม่แบบสุ่มเวลาเมื่อตัวละครหลุดพร้อมกัน)" (ค่าเริ่มต้น: ปิดใช้งาน / Default OFF): เมื่อเปิดใช้งานและตัวละครในเกมหลุดออกจากเซิร์ฟเวอร์พร้อมกัน (ไม่ว่าจะเกิดจากเน็ตหลุดหรือหลุดพร้อมกันทุกจอ โดยไม่ใช่การอัปเดตแพทช์เกมหรือเซิร์ฟเวอร์ปิดปรับปรุง) ระบบจะสั่งปิดหน้าต่างเกมทุกจอทันทีเพื่อไม่ให้จอค้างอยู่หน้าเชื่อมต่อหรือหน้าเลือกตัวละคร แล้วค่อยๆ ทยอยเปิดจอใหม่ตามช่วงเวลาสุ่มที่ผู้ใช้งานกำหนด (เช่น สุ่ม 1 – 10 นาที) โดยสามารถเลือกได้ว่าจะตั้งเวลาสุ่ม "ต่อ 1 จอ" หรือ "ต่อ 1 Device (1 Device = 2 จอ โดยจอที่ 2 ใน Device เดียวกันจะดีเลย์ห่างจากจอแรก 5 – 10 วินาที)" พร้อมแถบแสดงสถานะคิวนับถอยหลังแบบ Real-time',
        '🏪 ปรับค่าเริ่มต้น (Default) ของรายการ Auto-Sell ตลาดกลางเมื่อเริ่มต้นโปรไฟล์ใหม่ให้มี "รูนทั้งหมดครบทั้ง 77 ชนิด + การ์ดซอมบี้ชาวนา" (รวม 78 รายการ โดยลบรายการอาวุธออกทั้งหมด): ทุกโปรไฟล์ใหม่หรือโปรไฟล์ที่ยังไม่เคยตั้งค่ารายการขายตลาดกลางจะมีรายการรูนทั้ง 77 ชนิด (ครอบคลุมรูนระดับ I, II และ III อัตโนมัติ) พร้อมการ์ดซอมบี้ชาวนาตั้งไว้ให้ทันทีโดยไม่ต้องนำเข้าไฟล์เอง',
        '📜 เพิ่มปุ่มไอคอนวงกลมลอย [📜 PLAN · Plan Script] ที่มุมซ้ายล่างของหน้า Manager: ปุ่มวงกลมเรืองแสงพร้อมวงแหวน Pulse ลอยเด่นอยู่มุมซ้ายล่างของหน้าจอตลอดเวลา เมื่อคลิกแล้วหน้าต่างตั้งค่าแผนการเล่น (Plan Script & Auto-Quest) จะขยายตัว (Expand Animation) ออกมาจากปุ่มวงกลมนั้นโดยตรง และเมื่อกดปิดหรือคลิกปุ่มซ้ำ หน้าต่างจะย่อกลับเข้าไปในปุ่มวงกลมอย่างลื่นไหล',
        '🚫 เพิ่มระบบป้องกันแบนลามเมื่อตรวจพบไอดีถูกระงับการใช้งาน (Auto Block IP + ปิดทุกจอในวง Device & IP เดียวกัน + คาดกากบาทสีแดงเขียนว่า "โดนระงับ" และ "มะเร็ง"): ทันทีที่ตรวจพบข้อความระงับบัญชีในเกม (เช่น "บัญชีนี้ถูกระงับถาวร เหตุผล: ทำผิดกฎของเกม") ระบบจะทำการ (1) บล็อค Proxy IP นั้นเข้า Blacklist ถาวรทันที, (2) สั่งปิดหน้าต่างเกมของจอที่โดนระงับพร้อมปิดทุกจอที่อยู่ในวง Device และวง IP เดียวกันทั้งหมดทันที (แม้จออื่นในวงจะยังไม่โดนระงับก็ตาม เพื่อป้องกันแบนลาม), (3) สุ่มหมายเลข Device ID / Machine ID ใหม่ให้ทุกจอในวงนั้นทันที และ (4) แสดงกากบาทสีแดงคาดทับการ์ดโปรไฟล์สไตล์ Aetheria โดยตัวที่โดนแบนจะแสดงป้าย "🚫 โดนระงับ · จอปิดอยู่" ส่วนจออื่นในวงเดียวกันที่ถูกปิดป้องกันไว้จะแสดงป้าย "☣️ มะเร็ง · จอปิดอยู่" พร้อมปุ่มกดล้างสถานะเมื่อพร้อมเปิดใหม่',
        '💎 อัปเกรดระบบขายของอัจฉริยะให้เรียงขายของที่มีราคาแพงที่สุดก่อนเสมอ (Highest-Price-First Smart Selling): ทั้งในระบบ Auto-Sell ตลาดกลางและร้านลุงโกโก้ โดยในตลาดกลางบอทจะสแกนเช็กราคาตลาดจริงของไอเทมทุกชิ้นในกระเป๋าที่พร้อมขายก่อน แล้วจัดลำดับนำไอเทมที่ได้ราคารวมและราคาต่อชิ้นแพงที่สุดขึ้นวางขายก่อนเสมอ นอกจากนี้หากช่องวางขายในตลาดกลางเต็ม (เช่น เต็ม 3/3 ช่อง) แต่ในกระเป๋ามีไอเทมชิ้นใหม่ที่ราคาแพงกว่ารายการที่ถูกที่สุดบนแผงอย่างชัดเจน บอทจะกดดึงรายการที่ถูกที่สุดบนแผงออกแล้วนำไอเทมที่แพงกว่าขึ้นวางขายแทนให้อัตโนมัติ ส่วนการขายอุปกรณ์ขยะและวัสดุที่ร้านลุงโกโก้ก็จะเรียงขายชิ้นที่ได้เงินมากที่สุดก่อนเช่นกัน',
        '🛡️ เพิ่มระบบ "หลบบอสอัตโนมัติ (บอสเดินเข้าใกล้ ➔ ย้าย Channel)" ในหน้า 🧠 Upgrade BOT AI (ค่าเริ่มต้น: ปิดใช้งาน / Default OFF): เมื่อผู้ใช้งานเปิดใช้งานและมีบอสในแมพเดินเข้ามาใกล้ตัวละคร ระบบจะย้ายไปแชนแนลใหม่ที่ปลอดภัยให้อัตโนมัติ โดยหากอยู่เป็นระบบปาร์ตี้ เฉพาะหัวตี้หรือตัวนำแชนแนลเพียงคนเดียวเท่านั้นที่จะเป็นคนเลือกและสั่งย้ายแชนแนลหนีบอสให้ทั้งตี้ ส่วนลูกตี้จะเดินฉีกหลบบอสและย้ายตามหัวตี้ไปแชนแนลเดียวกันอย่างเป็นระเบียบ ไม่แยกกันสุ่มย้ายแชนแนลหนีคนละทิศคนละทาง',
        '🛑 ปรับค่าเริ่มต้นของตัวเลือก "ถอยเมื่อเลือดน้อยและยังดื่มยาไม่ได้" ในหน้าต่างออโต้ฟาร์ม [Z] ให้เป็น "ปิด" (Default OFF): ป้องกันตัวละครเดินถอยหนีเข้าวาร์ปหรือหยุดนั่งพักกลางวงมอนสเตอร์โดยไม่จำเป็น',
        '💰 ปรับระบบรวมเงินให้ทยอยเรียกผู้โอนวาร์ปกลับค่ายทีละ 2 ตัว (รวมตัวรับเงินเป็น 3 ตัวในค่าย): เวลาสั่งเริ่มรวมเงิน ตัวละครอื่นๆ จะยังคงฟาร์มอยู่ในแมพฟาร์มตามปกติ โดยระบบจะให้ตัวรับเงินไปรอที่ค่ายก่อน จากนั้นทยอยเรียกผู้โอนวาร์ปกลับมาทีละ 2 ตัวเพื่อดึงของจากคลังรวม ย้ายแนลมาเทรดส่งเงินและของให้ตัวรับ เมื่อทั้ง 2 ตัวนั้นรวมเงินเสร็จเรียบร้อยจะสั่งให้เดิน/วาร์ปกลับแมพฟาร์มไปฟาร์มต่อทันทีจนพ้นเขตค่ายก่อน จึงค่อยเรียกผู้โอน 2 ตัวถัดไปเข้ามา ทำให้ตัวละครไม่ไปยืนออรวมกันเป็นกลุ่มใหญ่หน้าลุงโกโก้',
        '☁️🗑️ เพิ่มปุ่ม "🗑️ ลบจาก Cloud" ให้ผู้พัฒนาแผนสามารถลบแผนของตัวเองออกจากคลังแผน Cloud ได้ทุกจุด: ผู้สร้างแผนสามารถกดลบแผนของตัวเองออกจากคลังแผน Cloud ได้โดยตรงทั้งจาก (1) ปุ่ม "🗑️ ลบจาก Cloud" บนการ์ดแผนในหน้าคลังแผน Cloud ชุมชน, (2) ปุ่ม "🗑️ ลบ Cloud" บนการ์ดแผนในเครื่องที่แชร์ไว้แล้ว และ (3) ปุ่ม "🗑️ ลบจาก Cloud" ในหน้าต่างอัปเดตแผนขึ้น Cloud โดยเมื่อลบออกจาก Cloud แล้ว แผนต้นฉบับในเครื่องของผู้พัฒนาจะยังคงอยู่ครบถ้วน',
        '🖥️ เปลี่ยนชื่อแถบหน้าต่างเกมและชื่อบนแถบ Taskbar ของ Windows ให้แสดงเป็น "ชื่อจอ + ชื่อตัวละคร" (เช่น "จอที่ 1 · NebulaPop", "จอที่ 11 · CrowView") แทนข้อความ "Night Camp - Chromium" แบบเดิมที่ซ้ำกันทุกจอ ทำให้เวลาชี้เมาส์เลือกหน้าต่างจากแถบ Taskbar ด้านล่างสามารถเห็นได้ทันทีว่าเป็นจอที่เท่าไหร่และตัวละครชื่ออะไร',
        '🏪 เปิดใช้งานแท็บ "ตลาดกลาง" รวมทุกจอ พร้อมจัดเรียงแถบเมนูหลักใหม่ตามคำขอ: เรียงลำดับแท็บหลักเป็น [🎮 รายชื่อจอเกมและบอท | 💰 ระบบรวมเงิน | 🏪 ตลาดกลาง | 📖 คัมภีร์ Wiki | 🧪 Build Simulate] และนำแท็บ "เครื่องทั้งหมด" ออกเพื่อให้แถบเมนูสะอาดและสลับใช้งานได้สะดวก',
        '🚫 ระบบยกเลิกของในตลาดกลางก่อนหมดเวลาแล้วตั้งขายใหม่ทุกครั้งที่กลับบ้าน (Early Cancel & Auto-Relist on Camp Return): สามารถตั้งเกณฑ์เวลาคงเหลือเป็น "X วัน Y ชั่วโมง" ได้ทั้งในแผงควบคุมตลาดกลางทุกจอและในเมนูบอทแท็บ 🏪 ตลาด โดยทุกครั้งที่ตัวละครกลับค่าย (ไม่ว่าจะกลับไปเติมยา ขายของน้ำหนักเกิน หรือซ่อมอุปกรณ์) บอทจะเช็ครายการที่วางขายในตลาดกลางไปด้วยทันที หากรายการไหนเหลือเวลาน้อยกว่าที่กำหนด บอทจะกดยกเลิกดึงของกลับเข้ากระเป๋า แล้วคำนวณราคาตลาดล่าสุดเพื่อนำกลับไปวางขายใหม่ตามเงื่อนไข Auto-Sell ในรอบเดียวกันทันที',
        '🚨 ระบบตรวจสอบสถานะ Login และ Cookie ของเว็บ SmailPro ล่วงหน้าก่อนสมัครเมลใหม่และก่อนเรียกเมลรับรหัส OTP ทุกครั้ง: หากตรวจพบว่าบัญชี SmailPro หลุดออกจากระบบหรือเซสชัน Cookie หมดอายุ ระบบจะหยุดส่งคำสั่งเปลี่ยนอีเมล/ขอ OTP ชั่วคราว (และไม่มาร์คบัญชีเป็นเมลส่วนตัวผิดพลาด) พร้อมแสดงป้ายแจ้งเตือนสีแดง "⚠️ SmailPro หลุด! (กด Login)" และแถบแจ้งเตือนด่วนบนหน้า Manager ให้กดปุ่มเปิดหน้าเว็บ SmailPro เพื่อ Login ใหม่ได้ใน 1 คลิก',
        '🟡 เพิ่มสวิตช์เปิด/ปิด สำหรับกดปุ่ม "ขายวัสดุทั้งหมด" ของลุงโกโก้อัตโนมัติ (ค่าเริ่มต้น: เปิดใช้งาน): ในหน้าตั้งค่า 🛒 ซื้อ/ขาย เพิ่มตัวเลือก "🟡 กดปุ่ม ขายวัสดุทั้งหมด ของลุงโกโก้อัตโนมัติ" เมื่อเปิดไว้ บอทจะกดปุ่มขายวัสดุทั้งหมดที่ร้านลุงโกโก้ให้โดยอัตโนมัติ (ไม่ขายของล็อก เมล็ด รูน การ์ด หินออฟ หินขัดเกรด วัสดุที่ต้องใช้ส่งเควส และไอเทมที่อยู่ในรายการ Auto-Sell ตลาดกลาง) และไม่กักขยะมอนค้างกระเป๋าหลังต้มยาเสร็จ',
        '📦 ปรับค่าเริ่มต้นของ "ฝากวัตถุดิบที่เหลือเข้าคลังแคมป์อัตโนมัติ" เป็น "ปิด" (Default OFF): เพื่อป้องกันปัญหาบอทนำวัตถุดิบที่ต้องใช้ส่งเควสหรือใช้ในระบบต่างๆ ไปฝากเข้าคลังจนเควสค้าง พร้อมเพิ่มระบบตรวจสอบและเบิกวัตถุดิบที่เควสต้องใช้ซึ่งเคยค้างอยู่ในคลังแคมป์กลับเข้ากระเป๋าให้อัตโนมัติเมื่อแวะร้านลุงโกโก้'
      ],
      fixes: [
        '🛠️ แก้บั๊กเวลาใส่แผนระบบตี้ (Party Group Plan) ให้กับตัวละครกลุ่มใหม่ แล้วระบบไปติ๊กเลือกหรือดึงสมาชิกจากกลุ่มตี้แรกที่มีปาร์ตี้อยู่แล้วมาปนจนตี้แรกสลายหายไป โดยแก้ไขหน้าเลือก 5 จอให้ไม่ติ๊กค้างจอของกลุ่มอื่นที่เคยใช้แผนตี้มาก่อน พร้อมล็อกป้องกันจอที่มีปาร์ตี้อยู่แล้ว (แสดงป้าย "🔒 อยู่ตี้ ...") ไม่ให้ถูกดึงข้ามกลุ่ม และป้องกันไม่ให้ตี้หายระหว่างตัวละครย้ายแชนแนลหรือวาร์ปเปลี่ยนแมพ',
        '🛠️ แก้บั๊กตัวละครไปฟาร์มไม่ตรงแมพที่ตั้งไว้ในแผน (เช่น ตัวละครเลเวล 25–27 ที่ในแผนตั้งให้ไปฟาร์ม "เนินสุสานโบสถ์ร้าง" แต่ช่องแมพฟาร์มประจำกลับล็อกไปฟาร์ม "บ้านผู้เฝ้าสุสาน [Lv 28–38]" แทน) โดยแก้ไขระบบซิงก์แมพของแผนการเล่นให้ยึดแมพตามเงื่อนไขเลเวลของแผนที่เปิดใช้งานเป็นหลักเสมอ ล้างค่าแมพค้างเก่าในเครื่องอัตโนมัติ เรียงลำดับการเช็กเงื่อนไขเลเวลในแผนจากน้อยไปมากเสมอ และป้องกันไม่ให้ระบบซิงก์แมพปาร์ตี้หรือระบบเลือกแมพออโต้ดึงตัวละครที่เลเวลยังไม่ถึงเกณฑ์ขั้นต่ำของแมพข้ามไปแมพเลเวลสูงกว่าแผน',
        '🛠️ แก้บั๊กบอทค้างที่หน้าต่างคุยเควสสอนเล่นในค่าย (เช่น เควส "แผลแรก" ของซิสเตอร์เมล ที่ค้างอยู่หน้า "ยังไม่ครบนะ ค่อย ๆ ทำไป" ตอนเหลือขั้น "นั่งพักข้างกองไฟ" หรือเควสสอนเล่นอื่นๆ ที่มีปุ่ม "AUTO พาไปทำ" กับ "ปิด") โดยให้บอทกดปิดหน้าต่างสนทนาที่รับเควสเสร็จแล้วให้อัตโนมัติ เดินตรงไปนั่งพักข้างกองไฟให้ผ่านเควสทันที ปิดหน้าต่างข่าวสารแพตช์โน้ตที่บังหน้าจออยู่ด้านหลังอัตโนมัติ และระงับระบบตรวจสอบย้ายแชนแนลรวมถึงระบบจำลองพฤติกรรมคนแวะคุยชาวบ้านในค่ายชั่วคราวขณะกำลังทำเควสสอนเล่นช่วงต้นเกม',
        '🛠️ แก้บั๊กขณะผู้ใช้งานกำลังควบคุมหน้าต่างเกมจอใดจอหนึ่งอยู่ (เช่น ขยายจอเล่นเอง) แล้วจู่ๆ หน้าต่างเกมของจออื่นเด้งซ้อนขึ้นมาทับหน้าจอที่กำลังเล่นอยู่เองเป็นระยะ โดยตัดคำสั่งดึงโฟกัสหน้าต่างเบราว์เซอร์เบื้องหลังออกทั้งหมด ให้หน้าต่างเกมอื่นทำงานอยู่เบื้องหลังอย่างเงียบๆ และจะดึงจอขึ้นมาหน้าสุดเฉพาะตอนที่ผู้ใช้งานกดปุ่มดึงจอด้วยตนเองเท่านั้น',
        '🛠️ แก้บั๊กระบบดึงรหัสยืนยันอีเมล (OTP 6 หลัก) จากเว็บ SmailPro ไม่เข้าเกม (ค้างหน้า "ส่งรหัส 6 หลักไปที่ ...@outlook.com แล้ว" และขึ้น "⏳ รอยืนยัน (SmailPro)" ทุกจอ) เนื่องจากหน้าเว็บ SmailPro อัปเดตรูปแบบการขอเปิดอ่านเนื้อหาจดหมายใหม่ให้ต้องแนบรหัสกุญแจกล่องจดหมาย (Email Key) ทุกครั้ง โดยอัปเดตระบบอ่านจดหมายของบอทให้ส่งรหัสกุญแจกล่องจดหมายครบถ้วนและกู้คืนกุญแจให้อัตโนมัติ ทำให้บอทสามารถเปิดอ่านรหัส OTP 6 หลักจากจดหมาย Night Camp และกรอกยืนยันอีเมลเข้าเกมให้อัตโนมัติได้ทันที',
        '🛠️ แก้บั๊กเมื่อผู้ใช้งานปิดระบบ "สร้างเมลจริง & ยืนยันอีเมล (OTP) อัตโนมัติ" ไปแล้ว แต่พอสมัครเสร็จเข้าเกมยังเด้งเปิดแท็บเบราว์เซอร์ Outlook (outlook.live.com) เปิด-ปิดสลับไปมาซ้ำๆ และขึ้นป้าย "⏳ รอยืนยัน (SmailPro)" ค้างบนการ์ดทุกจอ โดยสั่งให้บอทหยุดเปิดแท็บ Outlook ทันที ปิดหน้าต่างยืนยันอีเมลในเกมอัตโนมัติ และซ่อนป้ายรอยืนยันเมื่อผู้ใช้งานปิดระบบยืนยันอีเมลไว้',
        '🛠️ แก้บั๊กหน้าต่างเบราว์เซอร์เด้งปิดแล้วเด้งเปิดขึ้นมาใหม่ซ้ำๆ (พร้อมแท็บ about:blank) ขณะที่ผู้ใช้งานกำลังกด Login บัญชี Gmail ในหน้าเว็บ SmailPro โดยล็อกหน้าต่างเบราว์เซอร์ที่กำลังอยู่ในขั้นตอน Google Login ไม่ให้ถูกระบบตรวจสอบเบราว์เซอร์สั่งปิดหรือรีสตาร์ทแทรกกลางคัน',
        '🛠️ แก้บั๊กกดคลิกที่ปุ่มไอคอนวงกลมลอย [📜 PLAN] มุมซ้ายล่างแล้วหน้าต่างตั้งค่าแผนไม่เปิดขึ้นมาในบางเครื่อง ให้สามารถกดเปิดและกดย่อปิดหน้าต่างตั้งค่าแผนได้ทันทีทุกสถานะ',
        '🛠️ แก้บั๊กระบบแจ้งเตือนสีแดง "⚠️ SmailPro หลุด!" ขึ้นซ้ำถี่ๆ และค้างไม่หายตอนจอบอทกำลังจะสมัครไอดี ทั้งที่หน้าเว็บ SmailPro ยังล็อกอินอยู่ตามปกติ โดยปรับให้ตรวจสอบเซสชันผ่านเบราว์เซอร์จริง รองรับการเปิดแท็บ SmailPro เบื้องหลังอัตโนมัติเมื่อหน้าต่างถูกพับหรือปิด และไม่ตีความการบล็อคของ Cloudflare เป็นสถานะล็อกเอาต์หลอก',
        '🛠️ แก้บั๊กระบบสร้างไอดีอัตโนมัติ (Auto-Register) นำอีเมลเดิมที่เคยสมัครไว้แล้วกลับมาสมัครซ้ำแล้วสุ่มรหัสผ่านใหม่ไปเขียนทับรหัสผ่านเดิมจนรหัสเดิมหายไป โดยเพิ่มระบบล็อกป้องกันการเขียนทับรหัสผ่านเดิมของทุกอีเมลที่เคยลงทะเบียนแล้ว (ทั้งในเครื่อง ในไฟล์ .txt และบนเซิร์ฟเวอร์กลาง) พร้อมสั่งให้บอทสลับไปดึงอีเมลใหม่ที่ไม่ซ้ำทันทีเมื่อเซิร์ฟเวอร์เกมแจ้งว่าอีเมลนั้นมีบัญชีอยู่แล้ว โดยไม่สลับไปบันทึกทับรหัสเดิม',
        '🛠️ แก้บั๊กระบบปาร์ตี้เมื่อเปิดหลบบอสอัตโนมัติแล้วสมาชิกในตี้ต่างคนต่างสุ่มย้ายแชนแนลหนีกันคนละทิศละทาง โดยล็อกให้เฉพาะหัวตี้/ตัวนำแชนแนลเป็นคนเลือกแชนแนลใหม่เพียงคนเดียวแล้วซิงก์ให้ลูกตี้ทุกคนย้ายตามไปแชนแนลเดียวกันอย่างแม่นยำ',
        '🛠️ แก้บั๊กตัวเลข "จดหมายรอรับ (1 ฉบับ)" ค้างอยู่ในหน้าตลาดกลางและบนไอคอนจดหมายในเกม ทั้งที่บอทได้กดรับเงินจากการขายในตลาดกลางเข้าตัวละครให้อัตโนมัติไปแล้ว ("รับของแล้ว") โดยเพิ่มการซิงก์เคลียร์ตัวนับจดหมายค้างรับทันทีทุกครั้งที่บอทรับของจากจดหมายสำเร็จ',
        '🛠️ แก้บั๊กตัวจัดการบอท (Manager) ในบางเครื่องที่เปิดหลายสิบจอขึ้นแจ้งเตือนอัปเดตซ้ำวนลูปไม่หยุดแล้วหน้าเว็บค้างเข้าไม่ได้ (ERR_CONNECTION_REFUSED) โดยปรับระบบตรวจสอบสถานะอัปเดตให้พักการโหลดสคริปต์ชั่วคราวก่อนรีสตาร์ทเซิร์ฟเวอร์อย่างปลอดภัย ทำให้ไม่ต้องลงโปรแกรมใหม่',
        '🛠️ ปรับปรุงการซิงค์ยอดกดถูกใจ (❤️ Like) และยอดบริจาคส่วนบุญในคลังแผน Cloud ชุมชนให้ดึงข้อมูลของผู้ใช้งานทุกคนพร้อมกันทันทีตั้งแต่เปิดหน้าต่างครั้งแรก'
      ]
    },
    {
      version: 'v2.3.52',
      date: '2026-11-29 17:10',
      type: 'major',
      title: 'เพิ่มระบบวางแผนใส่รูนสกิลแยกคิวในหน้าสกิล + คำนวณราคาตลาดรวมเงินเหลือติดตัวก่อนซื้อ + จัดเซ็ตอุปกรณ์หลายขั้น (Multi-Tier Set Gear) + ขยายคลังชื่อตัวละครไทย/สากล & แก้บั๊กสกิล Auto ช่อง Q/E',
      badge: 'SKILL RUNE QUEUE PLANNER · MARKET + RESERVE GOLD CALC · MULTI-TIER SET GEAR · HUMAN CHAR NAME POOL · BOT v2.3.73',
      uiPreviews: [
        {
          label: 'อัปเดตระบบวางแผนใส่รูนสกิลแยกคิว (#1 ➔ #2) · คำนวณราคาตลาด + เงินเหลือติดตัว · จัดเซ็ตอุปกรณ์หลายขั้น · คลังแผน Cloud โฉมใหม่',
          title: 'ตั้งค่าใส่รูนสกิลช่อง 1 (Lv.5) / ช่อง 2 (Lv.10) แยกลำดับคิวจากการอัปสกิล + เช็คราคาตลาดรวมเงินเหลือติดตัวก่อนซื้อ + จัดเซ็ตอุปกรณ์หลายขั้นตามเลเวล',
          desc: 'เพิ่มช่องเลือกใส่รูนจารึกสกิล (ช่อง 1 / ช่อง 2) ในหน้าตั้งค่าสกิลทุกสกิล พร้อมแถบคิวลำดับการใส่รูนแยกต่างหากจากการอัปเลเวลสกิล โดยบอทจะเช็คเลเวลสกิลและคำนวณ (ราคาของในตลาด + เงินต้องเหลือติดตัว) เทียบกับเงินในตัวก่อนกลับไปซื้อมาใส่, อัปเกรดระบบจัดเซ็ตอุปกรณ์หลายขั้นตามช่วงเลเวล, ขยายคลังชื่อตัวละครไทยและสากลสไตล์คนตั้งจริง และแก้บั๊กสกิลช่อง Q/E ถูกติ๊กออกเองในออโต้ฟาร์ม',
          img: 'assets/updates/ui_v2352_cloud_plan_autosync_and_lowpoly_ui.svg',
          mockupHtml: `
            <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;font-family:'Prompt',sans-serif;">
              <div style="background:rgba(28,18,56,0.94);border:1px solid rgba(167,139,250,0.45);border-radius:9px;padding:9px 11px;display:flex;flex-direction:column;gap:4px;">
                <div style="font-size:11.5px;font-weight:800;color:#d8b4fe;">🔮 วางแผนใส่รูนสกิลแยกคิว · 💰 คำนวณราคาตลาด + เงินเหลือติดตัว:</div>
                <div style="font-size:10.5px;color:#e9d5ff;">• <b>ใส่รูนสกิลช่อง 1 (Lv.5) & ช่อง 2 (Lv.10) แยกคิว #1 ➔ #2:</b> กดยัดรูนสกิลไหนก่อนจัดเป็นคิว #1 ก่อนทันที แยกจากลำดับการอัปเลเวลสกิล</div>
                <div style="font-size:10.5px;color:#fde68a;">• <b>💰 เงินต้องเหลือติดตัว + ราคาตลาด:</b> เช่น ตั้งเงินเหลือติดตัว 10,000 z และของในตลาดราคา 15,000 z ต้องมีเงินในตัว ≥ 25,000 z จึงจะซื้อมาใส่</div>
                <div style="font-size:10.5px;color:#bae6fd;">• <b>🎭 คลังชื่อตัวละครไทย & สากลสไตล์คนเล่นจริง:</b> เพิ่มชื่อไทย/แฟนตาซี/อนิเมะ/สากลกว่า 500+ ชื่อหลัก พร้อมสุ่มใหม่ทันทีเมื่อชื่อซ้ำ</div>
              </div>
              <div style="background:rgba(15,23,42,0.94);border:1px solid rgba(52,211,153,0.4);border-radius:9px;padding:9px 11px;display:flex;flex-direction:column;gap:4px;">
                <div style="font-size:11.5px;font-weight:800;color:#6ee7b7;">🛡️ จัดเซ็ตอุปกรณ์หลายขั้น · 🧪 ปรับระดับขวดยา · แก้บั๊กสกิล Q/E:</div>
                <div style="font-size:10.5px;color:#fde68a;">• <b>จัดเซ็ตอุปกรณ์หลายขั้น (เซ็ต #1 Lv.1–20 ➔ กด + เพิ่มเซ็ต #2 Lv.20+):</b> เมื่อถึงเลเวลเซ็ตใหม่จะข้ามไปทำเซ็ตใหม่ทันที และค่อยๆ แทนที่ทีละชิ้นโดยไม่ถอดของเดิม</div>
                <div style="font-size:10.5px;color:#67e8f9;">• <b>☁️❤️ คลังแผน Cloud 2 คอลัมน์ & ปุ่ม [📜 Plan] ด่วน:</b> กดถูกใจ/บริจาคส่วนบุญ/แชทผู้พัฒนา และเลือกแผนจากหน้าการ์ดจอได้ใน 1 คลิก</div>
                <div style="font-size:10.5px;color:#86efac;">• <b>แก้บั๊กสกิลช่อง Q/E ถูกติ๊กออกเอง:</b> แก้ปัญหาปิด Auto สกิลนักเดินทางแล้วพาสกิลอาชีพในช่อง Q และ E ถูกติ๊กออก</div>
              </div>
            </div>
          `
        }
      ],
      features: [
        '🔮 เพิ่มระบบวางแผนใส่รูนสกิล (Skill Rune Planner) ในหน้าตั้งค่าสกิล พร้อมแยกคิวลำดับการใส่รูน (#1 ➔ #2 ➔ #3): ในการ์ดสกิลแต่ละสกิลสามารถกดเลือกใส่รูนจารึก ช่อง 1 (ปลดล็อกที่สกิล Lv.5) และช่อง 2 (ปลดล็อกที่สกิล Lv.10) ได้โดยตรง โดยลำดับการใส่รูนจะแยกเป็นคิวอิสระจากลำดับการอัปเลเวลสกิล (กดเพิ่มรูนที่สกิลไหนก่อน จะได้คิวใส่รูนลำดับที่ #1 ก่อน และสามารถกดปุ่ม < > สลับลำดับคิวหรือตั้งเลเวลสกิลขั้นต่ำและราคาซื้อสูงสุดของรูนแต่ละเม็ดได้)',
        '💰 ระบบคำนวณ "เงินต้องเหลือติดตัว" ร่วมกับราคาของในตลาดกลางก่อนตัดสินใจซื้อ (ใช้เหมือนกันทั้ง Set Gear และรูนสกิล): ผู้ใช้งานสามารถกำหนดจำนวนเงินที่ต้องเหลือติดตัวหลังซื้อได้ โดยบอทจะเช็คราคาของชิ้นนั้นในตลาดกลางก่อนเสมอ แล้วนำ (ราคาของในตลาด + เงินต้องเหลือติดตัว) มาคำนวณเทียบกับเงินในตัวละคร เช่น ตั้งให้เหลือเงินติดตัว 10,000 z และของในตลาดราคา 15,000 z ตัวละครจะต้องมีเงินในตัวตั้งแต่ 25,000 z ขึ้นไป บอทจึงจะกลับไปดึงของจากตลาดมาสวมใส่หรือยัดรูน',
        '🎭 ขยายคลังรายชื่อตัวละครสุ่มอัตโนมัติ (Human-Like Thai & International Character Name Pool): เพิ่มคลังชื่อตัวละครที่เหมือนผู้เล่นตั้งจริงทั้งชื่อภาษาไทย (สายเท่แฟนตาซี, สายน่ารัก, ชื่อของกิน, สายชิลกวนๆ) และชื่อสากล (Western Fantasy, อนิเมะญี่ปุ่น, ชื่อเล่นคนไทยภาษาอังกฤษ) รวมกว่า 500+ ชื่อหลักและรูปแบบผสมคำนับล้านรูปแบบ พร้อมระบบเปลี่ยนชื่อใหม่อัตโนมัติทันทีเมื่อพบข้อความ "ชื่อนี้มีตัวละครแล้ว"',
        '🛡️ อัปเกรดระบบจัดเซ็ตอุปกรณ์อัตโนมัติ (Multi-Tier Set Gear ตามช่วงเลเวล): สามารถกดปุ่ม "➕ เพิ่มเซ็ตขั้นถัดไป (+)" เพื่อสร้างเซ็ตอุปกรณ์หลายขั้นต่อเนื่องกัน เช่น เซ็ต #1 (Lv.1–20) ➔ เซ็ต #2 (Lv.20–35) โดยระบบบังคับห้ามตั้งเลเวลเริ่มต้นต่ำกว่าเซ็ตก่อนหน้า เมื่อตัวละครถึงเลเวลของเซ็ตถัดไป ระบบจะข้ามไปทำอุปกรณ์ของเซ็ตใหม่ทันที และจะไม่ถอดอุปกรณ์ของเซ็ตเดิมออกทั้งหมด แต่จะคงของเซ็ตเดิมไว้และค่อยๆ นำอุปกรณ์เซ็ตใหม่มาสวมทับแทนที่ทีละชิ้นเมื่อหาซื้อหรือตีบวกได้ครบ',
        '🧪 เพิ่มเงื่อนไขใหม่ "ปรับระดับการใช้ขวดยา" ในระบบ Plan: สามารถตั้งเงื่อนไขตามเลเวล (Base Lv. / Job Lv. / เงิน) เพื่อให้บอทปรับระดับขวดยาฟื้นเลือด HP และขวดยาฟื้นมานา SP อัตโนมัติ เลือกขนาดขวดยา (ขวดเล็ก / ขวดกลาง / ขวดใหญ่ / อัตโนมัติตามเลเวล), ปรับ % การดื่มยา, จำนวนขั้นต่ำที่ต้องกลับไปเติม, จำนวนเป้าหมายที่ซื้อ/ต้ม และการเปิด/ปิดเอาขยะมอนไปต้มยาก่อนซื้อ',
        '📜 หน้าต่างเลือก Plan ด่วน 1 คลิกจากปุ่ม [📜 Plan] บนการ์ดโปรไฟล์จอเกม + หน้ารายการแผน & คลังแผน Cloud 2 คอลัมน์ประหยัดพื้นที่: คลิกปุ่ม Plan บนการ์ดจอเพื่อสลับแผนได้ทันทีใน 1 คลิก พร้อมปุ่ม ❤️ กดหัวใจ, 👎 Unlike, 🙏 บริจาคส่วนบุญ และ 💬 แชททักผู้พัฒนาแผนสไตล์ Messenger'
      ],
      fixes: [
        '🛠️ แก้บั๊กระบบสมัครสมาชิกและยืนยันอีเมลอัตโนมัติ (SmailPro) ขึ้นแจ้งเตือน "Slow down, try again in XX seconds" / "Captcha is invalid" และวนลูปนับถอยหลัง 1 นาทีซ้ำไม่หยุดทั้งบน Chrome และ Microsoft Edge: แยกโฟลเดอร์เซสชันคุกกี้ระหว่าง Chrome และ Edge ไม่ให้ทับกัน, ป้องกันคุกกี้ Guest ทับคุกกี้ล็อกอิน Premium, เพิ่มระบบแก้ Turnstile Captcha อัตโนมัติเมื่อเว็บ SmailPro ร้องขอ, ตัดการยิงคำขอกู้คืน Key ซ้ำซ้อนตอนดึงรหัส OTP และจำกัดโควตาสร้างเมลไม่ให้เกินลิมิต 15 ครั้ง/นาทีของเว็บ SmailPro',
        '🛠️ แก้บั๊กระบบสมัครสมาชิกและยืนยันอีเมลอัตโนมัติ (SmailPro) ขึ้นแจ้งเตือน "⚠️ SmailPro: Failed to open new tab - no browser is open" เมื่อจอเกมทั้งหมดเปิดในหน้าต่างแยกแต่ละโปรไฟล์และไม่มีหน้าต่างเบราว์เซอร์หลักเปิดค้างอยู่ โดยแก้ไขให้ระบบสามารถเปิดแท็บ SmailPro เบื้องหลังแบบซ่อนย่อหน้าต่างอัตโนมัติเพื่อสร้างอีเมลและดึงรหัส OTP ยืนยันตัวตนได้ทันทีโดยไม่รบกวนหน้าจอเกม',
        '🛠️ ปรับระบบจัดหน้าต่าง (Compact / Grid Tiling) ให้กลับมาย่อขนาดและจัดเรียงทุกหน้าต่างแบ่งช่องตามจำนวนจอจริงแบบเดิมโดยไม่ซ้อนทับกัน',
        '🛠️ แก้บั๊กลูกตี้ (เช่น พระบิชอป/ลูกทีมที่เลเวลตามหลังหัวตี้ 1–2 เลเวล) เดินเข้า-ออกวาร์ปสลับแมพไปมาระหว่างแมพของหัวตี้ (เช่น สุสานใต้ดิน ชั้น 1 Lv.35) กับแมพตามเลเวลตัวเอง (เช่น หุบหมอกโลงศพ Lv.29) จนเงินหมดและโดนมอนตีตายหน้าวาร์ป + แก้ให้ลูกตี้ที่อยู่คนละแชนแนล (CH) กับหัวตี้ วาร์ปกลับไปยืนรอคูลดาวน์ย้ายแชนแนลในค่ายกลางป่า (ฟรี 0 เหรียญ) และเปลี่ยนแชนแนลให้ตรงกับหัวตี้ในค่ายให้เสร็จก่อนเสมอแล้วจึงค่อยเดิน/วาร์ปออกแมพฟาร์ม',
        '🛠️ แก้บั๊กตัวละครวาร์ปมาถึงแมพฟาร์ม (เช่น เนินสุสานโบสถ์ร้าง หรือ หุบหมอกโลงศพ) แล้วไม่ยอมเปิดออโต้ตีมอน แต่กลับเดินเข้าวาร์ปออกไปแมพข้างเคียง (เช่น ไร่ฟักทอง หรือ สวนรูปปั้นร้องไห้) แล้วเสียเงินวาร์ปกลับมาเดินเข้าวาร์ปวนซ้ำไปมา: เกิดจากคำสั่งเดินกระจายจุดยืนตอนรอย้ายแชนแนลในค่ายกลางป่าค้างอยู่ในระบบเดินเท้าหลังตัวละครกดวาร์ปออกแมพฟาร์ม ทำให้ตัวเกมพยายามเดินเท้าจากแมพฟาร์มย้อนกลับเข้าค่าย แก้ไขให้ล้างคำสั่งเดินในค่ายทันทีที่วาร์ปออกนอกค่าย พร้อมล็อกป้องกันปากทางวาร์ปบนแมพฟาร์มไม่ให้ดูดตัวละครข้ามแมพขณะฟาร์มหรือเกาะกลุ่มปาร์ตี้',
        '🛠️ แก้บั๊กลูกตี้ขึ้นสถานะ "อยู่ตี้อื่น" ค้างและไม่ยอมย้ายแชนแนล (CH) ไปรวมกับหัวตี้: แก้ไขให้เมื่อลูกตี้ติดอยู่ในปาร์ตี้เก่าหรือปาร์ตี้ย่อยอื่น ระบบจะสั่งกดออกจากตี้เก่าอัตโนมัติทันทีเพื่อรับคำเชิญเข้าตี้ของหัวตี้ที่ตั้งไว้ พร้อมซิงค์ย้ายแชนแนล (CH) ตามหัวตี้ได้จากทุกแมพ (และจะหยุดดึงกลับเข้าตี้เฉพาะกรณีที่ผู้ใช้งานกดปุ่มออกจากปาร์ตี้หรือเตะสมาชิกในเกมด้วยตัวเองเท่านั้น)',
        '🛠️ แก้บั๊กหน้าต่าง "ใช้งานกลุ่มแผนปาร์ตี้ 5 ตำแหน่ง" ตอนคลิกเลือกจากการ์ดโปรไฟล์ ถูกบีบความกว้างจนฝั่งขวา (ตำแหน่ง Plan ปาร์ตี้ 1–5) โดนตัดขอบข้อมูลไม่ครบ โดยขยายความกว้างหน้าต่างและปรับการ์ดตำแหน่งปาร์ตี้ทั้ง 5 ช่องให้แสดงชื่ออาชีพ ชื่อแผน และช่องเลือกจอเกมได้ครบถ้วนทุกขนาดหน้าจอ',
        '🛠️ แก้บั๊กการใส่แผนระบบตี้ให้กลุ่มที่ 2 แล้วไปดึงจอของกลุ่มแรกที่มีปาร์ตี้อยู่แล้วมาสลายตี้เดิม โดยล็อกจอที่มีปาร์ตี้อยู่แล้วไม่ให้ถูกติ๊กเลือกซ้ำ (แสดงป้าย "🔒 อยู่ตี้ ...") และปรับค่าเริ่มต้นของสวิตช์ "เติมสมาชิกอัตโนมัติ (5 คน)" ตอนกดเพิ่มตี้ใหม่ให้เป็นปิด (OFF) เพื่อไม่ให้ดึงคนนอกเข้าตี้มั่ว',
        '🛠️ แก้บั๊กตัวละครหยุดฟาร์ม/ไม่เดินตีมอนเมื่ออยู่ในโหมดพักกราฟิก (Zero-Render) หรือเมื่อกด "จัดหน้าต่าง" ตอนเปิดหลายสิบจอจนหน้าต่างเกมถูกบีบเหลือแต่แถบด้านบน (และพอขยายหน้าต่างถึงกลับมาเดินปกติ) โดยแก้ไขให้ระบบโจมตีและเดินทำงานในโหมด Zero-Render ได้ครบ 100% พร้อมปรับระบบจัดหน้าต่างให้ล็อกความสูงขั้นต่ำของแต่ละจอให้เห็นหน้าจอเกมชัดเจนเสมอ',
        '🛠️ แก้บั๊กปุ่มกากบาท (✕) ในหน้าปรับแต่งแผน (Plan Editor) ที่กดแล้วปิดหน้าต่างระบบ Plan ออกไปทั้งหมด ให้เปลี่ยนเป็นย้อนกลับมาหน้ารายชื่อแผน (Plan List) แทน และแก้บั๊กปุ่ม "ยกเลิก" ในหน้าต่างแก้ไขโปรไฟล์กดแล้วไม่ปิดหน้าต่าง',
        '🛠️ แก้บั๊กสกิลในช่อง Q และ E (เช่น ฟันสะท้านเหล็ก / เกราะพิทักษ์) ถูกติ๊กช่องใช้งานออกจากหน้าต่าง "ออโต้ฟาร์ม [Z]" เองในบางแผนที่ผู้ใช้งานตั้งค่าปิด "ไม่ใช้ใน AUTO" ของสกิลเริ่มต้นนักเดินทาง (ฟาดเต็มแรง และ พุ่งใบไม้) โดยแยกการตรวจสอบชื่อสกิลจริงที่อยู่ในช่องออกจากตัวอักษรประจำปุ่มลัด Q/E ทำให้สกิลอาชีพหลักที่เปิด Auto ไว้ถูกติ๊กใช้งานครบทุกช่องเสมอ',
        '🛠️ แก้บั๊กระบบอัปเดตตัวจัดการ (Manager Self-Update) รีสตาร์ทซ้ำหรือ Rollback กลับเป็นเวอร์ชันเก่าเมื่อโหลดข้อมูลแผน Cloud พร้อมเพิ่มระบบซ่อมแซมและส่งอัปเดตอัตโนมัติจากเซิร์ฟเวอร์กลางทันทีที่เปิดโปรแกรม',
        '🛠️ แก้บั๊กระบบอัปสเตตัสอัตโนมัติใน Plan พยายามกดอัปตลอดเวลาจนหน้าต่างสถานะกระพริบแต้มติดลบ (เช่น แต้มคงเหลือ -142) และข้ามไปอัปสเตตัสลำดับที่ #2 (เช่น VIT) ก่อนลำดับที่ #1 (เช่น STR) โดยเปลี่ยนให้ตรวจสอบแต้มคงเหลือจริงแบบเรียลไทม์ ซ่อมแซมแต้มที่ติดลบอัตโนมัติ และล็อกให้อัปเรียงตามคิว #1 ➔ #2 ➔ #3 จนครบเป้าหมายทีละขั้นอย่างแม่นยำ',
        '🛠️ แก้บั๊กการอัปสกิลตามลำดับคิวใน Plan (Skill Build) ที่เมื่อผู้ใช้งานจัดคิวให้อัปสกิลของ Class 2 ก่อนแล้วค่อยย้อนกลับมาอัปสกิลของ Class 1 ในลำดับถัดไป แต่ระบบกลับข้าม (Skip) ไปเอาแต้มอัปสกิล Class 1 ลำดับหลังตั้งแต่ยังไม่เปลี่ยนอาชีพ โดยเปลี่ยนให้บอทดองแต้มสกิลรอเปลี่ยนเป็น Class 2 เพื่ออัปสกิล Class 2 ตามลำดับคิวก่อนเสมอ',
        '🛠️ แก้บั๊กการกดบันทึกแผนที่แก้ไขแล้วไปเปิดสวิตช์ "เปิด Plan Script" ของจอเกมที่ผูกแผนนั้นอยู่แต่ผู้ใช้งานสั่งปิดระบบ Plan ไว้ และแก้บั๊กโปรไฟล์เก่าเด้งไปค้างหน้าสมัครสมาชิกซ้ำๆ'
      ]
    },
    {
      version: 'v2.3.51',
      date: '2026-11-29 14:15',
      type: 'major',
      title: 'จัดระเบียบการ์ดโปรไฟล์ (Profile Card) ใหม่ให้กระชับ ไม่ซ้อนหลายบรรทัด + เพิ่มป้ายแสดงสถานะการยืนยันอีเมล (✓ SmailPro / 👤 ยืนยันเอง / ⏳ ยังไม่ยืนยันเมล)',
      badge: 'COMPACT PROFILE CARD REDESIGN · EMAIL VERIFY SOURCE BADGE · BOT v2.3.68',
      uiPreviews: [
        {
          label: 'อัปเดต UI การ์ดโปรไฟล์ · จัดระเบียบเลย์เอาต์ใหม่ให้กระชับ & แสดงสถานะแหล่งที่มาของอีเมลยืนยัน',
          title: 'จัดเรียงหัวการ์ด ตารางข้อมูล และปุ่มกด 3 ปุ่มในแถวเดียว พร้อมป้ายบอกชัดเจนว่าเมลยืนยันมาจาก SmailPro หรือยืนยันด้วยตนเอง',
          desc: 'ปรับโครงสร้างการ์ดโปรไฟล์ใหม่: ย้ายปุ่ม Zero-Render และพอร์ตขึ้นแถวบนสุดเพื่อไม่ให้เบียดชื่อตัวละครและแท็กอาชีพจนตกเป็น 6 บรรทัด, แสดงป้ายสถานะยืนยันอีเมล (✓ SmailPro สีเขียว / 👤 ยืนยันเอง สีทอง / ⏳ ยังไม่ยืนยันเมล), ปรับช่อง ความทน/น้ำหนัก/เงิน เป็น 3 คอลัมน์กว้างไม่ตัดข้อความ และเรียงปุ่ม [หยุดบอท] [เมนูบอท] [Plan] ให้อยู่ครบในแถวเดียว',
          img: 'assets/updates/ui_v2351_profile_card_and_email_verify_status.svg',
          mockupHtml: `
            <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;font-family:'Prompt',sans-serif;">
              <div style="background:rgba(8,36,29,0.92);border:1px solid rgba(16,185,129,0.5);border-radius:9px;padding:9px 11px;display:flex;flex-direction:column;gap:4px;">
                <div style="font-size:11.5px;font-weight:800;color:#6ee7b7;">📧 ป้ายสถานะการยืนยันอีเมลบนการ์ด:</div>
                <div style="font-size:10.5px;color:#a7f3d0;">• <b>✓ SmailPro (สีเขียว):</b> ยืนยันแล้วด้วยเมลในระบบ SmailPro (รับ OTP อัตโนมัติ)</div>
                <div style="font-size:10.5px;color:#fcd34d;">• <b>👤 ยืนยันเอง (สีทอง):</b> ยืนยันแล้วด้วยเมลส่วนตัวที่ไม่มีใน SmailPro</div>
                <div style="font-size:10.5px;color:#cbd5e1;">• <b>⏳ ยังไม่ยืนยันเมล:</b> บัญชียังไม่ได้ยืนยันรหัส OTP ในเกม</div>
              </div>
              <div style="background:rgba(12,26,48,0.92);border:1px solid rgba(56,189,248,0.45);border-radius:9px;padding:9px 11px;display:flex;flex-direction:column;gap:4px;">
                <div style="font-size:11.5px;font-weight:800;color:#7dd3fc;">📐 จัดระเบียบการ์ดให้กระชับ อ่านง่าย:</div>
                <div style="font-size:10.5px;color:#cbd5e1;">• หัวการ์ดเรียงเต็มความกว้าง 3 บรรทัด ไม่โดนเบียดจนตกบรรทัดซ้อนกัน</div>
                <div style="font-size:10.5px;color:#cbd5e1;">• ตารางความทน / น้ำหนัก / เงิน 3 ช่องกว้าง + ปุ่ม [หยุดบอท] [เมนูบอท] [Plan] เรียงใน 1 แถว</div>
                <div style="font-size:10.5px;color:#86efac;">• แก้บั๊กป้ายแต้มสเตตัสแสดงค่าติดลบ (เช่น STAT -184)</div>
              </div>
            </div>
          `
        }
      ],
      features: [
        '📧 ป้ายสถานะการยืนยันอีเมลบนการ์ดโปรไฟล์ (Email Verification Source Badge): แสดงสถานะการยืนยันอีเมลข้างชื่อบัญชีทุกจอ แยกชัดเจนระหว่าง "✓ SmailPro" (สีเขียว — ยืนยันแล้วด้วยอีเมลจากระบบ SmailPro), "👤 ยืนยันเอง" (สีทอง — ยืนยันแล้วด้วยอีเมลส่วนตัวของผู้ใช้ที่ไม่อยู่ใน SmailPro), "⏳ ยังไม่ยืนยันเมล" (ยังไม่ได้ยืนยัน OTP) และ "🔔 รอ OTP เมลส่วนตัว"',
        '📐 จัดระเบียบเลย์เอาต์การ์ดโปรไฟล์ใหม่ (Compact & Clean Profile Card): ย้ายป้าย Zero-Render พอร์ต และปุ่มเมนู ☰ ขึ้นไปชิดขวาบนแถวชื่อจอ ทำให้แถวชื่อตัวละคร อีเมล และแถวแท็กอาชีพ/เลเวล/เซิร์ฟเวอร์/IP มีพื้นที่เต็มความกว้าง ไม่ตกบรรทัดซ้อนกันหลายชั้น',
        '🎛️ ปรับแถวปุ่มควบคุมด้านล่างและตารางข้อมูลใหม่: เรียงปุ่ม [หยุดบอท/เริ่มบอท] [เมนูบอท] และ [Plan] ให้อยู่ในแถวเดียวกันครบ 3 ปุ่ม (ไม่ตกบรรทัดแหว่งเป็น 2 แถว) และปรับตาราง ความทน / น้ำหนัก / เงิน เป็น 3 ช่องกว้างโดยย้ายเลเวล (Lv. / J.) ขึ้นไปรวมที่แถวแท็กด้านบนให้อ่านครบไม่โดนตัดคำ'
      ],
      fixes: [
        '🛠️ แก้บั๊กป้ายแต้มสถานะคงเหลือบนการ์ดโปรไฟล์แสดงตัวเลขติดลบ (เช่น STAT -184) โดยให้แสดงเฉพาะเมื่อมีแต้มคงเหลือที่ยังไม่ได้อัปมากกว่า 0 แต้มเท่านั้น'
      ]
    },
    {
      version: 'v2.3.50',
      date: '2026-11-29 13:47',
      type: 'major',
      title: 'แก้บั๊กบอทตั้งราคาขายรูน/ไอเทมในตลาดกลางสูงผิดปกติ (เช่น ตลาดขาย 19k–30k แต่บอทไปตั้ง 549,998g) จากการถูกพวกตั้งราคาโอนเงินหน้าหลังดึงค่ากลางเพี้ยน',
      badge: 'SMART MARKET PRICING FIX · ANTI-RMT OUTLIER CAP · BOT v2.3.67',
      uiPreviews: [
        {
          label: 'อัปเดตระบบตลาดกลางอัตโนมัติ · แก้ไขการคำนวณราคาขายรูนและอุปกรณ์ให้แม่นยำตามตลาดหน้าแรกจริง',
          title: 'ป้องกันรายการตั้งขายราคาเว่อร์หน้าหลัง (150k–1M) ดึงค่ากลางเพี้ยน และปรับเกณฑ์เทียบรูนค่าปกติให้แข่งขันในตลาดหน้าแรก',
          desc: 'แก้ไขปัญหารูนค่าปกติ (เช่น รูนจังหวะสกิล I ลดคูล 0.1 วิ) ที่เดิมถูกแปลงค่าเปอร์เซ็นต์เป็น 71% แล้วไปจับคู่กับรายการค้างหน้า 3–5 (150,000g – 1,000,000g) ทำให้ระบบเข้าใจผิดว่าราคาตลาดปกติ (19,499g – 59,999g) เป็น "ราคาล่อ" แล้วกระโดดไปตั้งตัดราคาที่ 549,998g (เสียค่ามัดจำ 10,999g)',
          img: 'assets/updates/ui_v2350_cmarket_smart_price_fix.svg',
          mockupHtml: `
            <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;font-family:'Prompt',sans-serif;">
              <div style="background:rgba(40,17,23,0.92);border:1px solid rgba(239,68,68,0.45);border-radius:9px;padding:9px 11px;display:flex;flex-direction:column;gap:4px;">
                <div style="font-size:11.5px;font-weight:800;color:#fca5a5;">❌ สาเหตุเดิม (ตั้งขาย 549,998g):</div>
                <div style="font-size:10.5px;color:#cbd5e1;">• รูนลดคูล 0.1 วิ (ออป 0%) ถูกคิดเป็น 71% แล้วข้ามรายการหน้าแรกไปจับคู่รายการค้างหน้า 3–5 (150k–1M)</div>
                <div style="font-size:10.5px;color:#fca5a5;">• พอค่ากลางพุ่งไป 549,999g เลยเข้าใจผิดว่าราคา 20k–59k เป็นราคาล่อ แล้วตั้งตัดที่ 549,998g</div>
              </div>
              <div style="background:rgba(8,36,29,0.92);border:1px solid rgba(16,185,129,0.5);border-radius:9px;padding:9px 11px;display:flex;flex-direction:column;gap:4px;">
                <div style="font-size:11.5px;font-weight:800;color:#6ee7b7;">✅ หลังแก้ไข (v2.3.50 · BOT v2.3.67):</div>
                <div style="font-size:10.5px;color:#86efac;font-weight:700;">• ยึดกลุ่มราคาต่ำสุดหน้าแรก 3 อันดับแรก + ราคากลางขายจริง 7 วัน เป็นเกณฑ์กรองราคาล่อ</div>
                <div style="font-size:10.5px;color:#a7f3d0;">• ตัดเพดานรายการตั้งปั่นราคาหน้าหลังออก รูนจังหวะสกิล I ตั้งขายที่ 19,493g ตามตลาดจริงทันที!</div>
              </div>
            </div>
          `
        }
      ],
      features: [
        '🛡️ ระบบกรองราคาล่ออ้างอิงกลุ่มราคาตลาดหน้าแรก (Front-of-Book Anti-Bait Anchor): เปลี่ยนวิธีตรวจจับราคาล่อจากการหาค่ากลางของรายการวางขายทุกหน้ารวมกัน มาเป็นการเทียบกับกลุ่มผู้ขายจริงในหน้าแรก (3 อันดับแรกบนชั้นวาง) ร่วมกับราคากลางที่ขายออกจริงใน 7 วัน ทำให้รายการตั้งราคาเว่อร์ในหน้าหลังๆ ไม่สามารถดึงค่ากลางของตลาดให้เพี้ยนได้อีก',
        '🎯 ระบบตัดเพดานรายการปั่นราคา/โอนเงิน (Anti-RMT Outlier Price Cap): กรองรายการที่ตั้งราคาสูงเกินเพดานตลาดจริงและราคากลาง 7 วัน (เช่น รายการค้างหน้าหลังที่ตั้ง 150,000g – 1,000,000g ทั้งที่ตลาดขายกัน 19,000g – 39,900g) ออกจากกลุ่มเปรียบเทียบราคาโดยอัตโนมัติ'
      ],
      fixes: [
        '🛠️ แก้บั๊กบอทตั้งราคาขาย "รูนจังหวะสกิล I" (และรูนระดับทั่วไปที่มีค่าออปชั่นมาตรฐาน) พุ่งไปที่ 549,998 เหรียญ (เสียค่ามัดจำ 10,999 เหรียญ) ทั้งที่ราคาตลาดจริงอยู่ที่ 19,499 – 30,000 เหรียญ ให้กลับมาตั้งตัดราคาตลาดหน้าแรกอย่างแม่นยำ (เช่น 19,493 เหรียญ · มัดจำเพียง 389 เหรียญ)',
        '🛠️ ปรับสมดุลการเปรียบเทียบคุณภาพรูนใหม่: รูนค่ามาตรฐานที่แสดงตัวเลขในเกมเท่ากับรูนหน้าแรก (คุณภาพต่ำกว่า 78%) จะเน้นตั้งราคาแข่งขันกับกลุ่มตลาดหน้าแรกเพื่อให้ขายออกไวและไม่จมค่ามัดจำ ส่วนรูนสุ่มค่าบวกท็อป (ตั้งแต่ 78% ขึ้นไป) จะบวกพรีเมียมตามสัดส่วนจริงโดยไม่กระโดดไปเกาะราคารายการปั่นราคาหลักแสน'
      ]
    },
    {
      version: 'v2.3.49',
      date: '2026-11-29 13:32',
      type: 'major',
      title: 'แก้บั๊กตัวละครเดินยึกๆยักๆ ตรงขอบระยะสัตว์เลี้ยงเก็บของ และเวลาไอเทมตกชิดโขดหิน/ต้นเฟิร์นยักษ์ (หยุดยืนห่างของ 55–65px แล้วก้าวถอยหน้า-ถอยหลัง)',
      badge: 'PET REACH BOUNDARY JITTER FIX · OBSTACLE STAND-SPOT RESOLVER · BOT v2.3.66',
      uiPreviews: [
        {
          label: 'อัปเดตระบบบอท · แก้ไขอาการเดินยึกๆยักๆ เวลาเปิดสัตว์เลี้ยงเก็บของ & ของตกชิดโขดหิน/ต้นไม้',
          title: 'ตัดอาการเดินก้าวเข้า-ก้าวออกตรงขอบวงระยะสัตว์เลี้ยง และคำนวณจุดยืนดูดของข้างโขดหิน/ต้นไม้ในระยะดูดจริง 100%',
          desc: 'วิเคราะห์จากคลิปผู้ใช้งาน (แมพเฟิร์นยักษ์กลางหุบ นาที 0:10–0:24) พบต้นตอ 2 จุดที่ทำให้ตัวละครเดินยึกยักในสถานะ "เก็บของ · อีก 5 ชิ้น": (1) วงตัดระยะสัตว์เลี้ยงที่ทำให้ตัวละครก้าวเข้าหาของ 1 ก้าวแล้วตัดของออก พอหันกลับของหลุดระยะก็หันกลับมาใหม่ซ้ำๆ และ (2) ของตกทับขอบโขดหินทำให้ระบบเดินหยุดห่างจากของ 55–65px (พ้นระยะดูด 40px) แล้วสั่งกระตุกถอยหลังทุก 1 วินาที',
          img: 'assets/updates/ui_v2349_pet_reach_and_obstacle_loot_fix.svg',
          mockupHtml: `
            <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;font-family:'Prompt',sans-serif;">
              <div style="background:rgba(40,17,23,0.92);border:1px solid rgba(239,68,68,0.45);border-radius:9px;padding:9px 11px;display:flex;flex-direction:column;gap:4px;">
                <div style="font-size:11.5px;font-weight:800;color:#fca5a5;">❌ ต้นตอในคลิป (นาที 0:10–0:24):</div>
                <div style="font-size:10.5px;color:#cbd5e1;">• ของตกตรงขอบระยะสัตว์เลี้ยง ก้าวเข้า 1 ก้าวระบบตัดออก ก้าวออก 1 ก้าวระบบดึงกลับ</div>
                <div style="font-size:10.5px;color:#cbd5e1;">• ของตกชิดโขดหิน บอทหยุดห่าง 60px (เกินระยะดูด 40px) แล้วกระตุกถอยหลังทุก 1 วิ</div>
              </div>
              <div style="background:rgba(8,36,29,0.92);border:1px solid rgba(16,185,129,0.5);border-radius:9px;padding:9px 11px;display:flex;flex-direction:column;gap:4px;">
                <div style="font-size:11.5px;font-weight:800;color:#6ee7b7;">✅ หลังแก้ไข (v2.3.49 · BOT v2.3.66):</div>
                <div style="font-size:10.5px;color:#86efac;font-weight:700;">• ข้ามเฉพาะชิ้นที่สัตว์เลี้ยงกำลังวิ่งไปคาบจริง ชิ้นอื่นเดินเข้าเก็บจนถึงตัวรวดเดียว</div>
                <div style="font-size:10.5px;color:#a7f3d0;">• คำนวณจุดยืนดูดของข้างโขดหินในระยะ &lt;= 34px + ปิดการกระตุกถอยหลัง</div>
              </div>
            </div>
          `
        }
      ],
      features: [
        '🐾 ระบบประสานงานตัวละครกับสัตว์เลี้ยงเก็บของแบบไร้รอยต่อ (Zero Pet-Boundary Oscillation): ยกเลิกการตัดไอเทมตามวงรัศมีสัตว์เลี้ยงที่เคยทำให้ตัวละครเดินก้าวเข้า-ก้าวออกตรงขอบวงรัศมี โดยเปลี่ยนเป็นข้ามเฉพาะไอเทมชิ้นที่สัตว์เลี้ยงกำลังวิ่งไปคาบจริงเท่านั้น ส่วนชิ้นอื่นที่ตกค้างบนพื้น ตัวละครจะเดินเข้าไปกวาดเก็บจนถึงจุดดูดไอเทมรวดเดียวจบโดยไม่ชะงักกลางทาง',
        '🪨 ระบบคำนวณจุดยืนดูดไอเทมข้างโขดหินและต้นไม้ (Obstacle Pickup Stand-Spot Resolver): เมื่อไอเทมตกทับขอบโขดหิน ต้นเฟิร์นยักษ์ ป้ายหลุมศพ หรือกำแพง ระบบจะคำนวณหาจุดยืนที่ตัวละครเดินเข้าถึงได้จริงในรัศมีไม่เกิน 34px (อยู่ในระยะดูดของเซิร์ฟเวอร์ 40px) แทนการหยุดรอที่กึ่งกลางช่องตารางซึ่งห่างออกไป 55–65px'
      ],
      fixes: [
        '🛠️ แก้บั๊กตัวละครยืนเดินยึกๆยักๆ อยู่ข้างโขดหินในสถานะ "เก็บของ · อีก N ชิ้น" นาน 10–15 วินาที (ตามคลิปนาทีที่ 0:10–0:24) จากการที่ระบบเดินหยุดห่างจากไอเทม 55–65px แล้วสั่งกระตุกถอยหลัง 1 ก้าวและก้าวเฉียงซ้ำไปมาทุก 1 วินาที',
        '🛠️ แก้บั๊กระบบ Upgrade BOT AI ไม่ทำงานเมื่อผู้ใช้งานกดเปิดเฉพาะปุ่ม AUTO ON (ปุ่ม Z ของตัวเกมมุมขวาล่าง) โดยไม่ได้กดปุ่ม START BOT ในหน้าต่างเมนูบอท ให้ทำงานครอบคลุมทั้ง 2 รูปแบบ 100%'
      ]
    },
    {
      version: 'v2.3.48',
      date: '2026-11-29 12:59',
      type: 'major',
      title: 'เพิ่มระบบลบอีเมลในโปรไฟล์แล้วกดบันทึกเพื่อดึงเมลใหม่จาก SmailPro มาเปลี่ยนเมลยืนยัน (1 ครั้ง) & ซิงก์ ID ใหม่อัตโนมัติ + ระบบแยกแยะเมลส่วนตัวของผู้ใช้ (ค้นใน SmailPro Cloud History ไม่เจอ) พร้อมแจ้งเตือนเมื่อติด OTP',
      badge: 'SMAILPRO EMAIL REBIND & ID SYNC · USER OWN EMAIL OTP ALERT · BOT v2.3.65',
      uiPreviews: [
        {
          label: 'อัปเดตระบบอีเมลยืนยัน · ดึงเมล SmailPro มาเปลี่ยนเมล & ซิงก์ ID ใหม่ + แจ้งเตือนเมลส่วนตัวของผู้ใช้',
          title: 'ลบเมลเดิมในโปรไฟล์แล้วกดบันทึก (หรือกดปุ่ม 🔄 ดึงเมล SmailPro ใหม่) เพื่อเปลี่ยนเมลยืนยัน 1 ครั้งและซิงก์ ID ใหม่อัตโนมัติ พร้อมระบบแยกแยะเมลส่วนตัวของผู้ใช้',
          desc: 'สำหรับไอดีที่สมัครด้วย Gmail เดิมแล้วรหัส OTP ไม่เข้า: เพียงลบช่องอีเมลยืนยันในโปรไฟล์ให้ว่าง (หรือกดปุ่ม 🔄 ดึงเมล SmailPro ใหม่) แล้วกดบันทึก ระบบจะดึงเมลใหม่จาก SmailPro ไปกดเปลี่ยนอีเมลในเกม ยืนยันรหัส OTP 6 หลัก และซิงก์เมลใหม่เข้าช่อง ไอดีเกม (ID) ให้อัตโนมัติ ส่วนไอดีที่ยืนยันไปแล้วและค้นใน SmailPro Cloud History ไม่เจอ ระบบจะมาร์คเป็น "👤 เมลผู้ใช้เอง" และแจ้งเตือนทันทีเมื่อติด OTP',
          img: 'assets/updates/ui_v2348_smailpro_rebind_and_own_mail.svg',
          mockupHtml: `
            <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;font-family:'Prompt',sans-serif;">
              <div style="background:rgba(12,30,56,0.92);border:1px solid rgba(56,189,248,0.45);border-radius:9px;padding:9px 11px;display:flex;flex-direction:column;gap:4px;">
                <div style="font-size:11.5px;font-weight:800;color:#7dd3fc;">🔄 1. ไอดีเก่าที่ยังไม่ได้ยืนยัน (ลบเมล &amp; กดบันทึก):</div>
                <div style="font-size:10.5px;color:#cbd5e1;">• ดึงเมลใหม่จาก SmailPro ไปกด <b>"เปลี่ยนอีเมล"</b> (ใช้สิทธิ์ 1 ครั้ง) แทน Gmail เดิม</div>
                <div style="font-size:10.5px;color:#6ee7b7;font-weight:700;">• กรอก OTP 6 หลักอัตโนมัติ และซิงก์เมลใหม่เข้าช่อง <b>ไอดีเกม (ID)</b> ทันที</div>
              </div>
              <div style="background:rgba(28,20,10,0.92);border:1px solid rgba(251,191,36,0.48);border-radius:9px;padding:9px 11px;display:flex;flex-direction:column;gap:4px;">
                <div style="font-size:11.5px;font-weight:800;color:#fcd34d;">👤 2. ไอดีที่ยืนยันแล้ว / เปลี่ยนเมลไม่ได้:</div>
                <div style="font-size:10.5px;color:#86efac;">• หากค้นเจอใน <b>SmailPro Cloud History</b>: ซิงก์ ID และดูแล OTP อัตโนมัติตามปกติ</div>
                <div style="font-size:10.5px;color:#fde68a;font-weight:700;">• หากค้นไม่เจอใน SmailPro: มาร์คเป็น <b>"👤 เมลผู้ใช้เอง"</b> และแจ้งเตือนเมื่อติด OTP</div>
              </div>
            </div>
          `
        }
      ],
      features: [
        '🔄 ระบบลบอีเมลในโปรไฟล์เพื่อดึงเมลใหม่จาก SmailPro มาเปลี่ยนเมลยืนยัน & ซิงก์ ID ใหม่อัตโนมัติ: สำหรับไอดีที่ผู้ใช้งานสมัครไว้ก่อนเปิดระบบเมล (เช่น สมัครด้วย Gmail เดิมแล้วรหัส OTP ไม่เข้า) เพียงเปิดหน้า "⚙️ แก้ไขโปรไฟล์" แล้วลบช่อง "📧 อีเมลยืนยัน / SmailPro Email" ให้ว่าง (หรือกดปุ่ม "🔄 ดึงเมล SmailPro ใหม่") แล้วกดบันทึก ระบบจะดึงอีเมลใหม่จาก SmailPro ไปกดเปลี่ยนอีเมลในหน้าต่างยืนยันของเกม (ใช้สิทธิ์เปลี่ยนอีเมล 1 ครั้ง) ดึงรหัส OTP 6 หลักมายืนยันจนสำเร็จ และอัปเดตทั้งช่อง "ไอดีเกม (ID)" และ "📧 อีเมลยืนยัน" เป็นอีเมล SmailPro ใหม่ให้อัตโนมัติ',
        '☁️ ระบบตรวจสอบประวัติอีเมลจาก SmailPro Cloud History อัตโนมัติ: กรณีไอดีได้รับการยืนยันอีเมลไปแล้ว (หรือใช้สิทธิ์เปลี่ยนอีเมลครบแล้ว) ระบบจะค้นหาจากประวัติ SmailPro Cloud History ทั้งหมด หากผู้ใช้งานยืนยันด้วยเมลใน SmailPro ไว้และระบบค้นหาเจอ จะซิงก์ชื่ออีเมลเต็มเข้าช่อง "ไอดีเกม (ID)" และปล่อยให้ระบบดูแลรับรหัส OTP รอบถัดไปให้อัตโนมัติตามปกติ',
        '👤 ระบบมาร์ค "เมลผู้ใช้เอง" และแจ้งเตือนเมื่อติด OTP: กรณีไอดีได้รับการยืนยันแล้วและไม่สามารถเปลี่ยนอีเมลได้ แต่ค้นหาใน SmailPro Cloud History ไม่เจอ ระบบจะมาร์คป้าย "👤 เมลผู้ใช้เอง" บนการ์ดโปรไฟล์ และเมื่อไหร่ที่จอนี้ติดหน้าต่างถามรหัส OTP จะแสดงป้ายแจ้งเตือนสีทอง "🔔 รอผู้ใช้ยืนยัน OTP เมลตัวเอง" พร้อมข้อความแจ้งเตือนบนหน้า Manager เพื่อให้ผู้ใช้งานเปิดอีเมลส่วนตัวมายืนยันได้ทันที'
      ],
      fixes: [
        '🛠️ แก้บั๊กเวลาผู้ใช้งานลบช่อง "📧 อีเมลยืนยัน" ในหน้าแก้ไขโปรไฟล์แล้วกดบันทึก แต่ระบบกลับคัดลอก Gmail เดิมจากช่องไอดีเกมกลับมาใส่ซ้ำเหมือนเดิม ทำให้ไม่ยอมดึงเมลใหม่จาก SmailPro',
        '🛠️ แก้บั๊กไอดีที่เคยกดเปลี่ยนอีเมลยืนยันในเกมเป็นอีเมลใหม่สำเร็จแล้ว แต่ช่อง "ไอดีเกม (ID)" ในโปรไฟล์ยังค้างเป็นอีเมลเก่า โดยระบบจะซิงก์อีเมลบัญชีจริงจากเซิร์ฟเวอร์เกมเข้าช่อง "ไอดีเกม (ID)" ให้อัตโนมัติ'
      ]
    },
    {
      version: 'v2.3.47',
      date: '2026-11-29 12:08',
      type: 'major',
      title: 'แก้ไขระบบ Upgrade BOT AI ไม่ยอมเก็บของข้างตัวเวลามอนเข้าต่อเนื่อง + แก้อาการตัวละครเดินงึกๆ ชะงักไปมาระหว่างจะเก็บของกับตีมอน',
      badge: 'SMART LOOT SWEEP FIX · ANTI-JITTER WALK SYNC · BOT v2.3.64',
      uiPreviews: [
        {
          label: 'อัปเดตระบบบอท · แก้ไขการเก็บไอเทมรอบตัว & อาการเดินงึกๆ (Upgrade BOT AI Smart Loot)',
          title: 'เดินกวาดเก็บไอเทมที่ตกใกล้ตัวและกองไอเทมทันทีโดยไม่รอมอนหมดแมพ พร้อมแก้บั๊กเดินยึกยักชะงักไปมา 100%',
          desc: 'แก้ปัญหาตัวละคร (โดยเฉพาะสายถือคทา/พระ และจอที่ปิด Auto-Quest ฟาร์มตาม Plan) ยืนเคลียร์มอนสเตอร์ที่เดินเข้ามาเรื่อยๆ จนไอเทมรอบตัวหายหมด และแก้อาการเดินงึกๆ เหมือนจะก้าวไปเก็บของแล้วชะงักหันกลับไปตีมอนซ้ำๆ',
          img: 'assets/updates/ui_v2347_smart_loot_sweep_fix.svg',
          mockupHtml: `
            <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;font-family:'Prompt',sans-serif;">
              <div style="background:rgba(15,23,42,0.9);border:1px solid rgba(239,68,68,0.45);border-radius:9px;padding:9px 11px;display:flex;flex-direction:column;gap:4px;">
                <div style="font-size:11.5px;font-weight:800;color:#fca5a5;">❌ อาการก่อนแก้ไข:</div>
                <div style="font-size:10.5px;color:#cbd5e1;">• มอนเกิดเข้าหาต่อเนื่อง บอทยืนเคลียร์มอนไม่ยอมเดินเก็บของข้างตัวจนของหาย</div>
                <div style="font-size:10.5px;color:#cbd5e1;">• ตัวละครเดินงึกๆ จะก้าวไปเก็บของแล้วชะงักหันไปร่ายสกิลตีมอน</div>
              </div>
              <div style="background:rgba(11,19,41,0.95);border:1px solid rgba(16,185,129,0.45);border-radius:9px;padding:9px 11px;display:flex;flex-direction:column;gap:4px;">
                <div style="font-size:11.5px;font-weight:800;color:#6ee7b7;">✅ หลังแก้ไข (v2.3.47 · BOT v2.3.64):</div>
                <div style="font-size:10.5px;color:#86efac;font-weight:700;">• ของตกใกล้ตัวหรือมีกองไอเทม บอทเดินความเร็วเต็ม 100% กวาดเก็บทันที</div>
                <div style="font-size:10.5px;color:#a7f3d0;">• ล็อกการเดินเก็บจนครบกอง ไม่ชะงักหรือเดินยึกยักกลางทาง</div>
              </div>
            </div>
          `
        }
      ],
      features: [
        '🧲 ระบบกวาดเก็บไอเทมใกล้ตัวทันที (Immediate Close-Range & Cluster Loot Sweep): เมื่อมีไอเทมตกใกล้ตัวละคร หรือมีกองไอเทมตกสะสมตั้งแต่ 2–3 ชิ้นขึ้นไป หรือไอเทมตกค้างบนพื้นเกิน 8 วินาที บอทจะเดินด้วยความเร็วเต็ม 100% เข้าไปกวาดเก็บเข้าตัวทันทีโดยไม่รอให้เคลียร์มอนสเตอร์ที่ทยอยเดินเข้ามาใหม่จนหมดก่อน',
        '🎯 ระบบล็อกจังหวะเดินเก็บของต่อเนื่อง (Anti-Interrupt Loot Lock): เมื่อบอทเริ่มเดินเข้าหากองไอเทมแล้ว จะเดินกวาดเก็บให้ครบกองก่อนค่อยหันไปโจมตีมอนสเตอร์ตัวถัดไป (ยกเว้นกรณีเลือดต่ำกว่า 35%) ช่วยให้เก็บของได้ครบทุกชิ้นก่อนหมดเวลา'
      ],
      fixes: [
        '🛠️ แก้บั๊กระบบ Upgrade BOT AI ไม่ทำงานในจอที่ปิด Auto-Quest แล้วฟาร์มตาม Plan Script (กรณีมีเควสที่ทำเสร็จค้างอยู่ในรายการเควส เช่น เควสเริ่มต้น) ทำให้ระบบกวาดเก็บของอัจฉริยะกลับมาทำงานครบทุกจอ 100%',
        '🛠️ แก้บั๊กตัวละครสายถือคทา/อาวุธเวท (เช่น พระ / เมจ) ถูกระบบเกมบล็อกการเดินเก็บของเมื่อมีมอนสเตอร์อยู่ในระยะ 3 ตัวขึ้นไป ทำให้สามารถเดินเก็บไอเทมรอบตัวได้ทันทีแม้มีมอนสเตอร์อยู่รอบๆ',
        '🛠️ แก้อาการตัวละครเดินงึกๆ ชะงักไปมา (โดยเฉพาะอาชีพพระที่ใช้สกิลแสงเยียวยาโจมตีมอนสเตอร์ผีดิบ/ความมืด) ที่เคยสั่งเดินเข้าหามอนสเตอร์ซ้อนทับกับจังหวะเดินเก็บของจนพิกัดตัวละครกระตุกและยืนห่างจากจุดไอเทมตก'
      ]
    },
    {
      version: 'v2.3.46',
      date: '2026-11-29 11:28',
      type: 'major',
      title: 'อัปเกรดระบบประหยัด CPU ขั้นสูงสุดสำหรับการเปิดบอท 20–40 จอพร้อมกัน (ตัดลูปเฟรมเรต 240Hz เบื้องหลัง + ปิดลูปคำนวณ UI ซ้อนของแพทช์เกมใหม่ขณะพักกราฟิก ลดภาระ CPU ลงกว่า 50–65% ทันที)',
      badge: 'ULTRA-LOW CPU MULTI-SCREEN ENGINE · 240HZ VSYNC SUPPRESSOR · BOT v2.3.63',
      uiPreviews: [
        {
          label: 'อัปเดตประสิทธิภาพ · ลดภาระ CPU สำหรับการเปิดบอท 20–40 จอพร้อมกัน (Ultra-Low CPU Engine)',
          title: 'ตัดลูปเฟรมเรต 240Hz เบื้องหลังและลูปคำนวณ UI ซ้อนของแพทช์เกมใหม่ในโหมดพักกราฟิก (Zero-Render) โดยบอทเดิน/ตี/เก็บของความเร็ว 100% เท่าเดิม',
          desc: 'แก้ปัญหาเปิดบอท 20 จอแล้ว Chromium / Edge กิน CPU สูงถึง 55%–100% แม้เปิดโหมดพักกราฟิก (Zero-Render) โดยตัดลูป VSync 240Hz เบื้องหลัง ปิดลูปคำนวณตำแหน่ง UI ซ้อนของแพทช์เกมใหม่ และแคชการตรวจสอบรายการ Auto-Sell ตลาดกลางและสมุดสะสมอัตโนมัติ',
          img: 'assets/updates/ui_v2346_ultra_low_cpu_engine.svg',
          mockupHtml: `
            <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;font-family:'Prompt',sans-serif;">
              <div style="background:rgba(15,23,42,0.9);border:1px solid rgba(239,68,68,0.45);border-radius:9px;padding:9px 11px;display:flex;flex-direction:column;gap:5px;">
                <div style="font-size:11.5px;font-weight:800;color:#fca5a5;">❌ ก่อนปรับปรุง (เปิด 20 จอพร้อมกัน):</div>
                <div style="background:#1e293b;border-radius:99px;height:10px;overflow:hidden;">
                  <div style="background:linear-gradient(90deg,#ef4444,#f97316);width:90%;height:100%;"></div>
                </div>
                <div style="font-size:10px;color:#cbd5e1;">• ลูปจอ 240Hz + ลูป UI แพทช์ใหม่ของเกมวิ่งเบื้องหลังตลอดเวลา แม้พับจอหรือเปิดพักกราฟิก</div>
              </div>
              <div style="background:rgba(11,19,41,0.95);border:1px solid rgba(16,185,129,0.45);border-radius:9px;padding:9px 11px;display:flex;flex-direction:column;gap:5px;">
                <div style="font-size:11.5px;font-weight:800;color:#6ee7b7;">✅ หลังปรับปรุง (v2.3.63 · เปิด 20 จอพร้อมกัน):</div>
                <div style="background:#1e293b;border-radius:99px;height:10px;overflow:hidden;">
                  <div style="background:linear-gradient(90deg,#10b981,#34d399);width:32%;height:100%;"></div>
                </div>
                <div style="font-size:10px;color:#86efac;font-weight:700;">⚡ ลดภาระ CPU ลงกว่า 50–65% ทันที บอทฟาร์ม/เดิน/ตีมอนเร็ว 100% เท่าเดิม</div>
              </div>
            </div>
          `
        }
      ],
      features: [
        '⚡ ระบบตัดลูปเฟรมเรต 240Hz เบื้องหลังในโหมดพักกราฟิก (Zero-Render VSync Suppressor): ป้องกันไม่ให้หน้าต่างเกมที่เปิดโหมดพักกราฟิกปลุกตัวเรนเดอร์ของเบราว์เซอร์ตามอัตรารีเฟรชหน้าจอ 60–240 ครั้งต่อวินาที ช่วยลดภาระ CPU ของทั้งโปรเซสหลักและโปรเซสหน้าจอเกมทั้ง 20 จอลงอย่างมาก',
        '🛡️ ระบบพักลูป UI ซ้อนของแพทช์เกมใหม่ขณะเปิดโหมดพักกราฟิก: ปิดการคำนวณขนาดหน้าต่างและข้อความ UI ซ้อนที่แพทช์ใหม่ของเกมสั่งรันทุกๆ 0.1–0.4 วินาทีโดยอัตโนมัติเมื่อเปิดโหมดพักกราฟิก และเปิดกลับให้ทันทีเมื่อกดแสดงภาพหน้าจอเกม',
        '🚀 ระบบรวมรอบคำนวณฟิสิกส์และมอนสเตอร์อัจฉริยะ (20 Hz Full-Step Coalescing): ลดการคำนวณตารางชนกันของมอนสเตอร์ 150 ตัวและเอฟเฟกต์แผนที่ในโหมดพักกราฟิกจาก 72 รอบ/วินาที เหลือ 20 รอบ/วินาที โดยรักษาความเร็วการเดิน การโจมตี และคูลดาวน์สกิลไว้ 100% เท่าเดิม'
      ],
      fixes: [
        '🏪 ลดภาระ CPU เมื่อตั้งรายการ Auto-Sell ตลาดกลางจำนวนมาก (เช่น 100–200 รายการ): เพิ่มระบบแคชการตรวจสอบรายการขายตลาดกลางและข้อมูลสมุดสะสมมอนสเตอร์ ไม่ให้สแกนซ้ำทุกเสี้ยววินาทีขณะบอทกำลังฟาร์มอยู่นอกเมือง',
        '🔄 ลดความถี่การสแกนหาหน้าต่างแจ้งเตือนอัปเดตแพทช์เกมเบื้องหลังให้เหมาะสม ทำให้เปิดบอท 20–40 จอพร้อมกันได้ลื่นขึ้นและกิน CPU น้อยลงชัดเจน'
      ]
    },
    {
      version: 'v2.3.45',
      date: '2026-11-29 10:25',
      type: 'major',
      title: 'ซิงค์ช่อง "🗺️ แมพฟาร์มประจำ" ให้เปลี่ยนตามแมพที่ Plan Script สั่งฟาร์มในแต่ละช่วงเลเวลอัตโนมัติ (สไตล์ Aetheria) และแก้ไขหน้าต่างดูข้อมูลตัวละคร & กระเป๋าให้โหลดไวขึ้นพร้อมแสดงไอเทมครบทุกหมวด',
      badge: 'PLAN FARM MAP AUTO-SYNC · INSTANT CHARACTER & BAG INSPECTOR FIX · BOT v2.3.62',
      uiPreviews: [
        {
          label: 'อัปเดต UI · แมพฟาร์มประจำซิงค์ตาม Plan Script & กระเป๋าตัวละครโหลดไวแสดงของครบทุกชิ้น',
          title: 'ช่อง "🗺️ แมพฟาร์มประจำ" เปลี่ยนตามแมพที่ Plan บังคับฟาร์มในแต่ละเลเวลอัตโนมัติ และหน้าต่างกระเป๋าแสดงไอเทมครบทุกหมวดทันที',
          desc: 'เมื่อเปิดใช้งาน Plan Script ที่มีการตั้งย้ายแมพตามเลเวล (เช่น Lv.1 ไร่ฟักทอง → Lv.10 ถ้ำค้างคาว → Lv.20 เนินสุสานโบสถ์ร้าง → Lv.40 สุสานใต้ดิน ชั้น 1) ช่องเลือก "🗺️ แมพฟาร์มประจำ" ทั้งในหน้าจอเกมและในเมนูบอทของ Manager จะเปลี่ยนเป็นแมพนั้นให้อัตโนมัติ พร้อมแก้ไขหน้าต่างดูข้อมูลตัวละครและกระเป๋าด้านขวาให้เปิดได้รวดเร็วและแสดงไอเทมครบทุกหมวดหมู่',
          img: 'assets/updates/ui_v2345_bag_and_plan_map_sync.svg',
          mockupHtml: `
            <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;font-family:'Prompt',sans-serif;">
              <div style="background:rgba(15,23,42,0.9);border:1px solid rgba(56,189,248,0.45);border-radius:9px;padding:9px 11px;display:flex;flex-direction:column;gap:5px;">
                <div style="font-size:11.5px;font-weight:800;color:#f8fafc;">🗺️ แมพฟาร์มประจำ (ซิงค์ตาม Plan อัตโนมัติ):</div>
                <div style="background:#090d16;border:1.5px solid #38bdf8;border-radius:6px;padding:5px 8px;font-size:11px;font-weight:800;color:#fff;display:flex;justify-content:space-between;">
                  <span>[Lv 18–30] เนินสุสานโบสถ์ร้าง (graveyard)</span>
                  <span style="color:#38bdf8;">▼</span>
                </div>
                <div style="font-size:10px;color:#38bdf8;font-weight:700;">✅ แมพฟาร์มประจำซิงค์ตามแผน (Plan): เนินสุสานโบสถ์ร้าง (graveyard)</div>
              </div>
              <div style="background:rgba(11,19,41,0.95);border:1px solid rgba(250,204,21,0.4);border-radius:9px;padding:9px 11px;display:flex;flex-direction:column;gap:5px;">
                <div style="font-size:11.5px;font-weight:800;color:#f8fafc;">🎒 กระเป๋า (โหลดไว &amp; แสดงครบทุกหมวด):</div>
                <div style="display:flex;gap:4px;flex-wrap:wrap;font-size:9.5px;">
                  <span style="background:#eab308;color:#090d16;padding:1px 7px;border-radius:99px;font-weight:900;">ทั้งหมด 25</span>
                  <span style="background:#0f172a;border:1px solid #475569;color:#cbd5e1;padding:1px 7px;border-radius:99px;font-weight:700;">อาวุธ 2</span>
                  <span style="background:#0f172a;border:1px solid #475569;color:#cbd5e1;padding:1px 7px;border-radius:99px;font-weight:700;">ชุดเกราะ 2</span>
                  <span style="background:#0f172a;border:1px solid #475569;color:#cbd5e1;padding:1px 7px;border-radius:99px;font-weight:700;">ใช้ได้ 5</span>
                </div>
                <div style="font-size:10px;color:#86efac;font-weight:700;">⚡ เปิดหน้าต่างดูข้อมูลตัวละครเร็วขึ้นกว่าเดิม 30 เท่า</div>
              </div>
            </div>
          `
        }
      ],
      features: [
        '🗺️ ซิงค์ช่อง "แมพฟาร์มประจำ" ตามแผนการเล่น (Plan Script) อัตโนมัติ (สไตล์ Aetheria): เมื่อ Plan สั่งย้ายแมพตามเงื่อนไขเลเวล (เช่น Lv.1 ไร่ฟักทอง → Lv.10 ถ้ำค้างคาวริมทุ่ง → Lv.20 เนินสุสานโบสถ์ร้าง → Lv.40 สุสานใต้ดิน ชั้น 1) ช่องเลือก "แมพฟาร์มประจำ" ทั้งในสคริปต์หน้าจอเกมและในเมนูบอทของ Manager จะเปลี่ยนเป็นแมพที่กำลังฟาร์มตามแผนให้ทันที',
        '🎯 รองรับการเลือกเปลี่ยน "แมพฟาร์มประจำ" ด้วยตัวเองระหว่างรัน Plan: หากผู้ใช้งานกดเปลี่ยนแมพในช่องแมพฟาร์มประจำเอง บอทจะยึดแมพที่ผู้ใช้งานเลือกไปฟาร์มให้ทันที และจะสลับไปแมพถัดไปอัตโนมัติเมื่อตัวละครเลเวลอัปถึงเงื่อนไขเลเวลถัดไปในแผน'
      ],
      fixes: [
        '🎒 แก้ไขปัญหาเปิดหน้าต่าง "ดูข้อมูลตัวละคร" แล้วแถบกระเป๋าด้านขวาติดตัวกรอง "🎯 กรองเฉพาะช่อง: ALL" จนขึ้นว่า "ไม่พบไอเทมในหมวดนี้" — ตอนนี้แสดงไอเทมทั้งหมดในกระเป๋าทันที พร้อมแยกหมวด อาวุธ / ชุดเกราะ / ประดับ / ใช้ได้ / การ์ด / รูน / วัสดุ / แฟชั่น และปุ่มสวมใส่/ฝากคลัง/ขายครบถ้วน',
        '⚡ แก้ไขปัญหาเปิดหน้าต่าง "ดูข้อมูลตัวละคร" แล้วค้างหน้า "⏳ กำลังดึงข้อมูลตัวละครและไอเทมในเกม..." นาน โดยลดขนาดข้อมูลที่ดึงต่อครั้งลงกว่า 95% ทำให้เปิดดูตัวละครและกระเป๋าได้รวดเร็วทันใจ'
      ]
    },
    {
      version: 'v2.3.44',
      date: '2026-11-29 09:52',
      type: 'major',
      title: 'ปรับเงื่อนไขระบบรวมเงินอัตโนมัติ (Coin Consolidation) และระบบเทรดแลกเปลี่ยนเป็น Lv.31+ ทุกตัวละคร (ไม่ต้องมี Premium ก็เทรดได้ และแม้มี Premium ก็ต้องเลเวล 31 ขึ้นไป)',
      badge: 'COIN CONSOLIDATION LV.31+ RULE · NO PREMIUM REQUIRED · BOT v2.3.61',
      uiPreviews: [
        {
          label: 'อัปเดต UI · ระบบรวมเงินอัตโนมัติ (เงื่อนไขเทรดใหม่ Lv.31+ ทุกตัวละคร)',
          title: 'ไม่ต้องมี Premium ก็เทรดรวมเงินได้ และแม้มี Premium ก็ต้องเลเวล Lv.31 ขึ้นไปจึงจะเทรดได้ (จากเดิม Lv.45)',
          desc: 'ปรับการตรวจสอบสิทธิ์เทรดในตารางรวมเงิน, ตัวเลือกตัวรับเงินประจำวง IP และระบบเทรดในเกมให้ยึดตามเลเวล Lv.31+ เป็นหลักสำหรับทุกตัวละคร (ไม่ว่าจะเติมหรือไม่เติม Premium ต้องเลเวล 31 ขึ้นไปทั้งหมด) พร้อมข้ามขั้นตอนรอเปิดคลังร่วมสำหรับตัวละครที่ไม่มี Premium เพื่อให้รวมเงินได้รวดเร็วขึ้น',
          img: 'assets/updates/ui_v2344_consolidate_lv31.svg',
          mockupHtml: `
            <div style="background:rgba(15,23,42,0.9);border:1px solid rgba(56,189,248,0.4);border-radius:10px;padding:10px 12px;display:flex;flex-direction:column;gap:8px;font-family:'Prompt',sans-serif;">
              <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;">
                <span style="font-size:12px;font-weight:800;color:#f8fafc;">📋 รายชื่อจอเกมที่พร้อมรวมเงิน (เกณฑ์ใหม่ Lv.31+ ทุกตัวละคร · ไม่ต้องมี Premium)</span>
                <span style="background:rgba(14,165,233,0.18);border:1px solid rgba(56,189,248,0.45);color:#7dd3fc;border-radius:6px;padding:2px 8px;font-size:10.5px;font-weight:700;">10 จอ (9 จอ Lv.31+ ออนไลน์)</span>
              </div>
              <div style="display:flex;flex-direction:column;gap:5px;font-size:11px;">
                <div style="display:flex;align-items:center;justify-content:space-between;background:rgba(2,6,23,0.65);border:1px solid rgba(52,211,153,0.35);border-radius:6px;padding:5px 9px;">
                  <span style="color:#e2e8f0;font-weight:700;">☑️ จอที่ 4 · พระสายซัพ (Lv.37 · ไม่มี Premium)</span>
                  <span style="color:#facc15;font-weight:800;">1,420,500 g</span>
                  <span style="background:rgba(6,95,70,0.7);border:1px solid #34d399;color:#a7f3d0;padding:1px 8px;border-radius:99px;font-size:10px;font-weight:700;">🟢 พร้อมโอนเงิน (Lv.37)</span>
                </div>
                <div style="display:flex;align-items:center;justify-content:space-between;background:rgba(2,6,23,0.65);border:1px solid rgba(52,211,153,0.35);border-radius:6px;padding:5px 9px;">
                  <span style="color:#e2e8f0;font-weight:700;">☑️ จอที่ 5 · 👑 นักธนูฟาร์ม (Lv.31 · มี Premium)</span>
                  <span style="color:#facc15;font-weight:800;">980,000 g</span>
                  <span style="background:rgba(6,95,70,0.7);border:1px solid #34d399;color:#a7f3d0;padding:1px 8px;border-radius:99px;font-size:10px;font-weight:700;">🟢 พร้อมโอนเงิน (👑 Lv.31)</span>
                </div>
              </div>
            </div>
          `
        }
      ],
      features: [
        '💰 ปรับเงื่อนไข "ระบบรวมเงินอัตโนมัติ (Coin Consolidation)" เป็นเลเวล Lv.31 ขึ้นไปสำหรับทุกตัวละคร: ไม่จำเป็นต้องมีสถานะ 👑 Premium ก็สามารถเลือกเป็นทั้งตัวรับเงินและผู้โอนเงินได้ทันที และแม้จะมีสถานะ 👑 Premium ก็ต้องมีเลเวลตั้งแต่ Lv.31 ขึ้นไปตามกติกาเซิร์ฟเวอร์ล่าสุด',
        '⚡ เพิ่มความเร็วในการเตรียมตัวรวมเงินสำหรับจอ Lv.31+ ที่ไม่มี Premium โดยระบบจะข้ามการรอเปิดคลังร่วมอัตโนมัติและนำยอดเงินไม่ผูกมัดในตัวมาคำนวณโอนให้ทันที ส่วนจอที่มี 👑 Premium ยังคงเบิกและฝากคลังร่วมให้อัตโนมัติครบถ้วนเหมือนเดิม'
      ],
      fixes: [
        '🔧 แก้ไขปัญหาหน้าตารางรวมเงินและการ์ดวง IP บล็อกตัวละครเลเวล 31–44 หรือตัวละครที่ไม่มี Premium ไม่ให้เลือกโอนเงิน และป้องกันไม่ให้ระบบเลือกตัวละครที่มี Premium แต่เลเวลยังไม่ถึง Lv.31 มาเทรดก่อนถึงเกณฑ์เลเวล',
        '🤝 ปรับเกณฑ์เลเวลขั้นต่ำของระบบเทรดส่งอุปกรณ์ช่วยเพื่อนในปาร์ตี้และระบบตลาดกลางอัตโนมัติให้ใช้เกณฑ์ Lv.31+ ตรงกันทุกจุด'
      ]
    },
    {
      version: 'v2.3.43',
      date: '2026-11-29 01:40',
      type: 'major',
      title: 'เพิ่มระบบ "🧑 Humanize (จำลองพฤติกรรมมนุษย์)": ปล่อย Idle กลับเมืองยืนพักจนตัวหลุดแล้วกลับเข้าเกมเองตามเวลา + Random Task สุ่มแวะคุย NPC อื่นๆ ในเมืองโดยไม่เสียอะไร',
      badge: 'HUMANIZE ENGINE · SCHEDULED CAMP IDLE & AUTO-RECONNECT · RANDOM TOWN NPC TASKS · BOT v2.3.59',
      uiPreviews: [
        {
          label: 'UI ใหม่ · เมนู 🧑 Humanize (ปล่อย Idle & Random Task ในเมือง)',
          title: 'ตั้งค่าปล่อย Idle (เช่น 15–30 นาที ทุก 2–3 ชั่วโมง) และสุ่มแวะคุย NPC อื่นๆ ในค่ายเมื่อกลับเมือง (ค่าเริ่มต้น: ปิด)',
          desc: 'ในแท็บ "🚀 บอท" ทั้งในหน้าจอเกมและในเมนูบอท/เมนูส่วนกลางของ Manager มีหัวข้อใหม่ "[ ] 🧑 Humanize [▶ แสดง]" ให้เปิดใช้งานได้ตามต้องการ รองรับการตั้งเวลาปล่อยพักจนตัวหลุดและล็อกอินกลับเข้าเกมเองเมื่อครบเวลา รวมถึงการสุ่มเดินแวะคุย NPC ในค่ายโดยไม่เสียเงินหรือไอเทม',
          img: 'assets/updates/ui_v2343_humanize_idle_random_task.svg',
          mockupHtml: `
            <div style="background:rgba(46,16,101,0.36);border:1px solid rgba(168,85,247,0.48);border-radius:9px;padding:9px 11px;display:flex;flex-direction:column;gap:7px;font-family:'Prompt',sans-serif;">
              <div style="display:flex;align-items:center;justify-content:space-between;gap:6px;">
                <span style="font-size:12px;font-weight:800;color:#e9d5ff;">☑️ 🧑 Humanize (จำลองพฤติกรรมคน · ค่าเริ่มต้น: ปิด)</span>
                <span style="background:rgba(2,6,23,0.7);border:1px solid rgba(192,132,252,0.5);color:#e9d5ff;border-radius:5px;padding:2px 8px;font-size:10px;font-weight:700;">▼ ซ่อน</span>
              </div>
              <div style="background:rgba(15,23,42,0.75);border:1px solid rgba(250,204,21,0.4);border-radius:7px;padding:7px 9px;display:flex;flex-direction:column;gap:5px;">
                <div style="font-size:11px;font-weight:800;color:#fde047;">☑️ 💤 ปล่อย Idle (กลับเมืองยืนพักจนหลุด แล้วเข้าใหม่เมื่อครบเวลา)</div>
                <div style="display:flex;align-items:center;justify-content:space-between;font-size:10.5px;color:#e2e8f0;">
                  <span>⏱️ ปล่อยพักนาน:</span>
                  <span><b style="background:#050811;border:1px solid #facc15;color:#fde047;padding:1px 8px;border-radius:4px;">15</b> - <b style="background:#050811;border:1px solid #facc15;color:#fde047;padding:1px 8px;border-radius:4px;">30</b> นาที</span>
                </div>
                <div style="display:flex;align-items:center;justify-content:space-between;font-size:10.5px;color:#e2e8f0;">
                  <span>🎲 สุ่มเกิด 1 ครั้งภายใน:</span>
                  <span><b style="background:#050811;border:1px solid #a855f7;color:#d8b4fe;padding:1px 8px;border-radius:4px;">2</b> - <b style="background:#050811;border:1px solid #a855f7;color:#d8b4fe;padding:1px 8px;border-radius:4px;">3</b> ชั่วโมง</span>
                </div>
              </div>
              <div style="background:rgba(15,23,42,0.75);border:1px solid rgba(56,189,248,0.35);border-radius:7px;padding:7px 9px;display:flex;flex-direction:column;gap:3px;">
                <div style="font-size:11px;font-weight:800;color:#7dd3fc;">☑️ 🎭 Random Task (แวะคุย NPC อื่นๆ เมื่อกลับเมืองโดยไม่เสียอะไร)</div>
                <div style="font-size:9.5px;color:#94a3b8;">🔥 นั่งผิงไฟกองไฟค่าย · 🍲 เปิดเมนูเชฟหมี · ⚒️ เปิดดูเตาป๋าหมูหริ่ง · 📋 ส่องป้ายปาร์ตี้/ใบสั่งงาน · 🏪 ส่องตลาดกลาง · 🌿 คุย NPC อาชีพเสริม</div>
              </div>
            </div>
          `
        }
      ],
      features: [
        '🧑 เพิ่มระบบ "Humanize (จำลองพฤติกรรมคน)" ในแท็บ "🚀 บอท" ทั้งบนหน้าจอในเกม, เมนูบอทรายจอ และเมนูส่วนกลาง (ค่าเริ่มต้น: ปิดไว้ให้ผู้ใช้งานเลือกเปิดเองได้ พร้อมปุ่ม [▶ แสดง / ▼ ซ่อน] พับเก็บเมนูย่อย)',
        '💤 ระบบ "ปล่อย Idle" (ตั้งเวลาพักเป็นนาที เช่น 15 – 30 นาที และตั้งรอบสุ่มเกิดเป็นชั่วโมง เช่น ทุก 2 – 3 ชั่วโมง): เมื่อครบชั่วโมงขั้นต่ำ (เช่น 2 ชม.) ระบบจะสุ่มนาทีในช่วงชั่วโมงที่ 2–3 เพื่อพากลับเข้าเมือง (ค่ายกลางป่า) มายืนเฉยๆ จนตัวละครหลุดออกจากเซิร์ฟเวอร์ตามธรรมชาติ แล้วพักรอจนครบ 15–30 นาทีจึงล็อกอินกลับเข้าเกมและฟาร์มต่อให้อัตโนมัติ พร้อมปุ่ม "💤 ทดสอบปล่อย Idle ตอนนี้" และปุ่ม "▶️ ยกเลิก Idle / ลุยต่อทันที"',
        '🎭 ระบบ "Random Task ในเมือง": เมื่อตัวละครกลับเข้าค่ายกลางป่ามาขายของ/ต้มยา/ซ่อมอุปกรณ์ บอทจะไม่ทำแค่ขายของแล้ววาร์ปออกทันที แต่จะสุ่มเดินแวะไปทำกิจกรรมกับ NPC จุดอื่นๆ ในค่าย 1–2 จุดก่อนออกฟาร์ม (เช่น 🔥 นั่งผิงไฟที่กองไฟค่าย, 🍲 เปิดดูเมนูอาหารเชฟหมี, ⚒️ เปิดดูเตาหลอมป๋าหมูหริ่ง, 📋 ส่องกระดานปาร์ตี้และใบสั่งงานค่าย, 🏪 ส่องสินค้าขายดีในตลาดกลาง, 🌿 แวะคุย NPC อาชีพเสริม) โดยไม่เสียเงินหรือไอเทมใดๆ เพื่อให้มีประวัติการทำกิจกรรมหลากหลายเหมือนผู้เล่นจริง'
      ],
      fixes: []
    },
    {
      version: 'v2.3.42',
      date: '2026-11-29 01:15',
      type: 'major',
      title: 'ปรับโฉมหน้าต่างตัวละคร, กระเป๋า & ตลาดกลาง (Auto-Sell) ใหม่ทั้งหมดในสไตล์ Aetheria กว้างขวางไม่อึดอัด และแก้บอทค้างเควสขายของลุงโกโก้เมื่อไม่มีวัสดุในกระเป๋า',
      badge: 'AETHERIA-STYLE CENTRAL MARKET & PERSISTENT BAG SIDEBAR · LESSON L6 SELL FIX · BOT v2.3.58',
      uiPreviews: [
        {
          label: 'UI ใหม่ · ตลาดกลาง & Auto-Sell เต็มจอ + กระเป๋าขวามือสไตล์ Aetheria',
          title: 'หน้าต่างตลาดกลาง (Central Market) กว้างเต็มพื้นที่ 1,050px พร้อมแถบกระเป๋าด้านขวาที่เปิดคู่กันตลอดเวลา',
          desc: 'เมื่อสลับมาที่แท็บ "3 ตลาดกลาง & Auto-Sell" พื้นที่หลักด้านซ้ายจะขยายเต็มความกว้าง ไม่ถูกเบียดด้วยกรอบอุปกรณ์อีกต่อไป พร้อมแถบ "🎒 กระเป๋า" ด้านขวาที่แสดงตารางไอคอน 5 คอลัมน์และการ์ดรายละเอียดไอเทมด้านล่าง กด "+ เพิ่ม Auto Sell" หรือ "🏪 ขายลงตลาด" ได้ในคลิกเดียว',
          img: 'assets/updates/ui_v2342_aetheria_market_bag.svg',
          mockupHtml: `
            <div style="display:grid;grid-template-columns:1fr 230px;gap:8px;font-family:'Prompt',sans-serif;">
              <div style="background:#0b1020;border:1px solid rgba(168,85,247,0.45);border-radius:10px;padding:9px;display:flex;flex-direction:column;gap:7px;">
                <div style="display:flex;gap:5px;flex-wrap:wrap;">
                  <span style="background:#090d16;border:1px solid #334155;color:#cbd5e1;border-radius:6px;padding:3px 8px;font-size:10px;font-weight:700;">🏷️ ลงขายไอเทม</span>
                  <span style="background:linear-gradient(135deg,#9333ea,#7e22ce);border:1px solid #c084fc;color:#fff;border-radius:6px;padding:3px 9px;font-size:10px;font-weight:800;">🤖 Auto Sell ตลาดกลาง (12)</span>
                  <span style="background:#090d16;border:1px solid #334155;color:#cbd5e1;border-radius:6px;padding:3px 8px;font-size:10px;font-weight:700;">📦 ของที่ลงขายอยู่ 3/20</span>
                  <span style="background:#090d16;border:1px solid #334155;color:#cbd5e1;border-radius:6px;padding:3px 8px;font-size:10px;font-weight:700;">📬 รับของ / รับเงิน</span>
                </div>
                <div style="background:rgba(46,16,101,0.38);border:1px solid rgba(168,85,247,0.45);border-radius:8px;padding:7px 9px;display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:6px;">
                  <span style="font-size:11px;font-weight:800;color:#f8fafc;">🟢 เปิดใช้งาน Auto Sell ตลาดกลาง (12 รายการ)</span>
                  <div style="display:flex;gap:4px;flex-wrap:wrap;">
                    <span style="font-size:9.5px;background:rgba(88,28,135,0.4);border:1px solid #c084fc;color:#e9d5ff;padding:1px 7px;border-radius:999px;font-weight:700;">⚖️ กลยุทธ์: ตัดราคา 1g</span>
                    <span style="font-size:9.5px;background:rgba(16,185,129,0.18);border:1px solid #34d399;color:#6ee7b7;padding:1px 7px;border-radius:999px;font-weight:700;">🛡️ ป้องกันขาย NPC</span>
                  </div>
                </div>
                <div style="background:rgba(10,16,31,0.95);border:1px solid rgba(56,189,248,0.5);border-radius:8px;padding:7px 9px;">
                  <div style="font-size:10.5px;font-weight:800;color:#7dd3fc;margin-bottom:5px;">📋 คัดลอกรายการ Auto Sell ไปยังโปรไฟล์อื่น (4 คอลัมน์)</div>
                  <div style="display:grid;grid-template-columns:repeat(3,1fr);gap:4px;">
                    <div style="background:rgba(14,116,144,0.22);border:1px solid rgba(56,189,248,0.45);border-radius:5px;padding:4px 6px;font-size:9.5px;color:#f8fafc;">☑️ <b>จอที่ 2 (PriestA)</b><br><span style="color:#6ee7b7;font-size:8.5px;">🟢 ออนไลน์ · 12 รายการ</span></div>
                    <div style="background:rgba(14,116,144,0.22);border:1px solid rgba(56,189,248,0.45);border-radius:5px;padding:4px 6px;font-size:9.5px;color:#f8fafc;">☑️ <b>จอที่ 3 (MageB)</b><br><span style="color:#6ee7b7;font-size:8.5px;">🟢 ออนไลน์ · 12 รายการ</span></div>
                    <div style="background:rgba(14,116,144,0.22);border:1px solid rgba(56,189,248,0.45);border-radius:5px;padding:4px 6px;font-size:9.5px;color:#f8fafc;">☑️ <b>จอที่ 4 (KnightC)</b><br><span style="color:#6ee7b7;font-size:8.5px;">🟢 ออนไลน์ · 12 รายการ</span></div>
                  </div>
                </div>
              </div>
              <div style="background:#0b1020;border:1px solid rgba(250,204,21,0.4);border-radius:10px;padding:8px;display:flex;flex-direction:column;justify-content:space-between;gap:6px;">
                <div>
                  <div style="font-size:11px;font-weight:800;color:#f8fafc;margin-bottom:4px;">🎒 กระเป๋า (68/200)</div>
                  <div style="display:grid;grid-template-columns:repeat(5,1fr);gap:4px;">
                    <div style="aspect-ratio:1/1;background:#0f172a;border:1px solid #f87171;border-radius:6px;display:flex;align-items:center;justify-content:center;font-size:13px;">🧪</div>
                    <div style="aspect-ratio:1/1;background:#0f172a;border:1px solid #60a5fa;border-radius:6px;display:flex;align-items:center;justify-content:center;font-size:13px;">💧</div>
                    <div style="aspect-ratio:1/1;background:rgba(234,179,8,0.2);border:2px solid #facc15;border-radius:6px;display:flex;align-items:center;justify-content:center;font-size:13px;">💎</div>
                    <div style="aspect-ratio:1/1;background:#0f172a;border:1px solid #c084fc;border-radius:6px;display:flex;align-items:center;justify-content:center;font-size:13px;">🔮</div>
                    <div style="aspect-ratio:1/1;background:#0f172a;border:1px solid #38bdf8;border-radius:6px;display:flex;align-items:center;justify-content:center;font-size:13px;">🃏</div>
                  </div>
                </div>
                <div style="background:#0f172a;border:1px solid #facc15;border-radius:8px;padding:6px 8px;">
                  <div style="font-size:10.5px;font-weight:800;color:#fde047;">💎 หินออปชัน x14</div>
                  <div style="display:flex;gap:4px;margin-top:5px;">
                    <span style="flex:1;text-align:center;background:#090d16;border:1px solid #facc15;color:#fde047;border-radius:5px;padding:3px 4px;font-size:9px;font-weight:800;">🏷️ เพิ่ม Auto Sell</span>
                    <span style="flex:1;text-align:center;background:#7e22ce;border:1px solid #c084fc;color:#fff;border-radius:5px;padding:3px 4px;font-size:9px;font-weight:800;">🏪 ขายลงตลาด</span>
                  </div>
                </div>
              </div>
            </div>
          `
        },
        {
          label: 'UI ใหม่ · แท็บ 1 อุปกรณ์ & สเตตัสคู่กับค่าสถานะการต่อสู้',
          title: 'แสดงหุ่นตัวละคร 10 ช่องอุปกรณ์ + แถบสเตตัส 6 ช่อง (STR-LUK) คู่กับค่าสถานะโจมตี/ป้องกัน และกระเป๋าด้านขวา',
          desc: 'ในแท็บ "1 อุปกรณ์ & สเตตัส" ด้านซ้ายจะแสดงช่องอุปกรณ์ทั้ง 10 ช่องพร้อมแถบอัปสเตตัส 6 ช่องแนวนอน ส่วนด้านขวาแสดงค่าสถานะโจมตี/ป้องกันครบถ้วน และเมื่อคลิกช่องอุปกรณ์ใดจะสลับเป็นหน้าสแกนหาของเปลี่ยนจากกระเป๋าทันที',
          img: 'assets/updates/ui_v2342_equip_stats_split.svg'
        }
      ],
      features: [
        '🏪 ปรับโฉมหน้าต่างตัวละคร & ตลาดกลางใหม่ทั้งหมดในสไตล์ Aetheria (แยก 2 พาเนลซ้าย-ขวา กว้าง 1,440px) — พาเนลหลักด้านซ้ายสลับเต็มพื้นที่ระหว่าง "1 อุปกรณ์ & สเตตัส", "2 คลังค่าย", "3 ตลาดกลาง & Auto-Sell" และ "4 ค่าสถานะเชิงลึก" ทำให้หน้าตลาดกลางกว้างเต็มตาไม่อึดอัดอีกต่อไป',
        '🎒 แถบ "กระเป๋า" ด้านขวามือแสดงคู่กันตลอดเวลา — แสดงไอเทมในกระเป๋าแบบตารางไอคอน 5 คอลัมน์ (สลับมุมมองรายการละเอียดได้) พร้อมปุ่มหมวดหมู่ (ทั้งหมด, อาวุธ, ชุดเกราะ, ประดับ, ใช้ได้, การ์ด, รูน, วัสดุ, แฟชั่น) และการ์ดรายละเอียดไอเทมด้านล่างที่มีปุ่มลัด "⚡ สวมใส่/ใช้", "🔒 ล็อก", "🔨 ตีบวก", "📦 ฝากคลัง", "💰 ขาย NPC", "🏷️ เพิ่ม Auto Sell" และ "🏪 ขายลงตลาด" ในคลิกเดียว',
        '📋 ปรับแผง "Copy To จออื่น" ในหน้า Auto-Sell ตลาดกลางให้เป็นตาราง 4 คอลัมน์ดูง่าย แสดงสถานะออนไลน์/ออฟไลน์และจำนวนรายการของแต่ละจอ พร้อมปุ่ม "⚡ คัดลอกไปทุกจอทันที" และแถวรายการ Auto-Sell แบบแถวเดียวกระชับอ่านง่าย'
      ],
      fixes: [
        '🌾 แก้ปัญหาบอทยืนค้างในค่ายกลางป่าที่เควสฝึกสอน "ค่าที่พัก · ซื้อขายกับลุงโกโก้" เมื่อตัวละครไม่มีวัสดุที่ขายได้ในกระเป๋าเลย (เช่น ตีมอนสเตอร์ในปาร์ตี้ครบเควสแต่ไม่ได้เก็บของตก) — บอทจะปิดหน้าต่างร้านค้าแล้วเดินออกไปตีมอนสเตอร์หน้าเมือง (ไร่ฟักทอง) เพื่อเก็บวัสดุให้ได้อย่างน้อย 1 ชิ้นก่อน แล้วจึงเดินกลับมาขายให้ลุงโกโก้และซื้อยาต่อจนจบเควสอัตโนมัติ',
        '🛒 แก้ปัญหาบอทกดปุ่ม "ขายวัสดุทั้งหมด" ซ้ำๆ ขณะยืนอยู่ไกลจากลุงโกโก้จนขึ้นข้อความเตือนสีเหลืองค้าง — บอทจะกดปุ่ม "พาเดินไปหาลุงโกโก้" ให้ตัวละครเดินไปถึงหน้าร้านก่อนกดขายหรือซื้อของเสมอ'
      ]
    },
    {
      version: 'v2.3.41',
      date: '2026-11-29 00:35',
      type: 'major',
      title: 'เพิ่มปุ่ม "เปิดทุกจอแบบสุ่มดีเลย์ (Random Delay)", ระบบคลังแผน Cloud แชร์แผนระหว่างผู้เล่น และระบบอัปเดตบอทผ่านเซิร์ฟเวอร์กลางไม่ติดลิมิต GitHub',
      badge: 'RANDOM DELAY MULTI-LAUNCH · CLOUD PLAN SHARING · DUAL-SERVER HOT-RELOAD',
      uiPreviews: [
        {
          label: 'UI ใหม่ · เปิดทุกจอแบบสุ่มดีเลย์ & คลังแผน Cloud',
          title: 'ตั้งเวลาสุ่มหน่วงเปิดแต่ละจอ (Random Delay) พร้อมนับถอยหลังสด และระบบแชร์แผนการเล่นขึ้น Cloud',
          desc: 'ในเมนู "🚀 เปิดทุกจอ" สามารถตั้งช่วงเวลาสุ่มดีเลย์ (เช่น 3 - 10 วินาทีต่อจอ) เพื่อทยอยเปิดจอโดยไม่เปิดพร้อมกันทีเดียว และในหน้า "ระบบวางแผนการเล่นอัตโนมัติ (Plan Scripts)" มีปุ่ม "☁️ คลังแผน Cloud" สำหรับอัปโหลดแผนของตัวเองพร้อมชื่อผู้อัปเดตและดาวน์โหลดแผนจากผู้เล่นอื่นได้ทันที',
          img: 'assets/updates/ui_v2341_random_delay_cloud_plan.svg',
          mockupHtml: `
            <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;font-family:'Prompt',sans-serif;">
              <div style="background:#0b1020;border:1px solid rgba(139,92,246,0.45);border-radius:10px;padding:9px;display:flex;flex-direction:column;gap:6px;">
                <div style="font-size:11.5px;font-weight:800;color:#e9d5ff;">🎲 เปิดทุกจอแบบสุ่มดีเลย์ (Random Delay)</div>
                <div style="display:flex;align-items:center;gap:6px;font-size:10.5px;color:#cbd5e1;">
                  <span>สุ่มตั้งแต่</span>
                  <span style="background:#050811;border:1px solid #a78bfa;color:#fde047;padding:2px 8px;border-radius:5px;font-weight:800;">3</span>
                  <span>ถึง</span>
                  <span style="background:#050811;border:1px solid #a78bfa;color:#fde047;padding:2px 8px;border-radius:5px;font-weight:800;">10</span>
                  <span>วินาที/จอ</span>
                </div>
                <div style="background:linear-gradient(135deg,#6d28d9,#4c1d95);border:1px solid #c084fc;color:#fff;border-radius:7px;padding:6px 10px;font-size:10.5px;font-weight:800;text-align:center;">
                  🎲 สุ่มดีเลย์เปิดเฉพาะจอไม่ติดคุก (3-10 วิ)
                </div>
              </div>
              <div style="background:#0b1020;border:1px solid rgba(56,189,248,0.45);border-radius:10px;padding:9px;display:flex;flex-direction:column;gap:6px;">
                <div style="font-size:11.5px;font-weight:800;color:#7dd3fc;">☁️ คลังแผน Cloud (แชร์แผนร่วมกัน)</div>
                <div style="background:#0f172a;border:1px solid rgba(56,189,248,0.35);border-radius:7px;padding:6px 8px;font-size:10px;color:#f8fafc;">
                  <b>✨ พระ → บิชอป → นักบุญแสงดาว Lv.1-80+</b><br>
                  <span style="color:#6ee7b7;">👤 อัปเดตโดย: GolfZa</span> · <span style="color:#c7d2fe;">⬇️ ดาวน์โหลด 142</span>
                </div>
              </div>
            </div>
          `
        }
      ],
      features: [
        '🎲 เพิ่มระบบ "เปิดทุกจอแบบสุ่มดีเลย์ (Random Delay)" ในเมนูเปิดทุกจอ — สามารถกำหนดช่วงเวลาสุ่มหน่วงระหว่างแต่ละจอเป็นวินาที (เช่น 3 – 10 วินาที) พร้อมปุ่ม Preset (1–3วิ, 2–5วิ, 3–10วิ, 5–15วิ, 10–30วิ) แถบแสดงสถานะนับถอยหลังจอถัดไปแบบเรียลไทม์ และปุ่มยกเลิกคิวได้ตลอดเวลา',
        '☁️ เพิ่มระบบ "คลังแผน Cloud (Cloud Plan Sharing)" ในหน้าต่าง Plan Scripts — ผู้ใช้งานสามารถกดปุ่ม "☁️ แชร์ขึ้น Cloud" ที่แผนของตัวเองเพื่อตั้งชื่อแผน คำอธิบาย และแสดงชื่อผู้อัปเดตให้ผู้เล่นคนอื่นกดดาวน์โหลดไปใช้งานได้ทันที',
        '⚡ อัปเกรดระบบอัปเดตบอท (Hot-Reload) และระบบอัปเดตโปรแกรม Manager ให้ดึงข้อมูลจากเซิร์ฟเวอร์กลางควบคู่กับระบบ Git เดิม — แก้ปัญหาติดลิมิต GitHub API Rate Limit จนเช็คอัปเดตไม่ได้ พร้อมรองรับผู้ใช้งานเวอร์ชันเก่าควบคู่กัน 100%'
      ],
      fixes: [
        '☁️ แก้ปัญหาการกดแชร์แผนขึ้น Cloud แล้วขึ้นแจ้งเตือน "Unsupported announcement route" โดยเพิ่มระบบสำรองข้อมูลอัตโนมัติให้แชร์และดาวน์โหลดแผน Cloud ได้ตลอดเวลาไม่มีสะดุด'
      ]
    },
    {
      version: 'v2.3.40',
      date: '2026-11-28 23:20',
      type: 'major',
      title: 'เพิ่มสวิตช์เปิด/ปิดระบบสมัครไอดีด้วยอีเมล & OTP อัตโนมัติ และรองรับการล็อกอิน SmailPro ผ่านปุ่ม Sign in with Google (Gmail)',
      badge: 'EMAIL OTP MASTER TOGGLE · SMAILPRO GOOGLE SIGN-IN SUPPORT',
      uiPreviews: [
        {
          label: 'UI ใหม่ · สวิตช์เปิด/ปิดระบบสมัครเมล & ล็อกอิน SmailPro ด้วย Gmail',
          title: 'เลือกเปิด/ปิดการยืนยันอีเมล OTP ได้อิสระ พร้อมระบบเปิดหน้าต่าง SmailPro ที่รองรับการล็อกอินผ่านบัญชี Google (Gmail)',
          desc: 'ในหน้าต่าง "📧 ตั้งค่าสมัครเมล & OTP" มีสวิตช์หลักสำหรับเปิด/ปิดระบบยืนยันอีเมล และเมื่อใช้โหมด SmailPro / Sonjj Premium สามารถกดปุ่ม "Sign in with Google" เพื่อล็อกอินผ่าน Gmail ได้อย่างราบรื่นโดยไม่ถูก Google บล็อก',
          img: 'assets/updates/ui_v2340_email_otp_google_login.svg'
        }
      ],
      features: [
        '🔘 เพิ่มสวิตช์หลัก "เปิด / ปิด ระบบสมัครไอดีด้วยอีเมล & ยืนยัน OTP อัตโนมัติ" ในหน้าตั้งค่าสมัครเมล — เมื่อปิดสวิตช์ บอทจะสมัครไอดีโหมดปกติทันทีโดยไม่ผูกอีเมล และเมื่อเปิดสวิตช์ บอทจะสร้างอีเมลและดึงรหัส OTP 6 หลักมายืนยันให้อัตโนมัติ',
        '🌐 รองรับการล็อกอิน SmailPro / Sonjj Premium ผ่านปุ่ม "Sign in with Google (Gmail)" — ปรับปรุงเบราว์เซอร์ล็อกอินให้ผ่านการตรวจสอบของ Google และรอให้กรอกรหัสผ่าน/ยืนยันตัวตนบนหน้า Google จนเสร็จสมบูรณ์ก่อนดึงสถานะล็อกอินกลับมาที่โปรแกรมอัตโนมัติ'
      ],
      fixes: [
        '🔒 แก้ปัญหาหน้าต่างล็อกอิน SmailPro ปิดตัวเองหรือเด้งกลับก่อนล็อกอิน Gmail เสร็จเมื่อสลับไปหน้ายืนยันบัญชีของ Google'
      ]
    },
    {
      version: 'v2.3.38',
      date: '2026-11-27',
      title: 'แก้หน้าจัดเซ็ตอุปกรณ์ (Set Gear) พิมพ์ค้นหาไม่หลุดโฟกัส, กรองอาวุธตรงทุกอาชีพ + รูปไอคอนจริง และแก้รูปไอคอนใน Wiki สลับกันถาวร',
      badge: 'SET GEAR · WIKI ICONS · AUTO-LOGIN FIX · PARTY PLAN LV.1-12 FIX · BOT v2.3.40',
      features: [
        '🖼️ แสดงรูปไอคอนจริงของอุปกรณ์, อาวุธ, โล่, รูน และการ์ดมอนสเตอร์ครบทุกหมวดในหน้าจัดเซ็ตอุปกรณ์ (Set Gear) ทั้งบนช่องสวมใส่, รายการเลือกไอเทม และคิวลำดับการทำงาน รวมถึงหน้าเช็คราคาการ์ดและรูน',
        '🎯 อัปเดตฐานข้อมูลอุปกรณ์, โล่ใหม่, รูนครบ 60 แบบ และการคัดกรองอาวุธ/โล่ตามอาชีพในหน้า Set Gear ให้ตรงกับตัวเกมจริงครบทุกอาชีพ (เช่น อาร์คเมจ คทา/ออร์บ, บิชอป คัมภีร์/คทา/กระบอง, นักกวี เครื่องดนตรี/แส้/ธนู, เรนเจอร์ หน้าไม้/ธนู, นินจา ดาวยักษ์/มีดคู่/ดาบ) พร้อมตัวช่วยแนะนำและปุ่มกดสลับเมื่อค้นหาพบของในอาชีพหรือช่องอื่น'
      ],
      fixes: [
        '⌨️ แก้ปัญหาช่องค้นหาในหน้า Set Gear พิมพ์ได้ทีละ 1 ตัวอักษรแล้วหลุดโฟกัสต้องคลิกช่องใหม่ทุกครั้ง — พิมพ์ค้นหาต่อเนื่องได้ลื่นปกติทั้งภาษาไทยและอังกฤษในทุกหมวด (อุปกรณ์, รูนตีปกติ, รูนสกิล, การ์ด)',
        '📘 แก้ปัญหารูปไอคอนในระบบ Wiki แสดงสลับกัน (เช่น รูนขึ้นเป็นรูปการ์ด หรือชุดเซ็ตแสดงรูปอุปกรณ์ไม่ตรงกัน) โดยอัปเดตฐานข้อมูลล่าสุดและล็อกชุดรูปไอคอนให้ตรงกันแบบ 1:1 ไม่เพี้ยนสลับอีกเมื่อเกมมีแพตช์ใหม่',
        '🚪 แก้ปัญหาตัวละครยืนค้างบนวงวาร์ปไม่ยอมเปลี่ยนแมพ ให้ระบบปลดล็อกและเข้าวาร์ปอัตโนมัติได้อย่างราบรื่น',
        '🔓 แก้ปัญหาติ๊กปิด "เปิดระบบ Auto-Login" แล้วเด้งกลับมาติ๊กถูกเองเมื่อกลับไปหน้าเลือกตัวละครหรือรีโหลดหน้าเกม — แค่ติ๊กออก (แม้ไม่กดปุ่มบันทึก) ระบบจะจำสถานะปิดไว้ทันทีและไม่ถูกทับกลับอีก',
        '🛡️ แก้ปัญหาระบบ Plan ปาร์ตี้ (Lv.1–12) ดึงสมาชิกเลเวล 1–11 ไปแมพฟาร์มเลเวลสูง (เช่น graveyard) ก่อนทำเควสถึง Lv.12 เพราะระบบซิงค์แมพปาร์ตี้ไปดึงแมพฟาร์มเก่าที่ค้างบนหัวตี้มาใช้ระหว่างทำ Plan Auto-Quest'
      ]
    },
    {
      version: 'v2.3.37',
      date: '2026-11-27',
      title: 'ล็อกป้องกันแมพฟาร์มและแมพเก็บเกี่ยวใน "เมนูส่วนกลาง", Save List ส่วนกลาง และคัดลอกการตั้งค่าไปจออื่น ไม่ให้ถูกเปลี่ยนโดยไม่ตั้งใจ',
      badge: 'CENTRAL MENU MAP LOCK · SAFE CONFIG COPY & PRESETS · BOT v2.3.34',
      features: [
        '🛡️ ล็อก "คงแมพเดิมของแต่ละจอ" ในเมนูส่วนกลาง — ทั้งช่องแมพฟาร์มประจำและแมพเก็บเกี่ยวในเมนูส่วนกลางจะถูกล็อกค่าเริ่มต้นไว้ที่ "คงแมพเดิมของแต่ละจอ" เสมอ (เหมือนช่องเลือกเซิร์ฟเวอร์) พร้อมแสดงสรุปแมพที่แต่ละจอกำลังฟาร์มอยู่แบบอ่านอย่างเดียว หากต้องการเปลี่ยนแมพทุกจอจริงๆ ต้องเลือกแมพแล้วกดปุ่มยืนยันพร้อมกล่องแจ้งเตือนก่อนทุกครั้ง',
        '⚠️ เพิ่มกล่องยืนยันก่อนสลับ Smart Auto-Quest หรือ Plan Script ในเมนูส่วนกลาง เพื่อป้องกันการเผลอคลิกที่อาจดึงทุกตัวละครย้ายออกจากแมพฟาร์มประจำของตัวเอง'
      ],
      fixes: [
        '🔒 แก้ปัญหาการคัดลอกการตั้งค่าไปจออื่น และการใช้ Save List โปรไฟล์ส่วนกลาง ที่เผลอนำแผน Plan Script, Smart Auto-Quest และแมพเก็บเกี่ยวของจอต้นทางไปทับจอปลายทางจนทำให้ตัวละครย้ายแมพฟาร์ม — ปรับให้คงแมพฟาร์มประจำ, แมพเก็บเกี่ยว, แผน Plan Script และสถานะ Smart Auto-Quest เดิมของแต่ละจอไว้ 100%',
        '✅ แก้ปัญหาการกด "เริ่มบอททุกจอ" จากเมนูส่วนกลางแล้วระบบไปเปิดแผนตัวอย่างทับจอที่ไม่ได้ผูกแผนและตั้งแมพฟาร์มเองไว้',
        '🔍 แก้ปัญหาช่องค้นหาไอเทมสำหรับเพิ่มลงรายการตลาดกลางในเมนูส่วนกลางไม่แสดงรายชื่อไอเทมแนะนำ'
      ]
    },
    {
      version: 'v2.3.36',
      date: '2026-11-27',
      title: 'ปรับระบบย้ายแชนแนล (ปาร์ตี้ & แยกแนลไม่ทับกัน) ให้กลับค่ายกลางป่าก่อนย้ายเสมอ และแยกแนลตั้งแต่ในค่ายก่อนออกแมพฟาร์ม',
      badge: 'SAFE CAMP-FIRST CHANNEL SWITCH · PRE-FARM CHANNEL SEPARATION · BOT v2.3.32',
      features: [
        '🏕️ กลับค่ายกลางป่าก่อนย้ายแชนแนลเสมอ — เมื่อปาร์ตี้ต้องย้ายแชนแนลตามเพื่อน หรือระบบแยกแนลต้องเปลี่ยน CH ขณะอยู่กลางแมพฟาร์ม บอทจะวาร์ปกลับค่ายกลางป่าฟรี (0g) เพื่อรอหลุดสถานะต่อสู้อย่างปลอดภัย ย้าย CH ให้เสร็จ 100% แล้ววาร์ป/เดินกลับแมพฟาร์มเดิมบนแชนแนลใหม่ทันที (ไม่ยืนโดนมอนตีขัดจังหวะอีกต่อไป)',
        '🌐 แยกแชนแนล & ซิงค์ CH ปาร์ตี้ตั้งแต่ในค่ายก่อนออกฟาร์ม — ก่อนออกจากค่ายกลางป่า (หลังกด Start Bot, หลังฟื้นจากตาย, หรือหลังขายของ/ซื้อยาเสร็จ) บอทจะเช็คและแยกแชนแนลที่ไม่ทับจออื่น หรือย้ายไปแชนแนลเดียวกับปาร์ตี้ให้เสร็จเรียบร้อยตั้งแต่ในค่าย แล้วค่อยวาร์ปออกไปแมพฟาร์ม'
      ],
      fixes: [
        '🛡️ แก้ปัญหาตัวละครที่กำลังฟาร์มกลางดงมอนดุย้ายแชนแนลไม่ผ่านเพราะโดนมอนตีรีเซ็ตเวลาต่อสู้ตลอดเวลา',
        '⚡ ตรวจเช็คคูลดาวน์ย้าย CH 5 นาทีล่วงหน้าก่อนวาร์ปกลับค่าย หากยังติดคูลดาวน์จะไม่เสียเที่ยวกลับเมืองและจะฟาร์มต่อไปจนกว่าคูลดาวน์จะครบ'
      ]
    },
    {
      version: 'v2.3.35',
      date: '2026-11-27',
      title: 'แก้หน้าชั้นวางตลาดกลางแสดงรายการที่ขายหมดแล้วเป็น "หมดเวลา" + เพิ่มปุ่มกลับเมืองรับของ/ถอนคืนทั้งหมด และรับจดหมายอัตโนมัติ',
      badge: 'CENTRAL MARKET STATUS FIX · AUTO MAIL CLAIM · CAMP RETURN · BOT v2.3.31',
      features: [
        '🏕️ เพิ่มปุ่ม "กลับเมืองรับทั้งหมด" และ "กลับเมืองถอนคืนทั้งหมด" ในหน้าชั้นวางตลาดกลาง — หากตัวละครกำลังฟาร์มอยู่นอกค่าย บอทจะพาวาร์ป/เดินกลับค่ายไปหาลุงโกโก้ เคลียร์กระเป๋า กดรับเงิน/ของในกล่องจดหมาย หรือถอนของที่วางขายคืนเข้ากระเป๋าให้ครบ แล้วกลับแมพฟาร์มเดิมให้อัตโนมัติ',
        '📬 ปรับให้บอทกดรับเงินขายของและของหมดเวลาที่คืนทางจดหมายให้อัตโนมัติเป็นระยะแม้ไม่ได้เปิด Smart Auto-Quest พร้อมแสดงจำนวนฉบับที่รอรับและจำนวนฉบับที่กดรับสำเร็จจริง'
      ],
      fixes: [
        '✅ แก้ปัญหาหน้า "ชั้นวางของฉัน" แสดงรายการที่ขายออกไปแล้ว (×0/1 ชิ้น) ผิดเป็นป้ายแดง "หมดเวลา / รอถอนคืน" พร้อมปุ่มถอนคืน — แยกหมวด "กำลังวางขายบนชั้น" กับ "ประวัติการขายหมดแล้ว / หมดเวลา / ถอนคืนแล้ว" อย่างชัดเจนพร้อมยอดขายจริง'
      ]
    },
    {
      version: 'v2.3.34',
      date: '2026-11-27',
      title: 'แก้ปัญหา UI ในเกมกระพริบเป็นบางจอ (ตอนเปิดโหมดพักการ์ดจอ / Zero-Render) และปรับ UI บอทให้นิ่งลื่นขึ้นทุกจอ',
      badge: 'UI FLICKER FIX · ZERO-RENDER STABILITY · BOT v2.3.29',
      features: [],
      fixes: [
        '✨ แก้ปัญหา UI ในเกม (แถบปาร์ตี้, ไอคอนบัฟ, หลอดเลือดมอนเป้าหมาย และหน้าต่างย่อย) กระพริบหายแล้วโผล่ใหม่ทุก ~2 วินาทีบนจอที่เปิดโหมดพักการ์ดจอ (Zero-Render) ให้แสดงผลนิ่งสนิทตลอดเวลาพร้อมคงความประหยัด CPU/GPU เหมือนเดิม',
        '🖼️ แก้ปัญหาไอคอนอุปกรณ์/ภาพตัวละครบางช่องในหน้าต่างสวมใส่หรือกระเป๋าถูกซ่อนหายไปเมื่อสลับเข้าโหมดพักการ์ดจอ ให้แสดงครบทุกช่องตามปกติ',
        '⚡ ลดการเขียนทับข้อความเดิมซ้ำในหน้าต่างควบคุมบอทในเกม แก้อาการไอคอนสถานะกระพริบและช่วยประหยัด CPU เพิ่มขึ้นเมื่อเปิดหลายจอพร้อมกัน'
      ]
    },
    {
      version: 'v2.3.33',
      date: '2026-11-27',
      title: 'ตั้งค่า Smart Auto-Quest เป็นปิดโดยค่าเริ่มต้น + ปลดล็อกลบแผนสำเร็จรูปได้ถาวร และไม่ไปยุ่งหรือเขียนทับ Plan ของผู้ใช้งานเมื่ออัปเดต',
      badge: 'SMART AUTO-QUEST DEFAULT OFF · PLAN OWNERSHIP · BOT v2.3.28',
      features: [
        '🧭 ปรับค่าเริ่มต้นของ "Smart Auto-Quest" เป็นปิด (OFF) สำหรับจอใหม่ทั้งหมด เพื่อไม่ให้บอทดึงตัวละครไปวิ่งเควสเองโดยไม่ได้ตั้งใจ (ผู้ที่ต้องการใช้สามารถกดติ๊กเปิดได้ตามปกติ)',
        '🗑️ ปลดล็อกให้ลบแผนตัวอย่าง/แผนสำเร็จรูปทุกอันออกได้ถาวร (ลบแล้วไม่เด้งกลับมาอีก)',
        '🔒 การอัปเดตโปรแกรมและสคริปต์บอทในอนาคตจะไม่ไปแตะ เขียนทับ หรือแทรกแผนใดๆ ลงในรายการ Plan ที่ผู้ใช้งานตั้งค่าไว้อีกต่อไป'
      ],
      fixes: [
        '📜 แก้ปัญหาเดิมที่เมื่อกดลบแผนสำเร็จรูปแล้วระบบเผลอสร้างกลับคืนมาอัตโนมัติในรอบโหลดถัดไป'
      ]
    },
    {
      version: 'v2.3.32',
      date: '2026-11-27',
      title: 'จัดระเบียบหน้าแรกบอทให้กระชับ: ย่อ/ซ่อนเมนูย่อย Upgrade BOT AI ได้ + เพิ่มปุ่ม "กลับบ้าน / กลับเมือง (Camp)" เหนือปุ่ม START/STOP BOT',
      badge: 'COMPACT HUD · RETURN TO CAMP · BOT v2.3.27',
      features: [
        '🔽 เพิ่มปุ่มย่อ/ซ่อนเมนูย่อยของ "Upgrade BOT AI" (แสดง / ซ่อน · ซ่อนเป็นค่าเริ่มต้นเพื่อลดความรกของหน้าแรก พร้อมแถบสรุป 1 บรรทัดให้ดูทันทีว่าเปิดระบบใดอยู่บ้าง และจำสถานะย่อ/ขยายไว้ให้ทุกครั้ง) ครบทั้งในหน้าจอบอทในเกม, หน้าต่างควบคุมบอทรายจอ และเมนูส่วนกลาง',
        '🏕️ เพิ่มปุ่ม "กลับบ้าน / กลับเมือง (Camp)" ไว้ด้านบนปุ่ม START / STOP BOT ทั้งในเกมและหน้าควบคุมบอท (รวมถึงปุ่มกลับค่ายทุกจอในเมนูส่วนกลาง) กดครั้งเดียวจะหยุดบอทชั่วคราวแล้ววาร์ปหรือเดินกลับค่ายกลางป่าให้ทันทีโดยไม่เด้งกลับแมพฟาร์ม'
      ],
      fixes: []
    },
    {
      version: 'v2.3.31',
      date: '2026-11-27',
      title: 'ปรับปรุงหน้าจัดการตัวละครและตลาดกลาง: ลบ/แก้ไขรายการไม่เด้งขึ้นบนสุด + กด "+ตลาดกลาง" จากกระเป๋าให้อยู่หน้ากระเป๋าเดิม',
      badge: 'UI / UX QUALITY OF LIFE',
      features: [
        '🎒 กดปุ่ม "+ตลาดกลาง" จากหน้ากระเป๋าแล้วจะยังคงอยู่ที่หน้ากระเป๋าและตำแหน่งเลื่อนเดิม (ไม่สลับเด้งไปหน้าตลาดกลาง) เพื่อให้ไล่กดเพิ่มหลายไอเทมต่อเนื่องได้สะดวก พร้อมเปลี่ยนปุ่มเป็นป้ายสีเขียว "✅ ในตลาดกลาง" ให้เห็นทันทีว่าชิ้นไหนเพิ่มเข้าไว้แล้ว'
      ],
      fixes: [
        '📌 ล็อกตำแหน่งสกรอลล์ (Scroll Position) ในหน้าต่างจัดการตัวละครและรายการ Auto-Sell ตลาดกลาง (รวมถึงหน้าต่างควบคุมบอทรายจอ) — เมื่อกดลบ เปิด-ปิด หรือแก้ไขรายการในลิสต์ หน้าจอจะไม่เด้งเลื่อนกลับขึ้นไปด้านบนสุดอีกต่อไป'
      ]
    },
    {
      version: 'v2.3.30',
      date: '2026-11-27',
      title: 'ปลดล็อกโควตาวางขายตลาดกลาง Premium เต็ม 20 ช่อง + แก้ระบบถอนของหมดเวลาไม่ส่งคำสั่งซ้ำกับรายการที่ขายแล้ว/ถอนแล้ว',
      badge: 'CENTRAL MARKET 20 SLOTS · BOT v2.3.26',
      features: [
        '👑 รองรับโควตาชั้นวางตลาดกลางสำหรับไอดี Premium เต็ม 20 ช่อง (และสายฟรี 3 ช่องตามกติกาเกมปัจจุบัน) ทั้งการแสดงผลโควตาบนหน้าจอบอทในเกม/หน้าต่างควบคุมบอท และการลงขายอัตโนมัติสูงสุดถึง 20 รายการต่อรอบกลับค่าย พร้อมขยายเวลาป้องกันค้างระหว่างลงขายหลายชิ้น'
      ],
      fixes: [
        '🏪 แก้บั๊กเดิมที่บอทอ่านโควตาผิดไปใช้ขีดจำกัดของร้านตั้งขายส่วนตัว (12 ช่อง) ทำให้ไอดี Premium วางขายอัตโนมัติได้ไม่เกิน 12/20 ช่อง และปรับจำนวนชิ้นสูงสุดต่อกองให้ตรงกติกาตลาดกลาง (999 ชิ้น/กอง)',
        '⚡ แก้บั๊กระบบถอนของหมดเวลาอัตโนมัติที่เคยเผลอส่งคำสั่งถอนซ้ำกับรายการที่ขายหมดแล้วหรือถอนคืนไปแล้ว ทำให้คิวคำสั่งหน่วงก่อนลงขาย — ตอนนี้ถอนเฉพาะรายการที่หมดเวลาจริงเท่านั้น'
      ]
    },
    {
      version: 'v2.3.29',
      date: '2026-11-27',
      title: 'ยกเครื่องระบบ Gathering แยก 2 โหมดชัดเจน (Start Gath เก็บเกี่ยวหลัก + Multitask ร่วมกับ Start Bot) พร้อมแมพเป้าหมายแยกเฉพาะและระบบเคลียร์มอนกันโดนตี Cancel',
      badge: 'DEDICATED START GATH · ANTI-INTERRUPT · BOT v2.3.25',
      features: [
        '⛏️ ย้ายแท็บ "เก็บ" มาไว้ข้างแท็บ "บอท" ทั้งในหน้าจอบอทในเกม หน้าต่างควบคุมบอทรายจอ และเมนูส่วนกลาง เพื่อให้สลับใช้งานและตั้งค่าได้สะดวกทันที',
        '🎯 แยก 2 โหมดการทำงานชัดเจนระหว่าง Start Bot และ Start Gath: กด "START GATH" ในแท็บเก็บ จะเดินทางไปยังแมพเป้าหมายสำหรับ Gathering ที่ตั้งไว้ในแท็บเก็บโดยเฉพาะ (แยกอิสระจากแมพฟาร์มประจำในแท็บบอท · รองรับฟาร์มหิ่งห้อยและทุกแมพเหมือง/ป่า/ทุ่ง) เดินสแกนเก็บแร่และไม้ที่เลือกทั่วทั้งแมพ และเดินไปรอใกล้จุดที่กำลังจะเกิดใหม่เมื่อเก็บหมดแล้ว',
        '⚔️ โหมด Multitask (กด START BOT จากแท็บบอท): หากติ๊กเปิด "เปิด Gathering ร่วมตอนกด Start Bot" บอทจะยึดแมพฟาร์มประจำ/แผนของแท็บบอทเป็นหลัก แล้วแวะขุดแร่/ตัดไม้ที่เลือกไว้ระหว่างฟาร์มตามระยะที่กำหนดโดยอัตโนมัติ (รองรับการสลับโหมดไปมาระหว่าง Start Bot และ Start Gath รวมถึงสั่งเริ่ม Gath ทุกจอจากเมนูส่วนกลาง)',
        '🛡️ ระบบเคลียร์มอนที่จำเป็นกันโดนตี Cancel: ก่อนลงมือขุดหรือตัด บอทจะช่วยเคลียร์มอนสเตอร์ที่อยู่ประชิดจุดเก็บหรือมอนที่พุ่งเข้ามาโจมตีก่อนแล้วค่อยเก็บเกี่ยวต่อทันที (ไม่วิ่งไล่ตีมอนนอกจุดเก็บ หลบบอสข้างสายแร่อัตโนมัติ และจำกัดเวลาสู้บนแมพคนแน่นเพื่อไม่ให้ติดค้าง)',
        '🏕️ เชื่อมต่อระบบดูแลอัตโนมัติครบวงจรในโหมด Start Gath: เมื่อน้ำหนักเต็ม ยาหมด อุปกรณ์สึก หรือตาย ระบบจะกลับค่ายขายของ/ฝากคลัง/เติมยา/ซ่อมของ/เกิดใหม่ แล้ววาร์ปกลับไปยังแมพ Gathering เป้าหมายต่อทันที (รวมถึงใช้ม้วนเก็บของป่าอัตโนมัติโดยไม่เผลอกดใบคูณฟาร์มมอน)'
      ],
      fixes: [
        '🔄 บันทึกโหมดที่กำลังทำงานล่าสุดไว้ให้อัตโนมัติ หากจอเกมรีโหลดหรืออัปเดตแพทช์เกมขณะกำลังเปิด Start Gath ระบบ Auto-Resume จะกลับมาเดินเก็บเกี่ยวต่อให้ทันทีไม่สลับไปฟาร์มมอนเอง'
      ]
    },
    {
      version: 'v2.3.28',
      date: '2026-11-27',
      title: 'เปิดตัวแท็บใหม่ "Build Simulate" สนามจำลอง Build & เสกบอสทดสอบสกิลเต็มรูปแบบสไตล์ในเกม + เชื่อมต่อ AI ช่วยออกแบบ Build (MCP)',
      badge: 'BUILD SIMULATE · BOSS ARENA · MCP AI',
      features: [
        '🧪 เพิ่มแท็บใหม่ "Build Simulate" ข้างแท็บคัมภีร์ Wiki: จำลองตัวละครครบทั้ง 46 อาชีพ (Class 0–3), เสก Base Lv.1–99 / Job Lv.1–50, จัดสเตตัสพร้อมกราฟเรดาร์หกเหลี่ยม, เสกอุปกรณ์สวมใส่ทั้ง 2,130 ชิ้น + ชุดเซ็ต 80 เซ็ต + บอสเซ็ต พร้อมปรับตีบวก (+0 ถึง +10), เกรด G0–G5 และออฟชันแถวได้อิสระ',
        '👹 สนามเกม 2.5D เต็มจอสไตล์ Nightcamp จริง: บังคับเดินอิสระด้วย WASD / คลิกพื้นเดิน / Shift หรือคลิกขวาแดชหลบวงแดงบอส / Space หรือคลิกมอนโจมตี / ปุ่ม Q-6 ร่ายสกิล / 7-8 กดการ์ด / Z สลับ Auto-Battle พร้อมสไปรต์อาชีพ อาวุธในมือ และสไปรต์บอส-มอนสเตอร์จริงครบทั้ง 52 บอส (482 มอน), แผนที่ 7 โซน (หมู่บ้านคนเก็บพิษ, ค่ายกลางป่า, ไร่ฟักทอง, เหมืองมด, สุสาน, ภูเขาไฟ, โรงละคร), Minimap และหน้าต่างลอยสไตล์ในเกม [C/I/K/B/M/U/Tab]',
        '📥 เชื่อมต่อกับจอเกมและระบบ Plan แบบ 2 ทาง: กด "ดึงจากจอเกมจริง" เพื่อดึงตัวละครพร้อมของ รูน และการ์ดที่ใส่อยู่จริงมาทดสอบทันที, กด "เทียบ A vs B" และ "Auto-Optimize" เพื่อค้นหาชุดของ/รูน/การ์ดที่แรงที่สุด และกด "ส่งออก Plan" สร้างโปรไฟล์จัดของใหม่ได้ในคลิกเดียว',
        '🤖 รองรับการเชื่อมต่อกับ AI ผ่านระบบ MCP โดยอิงข้อมูลจากคัมภีร์ Wiki 100% เพื่อให้ AI ช่วยค้นหาของ จำลองการสู้บอส เปรียบเทียบบิลด์ และส่งบิลด์ที่ออกแบบขึ้นหน้าจอจำลองได้ทันที'
      ],
      fixes: [
        '🎯 ปรับเทียบสูตรคำนวณสเตตัส (ATK, MATK, HP, SP, ASPD, CRIT, HIT, FLEE, ธาตุ 10×10, รูน Season 2 และการคำนวณเกราะแตก) ให้ตรงกับระบบเกมปัจจุบันมากที่สุด'
      ]
    },
    {
      version: 'v2.3.27',
      date: '2026-11-27',
      title: 'เพิ่มตัวเลือกเปิด-ปิดระบบใช้ใบคูณอัตโนมัติแยกตามชนิดใน Upgrade BOT AI (ค่อยๆ ใช้ทีละ 1 ใบเมื่อบัพหมด · ปิดเป็นค่าเริ่มต้น)',
      badge: 'AUTO MULTIPLIER SCROLLS',
      features: [
        '✨ เพิ่มตัวเลือกเปิด-ปิดระบบใช้ใบคูณอัตโนมัติแยกทีละชนิดภายในกรอบ Upgrade BOT AI (ครบทั้งในหน้าจอบอทในเกม, หน้าต่างควบคุมบอทรายจอ และเมนูส่วนกลาง · รองรับการคัดลอกการตั้งค่าและ Save List): ⭐ ใบคูณ EXP (Level +50%), 📚 ใบคูณ Job (+50%), 🍀 ใบคูณ Drop (+25%), 🔥 ไออุ่นกองไฟ (EXP ×2) และ 🌿 ม้วนเก็บของป่า (+50% 2 ชม.)',
        '🛡️ ระบบจะปิดทุกตัวเลือกไว้เป็นค่าเริ่มต้นให้ผู้ใช้เลือกเปิดเอง และจะค่อยๆ กดใช้ทีละ 1 ใบเฉพาะตอนที่บัพชนิดนั้นหมดเวลาแล้วขณะที่ตัวละครกำลังฟาร์มจริงในแมพ (ไม่กดรัวทีเดียวจนหมด ไม่เสียใบคูณตอนยืนพักในค่าย/ตาย/กำลังขายของ และรองรับทั้งใบคูณปกติและใบคูณผูกตัวอัตโนมัติ)',
        '🎒 แสดงจำนวนใบคูณคงเหลือในกระเป๋าและเวลาบัพที่กำลังทำงานอยู่แบบเรียลไทม์ใต้ตัวเลือก ช่วยให้เช็กได้ทันทีว่าจอไหนมีใบคูณเหลือเท่าไหร่และบัพเหลืออีกกี่นาที'
      ],
      fixes: [
        '🎯 ป้องกันการใช้ใบคูณเกินความจำเป็นเมื่อเลเวลตัวละครหรือเลเวล Job เต็มเพดานแล้ว และรอซิงค์สถานะบัพจากเซิร์ฟเวอร์ให้ครบก่อนตัดสินใจใช้ทุกครั้งเมื่อเพิ่งเข้าเกมหรือรีเชื่อมต่อใหม่'
      ]
    },
    {
      version: 'v2.3.26',
      date: '2026-11-27',
      title: 'อัปเดตเงื่อนไขเทรดและตลาดกลางตามแพทช์ใหม่ของเกม (ต้องตัวละคร Lv.45+ จึงจะเทรดและซื้อขายตลาดกลางได้) ครบทั้งระบบรวมเงินและระบบตลาดกลาง',
      badge: 'LV.45 TRADE & MARKET RULES',
      features: [
        '💰 อัปเดตระบบรวมเงิน (ทั้งรวมเงินในเครื่อง, แยกตามวง IP และรวมเงินข้ามเครื่อง): คัดกรองทั้งตัวรับเงินและจอผู้โอนให้เลือกเฉพาะตัวละครที่มี Premium และเลเวลถึงเกณฑ์เทรดของเกม (Lv.45+) พร้อมแสดงเลเวลกำกับในรายการเลือก และแสดงป้ายเตือนสีส้มชัดเจนสำหรับจอที่เลเวลยังไม่ถึงเกณฑ์',
        '🏪 อัปเดตระบบตลาดกลาง (บอท v2.3.23 + หน้าต่างจัดการตลาดกลาง): อ่านเกณฑ์เลเวลเทรดล่าสุดจากเซิร์ฟเวอร์เกมอัตโนมัติ (Lv.45+) แสดงแถบแจ้งเตือนสีแดงชัดเจนทั้งในหน้าจอบอทในเกม, หน้าต่างควบคุมบอท และหน้าตลาดกลางเต็มจอเมื่อเลเวลยังไม่ถึงเกณฑ์ โดยยังสามารถตั้งรายการ Auto-Sell ไว้ล่วงหน้าเพื่อให้บอทช่วยกันของไม่ให้ขายทิ้งร้านลุงโกโก้ได้ตามปกติ และจะเริ่มวางขายอัตโนมัติทันทีเมื่อเลเวลถึง 45',
        '🛡️ อัปเดตระบบจัดเซ็ตอุปกรณ์อัตโนมัติ (Set Gear) และแชร์ของในปาร์ตี้ให้รองรับเกณฑ์ Lv.45+ เช่นเดียวกัน: ตัวละครที่เลเวลยังไม่ถึง 45 จะไม่เดินเสียเที่ยวกลับค่ายไปซื้อของในตลาดกลางหรือส่งคำขอเทรดที่เกมไม่อนุญาต'
      ],
      fixes: [
        '🔒 แก้ปัญหาระบบรวมเงินเดิมที่อนุญาตให้กดเลือกตัวละคร Premium เลเวลต่ำกว่า 45 เป็นตัวรับหรือผู้โอน ทำให้เดินกลับค่ายแล้วเทรดไม่ผ่าน — ตอนนี้คัดกรองล่วงหน้าทั้งหน้าเว็บและฝั่งการทำงานจริง',
        '⚡ แก้ปัญหาการกดปุ่มวางขายตลาดกลางทันทีหรือซื้อของในตลาดกลางขณะเลเวลไม่ถึง 45 ที่เคยสั่งตัวละครเดินกลับค่ายเก้อ — ตอนนี้แจ้งเตือนทันทีและไม่รบกวนการฟาร์ม (การขายขยะให้ร้านลุงโกโก้ยังคงทำงานได้ตามปกติทุกเลเวล)'
      ]
    },
    {
      version: 'v2.3.25',
      date: '2026-11-27',
      title: 'เพิ่มระบบแคชไฟล์เกมในเครื่อง (Shared Game Cache เข้าเกมไวขึ้นมากทุกจอ) + ระบบอัปเดตเกมอัตโนมัติ (Auto-Update) + แก้เร่งด่วนโหมดลดกราฟิกค้าง',
      badge: 'GAME CACHE · AUTO-UPDATE · HOTFIX',
      features: [
        '⚡ เพิ่มระบบแคชไฟล์เกมในเครื่องแบบใช้ร่วมกันทุกจอ (Shared Game Cache): เก็บไฟล์สคริปต์ ธีม รูปภาพตัวละคร/มอนสเตอร์/แมพ ฟอนต์ และเสียงของเกมไว้บนเครื่องและหน่วยความจำด่วนครั้งเดียว แล้วแจกให้ทุกจอใช้ร่วมกันทั้งจอเน็ตบ้านและจอแยก IP (Proxy) ไม่ต้องดาวน์โหลดไฟล์ซ้ำจากเซิร์ฟเวอร์ทุกครั้งที่เปิดหรือรีโหลดจอ เข้าเกมและเข้าหน้าตัวละครได้ไวขึ้นมากพร้อมประหยัดเน็ต Proxy เต็มที่',
        '🗂️ เพิ่มปุ่ม "⚡ Cache เกม" บนแถบเครื่องมือหลัก และปุ่ม "⚡ โหลดแคชล่วงหน้า" / "🗑️ ล้างแคช" ในหน้าต่างจัดการ Proxy: กดดาวน์โหลดไฟล์เริ่มต้นของเกม (~22 MB) มาเตรียมไว้ล่วงหน้าครั้งเดียว พร้อมแถบสถานะเปอร์เซ็นต์ จำนวนไฟล์ ขนาดบนดิสก์/แรม อัตราการใช้แคช และตรวจโหลดเฉพาะไฟล์ใหม่ให้อัตโนมัติเมื่อเกมออกแพทช์',
        '🔄 เพิ่มระบบอัปเดตเกมอัตโนมัติ (Auto-Update · บอท v2.3.22): เมื่อเกมออกแพทช์ใหม่หรือขึ้นป้าย "ประกาศอัปเดต — ต้องอัปเดตเกมก่อนเล่นต่อ" ระบบจะกดปุ่ม "อัปเดตตอนนี้" แบบทยอยทีละจอไม่ให้ค้างพร้อมกัน ใช้ได้ครบทุกหน้าจอทั้งหน้าล็อกอิน หน้าเลือกตัวละคร และขณะฟาร์มในเกม (รวมถึงจอที่พับหรือพักกราฟิกอยู่) จากนั้นปิดหน้าต่าง "มีอะไรใหม่" และกลับเข้าตัวละครเดิมฟาร์มต่อทันที พร้อมสวิตช์เปิด/ปิดได้ทั้งในแท็บตั้งค่าในเกมและเมนูส่วนกลาง'
      ],
      fixes: [
        '🛠️ แก้บั๊กเร่งด่วนจากรุ่นก่อนหน้า (บอท v2.3.20) ที่ทำให้โหมดลดกราฟิกค้าง ไม่แสดงผลเป็นจุดสี/ไม่ซ่อนพื้นหลัง ตัวละครยืนนิ่งหน้าวาร์ปไม่ย้ายแมพ หรือหน้าจอเกมมืดหลังรีเฟรช — ตอนนี้โหมดลดกราฟิก จุดสี วาร์ปเปลี่ยนแมพ และการแสดงผล UI กลับมาลื่นสมบูรณ์ 100% พร้อมความประหยัด CPU เต็มรูปแบบ',
        '🚀 ปรับระบบจำกัดเฟรมเรต (FPS Cap) ให้ทำงานแม่นยำขึ้นไม่กระตุกซ้อน และจำกัดการหยุดแอนิเมชันหน้าต่างไว้เฉพาะตอนเปิดโหมดพักกราฟิก (Zero-Render) เพื่อให้หน้าต่างเมนูและเอฟเฟกต์ UI ของเกมขณะเปิดดูจอปกติทำงานสมบูรณ์ทุกจุด',
        '🛡️ แก้ปัญหาหน้าต่าง "ต้องอัปเดตเกมก่อนเล่นต่อ" ที่บางครั้งขึ้นข้อความแดง "กดอัปเดตเพื่อเล่นต่อ" แล้วไม่ยอมนับถอยหลังรีโหลดเอง รวมถึงแก้ไม่ให้หน้าต่างสรุปแพทช์ "มีอะไรใหม่" หลังอัปเดตค้างหยุดเกมเอาไว้'
      ]
    },
    {
      version: 'v2.3.24',
      date: '2026-11-27',
      title: 'แก้ปัญหา Random Device ชนหรือทับกับจออื่น + เพิ่มระบบสุ่ม Device ใหม่เฉพาะจอที่ติด (ไม่กระทบจออื่นที่ฟาร์มอยู่)',
      badge: 'ISOLATED DEVICE RANDOMIZER',
      features: [
        '🎯 เพิ่มปุ่มใหม่ "🎯 Random จอที่ติด" ในแถบจัดการ Device สำหรับสุ่มเลขเครื่องใหม่เฉพาะจอที่กำลังติดจำกัด 2 จอ, ติดคุก หรือโดนแบน พร้อมแสดงจำนวนจอที่ติดแบบเรียลไทม์ โดยไม่ไปแตะหรือรีเซ็ตจอปกติที่กำลังฟาร์มอยู่',
        '🎲 เพิ่มปุ่มสุ่มเลขเครื่องรายจอ "🎲" บนแถวของแต่ละจอ — กดแล้วจะแยกจอนั้นออกมาเป็นเครื่องเดี่ยว (1/1 จอ) พร้อมเลขใหม่ที่ไม่ซ้ำกับจอใดในระบบ และไม่กระทบจอคู่ในกลุ่มเดิม',
        '⚡ ระบบตรวจจับอัตโนมัติ: หากพบจอใดค้างหน้าเลือกตัวละครจากข้อความจำกัดจำนวนจอต่อเครื่อง จะสุ่มเลขเครื่องใหม่เฉพาะจอนั้นและแยกออกไม่ให้ทับจออื่นให้อัตโนมัติ'
      ],
      fixes: [
        '🛡️ แก้สาเหตุที่ทำให้เลขเครื่องทับซ้อนกัน 3 จอ (เช่น จอที่ 3, 4 และ 17 ใช้เลขเดียวกัน): ทำความสะอาดโปรไฟล์เก่าที่ถูกลบไปแล้วไม่ให้เข้ามาปนในกลุ่ม Device, ป้องกันไม่ให้การจัดกลุ่มอัตโนมัติเอาเลขที่จออื่นใช้งานอยู่ไปจ่ายซ้ำ และซิงค์เลขเครื่องในหน่วยความจำจอเกมให้ตรงกันทุกจุดเสมอ',
        '🔒 แก้ปัญหาเดิมที่เวลาสุ่มเลขเครื่องให้ 1 จอ (หรือตอนจอติดคุก/โดนแบน) ระบบเคยสุ่มทับทั้งกลุ่ม 2 จอและโดนจับรวมกลับเป็นเลขเดิมในรอบถัดไป — ตอนนี้สุ่มและล็อกแยกเฉพาะจอนั้นจริง 100% พร้อมกระจายสเปกรุ่นเครื่องในวง IP เดียวกันไม่ให้ซ้ำกัน'
      ]
    },
    {
      version: 'v2.3.23',
      date: '2026-11-27',
      title: 'อัปเกรดระบบ Export / Import โปรไฟล์ข้ามเครื่อง: ส่งออกและนำเข้าครบทั้ง "เซิร์ฟเวอร์" และ "การตั้งค่าบอททุกแท็บของแต่ละจอ" ไม่เด้งกลับเป็น Auto อีกต่อไป',
      badge: 'FULL CLIENT EXPORT & IMPORT',
      features: [
        '📦 เพิ่มตัวเลือกใหม่ "Export โปรไฟล์เต็มรูปแบบ (.json)" ในปุ่ม Export (แนะนำสำหรับย้ายเครื่อง): ส่งออกครบในไฟล์เดียวทั้ง ID / รหัสผ่าน, เซิร์ฟเวอร์ที่ตั้งไว้, ชื่อตัวละคร, การตั้งค่า Auto-Login / Auto-Resume และ Config บอทของแต่ละจอ (แท็บยา, ขายของ, รายการตลาดกลาง, Plan Script, ลดกราฟิก และเก็บเกี่ยว) โดยไม่ติดข้อมูลอุปกรณ์เก่าของเครื่องต้นทาง',
        '🌐 เพิ่มคอลัมน์ "เซิร์ฟเวอร์" ลงในไฟล์ "Export รหัส + เซิร์ฟเวอร์ (.txt)" (ทั้งในตารางและรูปแบบย่อ ID:Password) พร้อมรองรับการ Import ไฟล์ .txt ทั้งรูปแบบใหม่และรูปแบบเดิม',
        '📥 ปรับระบบ Import ให้แสดงสรุปจำนวนโปรไฟล์, รหัสผ่าน, เซิร์ฟเวอร์ และชุดการตั้งค่าบอทที่กู้คืนได้ชัดเจน และป้องกันไม่ให้ทับไอดีอื่นหรือเกิดพอร์ตชนกันเมื่อนำเข้าเครื่องที่มีจออยู่แล้ว'
      ],
      fixes: [
        '🔧 แก้ปัญหาเมื่อ Export โปรไฟล์จากเครื่องหนึ่งไป Import อีกเครื่องแล้วช่อง "เลือก Server" เปลี่ยนกลับเป็น "อัตโนมัติ (Auto)" ทั้งที่ตั้งค่าเซิร์ฟเวอร์ไว้แล้ว — ตอนนี้จำเซิร์ฟเวอร์ตรงตามที่ตั้งไว้ครบทั้งหน้าโปรไฟล์และหน้าตั้งค่าในเกมทันทีที่เปิดจอ',
        '⚙️ แก้ปัญหาการตั้งค่าบอทแต่ละจอ (Config) ไม่ติดไปเมื่อย้ายเครื่อง: ระบบจะบันทึกค่าล่าสุดจากจอที่เปิดอยู่ก่อนส่งออก และบังคับกู้คืนการตั้งค่าบอททั้งหมดเข้าเครื่องปลายทางให้พร้อมใช้งานทันทีเมื่อเปิดเกม',
        '🔄 แก้ปัญหาการเปลี่ยนเซิร์ฟเวอร์จากหน้าต่างตั้งค่าในเกมขณะตัวละครอยู่ในแมพไม่ซิงค์กลับไปยังโปรไฟล์ Manager และแก้ปัญหาการ Import โปรไฟล์ที่เคยถูกลบบนเครื่องปลายทางแล้วถูกข้าม'
      ]
    },
    {
      version: 'v2.3.22',
      date: '2026-11-27',
      title: 'อัปเกรดประหยัด CPU/GPU ครั้งใหญ่สำหรับเปิดหลายจอ (20–40+ จอ): หยุดอาการกิน CPU 90–100% แม้ปิดกราฟิก/เปิด Zero-Render แล้ว + เพิ่มตัวเลือก 5 FPS',
      badge: 'ULTRA CPU & GPU SAVER',
      features: [
        '⚡ เพิ่มตัวเลือกจำกัดเฟรมเรตใหม่ "5 FPS (ประหยัดสุดๆ · 30–50 จอ)" ทั้งในหน้าตั้งค่าในเกม, หน้าต่างควบคุมบอท และเมนูส่วนกลาง',
        '🚀 อัปเกรดโหมดพักกราฟิก (Zero-Render) และโหมดลดกราฟิก (v2.3.20): พักแอนิเมชัน UI/หน้าต่างซ้อนเบื้องหลัง ปรับจังหวะคำนวณเบื้องหลังให้ประหยัดขึ้น 3.6 เท่าโดยความเร็วฟาร์ม/ตีมอน/กดยา/เควสยังเต็ม 100% และคืนหน่วยความจำการ์ดจอมากขึ้นขณะพักจอ'
      ],
      fixes: [
        '🔥 แก้ปัญหาหลักที่ทำให้เปิดแค่ 20 จอแล้วกิน CPU พุ่งถึง 90–100% แม้จะติ๊กปิดกราฟิกและเปิด Zero-Render แล้ว: ตัดการสแกนหน้าจอและรีคำนวณเลย์เอาต์ซ้ำกว่า 170–250 ครั้ง/วินาทีต่อจอที่เกิดจากแถบสกิล 2 แถวและหน้าต่าง UI เกมที่ยังรันซ่อนอยู่เบื้องหลัง',
        '🧊 ตัดเอฟเฟกต์เบลอฉากหลัง (Blur) บนป้าย Zero-Render ที่เคยบังคับให้การ์ดจอและ CPU เบลอภาพซ้ำทุกเฟรม 60 ครั้ง/วินาที across ทุกจอที่เปิดอยู่',
        '🍃 แก้ปัญหาเอฟเฟกต์ใบไม้ร่วง/ละอองไฟในแมพที่ยังทำงานคำนวณเบื้องหลังแม้ติ๊กปิดเอฟเฟกต์แล้ว และเพิ่มระบบแคชสถานะตลาดกลาง/เก็บเกี่ยวให้ดึงข้อมูลลื่นขึ้นมากเมื่อเปิดหลายสิบจอ'
      ]
    },
    {
      version: 'v2.3.21',
      date: '2026-11-26',
      title: 'ไม่คัดลอก/ไม่บันทึก "แมพฟาร์มประจำ" ในระบบคัดลอกการตั้งค่าและ Save List + ปรับระบบคัดลอก List ตลาดกลางทุกจุดให้เพิ่มเฉพาะรายการที่ยังไม่มี (ไม่ทับของเดิมและไม่ซ้ำ)',
      badge: 'CONFIG COPY & MARKET LIST MERGE',
      features: [
        '🗺️ ระบบ "คัดลอกการตั้งค่าไปจออื่น" และระบบ "Save List (Preset)" จะไม่รวมและไม่เขียนทับ "แมพฟาร์มประจำ" ของแต่ละจออีกต่อไป (แม้กดใช้ Preset เก่าที่เคยบันทึกไว้ก่อนหน้า จอปลายทางก็จะยังอยู่แมพฟาร์มเดิมของตัวเอง 100%)',
        '🏪 ปรับการคัดลอกรายการ Auto-Sell ตลาดกลาง (List ตลาดกลาง) ทุกช่องทาง — ทั้งหน้าคัดลอกการตั้งค่าไปจออื่น, Save List (Copy to...), หน้าจัดการ List ตลาดกลาง และหน้าตลาดกลางเต็มจอ — ให้ค่าเริ่มต้นเป็น "➕ เพิ่มเฉพาะที่ยังไม่มี (ไม่ทับของเดิม/ไม่ขึ้นซ้ำ)" พร้อมตัวเลือกสลับเป็น "🔄 เขียนทับทั้งหมด" หากต้องการรีเซ็ตให้เหมือนกันเป๊ะ',
        '⛏️ รองรับการคัดลอกและบันทึกการตั้งค่าแท็บ "เก็บเกี่ยว (Gathering)" ข้ามจอผ่านระบบคัดลอกการตั้งค่าและ Save List ครบถ้วน'
      ],
      fixes: [
        '🛡️ แก้ปัญหาการคัดลอกรายการตลาดกลางข้ามจอที่แต่เดิมอาจเขียนทับรายการเดิมของจอปลายทางหรือเกิดรายการซ้ำเมื่อเช็คไม่ครบทั้งรหัสไอเทมและชื่อไอเทม — ตอนนี้คงรายการเดิมของจอปลายทางไว้ครบและเติมเฉพาะไอเทมที่จอนั้นยังไม่มีเข้าไปโดยไม่ซ้ำกัน'
      ]
    },
    {
      version: 'v2.3.20',
      date: '2026-11-26',
      title: 'เพิ่มแท็บใหม่ "⛏️ เก็บ" (ระบบ Gathering อัตโนมัติ) แยกหมวดแร่และไม้ครบทุกระดับ Tier 1–4 พร้อมปุ่ม "+ เพิ่ม" เลือกเฉพาะชนิดที่ต้องการเก็บ',
      badge: 'GATHERING SYSTEM',
      features: [
        '⛏️ เพิ่มแท็บใหม่ "⛏️ เก็บ" ครบทั้งในหน้าจอบอทในเกม (v2.3.18), หน้าต่างควบคุมบอทบน Manager และเมนูส่วนกลาง (สั่งตั้งค่าพร้อมกันทุกจอได้ทันที)',
        '🪨 หมวดแร่ (11 ชนิด · แบ่งระดับ Tier 1–4 ตามขั้นอีเต้อและเลเวลขุดแร่จริงในเกม): Tier 1 (แร่ทองแดง · ควอตซ์ · แร่เหล็ก), Tier 2 (อำพัน · แร่เงิน · เงินจันทร์), Tier 3 (ผลึกวิญญาณ · ผลึกส้ม · ออบซิเดียน) และ Tier 4 (แร่เพลิง · แร่ดาวตก)',
        '🪓 หมวดไม้ (9 ชนิด · แบ่งระดับ Tier 1–4 ตามขั้นขวานและเลเวลตัดไม้จริงในเกม): Tier 1 (ไม้เบิร์ช · ไม้โอ๊ก · ไม้สน), Tier 2 (ไม้หลิว · ไม้จันทร์กลางคืน 🌙 · ถ่านต้นไม้ไหม้), Tier 3 (ไม้อะคาเซีย · ไม้เงิน) และ Tier 4 (ไม้โบราณ)',
        '➕ ปุ่ม "+ เพิ่ม" ในแต่ละหมวดสำหรับเลือกเจาะจงว่าเจอแร่หรือไม้ชนิดไหนถึงจะแวะเก็บ แสดงเป็นป้ายสีแยกตามระดับพร้อมกด ✕ ลบออกได้ทันที และมีปุ่มลัด "ที่ขุดได้ / ที่ตัดได้" (เลือกเฉพาะชนิดที่เลเวลและเครื่องมือถึง) กับปุ่ม "ล้าง"',
        '⚔️ เลือกได้ 2 โหมดการทำงาน: "ฟาร์มไปเก็บไป" (เจอแร่/ไม้ที่เลือกไว้ในระยะตรวจจับค่อยหยุดตีมอนแวะเก็บแล้วกลับมาฟาร์มต่ออัตโนมัติ) หรือ "เดินเก็บเกี่ยวอย่างเดียว" (โฟกัสเดินเก็บทั่วแมพ) พร้อมตัวเลือกตั้งระยะตรวจจับ (ใกล้ตัว · รอบหน้าจอ · กว้าง · ทั้งแมพ) และสู้กลับอัตโนมัติเมื่อโดนมอนโจมตีระหว่างเก็บ',
        '📊 แสดงข้อมูลแบบเรียลไทม์ในหน้าแท็บเก็บเกี่ยว ทั้งเลเวลขุดแร่/ตัดไม้ ขั้นอีเต้อ/ขวานที่ถืออยู่ จำนวนแหล่งแร่/ไม้ที่เจอในแมพปัจจุบัน และสถานะว่ากำลังแวะเก็บอะไรอยู่ พร้อมรองรับบันทึกการตั้งค่าและคัดลอกข้ามจออัตโนมัติ'
      ],
      fixes: [
        '📐 ปรับแถบแท็บด้านบนของหน้าจอบอทในเกมและหน้าต่างควบคุมบอทให้จัดเรียงหลายแถวได้อย่างสวยงามเมื่อมีแท็บ "⛏️ เก็บ" เพิ่มเข้ามา ไม่ล้นขอบหรือเบียดปุ่ม'
      ]
    },
    {
      version: 'v2.3.19',
      date: '2026-11-26',
      title: 'เพิ่มระบบซื้อและฝัง "รูนตีปกติ" ใน Set Gear + ตัวเลือกจำกัดระดับการ์ดวิชามอน Lv.1–10 + แก้บั๊กปิด Auto-Login แล้วเด้งกลับมาติ๊กถูกในหน้าตั้งค่าและเมนูส่วนกลาง',
      badge: 'BASIC RUNES, CARD LV.1–10 & AUTH FIX',
      features: [
        '⚔️ เพิ่มหมวด "รูนตีปกติ" แยกเฉพาะในหน้าจัดเซ็ตอุปกรณ์ (Set Gear) ของ Plan — แสดงเฉพาะรูนที่สามารถใส่ช่องตีปกติได้จริงเท่านั้น (รูนติดผลทุกอาชีพ 14 ชนิด, รูนสายปืน 7 ชนิด และรูนจอมเวทไฟ 4 ชนิด) ไม่ปะปนกับรูนสกิลทั่วไป',
        '🎯 บอทสแกนตลาดกลาง ซื้อรูนตีปกติตามงบ และฝังลงช่องตีปกติให้อัตโนมัติ (v2.3.17) โดยเช็คเงื่อนไขปลดล็อกตามเลเวลตัวละครจริง (ช่อง 1 ปลด Lv.40 · ช่อง 2 ปลด Lv.70) และป้องกันไม่ให้ซื้อรูนที่ไม่ตรงอาชีพ',
        '🃏 เพิ่มตัวเลือกจำกัดระดับเป้าหมายการ์ดวิชามอน Lv.1–10 (ตันที่ Lv.10) ทั้งตอนเพิ่มการ์ดและแก้ไขในคิว Set Gear — บอทจะสแกนซื้อการ์ดซ้ำเฉพาะจำนวนที่ยังขาด กดใช้อัปเลเวลให้ถึงเป้าพร้อมใส่ช่องใช้งานทันที และหยุดซื้อ/ปลดล็อกการขายอัตโนมัติเมื่อถึงระดับที่กำหนด',
        '💾 แยกปุ่ม "💾 บันทึกการตั้งค่า" และ "🔑 ทดสอบ Login" ออกจากกันในหน้าตั้งค่าในเกม พร้อมสถานะยืนยันการบันทึกชัดเจน'
      ],
      fixes: [
        '🔐 แก้บั๊กในหน้าตั้งค่าในเกมที่เมื่อติ๊กปิด "เปิดระบบ Auto-Login" แล้วกดบันทึก ติ๊กถูกกลับเด้งกลับมาเปิดเองอัตโนมัติ (ตอนนี้จำค่าปิด/เปิดตรงตามที่เลือกจริงและซิงค์กลับไปยัง Manager อัตโนมัติ)',
        '🎛️ แก้บั๊กในเมนูส่วนกลางที่ติ๊กปิด/เปิด "เปิดระบบ Auto-Login ทุกจอที่ออนไลน์" หรือ "Auto-Resume" แล้วค่าไม่ส่งไปยังจอเกมที่เปิดอยู่ — ตอนนี้ติ๊กแล้วอัปเดตทุกจอทันทีพร้อมบันทึกถาวรโดยไม่กระทบ ID/รหัสผ่านของแต่ละจอ',
        '📐 แก้ปัญหาหน้าต่าง "เมนูส่วนกลาง" (และหน้าต่างควบคุมบอท) ล้นขอบขวาและเลื่อนซ้าย-ขวาจนตัดขอบเนื้อหาเมื่อดรอปดาวน์ข้อความยาว (เช่น แท็บขายของ แยกขายตามระดับ และข้อความ "ต่างกันหลายแบบ") ให้จัดกรอบพอดีไม่มีแถบเลื่อนแนวนอน',
        '🔮 อัปเดตคลังข้อมูลรูนให้ครบทุกรูนในเกม (รวมรูนจอมเวทไฟและรูนจอมเวทน้ำแข็ง) พร้อมแยกช่องรูนตีปกติออกจากรายชื่อสกิลทั่วไปเพื่อไม่ให้ตั้งค่าสับสน',
        '🛡️ ปกป้องการ์ดวิชามอนในกระเป๋าไม่ให้ถูกขายหรือฝากคลังทิ้งระหว่างที่ยังอัปไม่ถึงเลเวลเป้าหมายที่ตั้งไว้ใน Set Gear และไม่ซื้อการ์ดเกินจำนวนที่ต้องใช้'
      ]
    },
    {
      version: 'v2.3.18',
      date: '2026-11-26',
      title: 'Hotfix: เร่งความเร็วเปิดทุกจอและเชื่อมสถานะออนไลน์เมื่อเปิดแยก IP Proxy + แสดงปาร์ตี้ที่ตั้งเองในเกมและหยุดอาการบอทชวนตี้เอง + เพิ่มระบบสุ่มคิวหน่วงเวลาสมัครไอดี 1–30 นาที',
      badge: 'PROXY SPEED, PARTY & REGISTER QUEUE',
      features: [
        '🚀 เปิดหลายจอพร้อมกันไวขึ้นมากเมื่อเปิดโหมดแยก IP (Proxy) และเชื่อมต่อสถานะทุกจอที่เปิดอยู่ให้ขึ้นออนไลน์ทันที ไม่ค้างออฟไลน์ทั้งที่เกมเปิดอยู่',
        '🎮 แสดงปาร์ตี้ที่ตั้งเองในเกมบนหน้า Manager ทั้งในแถบจัดปาร์ตี้และการ์ดตัวละคร (โหมดดูสถานะ · บอทไม่ชวนคนเพิ่ม ไม่เตะ และไม่ย้ายแชนแนลหนีเพื่อน) พร้อมปุ่มกด "👑 ให้ Manager ดูแลตี้นี้" หรือสั่งออกจากตี้ได้ทันที',
        '⏳ ระบบคิวทยอยสมัครไอดีอัตโนมัติ (v2.3.15): เมื่อเปิดหลายจอที่ยังไม่มีบัญชีพร้อมกัน ระบบจะปล่อยสมัครเป็นรอบๆ รอบละ 1–3 จอ และสุ่มเว้นระยะพักระหว่างรอบ 1–30 นาที พร้อมป้ายนับถอยหลังแสดงบนหน้าจอที่รอคิว (เหมือน Aetheria)'
      ],
      fixes: [
        '⚡ แก้ปัญหาเมื่อเปิดระบบแยก IP (Proxy) แล้วกด "เปิดทุกจอ" ใช้เวลานานมาก หน้า Manager หน่วง หรือแสดงสถานะ 0/30 ออฟไลน์ทั้งที่หน้าต่างเกมเปิดครบทุกจอแล้ว',
        '🛡️ แก้ปัญหาบางหน้าต่างเกมเปิดขึ้นมาแล้วปิดเอง หายไปเอง หรือรีเฟรชหน้าเกมซ้ำเองระหว่างเปิดหลายจอในโหมดแยก IP',
        '👑 แก้ปัญหาบอทหลอนเวลาตั้งปาร์ตี้ฟาร์มกันเองในเกมแล้วบอทชวนตี้กันเองหรือตั้งประกาศรับคนซ้ำซ้อน รวมถึงเคลียร์ข้อมูลตี้เก่าค้างให้สะอาดเมื่อออกจากปาร์ตี้'
      ]
    },
    {
      version: 'v2.3.17',
      date: '2026-11-26',
      title: 'Hotfix: แก้หน้า Manager เด้งกลับหน้า Login & จอบอทหาย/รีเซ็ตตอนอัปเดต + เพิ่มระบบเลือกเครื่องเซิร์ฟเวอร์ (CH 1–50 / CH 51–100) ที่คิวไวกว่าให้อัตโนมัติ',
      badge: 'HOTFIX & SMART QUEUE',
      features: [
        '⚡ เลือกเครื่องเซิร์ฟเวอร์คิวไวกว่าอัตโนมัติ (v2.3.14): เมื่อต่อคิวเข้าเกมแล้วติดคิวยาว (> 15 คิว) ในเวิลด์ที่แยกเครื่อง CH 1–50 กับ CH 51–100 บอทจะลองเช็คอีกเครื่องให้อัตโนมัติ เข้าเกมทันทีหากอีกเครื่องว่าง หรือเลือกอยู่เครื่องที่คิวสั้นกว่าโดยไม่สลับไปมาซ้ำซ้อน',
        '🛡️ ป้องกันจอเกมหลุด/ปิดตัวเองระหว่างอัปเดต Manager และเชื่อมสถานะทุกจอที่เปิดอยู่กลับมาแสดงบนหน้า Manager ทันทีโดยไม่ค้างหน้า Login'
      ],
      fixes: [
        '🔐 แก้ปัญหาหน้า Manager เด้งกลับไปหน้าเข้าสู่ระบบแล้วล็อกอินใหม่เองตอนอัปเดต (ซ่อนหน้า Login ไว้จนกว่าจะตรวจสิทธิ์จริงเสร็จ และรอให้ระบบพร้อมก่อนรีโหลดหน้าเว็บ)',
        '🖥️ แก้ปัญหาจอบอทดูว่าง/ออฟไลน์หรือถูกเปิด-ปิดใหม่เองหลัง Manager อัปเดต โดยดึงจอที่เปิดอยู่กลับมาทันทีและป้องกันไม่ให้รีเปิดจอ Proxy ใหม่เมื่อเครื่องทำงานหนัก',
        '🌐 แก้บั๊กการบันทึกค่าจำนวนจอต่อ IP ในโหมด Proxy แยกจอไม่ให้ไปเขียนทับไฟล์รายการ Proxy จนขึ้นว่า "ยังไม่ได้ใส่รายการ Proxy IP"'
      ]
    },
    {
      version: 'v2.3.16',
      date: '2026-11-26',
      title: 'แก้กรอบช่องอุปกรณ์สวมใส่ล้นขอบเมื่อออปชันยาว + ปรับระบบพักคูลดาวน์อัตโนมัติเมื่อ IP ติดจำกัดความถี่ชั่วคราวจากเซิร์ฟเกม',
      badge: 'UI LAYOUT & RECONNECT STABILITY',
      features: [
        '🛡️ ปรับหน้าต่างข้อมูลตัวละครให้กรอบอุปกรณ์สวมใส่ทั้ง 2 คอลัมน์จัดขนาดเท่ากันพอดี ปุ่ม "ถอด" แสดงครบทุกช่อง และไม่มีแถบเลื่อนแนวนอนล้นกรอบ แม้ไอเทมจะมีชื่อหรือออปชันหลายบรรทัด',
        '🌐 ปรับระบบลองเชื่อมต่อเซิร์ฟเวอร์ใหม่อัตโนมัติ (v2.3.13) ให้ค่อยๆ เว้นระยะพักคูลดาวน์เมื่อ IP ติดจำกัดความถี่ชั่วคราว (หน้าเลือกเซิร์ฟขึ้น "ติดต่อไม่ได้") ช่วยให้ IP คลายบล็อกกลับมาเชื่อมต่อได้เร็วขึ้นและแจ้งเตือนชัดเจน'
      ],
      fixes: [
        '📐 แก้บั๊กกรอบช่องอุปกรณ์สวมใส่ (ฝั่งขวา เช่น อาวุธหลัก/โล่/ประดับ) ขยายล้นทะลุขอบเมื่อไอเทมมีข้อความออปชันยาวจนบังปุ่มถอด',
        '⏱️ ลดการยิงรีเฟรชถี่เกินไปเมื่อหลายจอใช้ IP เดียวกันแล้วติดจำกัดความถี่ชั่วคราวจากเซิร์ฟเวอร์เกม ทำให้ไม่ยืดเวลาติดบล็อกซ้ำ'
      ]
    },
    {
      version: 'v2.3.15',
      date: '2026-11-26',
      title: 'แก้บั๊กไอดีที่มี 2 ตัวละครแล้วชื่อตัวละครใน Auto-Login เด้งกลับเป็นตัวแรก + แก้ Smart Gear ถอด/ไม่ยอมใส่เครื่องประดับ',
      badge: 'MULTI-CHAR & SMART GEAR FIX',
      features: [
        '👤 รองรับไอดีที่มีหลายตัวละครเต็มรูปแบบ: พิมพ์ชื่อตัวละครที่ 2 (หรือหมายเลขช่อง เช่น 2) ในแท็บตั้งค่าในเกม / เมนูบอท Manager / แก้ไขโปรไฟล์ ระบบจะจำชื่อตัวที่เลือกไว้ถาวรและล็อกอินเข้าตัวนั้นให้อัตโนมัติโดยไม่เด้งกลับไปตัวแรกอีก',
        '💍 ปรับปรุง Smart Gear (v2.3.12) ให้ใส่เครื่องประดับได้ครบทั้ง 2 ช่อง (ประดับ 1 และ ประดับ 2) ด้วยชิ้นที่คนละชนิดและดีที่สุดในกระเป๋าโดยอัตโนมัติ พร้อมป้องกันการส่งของซ้ำในระบบแชร์ของปาร์ตี้'
      ],
      fixes: [
        '🔁 แก้บั๊กที่เมื่อไอดีมี 2 ตัวละครแล้วแก้ชื่อตัวละครเป็นตัวที่ 2 ในตั้งค่า ระบบซิงค์กลับไปดึงชื่อตัวละครแรกมาทับและย้อนกลับเป็นตัวแรกเอง รวมถึงไม่ทับชื่อที่ผู้ใช้ตั้งไว้เมื่อไม่พบตัวละคร (จะแจ้งรายชื่อตัวละครที่มีในไอดีแทน)',
        '💍 แก้บั๊ก Smart Gear ถอดเครื่องประดับเองจนช่องประดับว่างทั้ง 2 ช่อง (เกิดจากพยายามใส่เครื่องประดับชื่อเดียวกันซ้ำทั้ง 2 ช่อง ซึ่งระบบเกมจะกลายเป็นการกดถอดออก) และแก้ให้ยอมใส่เครื่องประดับที่มีในกระเป๋าลงช่องว่างทันที'
      ]
    },
    {
      version: 'v2.3.14',
      date: '2026-11-26',
      title: 'แก้บั๊กบอทไม่ยอมสมัครไอดีเข้าเกมอัตโนมัติ (โดยเฉพาะตอนเปิด Proxy แยกจอ) + แก้หน้า Manager ค้าง "⏳ กำลังโหลดหน้าเกม..." ตอนอยู่หน้าสมัคร/ล็อกอิน',
      badge: 'AUTO-REGISTER & PROXY FIX',
      features: [
        '🩹 ซ่อมแซมโปรไฟล์เดิมที่เคยค้างเป็น "บัญชีเริ่มต้น" พร้อมชื่อหลอก ("…" หรือชื่อที่สุ่มค้างไว้ก่อนสมัคร) ให้กลับมาเข้าคิวสมัครไอดีอัตโนมัติให้อัตโนมัติทันทีหลังอัปเดต',
        '📋 แสดงสถานะหน้าจอสมัครสมาชิก / หน้าสร้างตัวละคร / หน้าล็อกอิน บนการ์ด Manager อย่างถูกต้องชัดเจน (รวมถึงแจ้งเตือนชัดเจนหากเซิร์ฟเวอร์ขอรหัสยืนยันจากอีเมล)'
      ],
      fixes: [
        '📝 แก้บั๊กที่หน้าเกมก่อนล็อกอินส่งชื่อหลอก ("…") หรือชื่อตัวละครที่สุ่มรอไว้กลับเข้า Manager ทำให้ระบบเข้าใจผิดว่าจอมีตัวละครแล้วและไปปิดระบบสมัครไอดีอัตโนมัติเอง จนจอค้างรอรับ ID/Password ไม่ยอมสมัครเข้าเกม',
        '🚀 แก้บั๊กสคริปต์ในเกม (v2.3.11) ที่เมื่อ Manager ส่งข้อมูลไอดีสุ่มใหม่มาให้สมัคร กลับไปสลับโหมดลองล็อกอินก่อนแทนที่จะกดสมัครสมาชิกทันที และป้องกันไม่ให้ระบบบันทึกข้อมูลไอดีที่ยังสมัครไม่สำเร็จกลับเข้าโปรไฟล์ก่อนเวลา',
        '🛡️ แก้ปัญหาหน้า Manager ค้าง "⏳ กำลังโหลดหน้าเกม..." และส่งคำสั่งสมัครไปที่จอไม่ได้หลังจากย้ายหน้าต่างเข้าช่องทาง Proxy แยกจอ (เชื่อมต่อและกู้คืนช่องสื่อสารกับหน้าต่างเกมอัตโนมัติ)'
      ]
    },
    {
      version: 'v2.3.13',
      date: '2026-11-26',
      title: 'แก้บั๊กปรับตั้งค่าจาก "เมนูส่วนกลาง" แล้วสคริปต์ในเกมทุกจอไม่เปลี่ยนตาม + แสดงสถานะ "หลายค่าต่างกัน" เมื่อแต่ละจอตั้งค่าไม่ตรงกัน',
      badge: 'CENTRAL MENU SYNC FIX',
      features: [
        '🎛️ ใน "เมนูส่วนกลาง": หากจอที่ออนไลน์อยู่ตั้งค่าต่างกัน (เช่น จอที่ 1 ตั้งขายอาวุธ Epic แต่จอที่ 2–6 ยังเป็น Common) ช่องนั้นจะขึ้นว่า "⚡ หลายค่าต่างกัน (เลือกเพื่อตั้งทุกจอ)" และติ๊กถูกจะขึ้นขีดกลาง ทำให้มองเห็นทันทีและคลิกเลือกค่าที่ต้องการส่งไปปรับทุกจอได้ทันทีทุกครั้ง (ไม่ติดปัญหาเลือกค่าซ้ำแล้วไม่ส่ง)',
        '⚡ กด Enter ในช่องพิมพ์ตัวเลข/ข้อความในแท็บยาและขายของเมนูส่วนกลางเพื่อส่งค่าไปทุกจอได้ทันที และแยกการปรับเปิด/ปิดซ่อมของกับเปอร์เซ็นต์ซ่อมของไม่ให้ทับกัน'
      ],
      fixes: [
        '🔄 แก้บั๊กสคริปต์ในเกม (v2.3.10) ที่เวลารับคำสั่งปรับตั้งค่าจากเมนูส่วนกลาง (เช่น ระดับขายอาวุธ/เกราะ/ประดับ, ขยะมอน, เกรดขัด, ล็อกความปลอดภัย, ระบบยา, ล็อกแมพฟาร์ม, Plan Script, ตลาดกลาง) แล้วหน้าต่างเมนูสคริปต์ในเกมไม่เปลี่ยนตามทันที ทำให้ตอนนี้ทุกจออัปเดตทั้งค่าทำงานจริงและหน้าจอสคริปต์ในเกมพร้อมกัน 100%',
        '🛡️ แก้ปัญหาเปิด/ปิด Plan Script จากเมนูส่วนกลางให้บันทึกค่าและอัปเดตสถานะในเกมทุกจออย่างถูกต้อง'
      ]
    },
    {
      version: 'v2.3.12',
      date: '2026-11-26',
      title: 'แก้บั๊ก Device Spoof แยก 1 จอ/Device เป็น 2 จอ/Device + จัดกลุ่มจาก IP เป็นหลัก (ไม่ให้ Device ข้ามวง IP)',
      badge: 'IP-FIRST DEVICE GROUPING',
      features: [
        '🌐 จัดกลุ่มจาก IP เป็นหลักเหมือน Aetheria แล้วแบ่ง Device ย่อยภายในวง IP นั้น (สูงสุด 2 จอต่อ 1 Device): เช่น 1 IP : 3 จอ จะอยู่ในวง IP เดียวกัน แบ่งเป็น 2 Device (Device ที่ 1 = 2 จอ, Device ที่ 2 = 1 จอ) โดยไม่เอาเศษจอข้ามไปรวมกับวง IP อื่นเด็ดขาด',
        '🛡️ แสดงป้าย IP ของแต่ละวง (เช่น IP Proxy หรือ IP บ้าน) ชัดเจนบนหัวการ์ดของวง IP เพื่อให้ตรวจเช็กได้ทันทีว่า Device ไหนอยู่ภายใต้วง IP ใด'
      ],
      fixes: [
        '🖥️ แก้บั๊กที่หน้า Device Spoof แยกเป็น 1 Device ต่อ 1 จอ (เช่น 1 IP : 6 จอ กลายเป็น 6 Device 1/1) ให้กลับมาเป็นสูงสุด 2 จอต่อ 1 Device อย่างถูกต้อง (1:6 = 3 Device แบบ 2+2+2, 1:3 = 2 Device แบบ 2+1)',
        '🔒 ป้องกันไม่ให้ Device ID / Machine ID เดียวกันข้ามไปอยู่คนละ Proxy IP แม้จะเปิดจอไม่เรียงลำดับหรือกด Re-IP — เมื่อรับ Proxy IP ใหม่ ระบบจะจัด Device เข้าวง IP นั้นให้อัตโนมัติทันที'
      ]
    },
    {
      version: 'v2.3.11',
      date: '2026-11-26',
      title: 'เพิ่มระบบแสดงราคาตลาดกลาง (ราคาขายออกล่าสุด + เฉลี่ย 1 ชั่วโมง) ทั้งในการ์ดไอเทมในเกม และหน้าต่างดูตัวละครใน Manager',
      badge: 'LIVE MARKET PRICE',
      features: [
        '📊 ในหน้าจอเกม: เมื่อคลิกดูรายละเอียดไอเทมใดก็ได้ (อุปกรณ์, วัสดุ, การ์ด, ยา, และรูนสกิล) จะแสดงกล่อง "ราคาตลาดกลาง" ทันที พร้อมราคาขายออกล่าสุด (และเวลาที่ขายออก), ราคาเฉลี่ย 1 ชั่วโมงล่าสุด, เฉลี่ย 24 ชั่วโมง, ราคากลาง 7 วัน และราคาตั้งขายต่ำสุดในตลาดแยกตามเซิร์ฟเวอร์',
        '🖱️ ในหน้า Manager (หน้าต่างดูตัวละคร / กระเป๋า / คลัง / ตลาดกลาง): เพียงนำเมาส์ไปชี้ที่ไอเทมใดก็ได้ ทั้งช่องอุปกรณ์ที่สวมใส่, กระเป๋า, คลังค่าย, การ์ด, รูน และรายการตลาดกลาง จะมีป๊อปอัปแสดงราคาขายออกล่าสุดพร้อมเฉลี่ย 1 ชั่วโมงเด้งขึ้นมาให้ดูทันที',
        '🏷️ แสดงป้ายราคาย่อบนการ์ดไอเทมในหน้า Manager อัตโนมัติ (ดึงราคาตลาดกลางล่วงหน้าแบบเป็นชุด ทำให้เปิดดูแล้วเห็นราคาทันทีไม่ต้องรอชี้ทีละชิ้น)'
      ],
      fixes: [
        '🌐 แยกราคาตลาดกลางตามเซิร์ฟเวอร์จริงของแต่ละจอ (Nightfall / Moonlight / Stardust / Sunflare) อย่างถูกต้อง ไม่ปะปนข้ามเซิร์ฟเวอร์',
        '⚡ อัปเดตสคริปต์บอท (v2.3.9) ให้ดึงราคาตลาดกลางแบบประหยัดแบนด์วิดท์ พร้อมแคชข้อมูล 45 วินาที ไม่ยิงคำขอซ้ำซ้อน'
      ]
    },
    {
      version: 'v2.3.10',
      date: '2026-11-26',
      title: 'เมื่อเปิดระบบแยก IP รายจอ ใช้ Proxy แยกจอสมัครไอดีใหม่ให้อัตโนมัติ + อัปเดตคิว Proxy 1,000 IP ใหม่',
      badge: 'PROXY SIGNUP & IP POOL',
      features: [
        '🛡️ เมื่อเปิดใช้งานระบบ "แยก IP รายจอ" การสมัครไอดีใหม่และการเข้าเซิร์ฟเวอร์เกมของแต่ละจอจะวิ่งผ่าน Proxy IP ของจอนั้นให้อัตโนมัติ (ปลอดภัยแบบไม่หลุดไปใช้เน็ตบ้าน และไม่เสียค่าสมัครแยก)',
        '🌐 แสดงสถานะปุ่ม "Proxy สมัคร: ผ่านแยก IP" บนแถบเครื่องมือโดยอัตโนมัติเมื่อเปิดระบบแยก IP เพื่อให้เห็นชัดเจนว่าระบบกำลังใช้ Proxy แยกจอช่วยสมัครไอดีอยู่',
        '⚡ เพิ่มแคชไฟล์สคริปต์ของเกมในเครื่อง ช่วยประหยัดแบนด์วิดท์ Proxy ตอนโหลดและรีเฟรชหน้าเกมได้มากขึ้น'
      ],
      fixes: [
        '🔧 แก้ปัญหาเส้นทางเชื่อมต่อเซิร์ฟเวอร์เกมและหน้าสมัครไอดีของ Nightcamp ให้วิ่งผ่าน Proxy แยกจอครบทุกเซิร์ฟเวอร์ (S3–S6) ไม่รั่วออกเน็ตบ้าน',
        '🔒 หากเปิดระบบแยก IP ไว้แล้วมีจอเก่าที่เปิดค้างอยู่ ระบบจะสลับหน้าต่างเข้าช่องทาง Proxy แยกจอให้อัตโนมัติก่อนส่งคำสั่งสมัครไอดี'
      ]
    },
    {
      version: 'v2.3.9',
      date: '2026-11-26',
      title: 'แก้บั๊กหน้า Manager ค้าง "⏳ กำลังโหลดหน้าเกม..." บนเครื่อง 20–30+ จอ + แก้บั๊กฟาร์มปาร์ตี้เครื่องเดียวกันแล้วย้ายแมพไปมั่วเอง',
      badge: 'STABILITY & PARTY MAP FIX',
      features: [
        '⚡ ลดขนาดและเพิ่มความเร็วการอ่านสถานะหน้าจอเกมให้เบาลงกว่าเดิมหลายเท่า รองรับการเปิดพร้อมกัน 25–30+ จอได้ลื่นไหลขึ้นมาก ไม่ค้างสถานะกำลังโหลด'
      ],
      fixes: [
        '🖥️ แก้ปัญหาหน้า Manager ขึ้นว่า "⏳ กำลังโหลดหน้าเกม..." ทั้งที่ตัวละครเข้าเกมและบอทกำลังฟาร์มอยู่ปกติ (ปรับจังหวะ timeout ให้สอดคล้องกัน, ปลดล็อกไม่ให้รอคิวจออื่นโหลดสคริปต์ และปรับการตรวจสถานะเข้าเกมให้แม่นยำขึ้น)',
        '🧭 แก้ปัญหาฟาร์มปาร์ตี้บนเครื่องเดียวกันแล้วบอทย้ายแมพเองไปมั่ว (แก้บั๊กที่หัวตี้ถูกดึงไปแมพทางผ่านของเพื่อนในตี้, ป้องกันไม่ให้ส่งค่าแมพ "อัตโนมัติ" ไปทับแมพฟาร์มของสมาชิกในตี้, เพิ่มการรอยืนยันแมพหัวตี้ 12 วิไม่ดึงตามตอนเดินผ่านแมพ, และเคารพสวิตช์ซิงค์แมพของปาร์ตี้อย่างเคร่งครัด)'
      ]
    },
    {
      version: 'v2.3.8',
      date: '2026-11-26',
      title: 'เปิดระบบย้าย Channel อัตโนมัติเมื่อถึงแมพฟาร์ม (6 โหมด) + กระจายแยกแนลอัตโนมัติเมื่อครบดีเลย์ 5 นาทีหลังรวมเงิน',
      badge: 'AUTO CHANNEL SWITCH & SPREAD',
      features: [
        '🔀 เปิดเมนูเลือกโหมด "เช็ค CH:" บนแถบเครื่องมือหน้า Manager ครบทั้ง 6 โหมดเหมือน Aetheria (ค่าเริ่มต้น: แยก CH ไม่ทับกันเอง — โซโล่ไม่ทับจออื่น / ตี้ไม่ทับตี้อื่น พร้อมเลือก CH คนน้อยสุด, ทุกครั้งที่เข้าแมพฟาร์ม, หลังขายของ, เฉพาะปาร์ตี้, เฉพาะฟาร์มเดี่ยว, และปิด)',
        '⏱️ รองรับดีเลย์ย้าย CH 5 นาทีของ Nightcamp อย่างฉลาด: หลังรวมเงินหรือย้าย CH บอทจะกลับไปฟาร์มต่อทันทีโดยไม่ค้างหรือตัดจังหวะตีมอน และทันทีที่ครบดีเลย์ 5 นาที บอทจะกระจายแยกแนลไปยัง CH ว่าง/คนน้อยสุดอัตโนมัติ (ไม่ไปฟาร์มกองรวมกันเป็นรถไฟ)',
        '🌐 สแกนจำนวนผู้เล่นจริงทุกแชนแนลในแมพ เลือก CH ที่คนน้อยสุดในเครื่องเซิร์ฟเวอร์เดียวกันก่อนเพื่อความเสถียร และแยกการตรวจสอบซ้ำตามเซิร์ฟเวอร์ (S1–S4 ไม่ปนกัน)'
      ],
      fixes: [
        '🛡️ ป้องกันการย้าย CH โดยไม่จำเป็นเมื่อจออยู่คนเดียว (0 คนอื่น) และไม่ทับกับจอ/ตี้อื่นอยู่แล้ว เพื่อไม่ให้เสียคูลดาวน์ย้าย CH 5 นาทีโดยเปล่าประโยชน์',
        '🔄 อัปเดตสคริปต์บอท (v2.3.7) ให้ซิงค์โหมดเช็ค CH จากหน้า Manager เข้าทุกจออัตโนมัติ นับเพื่อนในตี้ให้แม่นยำ และจำแชนแนลเดิมหลังรวมเงินเพื่อแยกแนลทันทีเมื่อครบ 5 นาที'
      ]
    },
    {
      version: 'v2.3.7',
      date: '2026-11-26',
      title: 'เพิ่มระบบ "คัดลอกไปจออื่น" + "Save List โปรไฟล์ส่วนกลาง" + จัดการ/คัดลอก Whitelist (ห้ามขาย) · บังคับขาย NPC · List ตลาดกลาง',
      badge: 'CONFIG COPY & SAVE LIST',
      features: [
        '📋 เพิ่มปุ่ม "คัดลอกไปจออื่น" ในหน้าต่างเมนูบอท (Web HUD) และเมนู ☰ ของแต่ละการ์ด เพื่อคัดลอกตั้งค่าบอททั้งหมดไปยังจออื่นได้ในคลิกเดียว (พร้อมปุ่มเลือกเฉพาะเซิร์ฟเดียวกัน)',
        '💾 เปิดใช้งานระบบ "Save List โปรไฟล์ส่วนกลาง" (ปุ่มบนแถบด้านบน + เมนู ☰ บนการ์ด) บันทึก/นำเข้า/ส่งออก Preset การตั้งค่าทั้งหมด (Smart Auto-Quest, Upgrade BOT AI, ตั้งค่ายา, ขายของ, Whitelist ห้ามขาย, บังคับขาย NPC, List ตลาดกลาง, Plan Script) โดยไม่เซฟและไม่เขียนทับ User ID / รหัสผ่าน / ชื่อตัวละคร / เซิร์ฟเวอร์ของจอปลายทาง 100%',
        '🛡️💰🏪 เพิ่มหน้าต่างจัดการ 3 แท็บ (Whitelist ห้ามขาย · บังคับขาย NPC · List ตลาดกลาง) ในเมนู ☰ ของแต่ละจอ และในแท็บขาย/ตลาดของ Web HUD รองรับ Import/Export และคัดลอกข้ามไปหลายจอทันที'
      ],
      fixes: [
        '🔒 อัปเกรดระบบ Export/Import ใน Bot (v2.3.5) ให้แยกข้อมูลบัญชี (ID, รหัสผ่าน, ชื่อตัวละคร, เซิร์ฟเวอร์) ออกจากไฟล์ตั้งค่าอย่างสมบูรณ์ ทั้งฝั่งต้นทางและปลายทาง'
      ]
    },
    {
      version: 'v2.3.6',
      date: '2026-11-25',
      title: 'อัปเกรด Upgrade BOT AI: กดรับรางวัล Event / กิจกรรมทั้งหมดอัตโนมัติ (ลอยกระทง · เช็คอิน · รายวัน · พาส · จดหมาย)',
      badge: 'UPGRADE BOT AI · AUTO CLAIM EVENT',
      features: [
        '🎁 เพิ่มตัวเลือกย่อย "🎁 รับรางวัล Event / กิจกรรมทั้งหมดอัตโนมัติ" ใต้เมนู Upgrade BOT AI (ทั้งใน HUD ในเกม, Web HUD และเมนูส่วนกลาง) เปิดเป็นค่าเริ่มต้น',
        '🏮 กดรับรางวัลจากหน้ากิจกรรม (NC.EventsHub) ครบทุกแท็บอัตโนมัติ: กิจกรรมลอยกระทง (ภารกิจรายวัน + รางวัลยอดกระทงทั้งเซิร์ฟ), เช็คอินรายวัน/ย้อนหลัง, งานรายวัน, หีบสัปดาห์, ใบสั่งงาน, พาสฤดูกาล, หีบเส้นทางนักเดินทาง และจดหมายรางวัล รวมถึงรองรับกิจกรรมใหม่ในอนาคตอัตโนมัติ'
      ],
      fixes: [
        '⏱️ รับรางวัลทีละรายการแบบเว้นระยะ 2.5 วินาที พร้อมระบบป้องกันการส่งซ้ำ/สแปม และทำงานร่วมกับระบบใช้ตั๋ว Premium ในกระเป๋าอัตโนมัติทันทีที่ได้รับตั๋วจากกิจกรรมหรือจดหมาย'
      ]
    },
    {
      version: 'v2.3.5',
      date: '2026-11-25',
      title: 'อัปเกรด Upgrade BOT AI: กดใช้ไอเทม Premium ทั้งหมดในกระเป๋าอัตโนมัติ (ทุกขนาด + แบบผูกตัว)',
      badge: 'UPGRADE BOT AI · AUTO PREMIUM',
      features: [
        '👑 เพิ่มระบบใช้ไอเทมที่ได้ Premium ทั้งหมดในกระเป๋าอัตโนมัติภายในเมนู Upgrade BOT AI (รองรับทั้งตั๋วบัตรกองไฟ Premium และตั๋ว AUTO Premium ครบทุกขนาด 12 ชม. / 1 / 3 / 7 / 14 / 15 / 30 วัน รวมถึงเวอร์ชันผูกตัว _b)',
        '🎛️ เพิ่มตัวเลือกย่อย "👑 ใช้ไอเทม Premium ในกระเป๋าทั้งหมดอัตโนมัติ" ใต้ Upgrade BOT AI ทั้งใน HUD ในเกม, Web HUD และเมนูควบคุมส่วนกลาง (เปิดเป็นค่าเริ่มต้น และสามารถติ๊กปิดเฉพาะจอที่ต้องการเก็บตั๋วไว้ขายได้)'
      ],
      fixes: [
        '⏱️ ส่งคำสั่งกดใช้ผ่าน NC.PackNet.use ทีละใบเว้นระยะ 2 วินาทีตามจังหวะเซิร์ฟเวอร์ สะสมเวลาต่อกันให้ครบทุกใบโดยไม่ติดล็อกคูลดาวน์และไม่สแปมคำสั่ง'
      ]
    },
    {
      version: 'v2.3.4',
      date: '2026-11-25',
      title: 'แสดงป้าย Server บนการ์ดทุกจอ + แยกกลุ่มการ์ดตามแต่ละ Server ในโหมดเรียงปกติ',
      badge: 'PER-SERVER GROUPING',
      features: [
        '🌐 แสดงป้ายชื่อเซิร์ฟเวอร์แบบแยกสี (🌕 S1 Moonlight / ✨ S2 Stardust / 🌌 S3 Nightfall / ☀️ S4 Sunflare) ภายในการ์ดของทุกจอ คลิกที่ป้ายเพื่อแก้ไขเซิร์ฟเวอร์ได้ทันที',
        '📂 โหมด "เรียงปกติ" แยกกลุ่มการ์ดออกเป็นแต่ละเซิร์ฟเวอร์โดยอัตโนมัติ (ไม่ปนรวมกัน) พร้อมสรุปจำนวนจอออนไลน์ · ยอดเงินรวมประจำเซิร์ฟ · พับ/ขยายกลุ่มได้ และมีปุ่ม "เปิดจอเซิร์ฟนี้" แยกเฉพาะเซิร์ฟ'
      ],
      fixes: [
        '💾 จดจำเซิร์ฟเวอร์ล่าสุดที่เข้าเล่น (lastServerName) ให้จอที่ตั้งค่าแบบอัตโนมัติยังคงจัดกลุ่มถูกเซิร์ฟแม้ตอนออฟไลน์ โดยไม่ไปแก้ทับค่า serverName ที่ผู้ใช้ตั้งไว้'
      ]
    },
    {
      version: 'v2.3.3',
      date: '2026-11-25',
      title: 'แก้บั๊กโปรไฟล์ที่ตั้งค่าเซิร์ฟเวอร์ (เช่น S4 Sunflare) ถูกแก้กลับเป็น S3 Nightfall เองจากระบบส่วนกลาง / คัดลอกตั้งค่า / ซิงค์หน้าจอ',
      badge: 'SERVER LOCK PROTECTION FIX',
      features: [
        '🛡️ เมนูควบคุมส่วนกลาง (คุมบอททุกจอพร้อมกัน) ตั้งค่าเริ่มต้นเป็น "คงเซิร์ฟเดิมของแต่ละจอ (ไม่เปลี่ยนเซิร์ฟ)" เพื่อป้องกันการเผลอเปลี่ยนเซิร์ฟเวอร์ของจอที่แยกเซิร์ฟอยู่ (เช่น จอที่อยู่ Sunflare กับ Nightfall พร้อมกัน)'
      ],
      fixes: [
        '📋 แก้ระบบคัดลอกตั้งค่า (Copy Config) ไม่ให้คัดลอกชื่อเซิร์ฟเวอร์ข้ามไปทับจอปลายทางที่อยู่คนละเซิร์ฟ',
        '🌐 แก้รายการเซิร์ฟสำรองของ S4 Sunflare ที่ค้างสถานะปิดปรับปรุง ทำให้บอทสลับเข้า Sunflare ได้ทันทีโดยไม่ไหลไป Nightfall',
        '🔄 ซิงค์การเปลี่ยนเซิร์ฟเวอร์จากหน้าแก้ไขโปรไฟล์ไปยังจอเกมที่เปิดอยู่ทันที ป้องกันค่าเซิร์ฟเก่าจากในจอย้อนกลับมาทับโปรไฟล์'
      ]
    },
    {
      version: 'v2.3.2',
      date: '2026-11-25',
      title: 'ปรับสถิติขายดี การ์ด & รูน เป็นข้อมูลจริง 24 ชม. (เฉลี่ย/ชม. และ ยอด/วัน) + เปิดแถบเมนู "💰 ระบบรวมเงิน" บนหน้าหลัก Manager',
      badge: '24H D/H MARKET STATS + CONSOLIDATION TAB',
      features: [
        '⚡ การ์ดขายดี & รูนขายดี ดึงข้อมูลปิดการขายจริงช่วง 24 ชั่วโมงล่าสุด แสดงอัตราขายออกเป็น เฉลี่ย/ชม. และ ยอด/วัน (เช่น 5.96 ใบ/ชม. · 143/วัน) พร้อมราคาเฉลี่ย 24 ชม.',
        '💰 แสดงแถบเมนู "ระบบรวมเงิน" บนหน้าหลัก Manager พร้อมคำนวณยอดเงินรวมทุกตัว (ติดตัว + คลังร่วมไอดี) ให้ตรงกับยอดจริง'
      ],
      fixes: [
        '🧭 แก้แถบปุ่ม "ระบบรวมเงิน" ที่ถูกซ่อนไว้ในหน้า Manager ให้มองเห็นและกดใช้งานได้ทันที'
      ]
    },
    {
      version: 'v2.3.1',
      date: '2026-11-25',
      title: 'แก้บั๊กบอท Upgrade BOT AI ยืนนิ่งหน้าไอเทมดรอป / เก็บของไม่ขึ้นจากข้อความระยะไกลของเซิร์ฟเวอร์และการส่งคำสั่งเก็บถี่เกินไป',
      badge: 'LOOT PICKUP STABILITY FIX',
      features: [
        '🧲 ปรับระบบเก็บของให้ทำงานร่วมกับระบบดูดของอัตโนมัติของเกมอย่างลื่นไหล ลดการส่งคำสั่งซ้ำซ้อนและไม่ยืนค้างเมื่อตำแหน่งเซิร์ฟเวอร์ยังไม่ขยับทับของ'
      ],
      fixes: [
        '🎒 แก้บั๊กที่บอทเข้าใจผิดว่าของดรอปตัวเองเป็นของคนอื่นเมื่อเดินยังไม่ถึงระยะเซิร์ฟเวอร์ ทำให้เมินของชิ้นนั้นจนต้องกด Stop/Start ใหม่',
        '⚡ แก้ปัญหาส่งคำสั่งเก็บของถี่เกินไปจนโดนเซิร์ฟเวอร์จำกัดจังหวะ (Rate Limit) และรีเซ็ตสถานะเก็บของอัตโนมัติเมื่อสลับแมพหรือเริ่มบอทใหม่'
      ]
    },
    {
      version: 'v2.3.0',
      date: '2026-11-25',
      title: 'เปิดตัวระบบฟาร์มจากอันดับการ์ด & รูนขายดี (แยก 2 ไอคอนอิสระ 🃏 การ์ด / 🔮 รูน) + ระบบเทรดรวมเงินอัตโนมัติ (รับเงินตลาด + เบิกคลังร่วมไอดี + นัดเจอค่ายกลางป่า + เทรด + กลับฟาร์มต่อ)',
      badge: 'TOP-SELLING CARD & RUNE FARM + AUTO CONSOLIDATION',
      features: [
        '🃏 ไอคอน "ฟาร์มการ์ดขายดี" & 🔮 ไอคอน "ฟาร์มรูนขายดี" แยกคนละปุ่มด้านซ้าย: สแกนยอดขายปิดจริง 7 วัน + ราคากลาง + มูลค่าหมุนเวียนจากตลาดกลาง Nightcamp ครบทุกการ์ดมอนและทุกรูนสกิล (Tier I / Tier II)',
        '⚖️ ติ๊กเลือกได้หลายการ์ดหรือหลายรูน แล้วเฉลี่ยกระจายจอไปฟาร์มหลายแมพพร้อมกัน พร้อมโชว์ป้ายเรทดรอปตามช่วงเลเวลของแต่ละตัว (ดรอป 100% / 70% / เตือนห่างเลเวล) และเพิ่มไอเทมเป้าหมายเข้า Auto-Sell ตลาดกลางให้อัตโนมัติ (ยังคงล็อกรูนท็อป 90%+ ไว้ให้เหมือนเดิม)',
        '💰 ระบบเทรดรวมเงิน Nightcamp เต็มรูปแบบ: นับยอดรวมจริงทั้งเงินติดตัว + คลังร่วมไอดี, กดรับเงินจากจดหมายตลาดกลางทุกจอพร้อมกัน, วาร์ปกลับค่ายกลางป่า, เบิกเงินจากคลังร่วมไอดี (และรูน/การ์ดที่เลือก) อัตโนมัติ, ย้าย CH ตามตัวรับ, ทยอยเทรดส่งเงินทีละจอ, ฝากเงินเข้าคลังร่วมตัวรับ แล้วเริ่มบอทกลับไปฟาร์มต่อทุกจอทันที รองรับโหมดแยกตามวง IP (Multi-Task) และตัดเศษหลักแสนครบ'
      ],
      fixes: [
        '👑 แก้การแสดงสถานะ Premium, แชนแนล (CH) และยอดเงินรวม (ติดตัว + คลังร่วมไอดี) บนหน้าจอบัญชีรวมเงินให้ตรงกับข้อมูลจริงในเกม Nightcamp ทุกจอ'
      ]
    },
    {
      version: 'v2.2.2',
      date: '2026-11-25',
      title: 'แก้บั๊กระบบปาร์ตี้เกาะกลุ่มยืนนิ่งค้างหน้าจุดวาร์ปไม่ยอมเดินตีมอน (เช่น สุสานใต้ดิน ชั้น 1) + เคลียร์ข้อความแจ้งเตือนแชนแนลค้างอัตโนมัติเมื่อย้าย CH มาอยู่ด้วยกันครบแล้ว',
      badge: 'PARTY WARP DEADLOCK FIX',
      features: [
        '⚔️ เพิ่มระบบปลดล็อกหัวตี้เมื่อยืนค้างหน้าจุดวาร์ป: หากหัวตี้หรือตัวหลักในแมพยืนหาเป้าหมายรอบปาร์ตี้นานเกิน 4 วินาทีเพราะมอนอยู่ไกลเกินระยะด้ายแดงหน้าวาร์ป บอทจะเลือกมอนที่ใกล้และเดินถึงได้ที่สุดเพื่อพาทั้งปาร์ตี้ออกจากจุดวาร์ปเข้าดงมอนทันที แล้วกลับมาเกาะกลุ่มด้ายแดงฟาร์มต่ออัตโนมัติ'
      ],
      fixes: [
        '🧭 แก้ปัญหาปาร์ตี้โหมดเกาะกลุ่มยืนเฉยหน้าวาร์ปเป็นชั่วโมงหลังกลับเข้าแมพฟาร์ม ทำให้เลเวลไม่ขึ้น (หัวตี้ติดระยะรอลูกตี้ ลูกตี้ติดระยะรอหัวตี้)',
        '📡 เคลียร์ข้อความแจ้งเตือนย้ายแชนแนลไม่สำเร็จในหน้าต่างปาร์ตี้อัตโนมัติทันทีที่สมาชิกทุกคนย้ายมาอยู่แชนแนลเดียวกันครบแล้ว'
      ]
    },
    {
      version: 'v2.2.1',
      date: '2026-11-25',
      title: 'แก้บั๊กกระเป๋าหนักค้าง 89–90% ไม่ยอมขายขยะมอน: แก้ชื่อซ้ำกับรายการตลาดกลาง (เช่น ดาบดวงไฟวิญญาณ ล็อกขยะ ดวงไฟวิญญาณ) + กั๊กเฉพาะจำนวนเควสที่ต้องใช้จริงแทนการล็อกทั้งกอง',
      badge: 'OVERWEIGHT & QUEST/CMARKET MAT SELL FIX',
      features: [
        '⚖️ เพิ่มความฉลาดระบบกั๊กของเควส: หากเควสหลักหรือเควสประจำวันต้องการวัตถุดิบจำนวนหนึ่ง (เช่น ขี้ผึ้งวิญญาณ 17 ชิ้น) บอทจะเก็บไว้เฉพาะจำนวนที่ต้องใช้จริง และขาย/ฝากส่วนเกินทั้งหมดทันที ไม่ปล่อยให้สะสมเป็นพันชิ้นจนน้ำหนักเกิน 80–90% และฟื้น HP/SP ไม่ได้'
      ],
      fixes: [
        '🛡️ แก้บั๊กตัวกันขายรายการตลาดกลางที่เคยจับคู่ชื่อแบบคล้ายกันข้ามประเภทไอเทม (เช่น ตั้งขายตลาดกลาง "ดาบดวงไฟวิญญาณ" แล้วไปเผลอล็อกขยะมอน "ดวงไฟวิญญาณ" ไม่ให้ขาย NPC จนสะสมค้างเต็มกระเป๋า)',
        '⚡ ลดคูลดาวน์รอบกลับค่ายเมื่อน้ำหนักเกิน 80% แล้วยังมีของพร้อมขายในกระเป๋า ให้กลับไปเคลียร์ของทันทีไม่ต้องรอนาน 3 นาที'
      ]
    },
    {
      version: 'v2.2.0',
      date: '2026-11-25',
      title: 'เปิดตัวระบบจัดเซ็ตอุปกรณ์อัตโนมัติ (Nightcamp Set Gear) ครบทั้ง 9 ช่อง + รูนสกิล + การ์ดวิชามอน + ขัดเกรด/ตีบวก + เบิกเงินคลังร่วมอัตโนมัติทั้ง Set Gear และค่าวางขายตลาดกลาง',
      badge: 'NIGHTCAMP SET GEAR & AUTO VAULT BUY/LIST',
      features: [
        '🛡️ ระบบจัดเซ็ตอุปกรณ์อัตโนมัติ (Set Gear) ในหน้าแก้ไขแผน: ตั้งเป้าหมายอุปกรณ์ได้ครบ 9 ช่อง (หมวก, แว่นตา, เสื้อ, กางเกง, ผ้าคลุม, อาวุธ, โล่, ประดับ 1–2) ทั้งแบบระบุชื่อไอเทมตรงตัว หรือแบบยืดหยุ่น (เช่น ไม้เชิดหุ่น Lv.40+ หายากขึ้นไป) พร้อมตัวกรองเกรดขัด (G0–G4), ระดับตีบวก, ออปชันที่ต้องการ และพรีเซ็ตแนะนำตามอาชีพกดโหลดได้ในคลิกเดียว',
        '🔮 รองรับซื้อและติดตั้งรูนสกิล & การ์ดวิชามอนอัตโนมัติ: เช็คของในกระเป๋าและคลังก่อนเสมอ (มีอยู่แล้วใส่/เรียนให้ฟรีทันทีโดยไม่เดินกลับค่าย) หากยังไม่มีจะสแกนตลาดกลางจากแมพฟาร์มให้ก่อน เจอของในงบค่อยกลับค่ายไปซื้อ ฝังรูนลงสกิล หรือเรียนการ์ดลงสมุดและใส่ช่องพาสซีฟ/วิชามอนให้อัตโนมัติ',
        '🔒 ระบบล็อกช่องอัจฉริยะ (Per-Slot Lock) ทำงานร่วมกับ Smart Gear โดยไม่ชนกัน: ช่องที่ใส่ของตรงตามแผน Set Gear แล้วจะถูกล็อกทันที (Smart Gear, Auto-Sell, ฝากคลัง และแชร์ของในตี้จะไม่มายุ่ง) ส่วนช่องที่ยังไม่ได้ตั้งไว้หรือยังหาของไม่ได้จะยังใช้ Smart Gear ใส่ของดรอปที่ดีที่สุดต่อได้ตามปกติ',
        '🏦 เบิกเงินจากคลังร่วมไอดีอัตโนมัติพร้อมกันเงินสำรอง: ตั้งยอดเงินสำรอง (ติดตัว+คลัง) ได้เอง บอทจะเบิกเงินจากคลังร่วมมาซื้อของในแผน Set Gear, ขัดเกรด/ตีบวกที่ป๋าหมูหริ่ง (ปลอดภัยไม่เสี่ยงตี +9/+10 หากไม่มีหินกันแตก) โดยไม่ใช้เงินเกินงบสำรองที่ตั้งไว้'
      ],
      fixes: [
        '🏪 ปรับปรุงระบบเบิกเงินคลังร่วมจ่ายค่ามัดจำ 2% เวลาวางขายตลาดกลาง: รองรับการเบิกเงินจากคลังร่วมทั้งรอบ Auto-Sell อัตโนมัติ (แก้เคสเงินในตัว+คลังรวมกันพอจ่าย) และการกดวางขายตลาดกลางด้วยมือจากหน้าต่างส่องตัวละคร'
      ]
    },
    {
      version: 'v2.1.9',
      date: '2026-11-25',
      title: 'แก้ชื่อและสีระดับอุปกรณ์ในตัวกรอง Auto-Sell ให้ตรงเกม Nightcamp 100% + แยกตัวล็อกเกรดขัด (G2–G5) ออกมาปรับเองได้เพื่อไม่ให้ของ G2 ค้างเต็มกระเป๋า',
      badge: 'AUTO-SELL RARITY & POLISH GRADE FILTER FIX',
      features: [
        '💎 แยกตัวเลือก "ล็อกเกรดขัด" ออกมาเลือกได้เอง (ปิด / ≥ G2 วาว / ≥ G3 แวววาว แนะนำ / ≥ G4 เจิดจ้า / ≥ G5 ราตรี) จากเดิมที่ล็อกรวม G2 ไว้กับออปชัน 3–4 แถวจนของ G2 ดรอปค้างเต็มกระเป๋า โดยค่าเริ่มต้นใหม่จะล็อกเฉพาะเกรดขัด G3 แวววาวขึ้นไปและออปชัน 3–4 แถว / ประกายจันทร์ (✦)',
        '🎨 เพิ่มตัวเลือก "🟡 ตำนาน (Legend) ลงไป" ครบทุกช่องคัดกรองอุปกรณ์ทั้งในเกมและหน้า Manager'
      ],
      fixes: [
        '🏷️ แก้ไขชื่อและสีระดับความหายากของอุปกรณ์ในแท็บขายของและหน้าส่องกระเป๋าให้ตรงกับในเกม Nightcamp จริง 100%: ⚪ ธรรมดา (Common) · 🔵 หายาก (Rare) · 🟣 มหากาพย์ (Epic) · 🟡 ตำนาน (Legend)',
        '⚔️ แก้บั๊ก Smart Lock ที่เคยเผลอล็อกอาวุธผิดประเภท (เช่น ดาบ/มีด บนนักเชิดหุ่นที่ล็อกใช้ไม้เชิดหุ่น) หรือโล่บนสายถืออาวุธสองมือ จนไม่ยอมขายให้ลุงโกโก้'
      ]
    },
    {
      version: 'v2.1.8',
      date: '2026-11-25',
      title: 'ตั้งราคาตลาดกลางอัจฉริยะเทียบตาม % รูน & เกรดอุปกรณ์ + ล็อกกันขายรูนท็อปอัตโนมัติ + แก้ลำดับสกิล Archmage ให้ได้ท่าใหญ่เร็วขึ้นและปลดล็อกสกิลครบ',
      badge: 'SMART RUNE/GEAR PRICING & ARCHMAGE SKILL FIX',
      features: [
        '🎯 ตั้งราคาตลาดกลางอัจฉริยะตามคุณภาพจริง (เทียบ % รูน & เกรดอุปกรณ์): สำหรับรูน ระบบจะสแกนราคาตลาดหลายหน้าแล้วเทียบเฉพาะรูนที่ค่าสุ่ม % ใกล้เคียงหรือสูงกว่าเรา (เช่น รูนประหาร 31% จะเทียบกลุ่ม 31% แทนที่จะไปตัดราคารูน 25% ทำให้ขายได้ราคาเต็มมูลค่า) และสำหรับอุปกรณ์จะเทียบเฉพาะเกรด (G0/G1/G2/G3) ตีบวก และออปชันระดับเดียวกัน',
        '🔒 ระบบกันขายรูนท็อปอัตโนมัติ (ตั้งเกณฑ์ได้ เช่น ≥ 80% / 85% / 90% / 95%): หากสุ่มได้รูนเกรดท็อป บอทจะข้ามไม่ลงขายให้โดยอัตโนมัติเพื่อให้เก็บไว้ใช้เองหรือตั้งราคาเอง (เปิดค่าเริ่มต้นที่ ≥ 90%)',
        '⚡ อัปเกรดแผนสกิลพาลาดิน (ตี้ 5 คน): ขยับท่าใหญ่ "ดาบสวรรค์พิพากษา" ขึ้นมาอัปไวขึ้น 5 จ๊อบเลเวลทันทีหลังมือแห่งแสง Lv.5'
      ],
      fixes: [
        '🔮 แก้ไขลำดับสกิลแผนอาร์คเมจ (ทั้งสายเดี่ยวและตี้ 5 คน): จัดคิวให้เปิดลูกแก้วไฟ + ลูกแก้วน้ำ Lv.5 ก่อนเพื่อปลดล็อก "ปฏิกิริยาลูกโซ่" และท่าใหญ่ "มหาเวทสามธาตุ Lv.5" ตั้งแต่เปลี่ยนอาชีพช่วงแรก, เพิ่ม "ใจเพลิง Lv.5" เพื่อปลดล็อก "หลอมรวมธาตุ" ที่เคยติดเงื่อนไข และเพิ่มท่าใหญ่คลาส 1 "มหาเวทธาตุ" ในรอบก่อนรีสกิล'
      ]
    },
    {
      version: 'v2.1.7',
      date: '2026-11-25',
      title: 'อัปเกรดระบบปาร์ตี้ครบชุด: ปรับโหมดฟาร์ม/ซัพอย่างเดียวรายบุคคล + ปรับหน้าตาการ์ดสมาชิก 2 บรรทัดไม่อึดอัด + แชร์ของ Smart Gear เทรดให้เพื่อนในตี้อัตโนมัติ + อัปเกรดแผนตี้ 5 คนไต่แมพไวขึ้น',
      badge: 'PARTY AUTO-MODE, GEAR SHARE & FAST ROUTE',
      features: [
        '🛡️ ปรับโหมดฟาร์ม/ซัพพอร์ตรายบุคคลในหน้าปาร์ตี้: เลือกได้อิสระทุกตัว (ทั้งหัวตี้และลูกทีม) ระหว่าง "อัตโนมัติ", "ฟาร์ม / ตีมอนปกติ", "ซัพ + ช่วยตี" และ "ซัพอย่างเดียว (ไม่ใช้สกิลตี)" ช่วยให้สายพระและสายซัพพอร์ตที่ไม่มีดาเมจไม่เปลืองมานาไปกดสกิลโจมตี',
        '✨ ปรับโฉมหน้าตาการ์ดสมาชิกในหน้าปาร์ตี้ใหม่แบบ 2 บรรทัด: แยกชื่อตัวละคร เลเวล แมพ และแชนแนลไว้ด้านบนชัดเจนเต็มพื้นที่ (ไม่ถูกตัดคำ) และจัดปุ่มไม่เก็บของ ช่องเลือกโหมดฟาร์ม/ซัพ และโหมดเกาะกลุ่มไว้ใต้ชื่ออย่างเป็นระเบียบ',
        '🎁 ระบบแชร์ของ Smart Gear อัตโนมัติในปาร์ตี้: เปิดสวิตช์ "แชร์ของ Smart Gear อัตโนมัติในตี้" หรือกด "เช็ค & เทรดของ Smart Gear ในตี้ตอนนี้" เพื่อให้บอทสแกนอุปกรณ์ในกระเป๋าของทุกคนในตี้ หากเจอชิ้นที่เพื่อนร่วมทีมใส่แล้วเก่งขึ้นชัดเจน ระบบจะล็อกกันขายลุงโกโก้/กันฝากคลัง เดินเข้าไปเทรดส่งให้เพื่อนบนแมพเดียวกัน และเพื่อนจะสวมใส่ให้ทันที (เฉพาะไอดีพรีเมียม Lv.20+)',
        '⚡ อัปเกรดแผนตี้ 5 คนให้ไต่แมพสูงไวขึ้น 2–4 เลเวล: ขึ้นหุบซี่โครงยักษ์ตั้งแต่ Lv.22, หุบหมอกโลงศพ Lv.29, สุสานใต้ดินชั้น 1 Lv.35, ชั้น 2 Lv.44, หมู่บ้านคนเก็บพิษ Lv.54, ไร่เงียบงัน Lv.61, ตลาดเช้า Lv.69, โกดังริมน้ำ Lv.76 และเกาะสุสานเรือ Lv.84 เพื่อรับ EXP และเงินต่อชั่วโมงสูงสุดเต็มประสิทธิภาพของตี้ 5 คน'
      ],
      fixes: [
        '🔧 แก้ไขระบบปาร์ตี้ไม่ให้บังคับเปิดสกิลช่วยตีทับค่า "ซัพอย่างเดียว" ที่ผู้ใช้เลือกไว้ ทั้งในโหมดซัพพอร์ตของพระและการปิดสกิลดาเมจของตัวละครซัพพอร์ตสายอื่น',
        '👢 แก้ไขปุ่ม "เตะคนนอก" ในการ์ดปาร์ตี้ให้ทำงานได้ถูกต้องเมื่อพบผู้เล่นนอกทีมแทรกอยู่ในปาร์ตี้'
      ]
    },
    {
      version: 'v2.1.6',
      date: '2026-11-25',
      title: 'แก้บั๊กด่วน Auto-Sell ตลาดกลางตั้งราคาถูกเกินจริง (เช็คราคาตลาดจริง & ราคากลาง 7 วัน + ระบบกันราคาล่อหลายชั้น) + ขายเฉพาะตอนกลับค่ายตามปกติ + ช่องค้นหาไอเทมพร้อมชี้ดูข้อมูลไอเทม',
      badge: 'ANTI-BAIT MARKET PRICING & SEARCH TOOLTIP',
      features: [
        '🛡️ ระบบกรองราคาล่อหลายชั้น (Multi-Layer Anti-Bait): เช็คราคาคนวางขายจริงบนตลาดกลางเทียบกับราคากลาง 7 วันและราคากลุ่มผู้ขายส่วนใหญ่ หากมีคนตั้งราคาล่อต่ำผิดปกติ (เช่น คนอื่นขาย 40,000+ แต่มีคนตั้ง 4,000) บอทจะข้ามราคาล่อให้อัตโนมัติแล้วไปตัดราคาต่ำสุดที่สมเหตุสมผลจริง (เช่น 39,999g) และจะไม่ยอมวางขายเด็ดขาดหากยังโหลดข้อมูลราคาตลาดไม่สำเร็จ',
        '🏕️ ขายตลาดกลางเฉพาะตอนกลับค่ายตามปกติ (ไม่รบกวนรอบฟาร์ม): เมื่อเปิด Auto-Sell ตลาดกลาง บอทจะไม่วิ่งกลับค่ายกลางคันเพียงเพราะของใน WL ครบจำนวน แต่จะแวะลงขายให้อัตโนมัติเมื่อกลับค่ายตามรอบปกติอยู่แล้ว (เช่น น้ำหนักเต็ม กลับมาเติมยา กลับมาซ่อมของ หรือตายเกิดที่ค่าย) ยกเว้นกดปุ่ม "⚡ ลงขายทันที" ด้วยตัวเอง',
        '🔍 ช่องค้นหา & กรองไอเทมในหน้าเพิ่มรายการ Auto-Sell ตลาดกลาง: พิมพ์ค้นหาชื่อไอเทม การ์ด รูน หรืออุปกรณ์ (เช่น "การ์ดซอม", "รูนแยก") พร้อมแถบกรองหมวดหมู่ และเมื่อเอาเมาส์ชี้ที่รายการใดก็ได้จะมีหน้าต่างข้อมูลไอเทมแสดงขึ้นมาทันที (รูปไอคอน, เกรด, ค่าสเตตัส, ความสามารถ, สกิลที่เสริม, รายละเอียด และราคากลาง 7 วัน)'
      ],
      fixes: [
        '💰 แก้บั๊กสำคัญที่ทำให้ระบบ Auto-Sell ตลาดกลางรับข้อมูลราคาจากเซิร์ฟเวอร์ไม่ติดแล้วเผลอตั้งขายตามราคาอ้างอิงร้าน NPC (เช่น รูน 400g หรือการ์ด 500g แทนที่จะเป็นราคาตลาด 34,000–49,000g)',
        '📊 แสดงราคากลาง 7 วันและราคาตลาดต่ำสุดจริงบนการ์ดรายการ Auto-Sell ตลาดกลางใน Manager'
      ]
    },
    {
      version: 'v2.1.5',
      date: '2026-11-25',
      title: 'แก้บั๊กสำคัญในโหมด Zero-Render + ปาร์ตี้ ที่ทำให้ตัวละครวนกลับค่ายขายของทุก ~65 วินาทีและผลาญค่าวาร์ปจนเงินหมด/ต้องเดินเท้าไกล',
      badge: 'CRITICAL ZERO-RENDER PARTY FIX',
      features: [
        '🛡️ ป้องกันการรีเซ็ตความคืบหน้าเงื่อนไข Plan Script เมื่อเปิดโหมด Zero-Render ร่วมกับระบบปาร์ตี้ ทำให้ทุกตัวละครในตี้ปักหลักฟาร์มด้วยกันต่อเนื่อง ไม่วาร์ปกลับค่ายโดยไม่จำเป็นและเก็บเลเวล/เงินได้เต็มประสิทธิภาพ'
      ],
      fixes: [
        '🔧 แก้บั๊กจังหวะการซิงค์สถานะปาร์ตี้ในโหมด Zero-Render ที่เผลอทำให้ระบบแผนรีเซ็ตเงื่อนไขเลเวล 12/24 ซ้ำทุก ~65 วินาที จนสั่งกลับค่ายขายของและเสียค่าวาร์ป 149g วนซ้ำไม่หยุด (และทำให้ตัวที่ไม่มีเงินในคลังต้องเดินเท้ากลับแมพฟาร์มตลอดเวลาจนเลเวลและเงินต่อชั่วโมงตามเพื่อนไม่ทัน)'
      ]
    },
    {
      version: 'v2.1.4',
      date: '2026-11-25',
      title: 'แก้ไขหน้าต่างดูข้อมูลตัวละคร (แท็บ "💠 รูน") ให้แสดงรูนจริงทั้งหมดจากถุงรูนครบทุกชิ้นพร้อมค่าสุ่มออปชัน เกรด ไอคอน และปุ่มเพิ่มลง WL ตลาดกลาง / ขายลุงโกโก้',
      badge: 'RUNE POUCH DISPLAY FIX',
      features: [
        '💠 แสดงรูนจริงทุกชิ้นในแท็บ "รูน" ของหน้าต่างส่องกระเป๋า Manager ครบทั้งชื่อรูน, เปอร์เซ็นต์ค่าสุ่ม, รายละเอียดเอฟเฟกต์, ชนิดสกิลที่ใส่ได้, ราคาขายร้าน และสถานะล็อก',
        '🏪 กดปุ่ม "+ตลาดกลาง" จากการ์ดรูนเพื่อเพิ่มลง Auto-Sell ตลาดกลางได้ทันที และกดขายรูนที่ไม่ได้ล็อกให้ลุงโกโก้ได้จากหน้า Manager โดยตรง'
      ],
      fixes: [
        '🔧 แก้ปัญหาแท็บ "💠 รูน" ในหน้าต่างดูข้อมูลตัวละครแสดงเป็น 0 ชิ้น ("ยังไม่มีรูนในกระเป๋า") แม้ตัวละครมีรูนอยู่ในถุงรูนครบ (เนื่องจากระบบเกมออนไลน์แยกเก็บและแสดงผลรูนในถุงรูนต่างหากจากช่องวัสดุ)'
      ]
    },
    {
      version: 'v2.1.3',
      date: '2026-11-25',
      title: 'ระบบปาร์ตี้ปลอดภัย 100% (กันคนนอกแอบเข้าตี้ + แจ้งเตือน & ปุ่มเตะคนนอกในคลิกเดียว + ย้าย CH หาหัวตี้ก่อนชวนเข้าตี้) + แก้บั๊กกติกาแชร์ EXP และเมนูส่วนกลาง',
      badge: 'PARTY SECURITY, ANTI-STRANGER & CHANNEL SYNC',
      features: [
        '🛡️ ระบบกันคนนอกแอบเข้าปาร์ตี้ (Party Whitelist): ยกเลิกการเปิดรับอัตโนมัติบนกระดานหาตี้ เปลี่ยนเป็นโหมด "หัวตี้กดรับเอง" ที่อนุญาตเฉพาะสมาชิกในรายชื่อปาร์ตี้ของ Manager เท่านั้น หากมีผู้เล่นอื่นกดขอเข้าตี้จะปฏิเสธให้อัตโนมัติทันที และทันทีที่สมาชิกในทีมเข้าครบทุกคน บอทจะลบประกาศบนกระดานหาตี้ออกให้ทันที',
        '👢 แจ้งเตือนคนนอกและปุ่ม "เตะคนนอก" ในคลิกเดียว: หากมีผู้เล่นนอกรายชื่อติดอยู่ในปาร์ตี้ในเกม หน้าจัดการปาร์ตี้จะแสดงแถบแจ้งเตือนชื่อคนนอกอย่างชัดเจนพร้อมปุ่ม "👢 เตะคนนอก" ให้กดเคลียร์ช่องและดึงสมาชิกตัวจริงเข้าตี้ได้ทันที',
        '🔄 ย้ายแชนเนลไปหาหัวตี้ก่อนชวนเข้าตี้: สมาชิกที่ยังรอเข้าตี้แต่อยู่แมพเดียวกับหัวตี้จะย้ายตามมาแชนเนลเดียวกับหัวตี้ให้อัตโนมัติ เพื่อให้หัวตี้ชวนเข้าตี้ตรงๆ ในแมพได้เลยโดยไม่ต้องพึ่งกระดานหาตี้'
      ],
      fixes: [
        '⚖️ แก้ไขการตั้งค่ากติกาดรอปของหัวตี้ไม่ให้ไปล้างค่าการแชร์ EXP ของปาร์ตี้โดยไม่ตั้งใจ',
        '📋 แสดงสถานะสมาชิกที่เข้าตี้ไม่ได้เนื่องจากมีคนนอกเต็มช่องเป็น "ตี้เต็ม (มีคนนอก)" อย่างถูกต้อง แทนการค้างสถานะ "กำลังชวน"',
        '🛠️ แก้ไขปัญหาปุ่ม "เมนูส่วนกลาง" บนหน้า Manager เปิดไม่ขึ้นในบางเวอร์ชัน'
      ]
    },
    {
      version: 'v2.1.2',
      date: '2026-11-25',
      title: 'แท็บใหม่ "🏪 ตลาด" (Auto-Sell ตลาดกลางครบวงจร) + ปุ่ม "เพิ่มลง WL ตลาด" ในหน้าข้อมูลไอเทม & คลิกขวาในกระเป๋า + ยิงคำสั่งเก็บของซ้ำทุก 0.2 วิสู้เซิร์ฟแลค + รีเฟรชเข้าเกมอัตโนมัติหลังเซิร์ฟปิดปรับปรุง',
      badge: 'NEW MARKET TAB, ITEM WL & AUTO-RECONNECT',
      uiPreviews: [
        {
          badge: 'NEW UI · แท็บ "🏪 ตลาด" ในเกม & Manager',
          title: '🏪 แท็บใหม่ "ตลาด" (Auto-Sell ตลาดกลาง): โควตาชั้นวางสด + แยกประเภทของกอง (Stack) กับของทีละชิ้น',
          caption: 'เปิด/ปิด Auto-Sell ตลาดกลางได้ทันที แสดงโควตาชั้นวางจริง, เลือกกลยุทธ์ตั้งราคา, กดเพิ่มรายการพร้อมค้นหาชื่อไอเทมในเกม และแยกรูปแบบการขายตามระบบเกม Nightcamp จริง (ของกองตั้งยอดครบขั้นต่ำ + ขายหมด/ขายเป็นชุด/ขายทีละ 1 ชิ้น ส่วนอุปกรณ์และรูนขายทีละ 1 ชิ้นพร้อมข้ามชิ้นที่สวมใส่/ล็อก)',
          img: 'assets/updates/ui_v212_market_tab.jpg'
        },
        {
          badge: 'NEW UI · ปุ่มเพิ่ม WL ในหน้าข้อมูลไอเทม',
          title: '⚔️ ปุ่ม "🏪 เพิ่มลง WL ตลาด" ในหน้าต่างรายละเอียดไอเทมทุกชิ้น (อุปกรณ์ / วัสดุ / ยา / รูน)',
          caption: 'คลิกดูข้อมูลไอเทมชิ้นไหนก็ได้ในกระเป๋า จะมีปุ่ม "🏪 เพิ่มลง WL ตลาด" เพิ่มขึ้นมาในแถบปุ่มด้านล่าง กดเพิ่มหรือแก้ไขเงื่อนไขลงขายตลาดกลางได้ทันที',
          img: 'assets/updates/ui_v212_item_wl_button.jpg'
        },
        {
          badge: 'NEW UI · คลิกขวาในกระเป๋าเพิ่มลง WL ตลาด',
          title: '🖱️ คลิกขวาที่ไอเทมในกระเป๋าเพื่อเพิ่มลง WL ตลาดได้ทันที',
          caption: 'คลิกขวาบนช่องไอเทมใดก็ได้ในกระเป๋า จะมีเมนูย่อยเด้งขึ้นมาให้กด "🏪 เพิ่มลง WL ตลาดกลาง..." (เปิดหน้าตั้งค่า), "⚡ เพิ่มทันที" ในคลิกเดียว หรือลบออกจากรายการ WL ตลาดได้ทันที',
          img: 'assets/updates/ui_v212_bag_rightclick.jpg'
        },
        {
          badge: 'NEW UI · หน้าต่างตั้งค่าเงื่อนไข WL ตลาด',
          title: '⚙️ หน้าต่างตั้งค่าเงื่อนไข WL ตลาดกลาง (รองรับของกอง Stack & อุปกรณ์ทีละชิ้น)',
          caption: 'ตั้งยอดขั้นต่ำที่จะเริ่มลงขายพร้อมปุ่มตั้งด่วน (1 / 10 / 30 / 50 / 100), เลือกขายหมดในตัว / ขายเป็นแพ็กชุด / แบ่งขายทีละ 1 ชิ้น, ตั้งจำนวนเก็บสำรอง และกำหนดราคาขายเอง (หรือใส่ 0 เพื่อให้บอทเช็คราคาตลาดให้อัตโนมัติ)',
          img: 'assets/updates/ui_v212_wl_dialog.jpg'
        }
      ],
      features: [
        '🏪 แยกแท็บ "ตลาด" (Auto-Sell ตลาดกลาง) ออกมาเป็นแท็บหลักโดยเฉพาะ ทั้งบนหน้าต่างบอทในเกมและหน้าเมนูบอทใน Manager พร้อมแสดงโควตาชั้นวางจริง (สายฟรี/พรีเมียม), กลยุทธ์ตั้งราคา, รับเงินจากจดหมายอัตโนมัติ และถอนของหมดเวลาอัตโนมัติ',
        '📦 ออกแบบเงื่อนไขการขายให้ตรงกับระบบเกม Nightcamp 100%: วัสดุและยา (ของกอง/Stack) ตั้งได้ว่าขายเมื่อครบกี่ชิ้น และเลือกขายหมดในตัว / ขายเป็นชุด (Pack) / แบ่งขายทีละ 1 ชิ้น ส่วนอุปกรณ์และรูน (ของแยกชิ้น) จะลงขายทีละ 1 ชิ้นต่อช่องพร้อมข้ามชิ้นที่สวมใส่/กดล็อก/ผูกตัวให้อัตโนมัติ',
        '⚔️ เพิ่มปุ่ม "🏪 เพิ่มลง WL ตลาด" ในหน้าข้อมูลไอเทมแต่ละชิ้น (ทั้งหน้าต่างอุปกรณ์, วัสดุ, ยา และรูน) พร้อมหน้าต่างตั้งค่าเงื่อนไข WL ที่แสดงจำนวนในกระเป๋าและราคาอ้างอิงให้ทันที',
        '🖱️ เพิ่มเมนูคลิกขวาในกระเป๋าเกม: คลิกขวาที่ไอเทมใดก็ได้ในกระเป๋าเพื่อกด "เพิ่มลง WL ตลาดกลาง...", "เพิ่มทันที" หรือ "แก้ไข/ลบออกจาก WL ตลาด" ได้ในคลิกเดียว',
        '🔄 ระบบรอเซิร์ฟเวอร์ปิดปรับปรุง & เข้าเกมต่ออัตโนมัติ: หากเซิร์ฟเกมปิดปรับปรุงหรือเชื่อมต่อเซิร์ฟเวอร์ไม่ได้ บอทจะกดรีเฟรชหน้าเลือกเซิร์ฟเวอร์และลองล็อกอินซ้ำอัตโนมัติทุก ~12 วินาที (ไม่ค้างหรือหยุดล็อกอินถาวร) และทันทีที่เซิร์ฟกลับมาเปิดจะเลือกเซิร์ฟ เข้าตัวละคร และเริ่มฟาร์มต่อให้เองทันที'
      ],
      fixes: [
        '🧲 ปรับระบบเก็บของช่วงเซิร์ฟเวอร์แลคให้ยิงคำสั่งเก็บซ้ำต่อเนื่องทุก 0.2 วินาทีเมื่อยืนถึงกองของดรอปจนกว่าเซิร์ฟเวอร์จะยอมรับ ผสานกับระบบเก็บของให้หมดบริเวณก่อนเดินไปหามอนกองถัดไป (Area-First Cluster Sweep)',
        '🔧 แก้ไขหน้าเลือกเซิร์ฟเวอร์ช่วงปิดปรับปรุง (รวมถึงกรณีแสดงชื่อโดเมนสำรองเมื่อเซิร์ฟเวอร์ยังไม่เปิด) ให้กดรีเฟรชอัตโนมัติจนกว่ารายชื่อเซิร์ฟจริงจะกลับมาเปิดให้บริการ และรีเซ็ตสถานะ Auto-Resume เพื่อให้กลับเข้าเกมแล้วบอทเดินฟาร์มต่อได้ทันที',
        '🔮 ปรับปรุงการอ่านรายการรูนในกระเป๋ารูนให้รองรับการตั้ง Auto-Sell ตลาดกลางแยกเป็นชิ้นได้อย่างถูกต้อง'
      ]
    },
    {
      version: 'v2.1.1',
      date: '2026-11-24',
      title: 'ยกเครื่องระบบเก็บของอัจฉริยะ (Area-First & Lag-Proof): แก้เดินทิ้งกองของเวลาเซิร์ฟแลค + หยุดยิงคำสั่งซ้ำจนติดลิมิตเซิร์ฟเวอร์ + เคลียร์มอนและเก็บของในบริเวณให้หมดก่อนเดินไปกองถัดไป',
      badge: 'SMART AREA LOOT & ANTI-LAG FIX',
      features: [
        '🧲 ระบบเก็บของแบบเคลียร์เป็นบริเวณ (Area-First Cluster Sweep): เมื่อมอนรอบกองของตายหรือมีของตกเป็นกอง บอทจะเดินเข้าจุดที่ของกองหนาแน่นที่สุดและเก็บให้ครบทุกชิ้นในบริเวณก่อนเดินไปหามอนสเตอร์กองถัดไป ไม่ทิ้งกองของเดินหนีข้ามแมพ',
        '🎯 ปักหลักเคลียร์มอนรอบกองของก่อน: หากมีมอนมาตีระหว่างมีกองของดรอปอยู่ บอทจะเลือกตีมอนรอบกองของนั้นก่อน (ไม่วิ่งไล่มอนไกลๆ ทิ้งกองของ) พอเคลียร์มอนเสร็จจะกวาดเก็บทั้งกองทันที',
        '⏱️ โหมดรอเซิร์ฟเวอร์ดูดของแบบกันแลค: เมื่อตัวละครเดินถึงจุดของดรอปจะหยุดนิ่งและพักคำสั่งโจมตีสั้นๆ เพื่อให้เซิร์ฟเวอร์ซิงค์ตำแหน่งและดูดของเข้าตัวได้ชัวร์แม้ช่วงเซิร์ฟแลค หากชิ้นไหนค้างจริงๆ จะข้ามเฉพาะชิ้นนั้นชั่วคราว 12 วินาทีแล้วเก็บชิ้นอื่นในกองต่อทันที (ไม่แบนทั้งกอง 40 วินาทีเหมือนเดิมแล้ว)'
      ],
      fixes: [
        '🚫 แก้ต้นเหตุสำคัญที่ทำให้ขึ้น "ส่งคำสั่งเร็วเกินไป (too many commands)" เวลาเก็บของระหว่างตีมอน: เลิกยิงคำสั่งเก็บของซ้ำรัวๆ ทุก 0.2 วินาที เปลี่ยนไปใช้ระบบดูดของตามตำแหน่งเซิร์ฟเวอร์และส่งคำสั่งช่วยเก็บเฉพาะตอนค้างเกิน 1.25 วินาทีแบบไม่ชนลิมิตเซิร์ฟเวอร์',
        '📜 อัปเกรดแผน Plan Script ครบทั้ง 14 แผนในระบบ: เพิ่มคำสั่งล็อกประเภทอาวุธคลาส 1 ➔ คลาส 2, เพิ่มสกิล 2 รอบ (รีสกิล #1) และคำสั่งเปลี่ยนคลาส 3 ครบทุกแผน'
      ]
    },
    {
      version: 'v2.0.9',
      date: '2026-11-24',
      title: 'เพิ่มเงื่อนไข "ล็อกประเภทอาวุธ (Weapon Type)" ใน Plan Script พร้อมหน้าต่างเลือกครบ 30 ชนิด + อัปเกรด Smart Gear อัตโนมัติฉลาดตามสกิลที่อัป + แก้ค้นหาแมพไม่เจอ (ครบ 167 แมพ รวมกระท่อมพรานร้าง)',
      badge: 'WEAPON TYPE LOCK, SMART GEAR AI & FULL 167 MAPS',
      features: [
        '🎯 เพิ่มคำสั่ง "ล็อกประเภทอาวุธ" ในเงื่อนไข Plan Script: เลือกได้ตั้งแต่ Job 1 ของคลาส 2/3 หรือเลเวลใดก็ได้ เมื่อคลิกจะมีหน้าต่างสี่เหลี่ยมแสดงประเภทอาวุธครบทั้ง 30 ชนิดในเกม แยกหมวดตามสายอาชีพ พร้อมไฮไลต์อาวุธที่ตรงสายแผนให้เลือกทันที (เช่น บังคับใส่อาวุธ ไม้เชิดหุ่น+โล่, คบเพลิง+โล่, คัมภีร์+โล่ ฯลฯ) และยังคงปรับเปลี่ยนเองได้ที่หน้าแรกใต้ Smart Gear ตลอดเวลา',
        '🧠 อัปเกรดโหมด Smart Gear "อัตโนมัติตามอาชีพ/สกิล": คำนวณน้ำหนักจากสกิลที่อัปจริงในตัว + สกิลที่วางบนแถบ + คิวสกิลในแผน ครอบคลุมครบทุกคลาส 2/3 ไม่โดนอาวุธคนละสายที่พลังดิบสูงกว่าหลอกให้เปลี่ยนจนสกิลหลักใช้งานไม่ได้ (เช่น นักเชิดหุ่นสายไม้เชิดหุ่นจะไม่ถูกสลับไปใส่ด้ายเหล็กแม้พลังดิบสูงกว่า +26%)',
        '🗺️ ซิงค์รายชื่อแมพครบทั้งหมด 167 แมพในเกม (รวม กระท่อมพรานร้าง, บ่อน้ำจันทร์, ป่าโอ๊กยักษ์ และแมพซีซันใหม่ทั้งหมด) ทั้งหน้าเมนูบอทใน Manager, หน้าต่าง Plan Script พร้อมช่องพิมพ์ค้นหาแมพ และหน้าจอในเกมตั้งแต่ก่อนกดเริ่มบอท'
      ],
      fixes: [
        '🔍 แก้ปัญหาผู้ใช้งานบางเครื่องพิมพ์ค้นหาแมพใหม่ เช่น "กระท่อมพรานร้าง" ไม่เจอในหน้าต่างบอทหรือหน้า Plan Script (เกิดจากรายชื่อแมพพื้นฐานยังไม่ครบและโหลดแมพจริงหลังกดเริ่มบอทเท่านั้น)',
        '🛡️ แก้ชื่อประเภทอาวุธและเงื่อนไขการถือโล่ในรายการ Smart Gear ให้ตรงกับระบบเกมครบทั้ง 30 ชนิด (แยกชัดเจนระหว่าง 1 มือ+โล่, ถือคู่ 2 มือ, และอาชีพที่ถือโล่ไม่ได้)'
      ]
    },
    {
      version: 'v2.0.2',
      date: '2026-11-24',
      title: 'ซิงค์ระบบปาร์ตี้ Manager กับในเกมแบบ 2 ทาง 100%: เพิ่มกติกาปาร์ตี้ครบเหมือนในเกม + ปุ่มไอคอนกากบาทที่มือ (ไม่เก็บของรายตัวในตี้) + ป้องกันพระวาร์ปตามหัวตี้กลับเมือง & แก้บั๊กเด้งหลุดไปติดคิวหน้าเลือกตัวละคร',
      badge: 'PARTY 2-WAY SYNC & QUEUE LOOP FIX',
      features: [
        '👑 ปรับตั้งค่ากติกาปาร์ตี้ในหน้า Manager ให้ตรงกับหน้าปาร์ตี้ในเกมครบทุกตัวเลือก: กติกาของดรอป 4 โหมด (ใครเจอคนนั้นได้ / ผลัดกันรับ / สุ่มให้สมาชิก / หัวตี้เก็บ), กติกา EXP (แบ่งเท่ากัน / ต่างคนต่างได้), และออโต้ในตี้ (เกาะกลุ่ม / แยกตี) พร้อมนำตัวเลือก "ระบบพระซัพตี้ (ฮีล/บัฟ)" ออกจากหน้าตั้งค่าตี้',
        '🔄 ซิงค์ปาร์ตี้ระหว่างในเกมกับหน้า Manager แบบ 2 ทางอัตโนมัติ: หากผู้เล่นสร้างปาร์ตี้หรือชวนเพื่อนเข้าตี้เองในเกม รายชื่อปาร์ตี้และสมาชิกจะแสดงขึ้นในหน้าปาร์ตี้ของ Manager ทันที และเมื่อปรับกติกาจากฝั่งไหนอีกฝั่งจะซิงค์ตรงกันโดยไม่เด้งกลับ',
        '🚫✋ เพิ่มปุ่มไอคอน "รูปมือ / กากบาทที่มือ" ท้ายรายชื่อสมาชิกแต่ละตัวในหน้าปาร์ตี้ Manager: กดคลิกที่ตัวละครไหนในตี้เพื่อให้เป็นกากบาทที่มือ ตัวละครนั้นจะไม่ทำการเก็บของดรอปเลย (ฟาร์มและตีมอนสเตอร์อย่างเดียว)'
      ],
      fixes: [
        '🛡️ แก้ปัญหาอาชีพพระ (โหมดซัพพอร์ตในเกม) วาร์ปกลับค่ายแคมป์ตามหัวตี้เวลาหัวตี้กลับเมืองไปขายของ/เติมยา: เมื่อหัวตี้กลับค่าย พระจะสลับไปซัพพอร์ตเพื่อนคนอื่นที่ยังอยู่ในแมพฟาร์ม หรือปักหลักสู้รออยู่ในแมพฟาร์มจนกว่าหัวตี้จะกลับมา',
        '🔌 แก้บั๊กสำคัญที่ทำให้บางไอดี/บางจอเด้งหลุดออกไปหน้าเลือกตัวละครและติดคิวซ้ำๆ ทุก 10 วินาทีแม้ฟาร์มคนเดียวหรือไม่ได้เปิดระบบตี้: แก้ระบบตรวจสอบบัญชีที่เคยมองชื่อไอดีแบบมี @gmail.com กับไม่มี @gmail.com ไม่ตรงกันแล้วสั่งล็อกเอาต์ซ้ำ รวมถึงลดภาระการดึงภาพตัวละครขณะฟาร์ม'
      ]
    },
    {
      version: 'v2.0.1',
      date: '2026-11-24',
      title: 'ยกเครื่องระบบต้มยา/ซื้อยา & ระบบขายขยะมอน: แก้บั๊กไม่ยอมขายขยะแต่เอาไปฝากคลัง + เพิ่มตั้งค่า % กินยาแดง/ยาฟ้าอิสระ (80%+ สำหรับ Archmage ร่ายไว) + เลือกชนิดอาวุธ Smart Gear + รีสกิลฟรีหลังเปลี่ยนอาชีพ & แก้วาร์ปแมพ',
      badge: 'POTION, AUTO-SELL & SMART GEAR 2.0',
      features: [
        '🍹 เพิ่มตัวเลือก "ดื่มยาแดงเมื่อ HP ต่ำกว่า %" และ "ดื่มยาฟ้าเมื่อ Mana ต่ำกว่า %" (ตั้งได้ตั้งแต่ 20% ถึง 95%): รองรับอาชีพมหาจอมเวท (Archmage) ที่ต้องเลี้ยงมานา 80%+ เพื่อให้ร่ายเวทไวตลอดเวลา แม้ไม่ได้เติม AUTO Premium ในเกม',
        '🎯 เพิ่มตัวเลือก "อาวุธที่ใส่ (Smart Gear)": เลือกบังคับชนิดอาวุธที่ต้องการให้บอทสวมใส่อัตโนมัติได้ครบทุกสาย (เช่น ดาบมือเดียว+โล่, ดาบใหญ่, ดาบคู่, หอก+โล่, หอกยาว, มีดคู่, คาทาร์, ไม้เชิดหุ่น+โล่, ลวดเชิด, คทา 2 มือ, ลูกแก้วเวท+โล่ ฯลฯ) หรือตั้งเป็นอัตโนมัติตามอาชีพ',
        '🔄 ระบบรีสกิลฟรีอัตโนมัติหลังเปลี่ยนอาชีพคลาส 2 / คลาส 3 (Plan Script): เมื่อเปลี่ยนอาชีพเสร็จและแผนสกิลคลาสใหม่ต้องการแต้มสกิลคืนจากคลาส 1 บอทจะใช้สิทธิ์รีสกิลฟรีจากการเลื่อนคลาสที่ลุงโกโก้แล้วอัปสกิลชุดใหม่ตามแผนให้ทันที',
        '🧺 เพิ่มโหมดขายวัตถุดิบ 4 รูปแบบ: "ขยะมอน+ของดี (เก็บแรร์บอส)", "ขายทั้งหมด (รวมแรร์/เว้นเควส)", "เก็บของดี & แรร์ฝากคลัง", และ "ไม่ขายวัตถุดิบ"'
      ],
      fixes: [
        '🛠️ แก้บั๊กสำคัญที่บอทเดินไปหาลุงโกโก้แล้วไม่ยอมขายขยะมอนสเตอร์ (หรือเอาขยะไปฝากคลังแทน / พอปิดฝากคลังแล้วขยะเต็มตัว): แยกจังหวะการขายอุปกรณ์และการขายขยะมอนออกจากกันไม่ให้คำสั่งชนกัน และขายขยะมอนสเตอร์รวมถึงของดรอปทั่วไปให้เกลี้ยงกระเป๋าก่อนฝากคลัง',
        '⚗️ แก้บั๊กบอทไม่ยอมต้มยาจากขยะมอน (เดินไปซื้อยาจากร้านลุงโกโก้อย่างเดียวรวมถึงตอนตายเกิดใหม่): ปรับชุดคำสั่งต้มยาให้ตรงกับรอบหม้อต้มของลุงโกโก้ (10 / 50 / 100 ขวด) นับรวมขยะมอนทั้งในกระเป๋าและในคลังค่าย พร้อมเบิกเหรียญจากคลังร่วมไอดีมาใช้ต้มยาก่อนเสมอ และแวะต้มยา/ขายขยะทันทีหลังตายเกิดใหม่ที่ค่าย',
        '🗺️ แก้ปัญหาบางแมพที่เคยเดินไปเปิดแล้วแต่บอทไม่ยอมกดวาร์ป (เดินเท้าไปเอง): เพิ่มระบบตรวจสอบแมพที่เปิดวาร์ปแล้วพร้อมรอคิวส่งคำสั่งวาร์ปซ้ำอัตโนมัติเมื่อเพิ่งคุยกับ NPC เสร็จ'
      ]
    },
    {
      version: 'v2.0.0',
      date: '2026-11-24',
      title: 'แก้บั๊กกด START BOT แล้วย้ายแชนแนลเองจนเด้งออกไประบบรอคิวหน้าตัวละคร: ปิดการย้ายแชนแนลอัตโนมัติทั้งหมดเมื่อไม่ได้อยู่ในปาร์ตี้ Manager + ป้องกันสถานะค้างต่อสู้ 8 วินาที',
      badge: 'CRITICAL CHANNEL & QUEUE FIX',
      features: [
        '🛡️ ปิดการย้ายแชนแนลอัตโนมัติ 100% เมื่อกด START BOT: ไม่ว่าจะเปิดออโต้ฟาร์มในเกมอยู่ก่อนแล้วกด START BOT, ฟาร์มเดี่ยว, อยู่ตี้สาธารณะในเกม หรือเลือกแผนตี้ไว้ บอทจะฟาร์มต่อในแชนแนลปัจจุบันทันทีโดยไม่สั่งย้ายแชนแนลเองเด็ดขาด',
        '👑 ล็อกแชนแนลหัวตี้คงที่ (สำหรับผู้ที่เปิดระบบ 👑 ปาร์ตี้ ใน Manager): หัวตี้จะปักหลักอยู่แชนแนลเดิมเสมอเมื่อกด START BOT และให้เฉพาะลูกทีมที่อยู่คนละแชนแนลย้ายตามมาหาหัวตี้เท่านั้น'
      ],
      fixes: [
        '🛠️ แก้บั๊กกด START BOT แล้วขึ้น "กำลังย้ายไป CH..." ทันทีขณะตัวละครกำลังตีมอนสเตอร์ ซึ่งทำให้เซิร์ฟเวอร์เกมติดสถานะตัวละครค้างในการต่อสู้ (8 วินาที) แล้วตัดการเชื่อมต่อออกไปติดคิวหน้าเลือกตัวละคร',
        '🔌 เพิ่มระบบรอจนหลุดสถานะต่อสู้ของเซิร์ฟเวอร์อัตโนมัติ (Retry Combat Linger) เมื่อลูกทีมต้องย้ายแชนแนลไปรวมกับหัวตี้ ป้องกันซ็อกเก็ตถูกตัดออกไประบบรอคิวเมื่อเซิร์ฟเวอร์เต็ม'
      ]
    },
    {
      version: 'v1.9.9',
      date: '2026-11-24',
      title: 'อัปเกรดแผนเซ็ตปาร์ตี้ 5 คน & แผนลุยเดี่ยวหุ่นเชิด: ปรับเส้นทางฟาร์มแมพ "ซอมบี้ชาวนา" ยาวต่อเนื่องตั้งแต่ออกจากเควสเริ่มต้น (Lv.12–99) รับ Job EXP สูงสุด + โบนัสสกิลแสงเยียวยาระเบิดซอมบี้',
      badge: 'ZOMBIE FARM ROUTE & SOLO PUPPETEER',
      features: [
        '🧟 ปรับเส้นทางฟาร์มแผนเซ็ตปาร์ตี้ 5 คน (ช่อง 1–5) ให้มุ่งหน้าเข้าแมพ "ซอมบี้ชาวนา" ทันทีหลังเปลี่ยนคลาส 1 (Lv.12 เนินสุสานโบสถ์ร้าง ➔ Lv.24 หุบซี่โครงยักษ์ ➔ Lv.30 หุบหมอกโลงศพ ➔ Lv.36–48 สุสานใต้ดิน ชั้น 1 ➔ Lv.48–58 สุสานใต้ดิน ชั้น 2 ➔ หมู่บ้านคนเก็บพิษ ➔ ไร่เงียบงัน ➔ ตลาดเช้าที่ไม่มีเช้า ➔ ย่านโกดังริมน้ำ ➔ เกาะสุสานเรือ) เพื่ออยู่แมพซอมบี้ชาวนาและมอนธาตุอันเดดได้นานที่สุด',
        '🎎 ปรับแต่งแผน "ลุยเดี่ยวหุ่นเชิด (โจร ➔ นักเชิดหุ่น ➔ จ้าวโรงหุ่นราตรี)" ให้สมบูรณ์ครบคลาส 3: จัดสเตตัส STR/AGI/VIT/DEX/LUK สมดุล + บิ้วสกิลสายไม้เชิดหุ่นคู่โล่ (สร้างหุ่นรบถาวร + ชักใยหุ่นตีตามทุกฮิต + ระบำหุ่น + เชิดมอน 2 ตัวช่วยตี + เชือกชักวิญญาณหุ่นประกอบร่างใหม่เอง + โรงละครหุ่นเชิด 5800% ATK) พร้อมเส้นทางฟาร์มซอมบี้ชาวนายาวถึง Lv.99',
        '👑 ระบบรวมกลุ่มแมพฟาร์มซอมบี้ของปาร์ตี้: เมื่อเข้าสู่ช่วงฟาร์มแมพซอมบี้ชาวนา สมาชิกในปาร์ตี้จะยึดแมพฟาร์มเดียวกับหัวตี้โดยอัตโนมัติ แม้เลเวลสมาชิกในตี้จะห่างกันเล็กน้อยหรือหัวตี้แวะกลับค่ายไปขายของ ตี้ก็จะไม่แตกแมพ'
      ],
      fixes: [
        '🛠️ แก้ไขให้คำสั่งย้ายแมพฟาร์มในแผนสำเร็จรูปของระบบทำงานทันทีเมื่อถึงเลเวลที่กำหนด แม้จะเปิดสวิตช์ทำเควสอัตโนมัติค้างไว้',
        '🛡️ แก้ไขระบบเลือกอาวุธอัตโนมัติ (Smart Gear) ของอาชีพนักเชิดหุ่น/จ้าวโรงหุ่นราตรี ให้เลือกสวมใส่ "ไม้เชิดหุ่น + โล่" เป็นหลักโดยไม่ถูกสกิลด้ายเหล็กติดตัวเลเวล 1 ดึงไปใส่ด้ายเหล็กสองมือ'
      ]
    },
    {
      version: 'v1.9.8',
      date: '2026-11-24',
      title: 'แก้ไขระบบย้ายแชนแนลอัตโนมัติ: ปิดการย้ายแชนแนลเองเมื่อไม่ได้เปิดระบบปาร์ตี้ (ฟาร์มเดี่ยว) และปรับเกณฑ์ย้ายแชนแนลของปาร์ตี้ให้ย้ายเฉพาะเมื่อจำเป็นเท่านั้น',
      badge: 'SOLO CHANNEL LOCK FIX',
      features: [
        '🔒 ล็อกแชนแนลคงที่สำหรับการฟาร์มเดี่ยว (Solo): เมื่อไม่ได้เปิดใช้งานระบบปาร์ตี้ บอทจะฟาร์มและเดินเควสในแชนแนลปัจจุบันอย่างต่อเนื่องโดยไม่สั่งย้ายแชนแนลเอง'
      ],
      fixes: [
        '🛠️ แก้ปัญหาบอทสั่งหยุดตีมอนสเตอร์ชั่วคราวเพื่อย้ายแชนแนลเองเวลาฟาร์มคนเดียว (ไม่ได้เปิดระบบตี้) เมื่อมีผู้เล่นคนอื่นเดินเข้ามาในแมพ 1–2 คน',
        '👑 ปรับปรุงระบบเลือกแชนแนลของหัวตี้ (เมื่อเปิดระบบปาร์ตี้) ให้ล็อกแชนแนลเดิมทันทีเมื่อสมาชิกในตี้รวมกลุ่มกันแล้ว และจะย้ายเฉพาะกรณีแชนแนลเต็มหรือมีคนอื่นหนาแน่นจริงๆ เท่านั้น'
      ]
    },
    {
      version: 'v1.9.7',
      date: '2026-11-24',
      title: 'อัปเกรดระบบประหยัดสเปคขั้นสุด (Ultra-Spec Saver & Zero-Render 2.0): แก้ปัญหาเกมอัปโหลดภาพหมวก/ทรงผมลงการ์ดจอทุกเฟรม + บีบอัด VRAM การ์ดจอลง 80% + โหมดตัวละครจุดฟ้า & ปิดเสียงเกม',
      badge: 'ULTRA SPEC SAVER & VRAM TRIM',
      features: [
        '🔵 เพิ่มโหมดแสดงตัวละครเรา & เพื่อนในตี้เป็น "จุดฟ้า + ชื่อ": ปิดการวาดโมเดลกระดูก ชุดแฟชั่น และทรงผมตัวละครเมื่อเปิดหลายจอ ช่วยลดภาระ CPU และ GPU ลงสูงสุด',
        '🧹 ระบบบีบอัดและคืนแรมการ์ดจอ (VRAM) อัตโนมัติ: ล้างภาพแมพเก่าและมอนสเตอร์ที่ไม่ได้ใช้งานออกจากหน่วยความจำการ์ดจออัตโนมัติ ลดการกิน VRAM จาก ~450 MB เหลือเพียง ~80 MB ต่อจอ',
        '🔇 เพิ่มตัวเลือก "ปิดเสียงเกมทั้งหมด" (เปิดเป็นค่าเริ่มต้น) และตัวเลือกจำกัดเฟรมเรต "10 FPS (ประหยัดสุดขีด)" สำหรับสายเปิดบอทหลายจอ',
        '⚡ อัปเกรดโหมด "พักกราฟิก (Zero-Render)" ให้ลดความถี่การอัปเดตหน้าต่าง UI, มินิแมพ และเข็มนาฬิกาเบื้องหลังลง 98% โดยที่บอทยังคงเดินเควสและตีมอนสเตอร์ 60 ครั้ง/วินาทีตามปกติ 100% ไม่ชะงัก'
      ],
      fixes: [
        '🛠️ แก้จุดรั่วไหลของเอนจินเกมที่ทำการตัดภาพทรงผมใต้หมวกและประกายหมวกลง Canvas แล้วอัปโหลดเข้าการ์ดจอใหม่ซ้ำทุกเฟรม (ลดการส่งข้อมูลเข้าการ์ดจอลงกว่า 99%)',
        '🌑 ปิดการวาดเลเยอร์แสงไฟกลางคืนเบื้องหลัง (Offscreen Night Lighting) อัตโนมัติเมื่อเปิดโหมดลบฉากพื้นหลังหรือลบเอฟเฟกต์'
      ]
    },
    {
      version: 'v1.9.6',
      date: '2026-11-24',
      title: 'อัปเกรดระบบ Plan Script & หน้าซัพพอร์ตแถบ 2: เดินตามแมพ/ที่ล่าตามเลเวลในแผนอัตโนมัติ + แสดงสกิลแถบ 2 ในหน้าซัพพอร์ตครบ 16 ช่อง + แก้ช่องค้นหาแมพไม่ให้เปลี่ยนแมพเองตอนพิมพ์',
      badge: 'PLAN MAP & SUPPORT BAR 2 FIX',
      features: [
        '✨ แสดงช่องสกิลแถบ 2 (2-Q ถึง 2-6) ในแท็บ "ซัพพอร์ต" ของหน้าต่างออโต้ฟาร์ม Z ครบทั้ง 16 ช่อง (2 แถว × 8 ช่อง) เหมือนแท็บฟาร์ม',
        '📜 รองรับคำสั่งย้ายแมพตามแผน (Change Map), ทำเควสถึงเลเวลที่กำหนดแล้วสลับไปฟาร์ม และโหมด "พาไป ที่ล่าตามเลเวล" ใน Plan Script อัตโนมัติแม้เปิด Smart Auto-Quest อยู่',
        '🔍 ปรับปรุงช่องค้นหาแมพฟาร์มประจำให้แสดงรายการแมพที่ค้นหาเจอเป็นปุ่มกดเลือกด้านล่าง โดยไม่เปลี่ยนแมพฟาร์มเองแบบ Realtime จนกว่าผู้ใช้งานจะคลิกเลือกแมพ'
      ],
      fixes: [
        '🛠️ แก้บั๊กหน้าซัพพอร์ตในออโต้ฟาร์ม Z ที่ช่องสกิลแถบ 2 (2-Q ถึง 2-6) ล้นขอบขวาจนมองไม่เห็นช่องใส่สกิล',
        '🗺️ แก้ปัญหา Plan Script ไม่ยอมเดินไปแมพที่ตั้งไว้ในแผน หรือไม่สลับไปที่ล่าตามเลเวลเมื่อทำเควสครบเลเวลที่ตั้งไว้',
        '⚡ แก้ไขระบบอัปสกิลอัตโนมัติตาม Plan Script ให้ไม่อัปแต้มสกิลที่เหลือลงสกิลอื่นนอกเหนือจากที่ผู้ใช้งานจัดไว้ในแผน และเคารพการตั้งค่าปิดออโต้สกิล (Auto-Off) ตามแผน',
        '🎯 แก้บั๊กช่องพิมพ์ค้นหาแมพฟาร์มประจำที่เผลอเปลี่ยนแมพฟาร์มทันทีตั้งแต่พิมพ์ตัวอักษรแรกโดยที่ยังไม่ได้คลิกเลือก'
      ]
    },
    {
      version: 'v1.9.5',
      date: '2026-11-24',
      title: 'อัปเกรดระบบปาร์ตี้เดินเควส & ลุยห้องบอสเนื้อเรื่องพร้อมกัน: แก้ปัญหาเดินเข้าออกวาร์ปวนลูป + ลุยบอสเนื้อเรื่องทั้งตี้ + ฟาร์มรอเควสกลางวัน/กลางคืน',
      badge: 'CO-OP PARTY QUEST & STORY BOSS FIX',
      features: [
        '🚪 ระบบตามเพื่อนเข้าห้องบอสเนื้อเรื่องอัตโนมัติ (Story Boss Co-op): เมื่อสมาชิกในตี้เปิดห้องบอสเนื้อเรื่อง (เช่น บอสไอวี่ ผู้ขโมยไฟ MQ15) สมาชิกคนอื่นในแมพเดียวกันจะกดตามเข้าห้องบอสไปช่วยรุมตีพร้อมกันทันที',
        '☀️ ระบบฟาร์มเก็บเลเวลต่อเนื่องระหว่างรอเควสเฉพาะช่วงเวลา: เมื่อเจอเควสที่ดรอปเฉพาะกลางวันหรือกลางคืน (เช่น แสงแดดในขวด MQ21) บอทจะไม่ยืนนิ่ง แต่จะเปิดออโต้ฟาร์มมอนสเตอร์ในแมพเควสนั้นเพื่อเก็บ EXP และขยะรอจนกว่าจะถึงเวลาเควส'
      ],
      fixes: [
        '🛠️ แก้บั๊กสมาชิกปาร์ตี้เดินเข้า-ออกวาร์ปวนลูป (เช่น ไร่ฟักทอง ↔ ทุ่งหญ้าแสงจันทร์ ↔ เนินสุสาน) เวลาเพื่อนตายเกิดใหม่หรือเดินผ่านแมพทางผ่านออกจากค่าย',
        '🛡️ ป้องกันระบบดึงตี้สั่งวาร์ปออกกลางคันขณะที่ตัวละครกำลังสู้อยู่ในห้องบอสเนื้อเรื่อง',
        '🤝 แก้บั๊กการจับคู่ปาร์ตี้บอร์ดให้เช็คชื่อหัวตี้ที่ตั้งไว้ตรงตัว ป้องกันลูกตี้กดเข้า-ออกปาร์ตี้ซ้ำเวลาหัวตี้สลับแมพหรือเข้าห้องบอส',
        '⚡ แก้ไขระบบ Auto-Update ของ Manager ไม่ให้เขียนทับสคริปต์เวอร์ชันใหม่กลับเป็นเวอร์ชันเก่า'
      ]
    },
    {
      version: 'v1.9.4',
      date: '2026-11-24',
      title: 'ระบบตลาดกลาง & Auto-Sell ตลาดกลาง (ชั้นวางของลุงโกโก้): ตั้งขายอัตโนมัติ + ตัดราคาข้ามราคาล่อ + ป้องกันขาย NPC + Copy To จออื่น',
      badge: 'NEW CENTRAL MARKET & AUTO-SELL UI',
      uiPreviews: [
        {
          badge: 'NEW UI · ตลาดกลาง & Auto-Sell ตลาดกลาง Nightcamp',
          title: '🏪 แท็บตลาดกลาง & Auto-Sell ครบวงจร (ตั้งขายออโต้ / วางขายเอง / ชั้นของฉัน & รับเงิน / ค้นหา & ซื้อของ)',
          caption: 'เลือกไอเทมจากกระเป๋าเข้า Auto-Sell ได้ในคลิกเดียว พร้อมระบบคำนวณราคาตามกรอบ FairTrade, ตัดราคาต่ำสุด 1 เหรียญ (ข้ามราคาล่อ), ป้องกันการขายทิ้งให้ร้านลุงโกโก้, รับเงินจากจดหมายอัตโนมัติ และคัดลอกรายการขายไปยังจออื่น (Copy To)',
          img: 'assets/updates/ui_cmarket_autosell.svg',
          mockupHtml: `
            <div style="background:linear-gradient(145deg,#0b1325,#1e1b4b);border:1px solid #818cf8;border-radius:9px;padding:8px;font-size:10px;color:#f1f5f9;display:flex;flex-direction:column;gap:6px;">
              <div style="display:flex;justify-content:space-between;align-items:center;gap:6px;flex-wrap:wrap;">
                <span style="color:#c7d2fe;font-weight:800;">☑️ 🤖 เปิดระบบ Auto-Sell ตลาดกลางอัตโนมัติ</span>
                <span style="background:rgba(16,185,129,0.18);border:1px solid #34d399;color:#86efac;padding:1px 7px;border-radius:999px;font-size:9px;font-weight:700;">🛡️ ป้องกันขายร้านลุงโกโก้ & ป้องกันฝากคลังทับ</span>
              </div>
              <div style="display:grid;grid-template-columns:1.2fr 1fr;gap:5px;">
                <div style="background:#020617;border:1px solid #34d399;border-radius:6px;padding:5px 7px;">
                  <div style="display:flex;justify-content:space-between;align-items:center;">
                    <b style="color:#f8fafc;">🪵 ท่อนไม้โอ๊ก (ครบ ≥ 10)</b>
                    <span style="background:#059669;color:#fff;padding:1px 6px;border-radius:4px;font-size:8.5px;font-weight:700;">⚡ ขายทันที</span>
                  </div>
                  <div style="color:#6ee7b7;font-size:9px;margin-top:2px;">✅ มี 35 ชิ้น พร้อมวางขาย! (กรอบราคา 12–60g)</div>
                </div>
                <div style="background:#020617;border:1px solid #6366f1;border-radius:6px;padding:5px 7px;">
                  <div style="display:flex;justify-content:space-between;align-items:center;">
                    <b style="color:#f8fafc;">💎 หินออปชัน (ครบ ≥ 5)</b>
                    <span style="color:#7dd3fc;font-size:8.5px;font-weight:700;">🏷️ บนชั้น 1 รายการ</span>
                  </div>
                  <div style="color:#fde047;font-size:9px;margin-top:2px;">⏳ มีในตัว 4/5 ชิ้น · รอฟาร์มเพิ่ม</div>
                </div>
              </div>
            </div>
          `
        }
      ],
      features: [
        '🏪 **ระบบตลาดกลาง & Auto-Sell ตลาดกลาง (ชั้นวางของลุงโกโก้) แบบครบวงจร**: เพิ่มแท็บ **`🏪 ตลาดกลาง & Auto-Sell`** ในหน้าต่างข้อมูลตัวละครและกระเป๋า พร้อมทางลัดในเมนู `🛒 ซื้อ/ขาย` แบ่งเป็น 4 หมวดย่อยเหมือน Aetheria ได้แก่ `🤖 ตั้งค่า Auto-Sell ตลาดกลาง`, `🏷️ ลงขายไอเทมเอง`, `📦 ชั้นวางของฉัน & รับเงิน` และ `🔍 ค้นหา & ซื้อของในตลาดกลาง`',
        '⚡ **ระบบคำนวณราคาอัจฉริยะ & ป้องกันราคาล่อ (Anti-Bait Undercut)**: เลือกกลยุทธ์ตั้งราคาขายอัตโนมัติได้ 4 รูปแบบ (`⚡ ตัดราคาต่ำสุด 1 เหรียญ (ข้ามราคาล่อที่ต่ำผิดปกติ)`, `🏷️ เท่ากับราคาต่ำสุดในตลาด`, `⚖️ ราคากลางสมดุล FairTrade Median`, `📈 ราคาเพดานสูงสุด`) หรือกำหนดราคาต่อชิ้นเองแยกแต่ละรายการ โดยระบบจะปรับราคาให้อยู่ในกรอบ FairTrade ของเกมอัตโนมัติเสมอ',
        '🛡️ **ระบบป้องกันขายร้านลุงโกโก้ & ป้องกันฝากคลังทับอัตโนมัติ**: ไอเทมทุกชิ้นที่อยู่ในรายการ Auto-Sell ตลาดกลาง จะถูกยกเว้นจากการขายขยะให้ร้าน NPC ลุงโกโก้ และไม่ถูกฝากเข้าคลังค่ายทับจนกว่าจะสะสมครบจำนวนขั้นต่ำและนำไปวางขายบนตลาดกลาง',
        '🎒 **คลิกเพิ่มรายการจากของในกระเป๋า 1-Click & ปุ่ม `+ตลาดกลาง` บนการ์ดไอเทม**: คลิกชิปไอเทมที่มีในกระเป๋า หรือกดปุ่ม `🏪 +ตลาดกลาง` บนการ์ดอุปกรณ์/วัตถุดิบในกระเป๋า เพื่อเพิ่มเข้า Auto-Sell ตลาดกลางได้ทันที พร้อมตัวกรองสถานะ (`✅ พร้อมขาย`, `⏳ มีในตัว รอครบจำนวน`, `🏷️ กำลังวางขายอยู่`, `❌ ไม่มีในตัว`)',
        '📋 **คัดลอกรายการ Auto-Sell ไปยังจออื่น (Copy To จออื่น)**: คัดลอกรายการตั้งค่า Auto-Sell ตลาดกลางไปยังจอที่เลือกหรือทุกจอพร้อมกัน รองรับทั้งโหมด **➕ รวมกับของเดิม (Merge)** และ **🔄 เขียนทับทั้งหมด (Replace)** ใช้ได้ทั้งจอที่ออนไลน์และบันทึกไว้ล่วงหน้าสำหรับจอที่ออฟไลน์',
        '📬 **รับเงินจากการขายผ่านจดหมาย & ถอนของหมดเวลามาขายใหม่อัตโนมัติ**: เมื่อบอทแวะร้านลุงโกโก้ จะกดรับเหรียญที่ขายได้จากกล่องจดหมาย ถอนของที่หมดเวลาบนชั้นกลับเข้ากระเป๋า และนำไอเทมที่ครบจำนวนขึ้นวางขายบนชั้นวางตลาดกลางให้อัตโนมัติ (หากเหรียญติดตัวไม่พอค่ามัดจำ 2% จะถอนจากคลังร่วมให้อัตโนมัติ)'
      ],
      fixes: [
        '🛠️ ปรับลำดับการทำงานเมื่อบอทกลับค่ายไปหาลุงโกโก้เป็น 5 ขั้นตอนอัตโนมัติ: `1) ต้มยาจากขยะมอน` ➔ `2) ขายขยะทั่วไปให้ลุงโกโก้` ➔ `3) นำไอเทมในรายการ Auto-Sell ขึ้นวางขายตลาดกลาง & รับเงินจดหมาย` ➔ `4) ฝากวัตถุดิบที่เหลือเข้าคลังค่าย (ยกเว้นของที่รอสะสมขายตลาดกลาง)` ➔ `5) ฝากเงินส่วนเกินเข้าคลังร่วม`'
      ]
    },
    {
      version: 'v1.9.3',
      date: '2026-11-24',
      title: 'หน้าต่างจัดการตัวละคร & กระเป๋าไอเทม Nightcamp (คลิกที่รูปตัวละคร) + ดึงไอคอนตัวละครจริงจากเกม + ระบบปาร์ตี้ช่วยกันทำเควสเกาะกลุ่มด้ายแดง',
      badge: 'NEW CHARACTER & PARTY UI',
      uiPreviews: [
        {
          badge: 'NEW UI · หน้าต่างตัวละคร & กระเป๋า Nightcamp',
          title: '🎒 คลิกที่ไอคอนตัวละครเพื่อดูตัวละคร / สวมใส่ / อัปสเตตัส / จัดการของในกระเป๋า',
          caption: 'แสดงรูปร่างตัวละครจริงจากในเกม พร้อมช่องสวมใส่ 10 ช่อง, อัปค่าสเตตัส STR/AGI/VIT/INT/DEX/LUK (+1/+5), สั่งสวมใส่/ถอด/ล็อก/ตีบวก/ขาย/ฝากคลัง และกดใช้ยา/อาหาร/ใบคูณ/เรียนการ์ดมอนสเตอร์ได้ทันที',
          img: 'assets/updates/ui_manager_hud.jpg',
          mockupHtml: `
            <div style="background:#0b1325;border:1px solid #38bdf8;border-radius:9px;padding:8px;font-size:10px;color:#f1f5f9;display:grid;grid-template-columns:1.1fr 1.2fr;gap:7px;">
              <div style="background:rgba(15,23,42,0.85);border:1px solid rgba(56,189,248,0.3);border-radius:7px;padding:6px;">
                <div style="color:#7dd3fc;font-weight:800;margin-bottom:4px;">🛡️ อุปกรณ์สวมใส่ & สเตตัส</div>
                <div style="display:grid;grid-template-columns:1fr 1fr;gap:3px;font-size:9px;margin-bottom:5px;">
                  <span style="background:#020617;border:1px solid #a855f7;color:#e9d5ff;padding:2px 5px;border-radius:4px;">⚔️ มีดคู่ลิ้นกบ +3</span>
                  <span style="background:#020617;border:1px solid #38bdf8;color:#bae6fd;padding:2px 5px;border-radius:4px;">👕 เสื้อเกราะเปลือก</span>
                </div>
                <div style="display:flex;justify-content:space-between;align-items:center;background:#020617;padding:3px 6px;border-radius:4px;font-size:9px;">
                  <span><b style="color:#38bdf8;">STR</b> 35 <span style="color:#4ade80;">(+2)</span></span>
                  <span style="background:#059669;color:#fff;padding:1px 6px;border-radius:3px;font-weight:700;">+1 / +5</span>
                </div>
              </div>
              <div style="background:rgba(15,23,42,0.85);border:1px solid rgba(52,211,153,0.3);border-radius:7px;padding:6px;">
                <div style="display:flex;gap:3px;margin-bottom:4px;font-size:8.5px;font-weight:700;">
                  <span style="background:#0284c7;color:#fff;padding:2px 5px;border-radius:4px;">🎒 กระเป๋าอุปกรณ์</span>
                  <span style="background:rgba(5,150,105,0.3);color:#6ee7b7;padding:2px 5px;border-radius:4px;">🧪 ยา/ของใช้</span>
                  <span style="color:#94a3b8;padding:2px 4px;">🏦 คลังค่าย</span>
                </div>
                <div style="background:#020617;border:1px solid rgba(52,211,153,0.35);border-radius:5px;padding:4px 6px;font-size:9px;">
                  <div style="color:#7dd3fc;font-weight:700;">✦ ดาบฟักทอง +1 <span style="color:#86efac;">(คริติคอล +4%)</span></div>
                  <div style="display:flex;gap:3px;margin-top:3px;">
                    <span style="background:#059669;color:#fff;padding:1px 5px;border-radius:3px;font-weight:700;">⚡ สวมใส่</span>
                    <span style="background:#334155;color:#e2e8f0;padding:1px 4px;border-radius:3px;">🔒 ล็อก</span>
                    <span style="background:#7c3aed;color:#fff;padding:1px 4px;border-radius:3px;">🔨 ตีบวก</span>
                    <span style="background:#d97706;color:#fff;padding:1px 4px;border-radius:3px;">💰 ขาย</span>
                  </div>
                </div>
              </div>
            </div>
          `
        },
        {
          badge: 'NEW UI · ระบบปาร์ตี้ Nightcamp & รวมตี้ทำเควส',
          title: '👑 หน้าต่างปาร์ตี้ Nightcamp: แสดงไอคอนตัวละครจริง + จุดรวมตี้ช่วยเควส (ด้ายแดง 600px)',
          caption: 'แสดงสถานะจุดรวมตี้ปัจจุบัน (แมพ & แชนแนลคนน้อยสุด) พร้อมระบบดึงสมาชิกเลเวลสูงกว่าลงมาช่วยเพื่อนที่เควสแมพต่ำกว่าและเดินเกาะกลุ่มในรัศมีด้ายแดง 600px อัตโนมัติ',
          img: 'assets/updates/ui_party_panel.jpg',
          mockupHtml: `
            <div style="background:#0f172a;border:1px solid #f59e0b;border-radius:8px;padding:7px;font-size:9.5px;color:#f1f5f9;">
              <div style="background:rgba(16,185,129,0.14);border:1px solid rgba(52,211,153,0.4);color:#a7f3d0;padding:5px 7px;border-radius:6px;margin-bottom:5px;">
                🤝 <b>จุดรวมตี้ช่วยเควส:</b> ไร่ฟักทอง · CH 21 (เกาะกลุ่มด้ายแดง 5/5 คน · ช่วย sxul359 Lv.17)
              </div>
              <div style="display:grid;grid-template-columns:1fr 1fr;gap:4px;">
                <div style="background:#020617;border:1px solid #334155;padding:4px 6px;border-radius:5px;">โหมดตี้: <b style="color:#4ade80;">🤝 ช่วยกันทำเควส & ด้ายแดง</b></div>
                <div style="background:#020617;border:1px solid #334155;padding:4px 6px;border-radius:5px;">ของดรอป: <b style="color:#fde68a;">🎒 ใครเก็บคนนั้นได้</b></div>
              </div>
            </div>
          `
        }
      ],
      features: [
        '🎒 **หน้าต่างข้อมูลตัวละคร, อุปกรณ์สวมใส่, ค่าสเตตัส & กระเป๋าไอเทม Nightcamp**: คลิกที่ **รูปไอคอนตัวละคร** หรือ **ชื่อตัวละคร** บนการ์ดหน้า Manager (หรือในหน้าต่างปาร์ตี้) เพื่อเปิดหน้าต่างจัดการตัวละครแบบครบวงจรที่ออกแบบมาให้เข้ากับระบบเกม Nightcamp โดยเฉพาะ',
        '⚡ **สั่งงานไอเทมและสเตตัสได้ทุกอย่างตามระบบเกม**: สั่งสวมใส่/ถอดอุปกรณ์ทั้ง 10 ช่อง, กดปุ่ม **"⚔️ จัดของดีสุดใส่ทันที (Smart Gear)"**, อัปค่าสเตตัส `STR / AGI / VIT / INT / DEX / LUK` (`+1` / `+5`), ล็อก/ปลดล็อกไอเทม, ตีบวกอุปกรณ์, ขายของ, ฝาก/เบิกคลังค่าย และกดดื่มยา/กินอาหารบัฟ/ใช้ใบคูณ EXP/เคลือบธาตุ/เปิดกล่อง/เรียนการ์ดมอนสเตอร์ได้ทันที',
        '🌙 **ดึงไอคอนหน้าตัวละครจริงจากตัวละครนั้นๆ ในเกม Nightcamp**: เปลี่ยนรูปโปรไฟล์บนการ์ดทุกจอและในหน้าต่างปาร์ตี้ให้ดึงภาพตัวละครจริง (ทรงผม หมวก ชุด อาวุธ) จากในเกม Nightcamp ของตัวละครนั้นโดยตรง แทนภาพอาชีพเก่าของ Aetheria',
        '👑 **อัปเกรดระบบปาร์ตี้ให้รองรับ Nightcamp & เดินเควสพร้อมกันทั้งตี้**: ปรับตัวเลือกในหน้าต่าง `👑 ปาร์ตี้` ให้ตรงกับระบบ Nightcamp (`🤝 ช่วยกันทำเควส & เกาะกลุ่มด้ายแดง`, กติกาของดรอป `🎒 ใครเก็บคนนั้นได้` / `🎲 สุ่มวนในตี้`, ซิงค์แชนแนลคนน้อยสุด และระบบพระซัพตี้) พร้อมแถบแสดง **จุดรวมตี้ช่วยเควสปัจจุบัน**'
      ],
      fixes: [
        '🛠️ แก้ไขปัญหาสมาชิกในปาร์ตี้ตั้งค่าเริ่มต้นเป็นโหมดแยกตีอิสระจนไม่ยอมเดินไปช่วยกันทำเควส ตอนนี้ทั้งหัวตี้และลูกตี้จะตั้งค่าเริ่มต้นเป็นโหมด **"🤝 เกาะกลุ่มช่วยเควส (ด้ายแดง)"** ทันที โดยตัวละครที่อยู่แมพเควสสูงกว่าจะวาร์ปลงมาช่วยเพื่อนที่อยู่แมพเควสต่ำกว่าและเดินเกาะกลุ่มในรัศมีด้ายแดง (600px) จนเควสผ่านไปพร้อมกันทั้ง 5 คน'
      ]
    },
    {
      version: 'v1.9.2',
      date: '2026-11-24',
      title: 'อัปเกรดเมนูควบคุมหน้า Manager 4 แท็บ & เมนูส่วนกลาง + ออโต้สกิลแถบ 1+2 (16 ช่อง) + แถบสกิล 2 ชั้น & ลากสกิลใส่ช่องคีย์ลัด',
      badge: 'MAJOR UI & AI UPDATE',
      uiPreviews: [
        {
          badge: 'NEW UI · หน้า Manager & เมนูส่วนกลาง 4 แท็บ',
          title: '🎛️ เมนูควบคุมบอท 4 แท็บ & เมนูส่วนกลาง (เหมือนสคริปต์ในเกม 100%)',
          caption: 'สั่งงานแยกจอหรือสั่งผ่าน "เมนูส่วนกลาง" ได้ครบทั้ง 4 แท็บ: 🚀 บอท & เควส, 🧪 ระบบยา, 🛒 ซื้อ/ขาย (พร้อมระบบฝากเงินเข้าคลังเหลือติดตัว 1,000g) และ ⚙️ ตั้งค่าลดกราฟิกจุดสี โดยไม่ทับค่าจออื่นตอนเปิดดู',
          img: 'assets/updates/ui_hud_sell_tab.jpg',
          mockupHtml: `
            <div style="background:#0f172a;border:1px solid #f59e0b;border-radius:8px;padding:8px;font-size:10.5px;color:#f1f5f9;box-shadow:0 6px 18px rgba(0,0,0,0.45);">
              <div style="display:flex;justify-content:space-between;align-items:center;background:linear-gradient(135deg,#78350f,#451a03);padding:5px 8px;border-radius:6px;margin-bottom:6px;">
                <span style="color:#fde047;font-weight:700;">🎛️ เมนูส่วนกลาง (6 จอออนไลน์)</span>
                <span style="background:rgba(16,185,129,0.22);border:1px solid #34d399;color:#6ee7b7;padding:1px 6px;border-radius:999px;font-size:9.5px;">บอททำงาน 6/6 จอ</span>
              </div>
              <div style="display:grid;grid-template-columns:repeat(4,1fr);gap:3px;background:#020617;padding:3px;border-radius:6px;margin-bottom:6px;text-align:center;font-size:9.5px;font-weight:700;">
                <span style="background:#0284c7;color:#fff;padding:4px 2px;border-radius:4px;">🚀 บอท & เควส</span>
                <span style="color:#94a3b8;padding:4px 2px;">🧪 ระบบยา</span>
                <span style="background:rgba(217,119,6,0.25);color:#fbbf24;padding:4px 2px;border-radius:4px;">🛒 ซื้อ/ขาย</span>
                <span style="color:#94a3b8;padding:4px 2px;">⚙️ ตั้งค่า</span>
              </div>
              <div style="background:rgba(16,185,129,0.12);border:1px solid rgba(52,211,153,0.35);border-radius:6px;padding:6px;display:flex;justify-content:space-between;align-items:center;">
                <span style="color:#fde68a;font-weight:700;">☑️ 🏦 ฝากเงินเข้าคลัง (เหลือติดตัว):</span>
                <span style="background:#090d16;border:1px solid #fbbf24;color:#fde68a;padding:2px 8px;border-radius:4px;font-weight:700;">1,000 เหรียญ</span>
              </div>
            </div>
          `
        },
        {
          badge: 'NEW UI · แถบสกิล 2 ชั้น (TAB 2/2) & ลากไอคอนสกิล',
          title: '🔥 กด TAB (2/2) ซ้อนแถบ 2 บนแถบ 1 + ออโต้สกิล 16 ช่อง & ลากสกิลใส่คีย์ลัด',
          caption: 'เมื่อกด TAB เป็น 2/2 แถบสกิลที่ 2 (2·Q ถึง 2·6) จะลอยซ้อนอยู่ด้านบนของแถบที่ 1 (Q ถึง 6) พร้อมออโต้สกิลครบทั้ง 2 แถบ และลากไอคอนสกิลจากหน้าต่าง [K] ลงมาใส่ช่องคีย์ลัดได้ทันที',
          img: 'assets/updates/ui_skill_drag_hotbar.jpg',
          mockupHtml: `
            <div style="background:#0f172a;border:1px solid #38bdf8;border-radius:8px;padding:8px;font-size:10px;color:#f1f5f9;">
              <div style="font-size:9.5px;color:#7dd3fc;font-weight:700;margin-bottom:4px;">✨ แถบที่ 2 ซ้อนด้านบนแถบที่ 1 เมื่อกด TAB (2/2) + AUTO ครบ 16 ช่อง:</div>
              <div style="display:flex;flex-direction:column;gap:4px;background:#020617;padding:6px;border-radius:6px;border:1px solid rgba(56,189,248,0.3);">
                <div style="display:flex;align-items:center;gap:4px;">
                  <span style="background:#7c3aed;color:#fff;font-weight:700;padding:2px 5px;border-radius:4px;font-size:9px;">แถบ 2</span>
                  <span style="background:#1e293b;border:1px solid #a855f7;color:#e9d5ff;padding:2px 6px;border-radius:4px;">2·Q <b style="color:#4ade80;">AUTO</b></span>
                  <span style="background:#1e293b;border:1px solid #a855f7;color:#e9d5ff;padding:2px 6px;border-radius:4px;">2·E <b style="color:#4ade80;">AUTO</b></span>
                  <span style="background:#1e293b;border:1px solid #a855f7;color:#e9d5ff;padding:2px 6px;border-radius:4px;">2·R <b style="color:#4ade80;">AUTO</b></span>
                  <span style="color:#94a3b8;font-size:9px;">... 2·6</span>
                </div>
                <div style="display:flex;align-items:center;gap:4px;">
                  <span style="background:#0284c7;color:#fff;font-weight:700;padding:2px 5px;border-radius:4px;font-size:9px;">แถบ 1</span>
                  <span style="background:#1e293b;border:1px solid #38bdf8;color:#bae6fd;padding:2px 6px;border-radius:4px;">Q <b style="color:#4ade80;">AUTO</b></span>
                  <span style="background:#1e293b;border:1px solid #38bdf8;color:#bae6fd;padding:2px 6px;border-radius:4px;">E <b style="color:#4ade80;">AUTO</b></span>
                  <span style="background:#1e293b;border:1px solid #38bdf8;color:#bae6fd;padding:2px 6px;border-radius:4px;">R <b style="color:#4ade80;">AUTO</b></span>
                  <span style="background:#059669;color:#fff;font-weight:700;padding:2px 6px;border-radius:4px;margin-left:auto;">TAB 2/2</span>
                </div>
              </div>
            </div>
          `
        },
        {
          badge: 'NEW UI · ออโต้ฟาร์ม [Z] + พระฮีลซอมบี้',
          title: '⚔️ หน้าต่างออโต้ฟาร์ม [Z] รองรับสกิลแถบ 1 + แถบ 2 และแสงเยียวยาใส่มอนธาตุมืด',
          caption: 'ติ๊กเลือกสกิลให้บอทกดออโต้ได้ครบทั้งแถบ 1 และแถบ 2 และหากเล่นอาชีพ Priest / Bishop แล้วติ๊กเปิดสกิล "แสงเยียวยา" บอทจะร่ายใส่มอนสเตอร์ธาตุมืด/ซอมบี้ที่เข้ามารอบตัวให้อัตโนมัติ',
          img: 'assets/updates/ui_autofarm_skills.png'
        }
      ],
      features: [
        '🎛️ **เมนูควบคุมบอทหน้า Manager 4 แท็บ & เมนูส่วนกลาง (เหมือนในเกม 100%)**: อัปเกรดหน้าต่างควบคุมบอทบนเว็บ Manager ทั้งแบบรายจอและปุ่ม **"🎛️ เมนูส่วนกลาง"** ให้มีครบทั้ง 4 แท็บ (`🚀 บอท & เควส`, `🧪 ระบบยา`, `🛒 ซื้อ/ขาย`, `⚙️ ตั้งค่า`) พร้อมช่องค้นหาแมพฟาร์มประจำ 46 แมพ, ตั้งค่าระบบต้มยา/ซื้อยา, ตั้งค่าคัดเกรดขายของ/ฝากคลัง/ฝากเงินเหลือติดตัว และตั้งค่าลดกราฟิกจุดสีครบทุกปุ่ม',
        '⚡ **โหมดเมนูส่วนกลางแบบไม่ทับค่าเดิม (เหมือน Aetheria)**: การเปิดหน้าต่างเมนูส่วนกลางหรือสลับแท็บไปมาจะไม่เขียนทับค่าของแต่ละจอ จนกว่าคุณจะกดปุ่มหรือติ๊กเปลี่ยนตัวเลือกตัวนั้น ระบบจึงจะส่งเฉพาะคำสั่งนั้นไปยังทุกจอที่ออนไลน์ทันที',
        '🔥 **Auto-Skill ครบทั้ง แถบ 1 และ แถบ 2 (รวม 16 ช่อง)**: เมื่อติ๊กเปิด **"🧠 Upgrade BOT AI"** ระบบออโต้สกิลของเกมจะปลดล็อกให้ใช้สกิลอัตโนมัติได้ครบทั้ง **แถบ 1 (`Q..6`)** และ **แถบ 2 (`2·Q..2·6`)** รวม 16 ช่องสกิล',
        '📑 **กด TAB (`2/2`) แสดงแถบสกิลที่ 2 ซ้อนด้านบนแถบที่ 1**: เมื่อกดปุ่ม `TAB` ให้เป็นสถานะ `2/2` แถบสกิลที่ 2 จะขึ้นมาซ้อนอยู่ด้านบนของแถบที่ 1 ทันที ทำให้มองเห็นคูลดาวน์และสถานะ `AUTO` ของทั้งสองแถบพร้อมกันโดยไม่ต้องสลับหน้าไปมา',
        '🖱️ **ลากไอคอนสกิล (`สกิล [K]`) ลงมาใส่ช่องคีย์ลัดได้ทันที**: ในหน้าต่าง **สกิล [K]** สามารถใช้เมาส์คลิกค้างที่ไอคอนสกิลหรือการ์ดสกิลแล้วลากลงมาวางที่ช่องคีย์ลัดด้านล่างได้เลย (วางได้ทั้งในแถบสกิลหน้า 1 / หน้า 2 ด้านล่างหน้าต่างสกิล และวางลงบนแถบคีย์ลัดหลักด้านล่างจอเกมโดยตรง)',
        '✨ **อาชีพ Priest / Bishop ใช้สกิล "แสงเยียวยา" โจมตีมอนสเตอร์ธาตุมืด/ซอมบี้รอบตัวอัตโนมัติ**: เมื่อเปิด **"🧠 Upgrade BOT AI"** และติ๊กเปิดออโต้สกิล **"แสงเยียวยา"** ไว้ เมื่อมีมอนสเตอร์ **ธาตุมืด / อมตะ (ซอมบี้, โครงกระดูก, ผีดิบ)** เดินเข้ามาในระยะรอบตัว บอทจะร่ายแสงเยียวยาอัดมอนสเตอร์รอบตัวทันทีเพื่อทำดาเมจหนักใส่เผ่าผีดิบ'
      ],
      fixes: [
        '🛠️ แก้ไขปัญหาลากไอคอนสกิลในหน้าต่างสกิล [K] ไม่ติดเมื่อหน้าต่างเกมมีการอัปเดตสถานะแบบเรียลไทม์ โดยเปลี่ยนเป็นระบบลากวางแบบเกาะติดเมาส์พร้อมไฮไลต์ช่องปลายทางชัดเจน',
        '🛠️ แก้ไขเมนูส่วนกลางบนหน้า Manager ไม่ให้เขียนทับค่าของแต่ละจอเมื่อแค่เปิดหน้าต่างหรือสลับแท็บ จะส่งคำสั่งเฉพาะตัวเลือกที่คุณกดเปลี่ยนจริงๆ เท่านั้น'
      ]
    },
    {
      version: 'v1.9.1',
      date: '2026-11-24',
      title: 'ปุ่มจัดปาร์ตี้ด้านหน้า Manager + ย้ายเข้าแชนแนลคนน้อยสุดอัตโนมัติ + เดินเควสพร้อมกันทั้งตี้',
      badge: 'PARTY & CHANNEL SYNC',
      uiPreviews: [
        {
          badge: 'NEW UI · ระบบปาร์ตี้หน้าแรก & แผนปาร์ตี้ 5 คน',
          title: '👑 ปุ่มจัดปาร์ตี้หน้าแรก + ตั้งค่าเซ็ตปาร์ตี้อัตโนมัติ (5 คน/ตี้)',
          caption: 'ตั้งค่าหัวตี้/ลูกตี้ด้วยรหัสแท็กตี้ (เช่น TEAM1) เพื่อให้บอทสร้างตี้ ดึงเข้าตี้ ย้ายแชนแนลไปแนลคนน้อยสุด และเดินเควส/เดินฟาร์มเกาะกลุ่มพร้อมกันอัตโนมัติ',
          img: 'assets/updates/ui_plan_party5.jpg'
        },
        {
          badge: 'NEW UI · หน้าต่างปาร์ตี้ในเกม',
          title: '🤝 หน้าต่างจัดปาร์ตี้อัตโนมัติ & ซิงค์แชนแนลเดียวกัน',
          caption: 'บอทจัดการสร้างปาร์ตี้และรับคนในทีมเข้าตี้อัตโนมัติ พร้อมย้ายไปแชนแนลเดียวกันให้ฟาร์มด้วยกันตลอดเวลา',
          img: 'assets/updates/ui_party_panel.jpg'
        }
      ],
      features: [
        '👑 **ปุ่ม "👑 ปาร์ตี้" บนแถบหน้าแรกของ Manager**: ย้ายปุ่มระบบจัดปาร์ตี้มาไว้ด้านหน้าสุดของหน้า Manager (ข้างปุ่มเมนูส่วนกลาง) เพื่อให้กดจับคู่หัวตี้-ลูกตี้ และเลือกโหมดเดินตามหัวตี้ได้ในคลิกเดียว',
        '🌐 **เลือกแชนแนล (Channel) คนน้อยสุดอัตโนมัติ & รวมตี้แนลเดียวกัน**: เมื่อตัวละครเข้าแมพฟาร์ม บอทจะสแกนหาแชนแนลที่มีผู้เล่นน้อยที่สุดเพื่อย้ายไปฟาร์มแบบไม่แย่งมอนกับคนอื่น และหากอยู่ในปาร์ตี้ สมาชิกทุกคนจะย้ายตามหัวตี้ไปยังแชนแนลเดียวกันอัตโนมัติ',
        '🤝 **เดินเควสพร้อมกันทั้งตี้ (Co-op Party Quest)**: เมื่อเปิด Smart Auto-Quest ร่วมกับระบบปาร์ตี้ บอทในตี้จะซิงค์เควสปัจจุบันของเพื่อนในทีมที่มีเลเวลเควสต่ำสุด แล้วเดินไปช่วยกันรุมตีมอนเควส/บอสเควสในแมพและแชนแนลเดียวกันจนเควสผ่านไปพร้อมกันทั้งปาร์ตี้'
      ],
      fixes: [
        '🛠️ แก้ไขปัญหาเมื่อเซิร์ฟเวอร์เต็มแล้วเกมเด้งกลับไปติดคิวที่หน้าเลือกตัวละคร (เช่น "เซิร์ฟเวอร์เต็ม · คิวที่ 75") โดยบอทจะรอจนคิวเข้าเกมเสร็จเอง ไม่กดปุ่มเข้าเล่นซ้ำจนคิวรีเซ็ตใหม่'
      ]
    },
    {
      version: 'v1.9.0',
      date: '2026-11-23',
      title: 'จัดลำดับกลับค่ายใหม่ (ต้มยาก่อน ➔ ขายของ ➔ ฝากคลัง) + ระบบฝากเงินเข้าคลังร่วม & เบิกเงินคลังมาต้มยา',
      badge: 'ECONOMY & VAULT',
      uiPreviews: [
        {
          badge: 'NEW UI · แท็บ 🛒 ซื้อ/ขาย & ระบบฝากเงินคลัง',
          title: '🛒 แท็บซื้อ/ขาย: คัดเกรดขายของ + Smart Lock + ฝากเงินเข้าคลังร่วม',
          caption: 'ตั้งค่าเกณฑ์น้ำหนักกลับค่าย แยกเกรดอุปกรณ์ที่จะขาย ล็อกของดีกว่าที่ใส่อยู่ (Smart Lock) และตั้งจำนวนเงินเหลือติดตัวเพื่อฝากส่วนเกินเข้าคลังร่วมอัตโนมัติ',
          img: 'assets/updates/ui_hud_sell_tab.jpg'
        }
      ],
      features: [
        '⚗️ **ลำดับกลับค่ายอัจฉริยะ (ต้มยาก่อนฝากคลัง)**: เมื่อบอทกลับค่ายแคมป์ บอทจะนำขยะมอนสเตอร์ในกระเป๋าไป **ต้มยา HP / Mana (ลดราคา 50%)** ให้ครบตามจำนวนเป้าหมายก่อนเป็นอันดับแรก จากนั้นจึงนำขยะและอุปกรณ์ส่วนเกินไปขายร้านลุงโกโก้ แวะซ่อมอุปกรณ์ที่ป๋าหมูหริ่ง แล้วจึงนำวัตถุดิบที่เหลือไปฝากเข้าคลังค่าย',
        '🏦 **ระบบฝากเงินเข้าคลังร่วมอัตโนมัติ (เหลือติดตัวตามกำหนด)**: ในแท็บ `🛒 ซื้อ/ขาย` เพิ่มตัวเลือก **"🏦 ฝากเงินเข้าคลัง (เหลือติดตัว)"** (ค่าเริ่มต้น `1,000` เหรียญ) เมื่อกลับเมืองมาต้มยาและขายของเสร็จทั้งหมดแล้ว บอทจะนำเงินส่วนเกินฝากเข้าคลังร่วมจนเหลือเงินติดตัวตามที่ผู้ใช้งานกำหนด',
        '💰 **เช็คและเบิกเงินจากคลังร่วมเมื่อเงินต้มยาไม่พอ**: หากถึงเวลาต้องต้มยาหรือซื้อยาแล้วเงินติดตัวมีไม่พอ บอทจะตรวจสอบยอดเงินในคลังร่วมและถอนออกมาเท่าที่ต้องใช้ต้มยาให้อัตโนมัติ'
      ],
      fixes: [
        '🛠️ แก้ไขปัญหาที่ผู้ใช้งานแจ้งว่าบอทชอบซื้อยาจากร้านทั้งที่ฟาร์มขยะมาตั้งนาน (ซึ่งเกิดจากบอทเผลอเอาขยะมอนไปฝากเข้าคลังค่ายก่อนต้มยา)'
      ]
    },
    {
      version: 'v1.8.9',
      date: '2026-11-23',
      title: 'โหมดลดกราฟิกจุดสี (Aetheria Lite) + แยกเมนูสคริปต์ 4 แท็บ + ปรับปรุงระบบ Auto-Login & สมัครไอดี',
      badge: 'PERFORMANCE & LOGIN',
      uiPreviews: [
        {
          badge: 'NEW UI · แท็บ ⚙️ ตั้งค่า & ลดกราฟิกจุดสี',
          title: '⚡ ตั้งค่าลดกราฟิกจุดสี (แบบ Aetheria) & ระบบ Auto-Login',
          caption: 'เลือกเปิด/ปิดการแสดงมอนสเตอร์เป็นจุดแดง, NPC เป็นจุดเขียว, ลบฉากพื้นหลัง, ลบเอฟเฟกต์สกิล, ซ่อนผู้เล่นอื่น และจำกัด FPS (15/20/30/60 FPS) ได้ตามต้องการ',
          img: 'assets/updates/ui_hud_settings_lite.jpg'
        }
      ],
      features: [
        '⚡ **ระบบลดกราฟิก & จุดสีประหยัดสเปค (แบบ Aetheria)**: ในแท็บ `⚙️ ตั้งค่า` สามารถเลือกแสดงมอนสเตอร์เป็น **"🔴 จุดแดง + ชื่อมอน"**, แสดง NPC เป็น **"🟢 จุดเขียว + ชื่อ NPC"**, ลบฉากพื้นหลัง/ต้นไม้/สิ่งปลูกสร้าง, ลบเอฟเฟกต์สกิล/เลขดาเมจ/เงา, ซ่อนผู้เล่นคนอื่น และตั้งจำกัดเฟรมเรต (`15 / 20 / 30 / 60 FPS`) เพื่อประหยัด CPU/GPU และ RAM สูงสุดเวลาเปิดบอทหลายจอ',
        '🔐 **ระบบ Auto-Login & สมัครไอดีอัจฉริยะ**: หากโปรไฟล์มีการใส่ ID และรหัสผ่านไว้แล้ว บอทจะกรอกเพื่อเข้าสู่ระบบตามปกตินั้นก่อนเสมอ จะไม่สุ่มสร้างไอดีใหม่ทับ ยกเว้นเกมแจ้งว่ายังไม่มีชื่อผู้ใช้นี้ในระบบ บอทจึงจะสมัครบัญชีใหม่โดยใช้อีเมลและรหัสผ่านเดิมที่คุณกรอกไว้ให้อัตโนมัติ'
      ],
      fixes: [
        '🛠️ แก้ไขปัญหาปิด Auto-Login ไว้แล้วแต่บอทยังกดเข้าเกมเลือกตัวละครให้เอง ตอนนี้เมื่อติ๊กปิด Auto-Login บอทจะหยุดรอที่หน้าเลือกตัวละครเพื่อให้ผู้ใช้งานกดสร้างตัวละครใหม่ได้อย่างอิสระ'
      ]
    },
    {
      version: 'v1.8.8',
      date: '2026-11-23',
      title: 'ระบบ Plan Builder ครบ 21 อาชีพ (รวมสายเชิดหุ่น & แผนปาร์ตี้ 5 คน) + แสดงเงื่อนไขสกิลที่ต้องอัปก่อน',
      badge: 'PLAN BUILDER & SKILLS',
      features: [
        '📜 **แผนสำเร็จรูปครบทุกอาชีพ + แผนปาร์ตี้ 5 คน**: เพิ่มแผนบอทสำเร็จรูปครบทุกคลาส (`นักรบ`, `นักเวท`, `นักธนู`, `โจร`, `นักบวช`, `นักเชิดหุ่น`) และแผนชุดพิเศษ **[ตี้ 5 คน · ช่อง 1–5]** (`หัวตี้แทงค์กางโล่`, `ดาเมจหมู่ AOE`, `นักธนูยิงไกล`, `พระซัพฮีลตี้`, `นักกวีบัฟตี้`) ที่เซ็ตรหัสตี้และลำดับสเตตัส/สกิลมาให้พร้อมใช้งานทันที',
        '🔒 **แสดงเงื่อนไขการปลดล็อกสกิลใน Plan Builder**: ในหน้าต่างจัดการสกิล (`Skill Build`) จะแสดงป้ายบอกชัดเจนว่าแต่ละสกิลต้องอัปสกิลไหนถึงเลเวลเท่าไหร่ก่อนจึงจะเปิดใช้งานได้ และหากผู้ใช้งานกดเพิ่มสกิลขั้นสูง ระบบจะช่วยเติมสกิลทางผ่านที่จำเป็นให้อัตโนมัติ'
      ],
      fixes: [
        '🛠️ แก้ไขการอัปสเตตัสและสกิลตามแผนให้ตรวจสอบแต้มคงเหลือและเงื่อนไขเลเวลอาชีพ (Class 1 / Class 2 / Class 3) อย่างถูกต้อง'
      ]
    }
  ];

  const STORAGE_KEY_SEEN_VER = 'pmheenc_seen_update_log_ver';

  function escapeHtml(str) {
    return String(str || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function formatUpdateText(text) {
    return escapeHtml(text)
      .replace(/\*\*(.+?)\*\*/g, '<strong style="color:#f8fafc;">$1</strong>')
      .replace(/`([^`]+)`/g, '<code style="background:rgba(56,189,248,0.14);color:#7dd3fc;padding:1px 5px;border-radius:4px;font-size:11px;">$1</code>');
  }

  function getLatestLog() {
    return UPDATE_LOGS[0] || null;
  }

  function isLatestSeen() {
    const latest = getLatestLog();
    if (!latest) return true;
    try {
      return localStorage.getItem(STORAGE_KEY_SEEN_VER) === latest.version;
    } catch (e) {
      return false;
    }
  }

  function markLatestSeen() {
    const latest = getLatestLog();
    if (!latest) return;
    try {
      localStorage.setItem(STORAGE_KEY_SEEN_VER, latest.version);
    } catch (e) {}
    updateHeaderBadge();
  }

  function injectStyles() {
    if (document.getElementById('pmhee-update-log-styles')) return;
    const style = document.createElement('style');
    style.id = 'pmhee-update-log-styles';
    style.textContent = `
      #btn-update-log {
        position: relative;
        background: linear-gradient(135deg, rgba(14, 165, 233, 0.2), rgba(168, 85, 247, 0.14));
        border: 1px solid rgba(56, 189, 248, 0.5);
        color: #e0f2fe;
        font-weight: 600;
        display: inline-flex;
        align-items: center;
        gap: 6px;
        transition: all 0.2s ease;
      }
      #btn-update-log:hover {
        background: linear-gradient(135deg, rgba(14, 165, 233, 0.34), rgba(168, 85, 247, 0.24));
        border-color: #7dd3fc;
        box-shadow: 0 0 14px rgba(56, 189, 248, 0.35);
      }
      #btn-update-log .ulog-ver-pill {
        background: rgba(56, 189, 248, 0.22);
        color: #7dd3fc;
        border: 1px solid rgba(56, 189, 248, 0.45);
        padding: 1px 7px;
        border-radius: 999px;
        font-size: 10.5px;
        font-weight: 700;
      }
      .ulog-new-dot {
        background: #ef4444;
        color: #fff;
        font-size: 9px;
        font-weight: 800;
        padding: 1px 5px;
        border-radius: 999px;
        box-shadow: 0 0 8px rgba(239, 68, 68, 0.85);
        animation: ulogPulse 1.6s infinite;
      }
      @keyframes ulogPulse {
        0%, 100% { transform: scale(1); opacity: 1; }
        50% { transform: scale(1.1); opacity: 0.82; }
      }
      #pmhee-update-notify-card {
        position: fixed;
        right: 20px;
        bottom: 20px;
        width: 460px;
        max-width: calc(100vw - 28px);
        max-height: 84vh;
        overflow-y: auto;
        z-index: 99990;
        background: linear-gradient(155deg, #0b1329 0%, #171233 100%);
        border: 1.5px solid rgba(56, 189, 248, 0.65);
        border-radius: 14px;
        padding: 15px 17px;
        color: #f8fafc;
        box-shadow: 0 22px 55px rgba(0, 0, 0, 0.88), 0 0 28px rgba(14, 165, 233, 0.28);
        font-family: 'Prompt', 'IBM Plex Sans Thai', 'Segoe UI', sans-serif;
        animation: ulogSlideIn 0.28s cubic-bezier(0.16, 1, 0.3, 1);
      }
      @keyframes ulogSlideIn {
        from { transform: translateY(22px); opacity: 0; }
        to { transform: translateY(0); opacity: 1; }
      }
      .ulog-section-box {
        background: rgba(9, 13, 24, 0.68);
        border: 1px solid rgba(255, 255, 255, 0.08);
        border-radius: 9px;
        padding: 10px 12px;
        margin-top: 8px;
      }
      .ulog-section-title {
        font-size: 11.5px;
        font-weight: 700;
        margin-bottom: 6px;
        display: flex;
        align-items: center;
        gap: 6px;
      }
      .ulog-list {
        margin: 0;
        padding-left: 17px;
        display: flex;
        flex-direction: column;
        gap: 5px;
        font-size: 11.5px;
        line-height: 1.55;
        color: #e2e8f0;
      }
      .ulog-history-card {
        background: rgba(15, 23, 42, 0.72);
        border: 1px solid rgba(255, 255, 255, 0.1);
        border-radius: 11px;
        padding: 14px 16px;
        display: flex;
        flex-direction: column;
        gap: 8px;
      }
      .ulog-history-card.latest {
        border-color: rgba(56, 189, 248, 0.55);
        background: linear-gradient(145deg, rgba(14, 116, 144, 0.18), rgba(15, 23, 42, 0.92));
      }
    `;
    document.head.appendChild(style);
  }

  function updateHeaderBadge() {
    const dot = document.getElementById('update-log-unread-dot');
    if (!dot) return;
    dot.style.display = isLatestSeen() ? 'none' : 'inline-block';
  }

  function openUpdateImageLightbox(src, title, caption) {
    let lb = document.getElementById('pmhee-update-image-lightbox');
    if (!lb) {
      lb = document.createElement('div');
      lb.id = 'pmhee-update-image-lightbox';
      lb.style.cssText = 'position:fixed;inset:0;z-index:2147483646;background:rgba(2,6,23,0.9);backdrop-filter:blur(6px);display:flex;align-items:center;justify-content:center;padding:24px;';
      lb.onclick = (e) => {
        if (e.target === lb || e.target.closest('#pmhee-lb-close')) {
          lb.style.display = 'none';
        }
      };
      document.body.appendChild(lb);
    }
    lb.innerHTML = `
      <div style="max-width:92vw;max-height:90vh;background:#0f172a;border:1.5px solid rgba(56,189,248,0.55);border-radius:14px;padding:14px 16px;display:flex;flex-direction:column;gap:10px;box-shadow:0 25px 60px rgba(0,0,0,0.9);">
        <div style="display:flex;justify-content:space-between;align-items:center;gap:12px;">
          <div>
            <div style="font-size:14.5px;font-weight:700;color:#38bdf8;">${escapeHtml(title || 'ภาพตัวอย่าง UI ใหม่')}</div>
            ${caption ? `<div style="font-size:12px;color:#cbd5e1;margin-top:2px;">${escapeHtml(caption)}</div>` : ''}
          </div>
          <button type="button" id="pmhee-lb-close" style="background:rgba(239,68,68,0.2);border:1px solid rgba(248,113,113,0.5);color:#fca5a5;border-radius:8px;padding:4px 10px;font-size:12.5px;font-weight:700;cursor:pointer;">✕ ปิดภาพ</button>
        </div>
        <div style="overflow:auto;display:flex;justify-content:center;align-items:center;background:#020617;border-radius:10px;padding:8px;">
          <img src="${escapeHtml(src)}" alt="${escapeHtml(title || '')}" style="max-width:86vw;max-height:74vh;object-fit:contain;border-radius:8px;">
        </div>
      </div>
    `;
    lb.style.display = 'flex';
  }
  window.openUpdateImageLightbox = openUpdateImageLightbox;

  function renderUiPreviewsGalleryHtml(entry, compact = false) {
    if (!Array.isArray(entry?.uiPreviews) || entry.uiPreviews.length === 0) return '';
    return `
      <div class="ulog-section-box" style="border-color: rgba(56, 189, 248, 0.4); background: rgba(14, 165, 233, 0.08);">
        <div class="ulog-section-title" style="color: #38bdf8; justify-content: space-between; flex-wrap: wrap;">
          <span>🖼️ ภาพประกอบ UI ที่ถูกสร้าง/อัปเดตใหม่ (${entry.uiPreviews.length} รายการ)</span>
          <span style="font-size: 10px; color: #94a3b8; font-weight: 500;">🔍 คลิกที่ภาพเพื่อขยายดูเต็มจอ</span>
        </div>
        <div style="display: grid; grid-template-columns: ${compact ? '1fr' : 'repeat(auto-fit, minmax(230px, 1fr))'}; gap: 10px;">
          ${entry.uiPreviews.map((pv) => `
            <div style="background: rgba(2, 6, 23, 0.82); border: 1px solid rgba(148, 163, 184, 0.25); border-radius: 9px; padding: 9px; display: flex; flex-direction: column; gap: 7px;">
              <div>
                <span style="font-size: 9.5px; font-weight: 800; color: #fde047; background: rgba(234, 179, 8, 0.16); border: 1px solid rgba(250, 204, 21, 0.42); padding: 1px 7px; border-radius: 999px;">
                  ${escapeHtml(pv.badge || 'NEW UI')}
                </span>
              </div>
              <div style="font-size: 12px; font-weight: 700; color: #e0f2fe; line-height: 1.35;">
                ${escapeHtml(pv.title || '')}
              </div>
              ${pv.mockupHtml ? `<div>${pv.mockupHtml}</div>` : ''}
              ${pv.img ? `
                <div onclick="openUpdateImageLightbox('${escapeHtml(pv.img)}', '${escapeHtml(pv.title || '')}', '${escapeHtml(pv.caption || '')}')"
                     title="คลิกเพื่อขยายดูภาพขนาดเต็ม"
                     style="position: relative; cursor: zoom-in; border-radius: 7px; overflow: hidden; border: 1px solid rgba(56, 189, 248, 0.38); background: #020617; max-height: ${compact ? '170px' : '210px'}; display: flex; align-items: center; justify-content: center;">
                  <img src="${escapeHtml(pv.img)}" alt="${escapeHtml(pv.title || '')}" loading="lazy"
                       style="width: 100%; max-height: ${compact ? '170px' : '210px'}; object-fit: cover; object-position: top center; display: block; transition: transform 0.2s ease;"
                       onmouseover="this.style.transform='scale(1.03)'" onmouseout="this.style.transform='scale(1)'">
                  <span style="position: absolute; right: 6px; bottom: 6px; background: rgba(15, 23, 42, 0.9); border: 1px solid rgba(56, 189, 248, 0.55); color: #7dd3fc; font-size: 9.5px; font-weight: 700; padding: 2px 7px; border-radius: 5px;">🔍 คลิกขยายภาพ</span>
                </div>
              ` : ''}
              ${pv.caption ? `
                <div style="font-size: 11px; color: #cbd5e1; line-height: 1.45;">
                  ${escapeHtml(pv.caption)}
                </div>
              ` : ''}
            </div>
          `).join('')}
        </div>
      </div>
    `;
  }

  function renderLogSectionsHtml(entry, { compact = false } = {}) {
    const features = Array.isArray(entry?.features) ? entry.features : [];
    const fixes = Array.isArray(entry?.fixes) ? entry.fixes : [];
    let html = renderUiPreviewsGalleryHtml(entry, compact);

    if (features.length > 0) {
      html += `
        <div class="ulog-section-box" style="border-color: rgba(52, 211, 153, 0.28);">
          <div class="ulog-section-title" style="color: #34d399;">✨ ทำอะไรได้บ้าง (ฟีเจอร์ & ความสามารถใหม่)</div>
          <ul class="ulog-list">
            ${features.map(item => `<li>${formatUpdateText(item)}</li>`).join('')}
          </ul>
        </div>
      `;
    }
    if (fixes.length > 0) {
      html += `
        <div class="ulog-section-box" style="border-color: rgba(56, 189, 248, 0.28);">
          <div class="ulog-section-title" style="color: #38bdf8;">🛠️ แก้อะไรบ้าง (ปรับปรุง & แก้ไขบั๊ก)</div>
          <ul class="ulog-list">
            ${fixes.map(item => `<li>${formatUpdateText(item)}</li>`).join('')}
          </ul>
        </div>
      `;
    }
    return html;
  }

  function openUpdateLogModal() {
    markLatestSeen();
    dismissNotifyCard();
    let modal = document.getElementById('modal-update-log');
    if (!modal) {
      modal = document.createElement('div');
      modal.id = 'modal-update-log';
      modal.className = 'modal-overlay modal';
      modal.style.cssText = 'display: none; align-items: center; justify-content: center; position: fixed; inset: 0; background: rgba(2, 6, 23, 0.84); z-index: 99999; backdrop-filter: blur(5px);';
      modal.innerHTML = `
        <div class="modal-content" style="background: #0b1329; border: 1.5px solid rgba(56, 189, 248, 0.5); border-radius: 14px; width: 780px; max-width: 95vw; max-height: 88vh; display: flex; flex-direction: column; box-shadow: 0 25px 70px rgba(0, 0, 0, 0.95), 0 0 35px rgba(14, 165, 233, 0.22); color: #f8fafc; padding: 20px 22px; font-family: inherit;">
          <div style="display: flex; justify-content: space-between; align-items: center; border-bottom: 1px solid rgba(255, 255, 255, 0.08); padding-bottom: 12px; margin-bottom: 14px; flex-shrink: 0;">
            <div style="display: flex; align-items: center; gap: 10px;">
              <div style="width: 38px; height: 38px; border-radius: 10px; background: rgba(14, 165, 233, 0.2); border: 1px solid rgba(56, 189, 248, 0.45); display: flex; align-items: center; justify-content: center; font-size: 20px;">
                🌙
              </div>
              <div>
                <h3 style="margin: 0; font-size: 16.5px; font-weight: 700; color: #f8fafc; display: flex; align-items: center; gap: 8px; flex-wrap: wrap;">
                  <span>รายการอัปเดตระบบ Nightcamp (Update Log)</span>
                  <span style="font-size: 11px; background: rgba(14, 165, 233, 0.22); color: #7dd3fc; padding: 2px 8px; border-radius: 999px; border: 1px solid rgba(56, 189, 248, 0.45); font-weight: 600;">PmheeNC · Nightcamp</span>
                </h3>
                <div style="font-size: 11.5px; color: #94a3b8; margin-top: 2px;">สรุปความสามารถใหม่ ภาพประกอบ UI ใหม่ และรายการแก้ไขบั๊กในแต่ละเวอร์ชัน</div>
              </div>
            </div>
            <button type="button" id="btn-update-log-close" style="background: transparent; border: none; color: #94a3b8; font-size: 20px; cursor: pointer; padding: 0 4px; font-weight: bold;">✕</button>
          </div>

          <div id="update-log-history-list" style="flex: 1; overflow-y: auto; display: flex; flex-direction: column; gap: 12px; padding-right: 4px;"></div>

          <div style="display: flex; justify-content: space-between; align-items: center; margin-top: 14px; padding-top: 10px; border-top: 1px solid rgba(255, 255, 255, 0.08); flex-shrink: 0;">
            <span style="font-size: 11px; color: #94a3b8;">💡 คลิกที่ภาพตัวอย่าง UI ในแต่ละเวอร์ชันเพื่อขยายดูภาพขนาดเต็มได้</span>
            <button type="button" id="btn-update-log-ok" class="btn btn-primary" style="font-size: 12px; padding: 6px 20px; background: #0284c7; border-color: #38bdf8; font-weight: 600;">รับทราบ / ปิดหน้าต่าง</button>
          </div>
        </div>
      `;
      document.body.appendChild(modal);

      modal.querySelector('#btn-update-log-close').addEventListener('click', () => {
        modal.style.display = 'none';
      });
      modal.querySelector('#btn-update-log-ok').addEventListener('click', () => {
        modal.style.display = 'none';
      });
      modal.addEventListener('click', (e) => {
        if (e.target === modal) modal.style.display = 'none';
      });
    }

    const listEl = modal.querySelector('#update-log-history-list');
    if (listEl) {
      listEl.innerHTML = UPDATE_LOGS.map((entry, idx) => `
        <div class="ulog-history-card ${idx === 0 ? 'latest' : ''}">
          <div style="display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 6px; margin-bottom: 4px;">
            <div style="display: flex; align-items: center; gap: 8px; flex-wrap: wrap;">
              <span style="font-size: 13.5px; font-weight: 800; color: #e0f2fe; background: rgba(14, 165, 233, 0.25); border: 1px solid rgba(56, 189, 248, 0.5); padding: 2px 9px; border-radius: 999px;">${escapeHtml(entry.version)}</span>
              ${idx === 0 ? '<span style="font-size: 10.5px; font-weight: 700; background: rgba(16, 185, 129, 0.2); color: #34d399; border: 1px solid rgba(52, 211, 153, 0.4); padding: 1px 7px; border-radius: 999px;">เวอร์ชันล่าสุด</span>' : ''}
              ${entry.badge ? `<span style="font-size: 10px; font-weight: 700; background: rgba(245, 158, 11, 0.18); color: #fbbf24; border: 1px solid rgba(251, 191, 36, 0.42); padding: 1px 7px; border-radius: 999px;">${escapeHtml(entry.badge)}</span>` : ''}
              <span style="font-size: 13px; font-weight: 700; color: #f8fafc;">${escapeHtml(entry.title || '')}</span>
            </div>
            <span style="font-size: 11px; color: #94a3b8;">📅 ${escapeHtml(entry.date || '')}</span>
          </div>
          ${renderLogSectionsHtml(entry, { compact: false })}
        </div>
      `).join('');
    }

    modal.style.display = 'flex';
  }

  function dismissNotifyCard() {
    const card = document.getElementById('pmhee-update-notify-card');
    if (card) card.remove();
  }

  function showNotifyCardIfNeeded() {
    const latest = getLatestLog();
    if (!latest || isLatestSeen()) return;
    if (document.getElementById('pmhee-update-notify-card')) return;

    const card = document.createElement('div');
    card.id = 'pmhee-update-notify-card';
    card.innerHTML = `
      <div style="display: flex; justify-content: space-between; align-items: flex-start; gap: 8px; margin-bottom: 6px;">
        <div style="display: flex; align-items: center; gap: 8px;">
          <span style="font-size: 20px;">🌙</span>
          <div>
            <div style="display: flex; align-items: center; gap: 6px; flex-wrap: wrap;">
              <span style="font-size: 13.5px; font-weight: 800; color: #f8fafc;">อัปเดตใหม่ Nightcamp ${escapeHtml(latest.version)}</span>
              <span class="ulog-new-dot">NEW</span>
            </div>
            <div style="font-size: 11.5px; color: #7dd3fc; font-weight: 600; margin-top: 1px;">${escapeHtml(latest.title || '')}</div>
          </div>
        </div>
        <button type="button" id="btn-ulog-notify-dismiss" title="ปิดแจ้งเตือน" style="background: transparent; border: none; color: #94a3b8; font-size: 16px; cursor: pointer; padding: 0 4px;">✕</button>
      </div>

      ${renderLogSectionsHtml(latest, { compact: true })}

      <div style="display: flex; justify-content: flex-end; gap: 8px; margin-top: 12px; padding-top: 8px; border-top: 1px solid rgba(255, 255, 255, 0.08);">
        <button type="button" id="btn-ulog-notify-all" class="btn btn-secondary btn-sm" style="font-size: 11.5px; padding: 5px 11px;">🖼️ ดูรายละเอียด & ภาพ UI ทั้งหมด</button>
        <button type="button" id="btn-ulog-notify-ack" class="btn btn-primary btn-sm" style="font-size: 11.5px; padding: 5px 14px; background: #0284c7; border-color: #38bdf8; font-weight: 700;">✅ รับทราบ</button>
      </div>
    `;
    document.body.appendChild(card);

    card.querySelector('#btn-ulog-notify-dismiss').addEventListener('click', () => {
      markLatestSeen();
      dismissNotifyCard();
    });
    card.querySelector('#btn-ulog-notify-ack').addEventListener('click', () => {
      markLatestSeen();
      dismissNotifyCard();
    });
    card.querySelector('#btn-ulog-notify-all').addEventListener('click', () => {
      openUpdateLogModal();
    });
  }

  function initUpdateLogUI() {
    injectStyles();
    const latest = getLatestLog();
    if (!latest) return;

    const headerActions = document.querySelector('.header-actions');
    if (headerActions && !document.getElementById('btn-update-log')) {
      const btn = document.createElement('button');
      btn.id = 'btn-update-log';
      btn.className = 'btn';
      btn.title = 'ดูรายการอัปเดตระบบ Nightcamp (Update Log & ภาพประกอบ UI ใหม่)';
      btn.innerHTML = `
        <span class="icon" style="font-size: 14px;">🔔</span>
        <span>Update Log</span>
        <span class="ulog-ver-pill">${escapeHtml(latest.version)}</span>
        <span id="update-log-unread-dot" class="ulog-new-dot" style="display: ${isLatestSeen() ? 'none' : 'inline-block'};">ใหม่!</span>
      `;
      btn.addEventListener('click', openUpdateLogModal);

      const refreshBtn = document.getElementById('btn-refresh');
      if (refreshBtn && refreshBtn.parentNode === headerActions) {
        headerActions.insertBefore(btn, refreshBtn);
      } else {
        headerActions.appendChild(btn);
      }
    }

    if (!window.__PM_REMOTE_MODE__) setTimeout(showNotifyCardIfNeeded, 1100);
  }

  window.openUpdateLogModal = openUpdateLogModal;

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initUpdateLogUI);
  } else {
    initUpdateLogUI();
  }
})();
