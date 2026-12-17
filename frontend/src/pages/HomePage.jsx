import { ArrowRight, BookOpen, Brain, Camera, CheckCircle2, GraduationCap, Hand, MessageSquareText, Sparkles, Volume2 } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { api } from '../api/client'

export default function HomePage() {
  const [model, setModel] = useState(null)

  useEffect(() => {
    api.modelStatus().then(setModel).catch(() => {})
  }, [])

  return (
    <div className="bg-grid">
      {/* Hero qismi */}
      <section className="container-page pt-7 pb-10 sm:pt-14 sm:pb-16 lg:pt-16 lg:pb-20">
        <div className="mx-auto max-w-4xl text-center animate-fade-up">
          <span className="glass-pill inline-flex max-w-full items-center justify-center gap-1.5 rounded-2xl px-4 py-1.5 text-xs font-semibold text-brand-800 sm:gap-2 sm:rounded-full sm:px-5 sm:py-2 sm:text-sm">
            <Sparkles className="h-3.5 w-3.5 shrink-0 text-brand-600 sm:h-4 sm:w-4" aria-hidden="true" />
            <span>Sun’iy intellekt asosidagi O‘zbek imo-ishora tili platformasi</span>
          </span>
          <h1 className="mt-5 font-display text-3xl font-extrabold leading-[1.15] tracking-tight text-ink sm:mt-6 sm:text-5xl lg:text-6xl">
            Muloqotda to‘siqsiz ko‘prik:{' '}
            <span className="gradient-text">imo-ishora va o‘zbek tili</span>
          </h1>
          <p className="mx-auto mt-4 max-w-2xl text-base leading-relaxed text-ink-soft sm:mt-6 sm:text-lg lg:text-xl">
            Eshitish va gapirish imkoniyati cheklangan yurtdoshlarimiz hamda barcha insonlar o‘rtasida erkin muloqot
            qilish uchun ikki tomonlama avtomatik tarjima tizimi.
          </p>

          <div className="mt-7 flex flex-col items-stretch justify-center gap-3 sm:mt-8 sm:flex-row sm:flex-wrap sm:items-center sm:gap-4">
            <Link to="/kamera" className="btn-primary btn-lg w-full sm:w-auto">
              <Camera className="h-5 w-5 sm:h-6 sm:w-6" aria-hidden="true" />
              Imo-ishoradan tarjima
            </Link>
            <Link to="/matn" className="btn-secondary btn-lg w-full sm:w-auto">
              <MessageSquareText className="h-5 w-5 text-accent-600 sm:h-6 sm:w-6" aria-hidden="true" />
              Matndan imo-ishoraga
            </Link>
            <Link to="/organish" className="btn-secondary btn-lg w-full sm:w-auto">
              <GraduationCap className="h-5 w-5 text-brand-600 sm:h-6 sm:w-6" aria-hidden="true" />
              Imo-ishoralarni o‘rganish
            </Link>
          </div>

          {model && (
            <div className="glass-pill mt-6 inline-flex w-full flex-wrap items-center justify-center gap-2 rounded-[24px] px-4 py-2.5 text-xs text-ink-soft sm:mt-8 sm:w-auto sm:gap-3 sm:rounded-full sm:px-6 sm:py-3 sm:text-sm">
              <span className="inline-flex items-center gap-1.5 font-semibold text-ink">
                <Brain className="h-4 w-4 text-brand-600" aria-hidden="true" />
                AI model holati:
              </span>
              {model.trained ? (
                <>
                  <span className="badge bg-accent-50/80 text-accent-800">Faol · {model.num_signs} ta imo-ishora</span>
                  <span>{model.num_samples} ta namuna</span>
                  {model.loo_accuracy != null && (
                    <span>Aniqlik: {Math.round(model.loo_accuracy * 100)}%</span>
                  )}
                </>
              ) : (
                <span className="text-amber-700">
                  Lug‘atga birinchi o‘zbek imo-ishoralarini yozib oling →{' '}
                  <Link to="/lugat" className="font-semibold underline">Lug‘at bo‘limi</Link>
                </span>
              )}
            </div>
          )}
        </div>

        {/* Ikki asosiy funksiya kartalari */}
        <div className="mt-10 grid gap-5 sm:mt-14 sm:gap-8 md:grid-cols-2">
          {/* 1-karta */}
          <article className="card group relative flex flex-col justify-between overflow-hidden p-5 transition-all duration-300 hover:-translate-y-1.5 hover:shadow-glass sm:p-7 lg:p-8">
            <div>
              <div className="flex flex-wrap items-center justify-between gap-3">
                <span className="glass-icon-brand flex h-12 w-12 items-center justify-center rounded-2xl text-white sm:h-16 sm:w-16 sm:rounded-[22px]">
                  <Camera className="h-6 w-6 sm:h-8 sm:w-8" aria-hidden="true" />
                </span>
                <span className="badge bg-brand-50/75 text-brand-800">1-yo‘nalish · Kamera orqali</span>
              </div>
              <h2 className="mt-5 font-display text-xl font-bold text-ink sm:mt-6 sm:text-2xl lg:text-3xl">
                Imo-ishoradan o‘zbek tiliga tarjima
              </h2>
              <p className="mt-2.5 text-sm leading-relaxed text-ink-soft sm:mt-3 sm:text-base">
                Kamera oldida o‘zbek imo-ishora tilida gapiring. Sun’iy intellekt qo‘l, barmoq, yuz ifodasi va tana
                harakatlarini real vaqt rejimida aniqlab, o‘zbek tilidagi matnga aylantiradi va ovoz chiqarib o‘qib beradi.
              </p>
              <ul className="mt-5 space-y-2 text-sm font-medium text-ink-soft sm:mt-6 sm:space-y-2.5">
                <li className="flex items-start gap-2.5">
                  <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-brand-600" aria-hidden="true" />
                  <span>Qo‘l (21×2 nuqta), yuz ifodasi va tana holatini birgalikda tahlil qilish</span>
                </li>
                <li className="flex items-start gap-2.5">
                  <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-brand-600" aria-hidden="true" />
                  <span>Real vaqtda avtomatik yangilanadigan tarjima oynasi</span>
                </li>
                <li className="flex items-start gap-2.5">
                  <Volume2 className="mt-0.5 h-5 w-5 shrink-0 text-brand-600" aria-hidden="true" />
                  <span>O‘zbek tilida ovoz chiqarib o‘qish (Text-to-Speech)</span>
                </li>
              </ul>
            </div>
            <div className="mt-6 border-t border-white/65 pt-4 sm:mt-8">
              <Link to="/kamera" className="btn-primary w-full sm:w-auto">
                Kamera orqali tarjima qilish
                <ArrowRight className="h-5 w-5 transition group-hover:translate-x-1" aria-hidden="true" />
              </Link>
            </div>
          </article>

          {/* 2-karta */}
          <article className="card group relative flex flex-col justify-between overflow-hidden p-5 transition-all duration-300 hover:-translate-y-1.5 hover:shadow-glass sm:p-7 lg:p-8">
            <div>
              <div className="flex flex-wrap items-center justify-between gap-3">
                <span className="glass-icon-accent flex h-12 w-12 items-center justify-center rounded-2xl text-white sm:h-16 sm:w-16 sm:rounded-[22px]">
                  <Hand className="h-6 w-6 sm:h-8 sm:w-8" aria-hidden="true" />
                </span>
                <span className="badge bg-accent-50/75 text-accent-800">2-yo‘nalish · 3D Avatar</span>
              </div>
              <h2 className="mt-5 font-display text-xl font-bold text-ink sm:mt-6 sm:text-2xl lg:text-3xl">
                O‘zbek tilidan imo-ishoraga tarjima
              </h2>
              <p className="mt-2.5 text-sm leading-relaxed text-ink-soft sm:mt-3 sm:text-base">
                O‘zbek tilida gap yozing — sun’iy intellekt gapni tahlil qilib, o‘zbek imo-ishora tilidagi
                harakatlar ketma-ketligiga aylantiradi va 3D avatar orqali ravon ko‘rsatib beradi.
              </p>
              <ul className="mt-5 space-y-2 text-sm font-medium text-ink-soft sm:mt-6 sm:space-y-2.5">
                <li className="flex items-start gap-2.5">
                  <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-accent-600" aria-hidden="true" />
                  <span>O‘zbek tili morfologiyasi: iboralar, so‘z o‘zagi va daktil alifbosi</span>
                </li>
                <li className="flex items-start gap-2.5">
                  <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-accent-600" aria-hidden="true" />
                  <span>Qo‘l, barmoq, tana va yuz ifodasini aks ettiruvchi 3D inson avatari</span>
                </li>
                <li className="flex items-start gap-2.5">
                  <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-accent-600" aria-hidden="true" />
                  <span>To‘xtatish, davom ettirish, qayta ko‘rish va tezlikni boshqarish</span>
                </li>
              </ul>
            </div>
            <div className="mt-6 border-t border-white/65 pt-4 sm:mt-8">
              <Link to="/matn" className="btn-accent w-full sm:w-auto">
                Matndan imo-ishoraga o‘tish
                <ArrowRight className="h-5 w-5 transition group-hover:translate-x-1" aria-hidden="true" />
              </Link>
            </div>
          </article>
        </div>
      </section>

      {/* Imo-ishoralarni o'rganish kursi bloki */}
      <section className="container-page pb-6 sm:pb-8">
        <div className="card overflow-hidden p-5 sm:p-8" style={{ background: 'linear-gradient(125deg, rgba(224,240,255,0.68) 0%, rgba(255,255,255,0.52) 50%, rgba(217,251,236,0.62) 100%)' }}>
          <div className="flex flex-col items-start justify-between gap-5 lg:flex-row lg:items-center lg:gap-6">
            <div className="max-w-2xl">
              <span className="badge bg-brand-100/75 text-brand-900">
                <GraduationCap className="h-3.5 w-3.5" aria-hidden="true" />
                Yangi bo‘lim · 7 ta mavzu, 100 ta 3D dars
              </span>
              <h2 className="mt-3 font-display text-xl font-bold text-ink sm:text-2xl lg:text-3xl">
                O‘zbek imo-ishora tilini noldan bosqichma-bosqich o‘rganing
              </h2>
              <p className="mt-2 text-sm leading-relaxed text-ink-soft sm:text-base">
                Alifbo, salomlashish, raqamlar, kundalik so‘zlar, his-tuyg‘ular, savol-javoblar va hayotiy suhbatlar —
                har bir harakatni 3D avatarda 0.25× gacha sekinlashtirib, yaqinlashtirib va qayta ko‘rib mashq qiling.
              </p>
            </div>
            <Link to="/organish" className="btn-primary w-full shrink-0 sm:w-auto">
              <GraduationCap className="h-5 w-5" aria-hidden="true" />
              O‘rganishni boshlash
              <ArrowRight className="h-5 w-5" aria-hidden="true" />
            </Link>
          </div>
        </div>
      </section>

      {/* Lug'at va AI o'qitish bloki */}
      <section className="container-page pb-8 sm:pb-12">
        <div className="glass-dark p-5 text-white sm:p-8 lg:p-10">
          <div className="flex flex-col items-start justify-between gap-5 lg:flex-row lg:items-center lg:gap-6">
            <div className="max-w-2xl">
              <span className="badge border-white/25 bg-white/15 text-brand-100">Faqat haqiqiy O‘zbek imo-ishora tili</span>
              <h2 className="mt-3 font-display text-xl font-bold sm:text-2xl lg:text-3xl">
                Yangi imo-ishoralarni qo‘shish va AI aniqligini oshirish studiyasi
              </h2>
              <p className="mt-2 text-sm leading-relaxed text-slate-200 sm:text-base">
                Tizim ASL yoki boshqa xorijiy imo-ishora tillarini o‘zbek tili sifatida ko‘rsatmaydi. Mutaxassislar va
                foydalanuvchilar kamera orqali yangi o‘zbek imo-ishoralarini yozib qo‘shishi, modelni bir tugma bilan
                qayta o‘qitishi va 3D avatar lug‘atini boyitishi mumkin.
              </p>
            </div>
            <Link to="/lugat" className="btn-glass-light w-full shrink-0 sm:w-auto">
              <BookOpen className="h-5 w-5" aria-hidden="true" />
              Lug‘at va o‘qitish studiyasi
            </Link>
          </div>
        </div>
      </section>
    </div>
  )
}
