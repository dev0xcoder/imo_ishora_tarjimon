# O‘zbek imo-ishora tilini tarjima qiluvchi AI Web Platforma

Kar va gapirish imkoniyati cheklangan yurtdoshlarimiz hamda barcha insonlar o‘rtasida ikki tomonlama muloqotni osonlashtiruvchi, sun’iy intellektga asoslangan web platforma.

Sayt to‘liq **o‘zbek tilida** ishlaydi va **faqat haqiqiy o‘zbek imo-ishora tili** uchun mo‘ljallangan — ASL yoki boshqa xorijiy imo-ishora tillarini o‘zbek tili o‘rnida ishlatmaydi va lug‘atda bo‘lmagan so‘zlar uchun soxta animatsiya ko‘rsatmaydi.

---

## 1. Loyiha arxitekturasi

```
imo-ishora-tarjimon/
├── backend/                     # Python FastAPI serveri
│   ├── app/
│   │   ├── main.py              # FastAPI ilovasi, CORS, GZip
│   │   ├── config.py            # Muhit o‘zgaruvchilari va sozlamalar
│   │   ├── db.py                # SQLite ma’lumotlar bazasi (signs, samples, history)
│   │   ├── schemas.py           # Pydantic API sxemalari
│   │   ├── routers/
│   │   │   ├── signs.py         # Lug‘at, namunalar va 3D avatar animatsiya API
│   │   │   └── translate.py     # Tanib olish, matn tarjimasi, TTS, tarix, eksport/import
│   │   └── services/
│   │       ├── features.py      # 157 o‘lchamli holistik xususiyat vektori (qo‘l+tana+yuz)
│   │       ├── recognizer.py    # Holistik kNN + noma’lum imo-ishorani aniqlash + LOO baholash
│   │       ├── torch_recognizer.py # Katta dataset uchun PyTorch BiGRU ulagichi
│   │       ├── uzbek_text.py    # O‘zbek NLP: lotin/kirill, apostroflar, morfologik o‘zak, daktil
│   │       ├── text_to_sign.py  # Ibora -> o‘zak -> daktil -> noma’lum so‘z tahlili
│   │       └── tts_service.py   # O‘zbek neyron Text-to-Speech (Madina / Sardor ovozlari)
│   ├── tests/test_api.py        # Avtomatlashtirilgan API va NLP testlari
│   └── requirements.txt
├── frontend/                    # React 18 + Vite + Tailwind CSS + Three.js + MediaPipe
│   ├── public/mediapipe/        # Lokal WASM va Hand/Pose/Face task modellari
│   ├── src/
│   │   ├── api/client.js        # Backend REST mijoz
│   │   ├── lib/
│   │   │   ├── mediapipe.js     # MediaPipe Hand + Pose + Face Landmarker (GPU/CPU)
│   │   │   ├── landmarks.js     # 2 qo‘l (21×2), tana (9), yuz blendshape (14), bosh (3)
│   │   │   ├── segmenter.js     # Real vaqt oqimidan imo-ishora chegaralarini ajratish
│   │   │   ├── drawing.js       # Kamera ustida jonli skelet chizish
│   │   │   └── speech.js        # Server neyron TTS + Web Speech API zaxirasi
│   │   ├── avatar/
│   │   │   ├── skeleton.js      # Landmark yozuvlarini 3D avatar fazosiga o‘tkazish va tekislash
│   │   │   ├── TimelinePlayer.js# Boshlash, to‘xtatish, qayta ko‘rish, tezlik (0.5x–2x)
│   │   │   └── AvatarScene.js   # Three.js 3D inson avatari (qo‘l, barmoq, tana, yuz ifodasi)
│   │   ├── pages/
│   │   │   ├── HomePage.jsx            # Bosh sahifa
│   │   │   ├── CameraTranslatePage.jsx # 1-yo‘nalish: Kamera -> O‘zbek matni + Ovoz
│   │   │   ├── TextToSignPage.jsx      # 2-yo‘nalish: O‘zbek matni -> 3D Avatar
│   │   │   ├── DictionaryPage.jsx      # Yangi imo-ishoralar yozish va AI o‘qitish studiyasi
│   │   │   └── AboutPage.jsx           # Biz haqimizda
│   │   └── components/          # Layout, CameraStage, AvatarCanvas, HistoryDrawer
│   └── src/__tests__/           # Vitest modul testlari
├── ml/                          # Katta dataset uchun chuqur o‘qitish (PyTorch)
│   ├── ml_models.py             # BiGRU + Temporal Attention arxitekturasi
│   └── train_sequence_model.py  # SQLite bazadan seq_model.pt o‘qitish skripti
└── start-windows.bat            # Bir bosishda ishga tushirish (Windows)
```

---

## 2. Ishga tushirish bo‘yicha ko‘rsatma

