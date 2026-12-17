import { Accessibility, Brain, Globe2, HeartHandshake, Layers, ShieldAlert, Users } from 'lucide-react'
import { Link } from 'react-router-dom'

const FEATURES = [
  {
    icon: HeartHandshake,
    title: 'Ijtimoiy maqsad va inklyuzivlik',
    desc: 'O‘zbekistondagi eshitish va gapirish imkoniyati cheklangan yurtdoshlarimizga davlat xizmatlari, tibbiyot, ta’lim va kundalik hayotda mustaqil muloqot qilish imkonini yaratish.',
  },
  {
    icon: ShieldAlert,
    title: 'Faqat haqiqiy O‘zbek imo-ishora tili',
    desc: 'Platforma ASL (Amerika imo-ishora tili) yoki boshqa xorijiy imo-ishoralarni o‘zbek tili o‘rnida ko‘rsatmaydi va soxta demo harakatlar bilan foydalanuvchini chalg‘itmaydi.',
  },
  {
    icon: Brain,
    title: 'Holistik kompyuter ko‘rishi va AI',
    desc: 'Imo-ishora tilida faqat barmoqlar emas, balki yuz ifodasi (qosh, og‘iz, ko‘z) va tana/bosh holati ham grammatik ma’no tashiydi. Tizim barcha 157 ta fazoviy xususiyatni tahlil qiladi.',
  },
  {
    icon: Layers,
    title: 'Kengaytiriluvchi ML arxitekturasi',
    desc: 'Kichik lug‘atda darhol ishlovchi Holistik kNN hamda katta milliy korpus uchun PyTorch asosidagi ikki yo‘nalishli GRU (BiGRU + Attention) neyron tarmog‘i arxitekturasi tayyorlangan.',
  },
  {
    icon: Accessibility,
    title: 'Hamma uchun qulay (Accessibility)',
    desc: 'Katta va tushunarli tugmalar, shrift o‘lchamini kattalashtirish, yuqori kontrast rejimi, klaviatura navigatsiyasi hamda mobil, planshet va kompyuter ekranlariga to‘liq moslashuv.',
  },
  {
    icon: Globe2,
    title: 'Ochiq hamkorlik studiyasi',
    desc: 'Surdopedagoglar, tarjimonlar va O‘zbekiston karlar jamiyati mutaxassislari kamera orqali yangi imo-ishoralarni kiritishi, tasdiqlashi va JSON dataset sifatida ulashishi mumkin.',
  },
]

export default function AboutPage() {
  return (
    <div className="container-page py-7 sm:py-12 lg:py-14">
      <div className="mx-auto max-w-3xl text-center">
        <span className="glass-pill inline-flex items-center rounded-full px-4 py-1.5 text-xs font-semibold text-brand-800 sm:text-sm">Biz haqimizda</span>
        <h1 className="mt-3 font-display text-2xl font-extrabold leading-tight tracking-tight text-ink sm:text-4xl lg:text-5xl">
          Har bir inson o‘z ona tilida tushunilishga haqli
        </h1>
        <p className="mt-4 text-base leading-relaxed text-ink-soft sm:mt-5 sm:text-lg">
          Ushbu loyiha O‘zbekistondagi kar va zaif eshituvchi insonlar hamda imo-ishora tilini bilmaydigan insonlar
          o‘rtasidagi til to‘sig‘ini sun’iy intellekt yordamida bartaraf etish uchun ishlab chiqildi.
        </p>
      </div>

      <div className="mt-8 grid gap-4 sm:mt-12 sm:grid-cols-2 sm:gap-6 lg:grid-cols-3">
        {FEATURES.map(({ icon: Icon, title, desc }) => (
          <div key={title} className="card p-5 transition-all duration-300 hover:-translate-y-1 hover:shadow-glass sm:p-6">
            <span className="glass-icon-brand flex h-11 w-11 items-center justify-center rounded-2xl text-white sm:h-12 sm:w-12">
              <Icon className="h-5 w-5 sm:h-6 sm:w-6" aria-hidden="true" />
            </span>
            <h2 className="mt-4 font-display text-lg font-bold text-ink sm:text-xl">{title}</h2>
            <p className="mt-2 text-sm leading-relaxed text-ink-soft">{desc}</p>
          </div>
        ))}
      </div>

      <section className="card mt-8 p-5 sm:mt-12 sm:p-8 lg:p-10">
        <div className="grid gap-6 sm:gap-8 lg:grid-cols-12 lg:items-center">
          <div className="lg:col-span-8">
            <div className="flex items-center gap-2 text-sm font-bold text-accent-700">
              <Users className="h-5 w-5" aria-hidden="true" />
              Qanday yordam beradi?
            </div>
            <h2 className="mt-2 font-display text-xl font-bold text-ink sm:text-2xl lg:text-3xl">
              Kundalik hayotda ikki tomonlama muloqot
            </h2>
            <div className="mt-3.5 space-y-3 text-sm leading-relaxed text-ink-soft sm:mt-4 sm:text-base">
              <p>
                <strong>Kar va gapira olmaydigan foydalanuvchi uchun:</strong> telefon yoki kompyuter kamerasini yoqib,
                o‘zbek imo-ishora tilida fikrini bildiradi — tizim uni real vaqtda o‘zbekcha matnga aylantiradi va
                suhbatdosh uchun ovoz chiqarib o‘qib beradi.
              </p>
              <p>
                <strong>Suhbatdosh (shifokor, o‘qituvchi, xodim, oila a’zosi) uchun:</strong> javobini o‘zbek tilida
                yozadi — 3D avatar ushbu gapni qo‘l, barmoq va yuz ifodalari orqali o‘zbek imo-ishora tilida ko‘rsatadi.
              </p>
            </div>
          </div>
          <div className="flex flex-col gap-2.5 sm:gap-3 lg:col-span-4">
            <Link to="/kamera" className="btn-primary w-full">
              Imo-ishoradan tarjimani sinash
            </Link>
            <Link to="/matn" className="btn-accent w-full">
              Matndan 3D avatarga o‘tish
            </Link>
            <Link to="/lugat" className="btn-secondary w-full">
              Lug‘atga hissa qo‘shish
            </Link>
          </div>
        </div>
      </section>
    </div>
  )
}
