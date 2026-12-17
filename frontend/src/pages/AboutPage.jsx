import {
  Accessibility, ArrowRight, BookOpen, Camera, GraduationCap, HeartHandshake,
  MessageSquareText, ShieldCheck,
} from 'lucide-react'
import { Link } from 'react-router-dom'

const HIGHLIGHTS = [
  {
    icon: ShieldCheck,
    title: 'Haqiqiy O‘zbek imo-ishora tili',
    desc: 'Platforma xorijiy (ASL) yoki sun’iy soxta harakatlarni ko‘rsatmaydi — barcha ishoralar haqiqiy o‘zbek imo-ishora tili manbalariga asoslangan.',
  },
  {
    icon: HeartHandshake,
    title: 'Ikki tomonlama erkin muloqot',
    desc: 'Kameradan matn va ovozga, matndan esa 3D avatarga tarjima orqali shifoxona, ta’lim va kundalik hayotda muloqotni osonlashtiradi.',
  },
  {
    icon: Accessibility,
    title: 'Barcha qurilmalarda qulay',
    desc: 'Smartfon, planshet va kompyuterda o‘rnatishsiz ishlaydi. Matn o‘lchamini kattalashtirish va yuqori kontrast rejimi mavjud.',
  },
]

export default function AboutPage() {
  return (
    <div className="container-page py-8 sm:py-12 lg:py-16">
      {/* Qisqa va samimiy kirish */}
      <div className="mx-auto max-w-3xl text-center">
        <p className="glass-pill inline-flex items-center rounded-full px-4 py-1.5 text-xs font-semibold text-brand-800 sm:text-sm">
          Loyiha haqida
        </p>
        <h1 className="mt-4 font-display text-3xl font-extrabold leading-tight tracking-tight text-ink sm:text-4xl lg:text-5xl">
          Har bir inson o‘z ona tilida tushunilishga haqli
        </h1>
        <p className="mt-4 text-base leading-relaxed text-ink-soft sm:mt-5 sm:text-lg">
          Bu platforma eshitish va gapirish imkoniyati cheklangan yurtdoshlarimiz hamda imo-ishora tilini
          bilmaydigan insonlar o‘rtasidagi muloqot to‘sig‘ini yumshatish uchun yaratildi.
        </p>
      </div>

      {/* 3 ta asosiy tamoyil */}
      <div className="mx-auto mt-10 grid max-w-5xl gap-5 sm:mt-14 sm:gap-6 md:grid-cols-3">
        {HIGHLIGHTS.map(({ icon: Icon, title, desc }) => (
          <div key={title} className="card p-6">
            <span className="glass-icon-brand flex h-11 w-11 items-center justify-center rounded-2xl text-white">
              <Icon className="h-5 w-5" aria-hidden="true" />
            </span>
            <h2 className="mt-4 font-display text-lg font-bold text-ink">{title}</h2>
            <p className="mt-2 text-sm leading-relaxed text-ink-soft">{desc}</p>
          </div>
        ))}
      </div>

      {/* Qanday ishlaydi — ikki tomonlama hayotiy misol */}
      <section className="card mx-auto mt-8 max-w-5xl p-6 sm:mt-10 sm:p-8 lg:p-10">
        <h2 className="font-display text-xl font-bold text-ink sm:text-2xl">
          Kundalik hayotda qanday ishlaydi?
        </h2>
        <div className="mt-5 grid gap-5 md:grid-cols-2">
          <div className="glass-well rounded-[22px] p-5">
            <div className="flex items-center gap-2 text-sm font-bold text-brand-700">
              <Camera className="h-4 w-4" aria-hidden="true" />
              Imo-ishoradan o‘zbek tiliga
            </div>
            <p className="mt-2 text-sm leading-relaxed text-ink-soft">
              Foydalanuvchi telefon yoki kompyuter kamerasini yoqib, imo-ishora tilida fikrini ko‘rsatadi — tizim
              uni o‘zbekcha matnga aylantiradi va suhbatdosh uchun ovoz chiqarib o‘qib beradi.
            </p>
          </div>
          <div className="glass-well rounded-[22px] p-5">
            <div className="flex items-center gap-2 text-sm font-bold text-accent-700">
              <MessageSquareText className="h-4 w-4" aria-hidden="true" />
              Matndan 3D imo-ishoraga
            </div>
            <p className="mt-2 text-sm leading-relaxed text-ink-soft">
              Shifokor, o‘qituvchi, xodim yoki do‘st javobini oddiy o‘zbek tilida yozadi — 3D avatar ushbu gapni
              qo‘l va barmoq harakatlari orqali tushunarli ko‘rsatib beradi.
            </p>
          </div>
        </div>

        <div className="mt-6 flex flex-wrap gap-3">
          <Link to="/tarjima" className="btn-primary">
            Tarjima qilishni sinash
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </Link>
          <Link to="/organish" className="btn-secondary">
            <GraduationCap className="h-4 w-4 text-brand-600" aria-hidden="true" />
            O‘rganish bo‘limiga o‘tish
          </Link>
        </div>
      </section>

      {/* Mutaxassislar uchun Lug'at va o'qitish studiyasi */}
      <section className="card mx-auto mt-6 max-w-5xl p-6 sm:p-8">
        <div className="flex flex-col items-start justify-between gap-5 md:flex-row md:items-center">
          <div className="max-w-2xl">
            <h2 className="font-display text-lg font-bold text-ink sm:text-xl">
              Lug‘atni boyitish va hamkorlik studiyasi
            </h2>
            <p className="mt-1.5 text-sm leading-relaxed text-ink-soft">
              Surdopedagoglar, tarjimonlar va mutaxassislar kamera orqali yangi o‘zbek imo-ishoralarini yozib
              qo‘shishi hamda tizim lug‘atini kengaytirishi mumkin.
            </p>
          </div>
          <Link to="/lugat" className="btn-secondary shrink-0">
            <BookOpen className="h-4 w-4 text-brand-600" aria-hidden="true" />
            Lug‘at studiyasini ochish
          </Link>
        </div>
      </section>
    </div>
  )
}
