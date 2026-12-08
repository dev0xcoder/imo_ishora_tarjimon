// «Imo-ishoralarni o‘rganish» bo‘limining 7 kategoriyali o‘quv dasturi.
// Muhim tamoyil: faqat haqiqiy O‘zbek imo-ishora tili (UzSLR-50, UzbOI, Mrkomiljon) bazasida mavjud
// yozuvlar 3D avatarda ijro etiladi. Hali yozilmagan so‘zlar uchun soxta animatsiya yaratilmaydi —
// ular halol belgilanadi va /lugat sahifasida yozib qo‘shilishi bilan avtomatik faollashadi.

const APOSTROPHES_RE = /[ʻʼ‘’`´'ʹ′]/g

export function normalizeSignKey(text = '') {
  return String(text)
    .replace(APOSTROPHES_RE, "'")
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim()
}

export const LEARNING_SPEEDS = [
  { value: 0.25, label: '0.25×', hint: 'Juda sekin' },
  { value: 0.5, label: '0.5×', hint: 'Sekin' },
  { value: 0.75, label: '0.75×', hint: 'O‘rtacha' },
  { value: 1, label: '1×', hint: 'Tabiiy' },
  { value: 1.25, label: '1.25×', hint: 'Tezroq' },
]

export const LEARNING_CATEGORIES = [
  {
    id: 'alifbo',
    title: 'Alifbo',
    subtitle: 'O‘zbek daktil alifbosi (29 ta harf)',
    description:
      'A dan Z gacha hamda o‘zbek tiliga xos O‘, G‘, Sh, Ch, Ng harflarini qo‘l va barmoq shakllari orqali bosqichma-bosqich o‘rganing.',
    color: 'brand',
    defaultView: 'front',
    lessons: [
      { id: 'alf-a', title: 'A', signKey: 'a', note: 'Bosh barmoq yon tomonga sal ochilgan holda musht shakli ko‘rsatiladi. Barmoqlar aniq ko‘rinishi uchun «Qo‘llar yaqin» rakursidan foydalaning.', example: 'Alisher, Anor, Assalomu alaykum' },
      { id: 'alf-b', title: 'B', signKey: 'b', note: 'To‘rt barmoq birlashtirilib tik ushlanadi, bosh barmoq esa kaft ichiga bukiladi.', example: 'Bosh, Birga, Bozor' },
      { id: 'alf-d', title: 'D', signKey: 'd', note: 'Ko‘rsatkich barmoq tik yuqoriga yo‘naltiriladi, qolgan barmoqlar bosh barmoq bilan yumaloq shakl hosil qiladi.', example: 'Do‘st, Dars' },
      { id: 'alf-e', title: 'E', signKey: 'e', note: 'Barmoqlar yengil bukilib, uchlari bosh barmoq tomonga yaqinlashtiriladi.', example: 'Ertaga, Eshik' },
      { id: 'alf-f', title: 'F', signKey: 'f', note: 'Bosh va ko‘rsatkich barmoq uchlari tutashib halqa hosil qiladi, qolgan uch barmoq tik ochiladi.', example: 'Futbol, Fikr' },
      { id: 'alf-g', title: 'G', signKey: 'g', note: 'Ko‘rsatkich barmoq va bosh barmoq gorizontal yo‘nalishda aniq ajratib ko‘rsatiladi.', example: 'Gap, Gul' },
      { id: 'alf-h', title: 'H', signKey: 'h', note: 'Ko‘rsatkich va o‘rta barmoqlar birga yon tomonga uzatiladi, qolgan barmoqlar yig‘iladi.', example: 'Ha, Hayot' },
      { id: 'alf-i', title: 'I', signKey: 'i', note: 'Faqat jimjiloq (kichik) barmoq tik yuqoriga ko‘tariladi, qolgan barmoqlar kaftga yig‘iladi.', example: 'Ism, Iltimos, Ish' },
      { id: 'alf-j', title: 'J', signKey: 'j', note: 'Jimjiloq barmoq bilan havoda qisqa «J» harfi chizig‘i ko‘rsatiladi.', example: 'Javob, Joy' },
      { id: 'alf-k', title: 'K', signKey: 'k', note: 'Ko‘rsatkich va o‘rta barmoqlar «V» shaklida ochiladi, bosh barmoq ularning orasiga qo‘yiladi.', example: 'Kitob, Kechirasiz, Kim' },
      { id: 'alf-l', title: 'L', signKey: 'l', note: 'Bosh va ko‘rsatkich barmoq to‘g‘ri burchak («L») shaklini hosil qiladi.', example: 'Likopcha, Lug‘at' },
      { id: 'alf-m', title: 'M', signKey: 'm', note: 'Uchta barmoq (ko‘rsatkich, o‘rta, nomsiz) bosh barmoq ustidan pastga bukilib qo‘yiladi.', example: 'Men, Maktab, Metro' },
      { id: 'alf-n', title: 'N', signKey: 'n', note: 'Ikki barmoq (ko‘rsatkich va o‘rta) bosh barmoq ustidan bukiladi.', example: 'Nima, Namangan' },
      { id: 'alf-o', title: 'O', signKey: 'o', note: 'Barcha barmoq uchlari bosh barmoq bilan tutashib to‘liq «O» doirasini yasaydi.', example: 'Oila, Ovqat, Olti' },
      { id: 'alf-p', title: 'P', signKey: 'p', note: 'Ko‘rsatkich va o‘rta barmoqlar pastga qarab ochiladi, bosh barmoq o‘rta barmoqqa tegadi.', example: 'Poyezd, Pomidor' },
      { id: 'alf-q', title: 'Q', signKey: 'q', note: 'Ko‘rsatkich va bosh barmoq pastga qaratilib qisqa ochiq shaklda ushlanadi.', example: 'Qayerda, Qanday, Qachon' },
      { id: 'alf-r', title: 'R', signKey: 'r', note: 'Ko‘rsatkich va o‘rta barmoq bir-birining ustidan kesishib tik ko‘tariladi.', example: 'Rahmat, Restoran' },
      { id: 'alf-s', title: 'S', signKey: 's', note: 'Barmoqlar musht qilib yig‘iladi, bosh barmoq esa barmoqlar oldidan ko‘ndalang o‘tadi.', example: 'Salom, Suv, Siz' },
      { id: 'alf-t', title: 'T', signKey: 't', note: 'Bosh barmoq ko‘rsatkich va o‘rta barmoq orasidan oldinga chiqarib ushlanadi.', example: 'Telefon, Tushundim, Toza' },
      { id: 'alf-u', title: 'U', signKey: 'u', note: 'Ko‘rsatkich va o‘rta barmoq bir-biriga jips holda tik yuqoriga ko‘tariladi.', example: 'Uy, Uch' },
      { id: 'alf-v', title: 'V', signKey: 'v', note: 'Ko‘rsatkich va o‘rta barmoq orasi ochilib «V» shaklini hosil qiladi.', example: 'Vaqt, Vatan' },
      { id: 'alf-x', title: 'X', signKey: 'x', note: 'Ko‘rsatkich barmoq ilgak shaklida yengil bukiladi, qolgan barmoqlar yig‘iladi.', example: 'Xayr, Xona' },
      { id: 'alf-y', title: 'Y', signKey: 'y', note: 'Bosh barmoq va jimjiloq ikki tomonga ochiladi, o‘rtadagi uch barmoq kaftga bukiladi.', example: 'Yaxshi, Yordam, Yetti' },
      { id: 'alf-z', title: 'Z', signKey: 'z', note: 'Ko‘rsatkich barmoq bilan havoda ravon «Z» harfi chiziladi.', example: 'Zamon, Zarur' },
      { id: 'alf-o2', title: 'O‘', signKey: "o'", note: 'O‘zbek tiliga xos «O‘» harfi: «O» shaklidan qisqa yuqori-yon harakat bilan farqlanadi.', example: 'O‘zbekiston, O‘n, O‘ynash' },
      { id: 'alf-g2', title: 'G‘', signKey: "g'", note: 'O‘zbek tiliga xos «G‘» harfi: «G» qo‘l shakli o‘ziga xos yumshoq siljish bilan ko‘rsatiladi.', example: 'G‘oya, Og‘riq' },
      { id: 'alf-sh', title: 'Sh', signKey: 'sh', note: 'O‘zbek daktilidagi «Sh» harfi: uchta o‘rta barmoq tik yuqoriga ko‘tariladi, bosh va jimjiloq yig‘iladi.', example: 'Shifokor, Shokolad' },
      { id: 'alf-ch', title: 'Ch', signKey: 'ch', note: 'O‘zbek daktilidagi «Ch» harfi: bosh barmoq hamda ko‘rsatkich va o‘rta barmoq tumshuq shaklida yaqinlashadi.', example: 'Choy, Chiroyli' },
      { id: 'alf-ng', title: 'Ng', signKey: 'ng', note: 'O‘zbek tilidagi «Ng» tovushi: «N» harfi shaklidan «G» harfiga ravon o‘tish orqali bajariladi.', example: 'Yangi, Tong' },
    ],
  },

  {
    id: 'salomlashish',
    title: 'Salomlashish',
    subtitle: 'Eng ko‘p ishlatiladigan odob va muloqot iboralari',
    description:
      'Har qanday suhbatni boshlash va samimiy yakunlash uchun zarur bo‘lgan asosiy o‘zbek imo-ishoralarini o‘rganing.',
    color: 'emerald',
    defaultView: 'front',
    lessons: [
      { id: 'sal-assalom', title: 'Assalomu alaykum', signKey: 'assalomu alaykum', note: 'Rasmiy va samimiy o‘zbekcha salomlashuv. Harakatni «Sekin (0.5×)» rejimida qo‘llar trayektoriyasiga e’tibor berib kuzating.', example: 'Assalomu alaykum, yaxshimisiz?' },
      { id: 'sal-salom', title: 'Salom', signKey: 'salom', note: 'Ochiq kaft yuqori ko‘tarilib, do‘stona tarzda yonma-yon yengil silkitiladi.', example: 'Salom, do‘stim!' },
      { id: 'sal-xayr', title: 'Xayr', signKey: 'xayr', note: 'Qo‘l kafti suhbatdoshga ochilib, barmoqlar mayin bukib-yozilib xayrlashiladi.', example: 'Ertaga ko‘rishguncha, xayr!' },
      { id: 'sal-rahmat', title: 'Rahmat', signKey: 'rahmat', note: 'O‘ng qo‘l iyak va ko‘krak sohasidan suhbatdosh tomonga qarab oldinga-pastga ravon uzatiladi.', example: 'Katta rahmat!' },
      { id: 'sal-iltimos', title: 'Iltimos', signKey: 'iltimos', note: 'Muloyim iltimos qilish va o‘tinish ishorasi. Yuz ifodasi ham samimiy va ochiq bo‘ladi.', example: 'Iltimos, menga yordam bering.' },
      { id: 'sal-kechirasiz', title: 'Kechirasiz', signKey: 'kechirasiz', note: 'O‘ng kaft ko‘krak (yurak) ustida mayin aylanma harakat qilib, uzr so‘rashni bildiradi.', example: 'Kechirasiz, tushunmadim.' },
      { id: 'sal-yaxshi', title: 'Yaxshi', signKey: 'yaxshi', note: 'Bosh barmoq tik yuqoriga ko‘tarilib ma’qullash va yaxshi holatni ifodalaydi.', example: 'Men yaxshiman, rahmat.' },
      { id: 'sal-yordam', title: 'Yordam', signKey: 'yordam', view: 'angle', note: 'Ikki qo‘lli o‘zbek imo-ishorasi: «3/4 burchak»da ikkala qo‘l qatlami va ko‘tarilish harakati yaqqol ko‘rinadi.', example: 'Menga yordam kerak.' },
      { id: 'sal-ism', title: 'Ism', signKey: 'ism', view: 'angle', note: 'Ikki qo‘lning ko‘rsatkich va o‘rta barmoqlari ko‘krak oldida bir-biriga yaqinlashib ism tushunchasini bildiradi.', example: 'Ismingiz nima?' },
    ],
  },

  {
    id: 'raqamlar',
    title: 'Raqamlar',
    subtitle: '0–100 sonlar (1–10, 20, 50, 100 3D tayyor)',
    description:
      '1 dan 10 gacha hamda 20, 50, 100 rasmiy o‘zbek imo-ishora raqamlarini aniq barmoq shakllari bilan o‘rganing.',
    color: 'indigo',
    defaultView: 'front',
    lessons: [
      { id: 'num-1', title: '1 — Bir', signKey: 'bir', note: 'Faqat ko‘rsatkich barmoq tik yuqoriga ko‘tariladi, qolgan barmoqlar kaftga yig‘iladi.' },
      { id: 'num-2', title: '2 — Ikki', signKey: 'ikki', note: 'Ko‘rsatkich va o‘rta barmoqlar ochilib tik ushlanadi.' },
      { id: 'num-3', title: '3 — Uch', signKey: 'uch', note: 'Uchta barmoq aniq ajratilgan holda tik ko‘rsatiladi.' },
      { id: 'num-4', title: '4 — To‘rt', signKey: "to'rt", note: 'To‘rtta asosiy barmoq ochiq va tik, bosh barmoq kaft ichiga bukilgan.' },
      { id: 'num-5', title: '5 — Besh', signKey: 'besh', note: 'Barcha beshta barmoq to‘liq ochilgan ochiq kaft ko‘rsatiladi.' },
      { id: 'num-6', title: '6 — Olti', signKey: 'olti', note: 'O‘zbek imo-ishora tilidagi «Olti» soni: barmoqlar joylashuvini «Qo‘llar yaqin» va 0.5× tezlikda diqqat bilan kuzating.' },
      { id: 'num-7', title: '7 — Yetti', signKey: 'yetti', note: 'O‘zbek imo-ishora tilidagi «Yetti» soni.' },
      { id: 'num-8', title: '8 — Sakkiz', signKey: 'sakkiz', note: 'O‘zbek imo-ishora tilidagi «Sakkiz» soni.' },
      { id: 'num-9', title: '9 — To‘qqiz', signKey: "to'qqiz", note: 'O‘zbek imo-ishora tilidagi «To‘qqiz» soni.' },
      { id: 'num-10', title: '10 — O‘n', signKey: "o'n", note: 'O‘zbek imo-ishora tilidagi «O‘n» soni — o‘nliklar tizimining asosi.' },
      // Hali haqiqiy yozuv kiritilmagan sonlar — soxta harakat ko'rsatilmaydi, lug'atda qo'shilsa avtomatik ishlaydi:
      { id: 'num-0', title: '0 — Nol', signKey: 'nol', note: 'Ushbu son hali rasmiy UzSL lug‘atiga kiritilmagan (imo-ishora.uz da sonlar 1 dan boshlanadi). Lug‘atda kamera orqali yozib qo‘shishingiz bilan bu dars avtomatik 3D avatarda ishlaydi.' },
      { id: 'num-20', title: '20 — Yigirma', signKey: 'yigirma', note: 'O‘zbek imo-ishora tilidagi «20 — Yigirma» soni (imo-ishora.uz rasmiy lug‘atidan 3D ga o‘girilgan). O‘ng qo‘l barmoq harakatini «Qo‘llar yaqin» va 0.5× tezlikda kuzating.' },
      { id: 'num-50', title: '50 — Ellik', signKey: 'ellik', note: 'O‘zbek imo-ishora tilidagi «50 — Ellik» soni (imo-ishora.uz rasmiy lug‘atidan 3D ga o‘girilgan). O‘ng qo‘l kaft va barmoq shaklini diqqat bilan kuzating.' },
      { id: 'num-100', title: '100 — Yuz', signKey: 'yuz', note: 'O‘zbek imo-ishora tilidagi «100 — Yuz» soni (imo-ishora.uz rasmiy lug‘atidan 3D ga o‘girilgan). O‘ng qo‘lning yuqoridan pastga-yon harakatini sekin rejimda mashq qiling.' },
    ],
  },

  {
    id: 'kundalik',
    title: 'Kundalik so‘zlar',
    subtitle: 'Oila, uy, maktab, taom, transport va vaqt',
    description:
      'Kundalik hayotda eng ko‘p uchraydigan mavzular — oila, do‘stlar, ta’lim, uy-ro‘zg‘or, transport va vaqt so‘zlari.',
    color: 'sky',
    defaultView: 'front',
    lessons: [
      { id: 'kun-oila', title: 'Oila', signKey: 'oila', view: 'angle', note: 'Ikki qo‘l ko‘krak oldida doira yasab, oila davrasi va birdamlikni ifodalaydi.', group: 'Oila va insonlar' },
      { id: 'kun-dost', title: 'Do‘st', signKey: "do'st", view: 'angle', note: 'Ikki qo‘l ko‘krak oldida do‘stona tutashib yaqinlikni bildiradi.', group: 'Oila va insonlar' },
      { id: 'kun-men', title: 'Men', signKey: 'men', note: 'Ko‘rsatkich barmoq o‘z ko‘kragingizga aniq ishora qiladi.', group: 'Oila va insonlar' },
      { id: 'kun-siz', title: 'Siz', signKey: 'siz', note: 'Ochiq kaft yoki ko‘rsatkich barmoq suhbatdoshga qarab oldinga uzatiladi.', group: 'Oila va insonlar' },
      { id: 'kun-shifokor', title: 'Shifokor', signKey: 'shifokor', view: 'angle', note: 'O‘ng qo‘l barmoqlari chap bilak tomir urishini tekshirgandek harakat qiladi.', group: 'Oila va insonlar' },
      { id: 'kun-maktab', title: 'Maktab', signKey: 'maktab', note: 'Ta’lim muassasasi va maktab ma’nosidagi haqiqiy o‘zbek imo-ishorasi (UzSLR-50).', group: 'Ta’lim va uy' },
      { id: 'kun-kitob', title: 'Kitob', signKey: 'kitob', note: 'Ikki kaft yonma-yon tutashib, xuddi kitob varag‘ini ochgandek ikki tomonga ochiladi.', group: 'Ta’lim va uy' },
      { id: 'kun-uy', title: 'Uy', signKey: 'uy', note: 'Ikki kaft uchlari yuqorida birlashib, uy tomi (boshpana) shaklini hosil qiladi.', group: 'Ta’lim va uy' },
      { id: 'kun-ish', title: 'Ish', signKey: 'ish', view: 'angle', note: 'Ikki musht bir-birining ustiga tushib mehnat va ish jarayonini bildiradi.', group: 'Ta’lim va uy' },
      { id: 'kun-telefon', title: 'Telefon', signKey: 'telefon', note: 'Bosh barmoq va jimjiloq ochilib quloq oldiga qo‘yiladi.', group: 'Ta’lim va uy' },
      { id: 'kun-internet', title: 'Internet', signKey: 'internet', note: 'Internet va aloqa tarmog‘i ishorasi (UzSLR-50).', group: 'Ta’lim va uy' },
      { id: 'kun-eshik', title: 'Eshik', signKey: 'eshik', note: 'Xona yoki bino eshigi ishorasi (UzSLR-50).', group: 'Ta’lim va uy' },
      { id: 'kun-suv', title: 'Suv', signKey: 'suv', note: 'Barmoqlar piyola shaklida yig‘ilib og‘izga olib boriladi.', group: 'Taom va hayot' },
      { id: 'kun-ovqat', title: 'Ovqat', signKey: 'ovqat', note: 'Birlashtirilgan barmoq uchlari og‘iz tomonga ikki marta yaqinlashadi.', group: 'Taom va hayot' },
      { id: 'kun-bozor', title: 'Bozor', signKey: 'bozor', note: 'Savdo joyi, bozor ishorasi (UzSLR-50).', group: 'Taom va hayot' },
      { id: 'kun-restoran', title: 'Restoran', signKey: 'restoran', note: 'Oshxona va restoran ishorasi (UzSLR-50).', group: 'Taom va hayot' },
      { id: 'kun-metro', title: 'Metro', signKey: 'metro', note: 'Yerosti transporti — metro ishorasi (UzSLR-50).', group: 'Transport va vaqt' },
      { id: 'kun-poyezd', title: 'Poyezd', signKey: 'poyezd', note: 'Temiryo‘l poyezdi ishorasi (UzSLR-50).', group: 'Transport va vaqt' },
      { id: 'kun-bugun', title: 'Bugun', signKey: 'bugun', note: 'Ikki kaft ko‘krak oldida pastga qaratilib «hozir / bugun» ma’nosini beradi.', group: 'Transport va vaqt' },
      { id: 'kun-ertaga', title: 'Ertaga', signKey: 'ertaga', note: 'Yonoq yonidan bosh barmoq oldinga-yuqoriga yoy chizib kelasi kunni bildiradi.', group: 'Transport va vaqt' },
      { id: 'kun-birga', title: 'Birga', signKey: 'birga', note: 'Birgalikda, hamjihat bo‘lish ishorasi (UzSLR-50).', group: 'Harakatlar' },
      { id: 'kun-ochish', title: 'Ochish', signKey: 'ochish', note: 'Eshik, kitob yoki narsani ochish harakati (UzSLR-50).', group: 'Harakatlar' },
      { id: 'kun-yopish', title: 'Yopish', signKey: 'yopish', note: 'Eshik yoki kitobni yopish harakati (UzSLR-50).', group: 'Harakatlar' },
      { id: 'kun-qidirish', title: 'Qidirish', signKey: 'qidirish', note: 'Narsa yoki ma’lumot izlash ishorasi (UzSLR-50).', group: 'Harakatlar' },
      { id: 'kun-universitet', title: 'Universitet', signKey: 'universitet', note: 'Ushbu so‘z hali bazaga yozilmagan. Lug‘at bo‘limida haqiqiy UzSL harakatini yozib qo‘shishingiz bilan bu dars avtomatik ochiladi.', group: 'Ta’lim va uy' },
    ],
  },

  {
    id: 'tuygular',
    title: 'His-tuyg‘ular',
    subtitle: 'Holatlar, munosabat va tuyg‘ular',
    description:
      'Imo-ishora tilida his-tuyg‘ular qo‘l harakati bilan birga yuz ifodasi orqali beriladi. Bazadagi haqiqiy holat ishoralarini o‘rganing.',
    color: 'rose',
    defaultView: 'front',
    lessons: [
      { id: 'tuy-sevaman', title: 'Sevaman', signKey: 'sevaman', note: 'Bosh barmoq, ko‘rsatkich va jimjiloq ochiq holda samimiy mehr va muhabbatni ifodalaydi.' },
      { id: 'tuy-mehribon', title: 'Mehribon', signKey: 'mehribon', note: 'Ko‘ngli ochiq, g‘amxo‘r va iliq munosabatni ifodalovchi haqiqiy o‘zbek ishorasi (UzSLR-50).' },
      { id: 'tuy-yaxshi', title: 'Yaxshi (mamnuniyat)', signKey: 'yaxshi', note: 'Bosh barmoq yuqoriga ko‘tariladi — mamnunlik, rozi bo‘lish va xushkayfiyatni bildiradi.' },
      { id: 'tuy-yomon', title: 'Yomon (norozilik)', signKey: 'yomon', note: 'Bosh barmoq pastga qaratiladi — norozilik va noxush holatni bildiradi.' },
      { id: 'tuy-ogriq', title: 'Og‘riq', signKey: "og'riq", view: 'angle', note: 'Ikki ko‘rsatkich barmoq bir-biriga qarab qisqa titraydi — jismoniy yoki ruhiy og‘riqni ko‘rsatadi.' },
      { id: 'tuy-tushundim', title: 'Tushundim (ishonch)', signKey: 'tushundim', note: 'Chakka oldidan ko‘rsatkich barmoq pastga qat’iy tushiriladi.' },
      { id: 'tuy-tushunmadim', title: 'Tushunmadim (ikkilanish)', signKey: 'tushunmadim', note: 'Peshona oldida kaft ikki tomonga tebranib tushunmaslik holatini bildiradi.' },
      // Halol: hali haqiqiy yozuvi mavjud bo'lmagan tuyg'ular
      { id: 'tuy-xursand', title: 'Xursand', signKey: 'xursand', note: 'Hali rasmiy video yozuvi e’lon qilinmagan (imo-ishora.uz da «Xursand bo‘lmoq» hali videosiz). Lug‘atda kamera orqali yozib qo‘shilishi bilan avtomatik 3D darsga aylanadi.' },
      { id: 'tuy-xafa', title: 'Xafa', signKey: 'xafa', note: 'Hali haqiqiy UzSL namunasi bazaga kiritilmagan (soxta harakat ko‘rsatilmaydi). Lug‘atda yozib qo‘shilishi bilan avtomatik faollashadi.' },
      { id: 'tuy-hayron', title: 'Hayron', signKey: 'hayron', note: 'Ikki qo‘l ko‘krak oldida hayrat bilan yuqoriga-yon tomonga ochiladi, qoshlar ko‘tariladi (imo-ishora.uz: «Hayron bo‘lmoq»).' },
      { id: 'tuy-jahldor', title: 'Jahldor', signKey: 'jahldor', note: 'O‘ng qo‘l keskin va qat’iy harakat bilan jahl hamda g‘azab holatini ifodalaydi (imo-ishora.uz: «Jahli chiqmoq»).' },
    ],
  },

  {
    id: 'savol_javob',
    title: 'Savol-javoblar',
    subtitle: 'Savol berish va aniq javob qaytarish',
    description:
      'Muloqotda eng kerakli 5 ta savol so‘zi hamda tasdiq/inkor javob ishoralarini o‘rganing.',
    color: 'amber',
    defaultView: 'front',
    lessons: [
      { id: 'sav-nima', title: 'Nima?', signKey: 'nima', note: 'Ochiq kaftlar yon tomonga ochilib savol ishorasini beradi; qoshlar yengil ko‘tariladi.', example: 'Ismingiz nima?' },
      { id: 'sav-kim', title: 'Kim?', signKey: 'kim', note: 'Ko‘rsatkich barmoq iyak oldida kichik yoy chizib shaxs haqida savol beradi.', example: 'Bu kim? (Do‘st / Shifokor)' },
      { id: 'sav-qayerda', title: 'Qayerda?', signKey: 'qayerda', note: 'Ko‘rsatkich barmoq yuqorida yonma-yon harakatlanib manzil yoki joyni so‘raydi.', example: 'Maktab qayerda?' },
      { id: 'sav-qanday', title: 'Qanday?', signKey: 'qanday', view: 'angle', note: 'Ikki qo‘l ko‘krak oldida aylantirilib «qanday / qalay» savoli so‘raladi.', example: 'Ahvolingiz qanday?' },
      { id: 'sav-qachon', title: 'Qachon?', signKey: 'qachon', note: 'Barmoqlar navbatma-navbat harakatlanib vaqt haqida savol bildiradi.', example: 'Qachon? (Bugun / Ertaga)' },
      { id: 'sav-ha', title: 'Ha', signKey: 'ha', note: 'Musht qilingan qo‘l bosh bilan uyg‘un yuqori-pastga tasdiq silkinadi.', example: 'Ha, tushundim!' },
      { id: 'sav-yoq', title: 'Yo‘q', signKey: "yo'q", note: 'Ko‘rsatkich barmoq tik holda chap-o‘ngga inkor ma’nosida tebranadi.', example: 'Yo‘q, rahmat.' },
      { id: 'sav-javob', title: 'Javob', signKey: 'javob', note: 'Savolga javob berish yoki javob kutish ishorasi (UzSLR-50).', example: 'Iltimos, javob bering.' },
      { id: 'sav-tushundim', title: 'Tushundim', signKey: 'tushundim', note: 'Chakka oldidan ko‘rsatkich barmoq pastga qat’iy tushiriladi.', example: 'Ha, men tushundim.' },
      { id: 'sav-tushunmadim', title: 'Tushunmadim', signKey: 'tushunmadim', note: 'Peshona oldida kaft ikki tomonga tebranadi — qayta tushuntirishni so‘rashda juda foydali.', example: 'Kechirasiz, tushunmadim.' },
    ],
  },

  {
    id: 'suhbatlar',
    title: 'Kundalik suhbatlar',
    subtitle: 'Haqiqiy ishoralardan tuzilgan 6 ta hayotiy dialog',
    description:
      'Har bir suhbat bazadagi haqiqiy o‘zbek imo-ishoralaridan tuzilgan. 3D avatar butun gapni ketma-ket ravon ko‘rsatib beradi.',
    color: 'violet',
    defaultView: 'front',
    lessons: [
      {
        id: 'suh-tanishuv',
        title: 'Tanishuv: «Assalomu alaykum, ismingiz nima?»',
        sequence: ['assalomu alaykum', 'ism', 'nima'],
        note: 'Tanishuvda avval salomlashiladi, so‘ng «Ism» va «Nima» ishoralari ketma-ket ko‘rsatiladi. Har bir so‘z ustiga bosib alohida qayta ko‘rishingiz mumkin.',
        dialogue: [
          { speaker: '1-suhbatdosh', text: 'Assalomu alaykum! Ismingiz nima?', gloss: 'ASSALOMU ALAYKUM · ISM · NIMA' },
          { speaker: '2-suhbatdosh', text: 'Salom! Men yaxshiman, rahmat.', gloss: 'SALOM · MEN · YAXSHI · RAHMAT' },
        ],
      },
      {
        id: 'suh-hol',
        title: 'Hol-ahvol: «Salom, ahvolingiz qanday?»',
        sequence: ['salom', 'siz', 'qanday', 'men', 'yaxshi', 'rahmat'],
        note: 'Uchrashganda ahvol so‘rash va samimiy javob qaytarishning eng qisqa va tushunarli tartibi.',
        dialogue: [
          { speaker: 'Savol', text: 'Salom, siz qandaysiz?', gloss: 'SALOM · SIZ · QANDAY' },
          { speaker: 'Javob', text: 'Men yaxshiman, rahmat!', gloss: 'MEN · YAXSHI · RAHMAT' },
        ],
      },
      {
        id: 'suh-yordam',
        title: 'Yordam so‘rash: «Kechirasiz, iltimos yordam bering»',
        sequence: ['kechirasiz', 'iltimos', 'men', 'yordam'],
        note: 'Ko‘cha, bank yoki universitetda yordam so‘rash uchun muloyim va aniq muloqot ketma-ketligi.',
        dialogue: [
          { speaker: 'Murojaat', text: 'Kechirasiz, iltimos menga yordam bering.', gloss: 'KECHIRASIZ · ILTIMOS · MEN · YORDAM' },
          { speaker: 'Javob', text: 'Ha, yaxshi, birga qilamiz!', gloss: 'HA · YAXSHI · BIRGA' },
        ],
      },
      {
        id: 'suh-shifoxona',
        title: 'Shifoxonada: «Salom shifokor, menda og‘riq bor»',
        sequence: ['salom', 'shifokor', 'men', "og'riq"],
        note: 'Shifoxonada shifokorga murojaat qilishda eng muhim to‘rtta o‘zbek imo-ishorasi.',
        dialogue: [
          { speaker: 'Bemor', text: 'Salom shifokor, menda og‘riq bor.', gloss: 'SALOM · SHIFOKOR · MEN · OG‘RIQ' },
          { speaker: 'Shifokor', text: 'Tushundim, men yordam beraman.', gloss: 'TUSHUNDIM · MEN · YORDAM' },
        ],
      },
      {
        id: 'suh-manzil',
        title: 'Manzil so‘rash: «Kechirasiz, maktab qayerda?»',
        sequence: ['kechirasiz', 'maktab', 'qayerda', 'tushundim', 'rahmat'],
        note: 'Manzil so‘rash («Maktab / Bozor / Metro qayerda?») va tushunganini bildirib minnatdorchilik aytish.',
        dialogue: [
          { speaker: 'Savol', text: 'Kechirasiz, maktab qayerda?', gloss: 'KECHIRASIZ · MAKTAB · QAYERDA' },
          { speaker: 'Javob', text: 'Tushundim, rahmat!', gloss: 'TUSHUNDIM · RAHMAT' },
        ],
      },
      {
        id: 'suh-xayr',
        title: 'Xayrlashuv: «Rahmat, yaxshi! Ertaga xayr»',
        sequence: ['rahmat', 'yaxshi', 'ertaga', 'xayr'],
        note: 'Suhbat yakunida minnatdorchilik bildirish va ertangi uchrashuvgacha samimiy xayrlashish.',
        dialogue: [
          { speaker: '1-suhbatdosh', text: 'Rahmat, juda yaxshi!', gloss: 'RAHMAT · YAXSHI' },
          { speaker: '2-suhbatdosh', text: 'Ertaga ko‘rishguncha, xayr!', gloss: 'ERTAGA · XAYR' },
        ],
      },
    ],
  },
]
