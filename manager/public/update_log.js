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
