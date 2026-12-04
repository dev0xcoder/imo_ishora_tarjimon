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

## 3. Dataset, AI Model va tashqi API talablari

1. **O‘zbek imo-ishora tili dataseti (`Lug‘at va o‘qitish` sahifasi — `/lugat`):**
   - Ochiq internetda tayyor, tasdiqlangan O‘zbek imo-ishora tili (UzSL) 3D-landmark dataseti mavjud bo‘lmagani va xorijiy (ASL/RSL) datasetlarni o‘zbek tili deb ko‘rsatish qat’iyan man etilgani sababli, platforma ichida **to‘liq dataset yig‘ish va model o‘qitish studiyasi** yaratilgan.
   - O‘zbekiston karlar jamiyati mutaxassisi yoki surdotarjimon `/lugat` sahifasiga kirib, har bir o‘zbek so‘zi uchun kamera qarshisida 5–10 tadan namuna yozib oladi.
   - Har bir namuna saqlanganda **Holistik kNN** modeli soniya ulushida avtomatik qayta o‘qitiladi va shu zahoti ham **1-yo‘nalishda (Kamera → Matn)** taniy boshlaydi, ham **2-yo‘nalishda (Matn → 3D Avatar)** haqiqiy o‘zbek imo-ishorasi sifatida ko‘rsatiladi.
   - Yig‘ilgan bazani `/api/dataset/export` (`Dataset eksport (JSON)`) orqali saqlab olish va boshqa serverlarga import qilish mumkin.

2. **Katta milliy dataset uchun chuqur neyron tarmoq (`ml/`):**
   - Lug‘at yuzlab so‘z va minglab namunalarga yetganda `PyTorch` o‘rnatib (`pip install torch`), `python ml/train_sequence_model.py --epochs 80` buyrug‘ini ishga tushiring.
   - So‘ngra backendni `IMO_RECOGNIZER=torch` muhit o‘zgaruvchisi bilan ishga tushirsangiz, server avtomatik ravishda ikki yo‘nalishli **BiGRU + Temporal Attention** neyron tarmog‘iga o‘tadi.

3. **O‘zbekcha Text-to-Speech (Ovoz chiqarish):**
   - Backend `edge-tts` orqali Microsoft neyron o‘zbek ovozlaridan (`uz-UZ-MadinaNeural` va `uz-UZ-SardorNeural`) foydalanadi (internet aloqasi kerak). Internet bo‘lmaganda frontend avtomatik ravishda brauzerning ichki `Web Speech API` (`uz-UZ`) tizimiga o‘tadi.
   - Istasangiz `backend/app/services/tts_service.py` ichidagi `synthesize()` funksiyasiga **Uzbekvoice.ai** yoki **Aisha AI** API kalitini ulashingiz mumkin.