### Tezkor ishga tushirish (Windows — faqat bitta oyna, to‘liq avtomatik)
`start-windows.bat` faylini ikki marta bosing (yoki `python run.py` buyrug‘ini bering):
1. Kompyuterda Python yoki Node.js o‘rnatilmagan bo‘lsa ham ularni avtomatik topadi yoki yuklab oladi;
2. `backend/.venv` yaratib barcha Python paketlarini (`fastapi`, `uvicorn`, `numpy`, `edge-tts`), `frontend/node_modules` va MediaPipe WASM/AI modellarini avtomatik o‘rnatadi (keyingi safar o‘rnatilganini tekshirib 2 soniyada ochiladi);
3. **Faqat bitta terminal oynasi** ichida ham Backend (`http://127.0.0.1:8000`), ham Frontend (`http://localhost:5173`) serverlarini birga ishga tushirib, brauzerni avtomatik ochadi. Oynani yopganingizda (`X` yoki `Ctrl+C`) ikkala server ham toza to‘xtaydi.

### Qo‘lda ishga tushirish

**1-terminal — Backend (FastAPI):**
```powershell
cd backend
pip install -r requirements.txt
python -m uvicorn app.main:app --reload --port 8000
```

**2-terminal — Frontend (React + Vite):**
```powershell
cd frontend
npm install
npm run setup:mediapipe
npm run dev
```
Brauzerda `http://localhost:5173` manzilini oching.

---

## 3. O‘rnatilgan O‘zbek imo-ishora tili dataseti (119 ta ishora tayyor!)

Platforma birinchi marta ishga tushirilgandayoq (`backend/app/seed_data/uzsl_seed.json.gz` orqali) **119 ta haqiqiy o‘zbek imo-ishorasi va 618 ta namuna** bilan tayyor o‘qitilgan holda ochiladi:

1. **UzSLR-50 dinamik video imo-ishoralari (`akkomron/uzslr-isolated-dynamic`):**
   - 50 ta real o‘zbek imo-ishorasi (*Assalomu alaykum, Iltimos, Yordam, Javob, Maktab, Kitob, Bozor, Restoran, Mehmonxona, Metro, Poyezd, Televizor, Internet, Musiqa, Futbol, Eshik, Ochish, Yopish, Qidirish, Turish, Birga, Mehribon, Toza, Kichik, Ovqat tayyorlash, Stakan, Sovun, Bahor, Qish, Yomg‘ir, Qor* va boshqalar).
2. **Kundalik muloqot so‘zlari, savol olmoshlari va sonlar (`UzbOI / imo-ishora.uz`):**
   - 40 ta ko‘p ishlatiladigan so‘z va raqamlar (*Salom, Rahmat, Kechirasiz, Xayr, Ha, Yo‘q, Yaxshi, Yomon, Men, Siz, Tushundim, Tushunmadim, Ism, Do‘st, Oila, Uy, Suv, Ovqat, Shifokor, Og‘riq, Telefon, Ish, Sevaman, Bugun, Ertaga, Nima, Qayerda, Qanday, Qachon, Kim* hamda *1–10 sonlari*).
3. **O‘zbek daktil alifbosi (`Mrkomiljon/uzbek-sign-language` MediaPipe dataseti + o‘zbek harflari):**
   - O‘zbek lotin alifbosining **barcha 29 ta harfi** (`A–Z, O‘, G‘, Sh, Ch, Ng`). Kamera sahifasida ham **«So‘z va iboralar»**, ham **«Daktil — harflab»** rejimi mavjud; Matndan 3D avatarga o‘girishda esa har qanday ism va notanish o‘zbek so‘zi 100% daktil alifbosida harflab ko‘rsatiladi.
4. **Yangi imo-ishoralar qo‘shish (`/lugat`) va PyTorch BiGRU (`ml/`):**
   - Qo‘shimcha imo-ishoralarni kamera orqali yozib qo‘shish, JSON eksport/import qilish va katta korpus uchun `python ml/train_sequence_model.py` orqali **BiGRU + Attention** modelini o‘qitish imkoniyati mavjud.

3. **O‘zbekcha Text-to-Speech (Ovoz chiqarish):**
   - Backend `edge-tts` orqali Microsoft neyron o‘zbek ovozlaridan (`uz-UZ-MadinaNeural` va `uz-UZ-SardorNeural`) foydalanadi (internet aloqasi kerak). Internet bo‘lmaganda frontend avtomatik ravishda brauzerning ichki `Web Speech API` (`uz-UZ`) tizimiga o‘tadi.
   - Istasangiz `backend/app/services/tts_service.py` ichidagi `synthesize()` funksiyasiga **Uzbekvoice.ai** yoki **Aisha AI** API kalitini ulashingiz mumkin.
