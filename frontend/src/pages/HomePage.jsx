import { ArrowRight, BookOpen, Brain, Camera, CheckCircle2, Hand, MessageSquareText, Sparkles, Volume2 } from 'lucide-react'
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
      <section className="container-page pt-10 pb-14 sm:pt-16 sm:pb-20">
        <div className="mx-auto max-w-4xl text-center animate-fade-up">
          <span className="inline-flex items-center gap-2 rounded-full border border-brand-200 bg-brand-50 px-4 py-1.5 text-sm font-semibold text-brand-700">
            <Sparkles className="h-4 w-4" aria-hidden="true" />
            Sun’iy intellekt asosidagi O‘zbek imo-ishora tili platformasi
          </span>
          <h1 className="mt-6 font-display text-4xl font-extrabold tracking-tight text-ink sm:text-6xl">
            Muloqotda to‘siqsiz ko‘prik:{' '}
            <span className="gradient-text">imo-ishora va o‘zbek tili</span>
          </h1>
          <p className="mx-auto mt-6 max-w-2xl text-lg leading-relaxed text-ink-soft sm:text-xl">
            Eshitish va gapirish imkoniyati cheklangan yurtdoshlarimiz hamda barcha insonlar o‘rtasida erkin muloqot
            qilish uchun ikki tomonlama avtomatik tarjima tizimi.
          </p>

          <div className="mt-8 flex flex-wrap items-center justify-center gap-4">
            <Link to="/kamera" className="btn-primary btn-lg">
              <Camera className="h-6 w-6" aria-hidden="true" />
              Imo-ishoradan tarjima
            </Link>
            <Link to="/matn" className="btn-secondary btn-lg">
              <MessageSquareText className="h-6 w-6 text-accent-600" aria-hidden="true" />
              Matndan imo-ishoraga
            </Link>
          </div>

          {model && (
            <div className="mt-8 inline-flex flex-wrap items-center justify-center gap-3 rounded-2xl border border-slate-200 bg-white px-5 py-2.5 text-sm text-ink-soft shadow-sm">
              <span className="inline-flex items-center gap-1.5 font-semibold text-ink">
                <Brain className="h-4 w-4 text-brand-600" aria-hidden="true" />
                AI model holati:
              </span>
              {model.trained ? (
                <>
                  <span className="badge bg-accent-50 text-accent-700">Faol · {model.num_signs} ta imo-ishora</span>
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
        <div className="mt-14 grid gap-8 lg:grid-cols-2">
          {/* 1-karta */}
          <article className="card group relative flex flex-col justify-between overflow-hidden p-8 transition hover:-translate-y-1 hover:border-brand-300">
            <div>
              <div className="flex items-center justify-between">
                <span className="flex h-16 w-16 items-center justify-center rounded-3xl bg-brand-600 text-white shadow-glow">
                  <Camera className="h-8 w-8" aria-hidden="true" />
                </span>
                <span className="badge bg-brand-50 text-brand-700">1-yo‘nalish · Kamera orqali</span>
              </div>
              <h2 className="mt-6 font-display text-2xl font-bold text-ink sm:text-3xl">
                Imo-ishoradan o‘zbek tiliga tarjima
              </h2>
              <p className="mt-3 text-base leading-relaxed text-ink-soft">
                Kamera oldida o‘zbek imo-ishora tilida gapiring. Sun’iy intellekt qo‘l, barmoq, yuz ifodasi va tana
                harakatlarini real vaqt rejimida aniqlab, o‘zbek tilidagi matnga aylantiradi va ovoz chiqarib o‘qib beradi.
              </p>
              <ul className="mt-6 space-y-2.5 text-sm font-medium text-ink-soft">
                <li className="flex items-center gap-2.5">
                  <CheckCircle2 className="h-5 w-5 shrink-0 text-brand-600" aria-hidden="true" />
                  Qo‘l (21×2 nuqta), yuz ifodasi va tana holatini birgalikda tahlil qilish
                </li>
                <li className="flex items-center gap-2.5">
                  <CheckCircle2 className="h-5 w-5 shrink-0 text-brand-600" aria-hidden="true" />
                  Real vaqtda avtomatik yangilanadigan tarjima oynasi
                </li>
                <li className="flex items-center gap-2.5">
                  <Volume2 className="h-5 w-5 shrink-0 text-brand-600" aria-hidden="true" />
                  O‘zbek tilida ovoz chiqarib o‘qish (Text-to-Speech)
                </li>
              </ul>
            </div>
            <div className="mt-8 pt-4 border-t border-slate-100">
              <Link to="/kamera" className="btn-primary w-full sm:w-auto">
                Kamera orqali tarjima qilish
                <ArrowRight className="h-5 w-5 transition group-hover:translate-x-1" aria-hidden="true" />
              </Link>
            </div>
          </article>

          {/* 2-karta */}
          <article className="card group relative flex flex-col justify-between overflow-hidden p-8 transition hover:-translate-y-1 hover:border-accent-300">
            <div>
              <div className="flex items-center justify-between">
                <span className="flex h-16 w-16 items-center justify-center rounded-3xl bg-accent-600 text-white shadow-md">
                  <Hand className="h-8 w-8" aria-hidden="true" />
                </span>
                <span className="badge bg-accent-50 text-accent-700">2-yo‘nalish · 3D Avatar</span>
              </div>
              <h2 className="mt-6 font-display text-2xl font-bold text-ink sm:text-3xl">
                O‘zbek tilidan imo-ishoraga tarjima
              </h2>
              <p className="mt-3 text-base leading-relaxed text-ink-soft">
                O‘zbek tilida gap yozing — sun’iy intellekt gapni tahlil qilib, o‘zbek imo-ishora tilidagi
                harakatlar ketma-ketligiga aylantiradi va 3D avatar orqali ravon ko‘rsatib beradi.
              </p>
              <ul className="mt-6 space-y-2.5 text-sm font-medium text-ink-soft">
                <li className="flex items-center gap-2.5">
                  <CheckCircle2 className="h-5 w-5 shrink-0 text-accent-600" aria-hidden="true" />
                  O‘zbek tili morfologiyasi: iboralar, so‘z o‘zagi va daktil alifbosi
                </li>
                <li className="flex items-center gap-2.5">
                  <CheckCircle2 className="h-5 w-5 shrink-0 text-accent-600" aria-hidden="true" />
                  Qo‘l, barmoq, tana va yuz ifodasini aks ettiruvchi 3D inson avatari
                </li>
                <li className="flex items-center gap-2.5">
                  <CheckCircle2 className="h-5 w-5 shrink-0 text-accent-600" aria-hidden="true" />
                  To‘xtatish, davom ettirish, qayta ko‘rish va tezlikni boshqarish
                </li>
              </ul>
            </div>
            <div className="mt-8 pt-4 border-t border-slate-100">
              <Link to="/matn" className="btn-accent w-full sm:w-auto">
                Matndan imo-ishoraga o‘tish
                <ArrowRight className="h-5 w-5 transition group-hover:translate-x-1" aria-hidden="true" />
              </Link>
            </div>
          </article>
        </div>
      </section>

      {/* Lug'at va AI o'qitish bloki */}
      <section className="container-page pb-12">
        <div className="card bg-gradient-to-r from-brand-950 via-brand-900 to-slate-900 p-8 text-white sm:p-10">
          <div className="flex flex-col items-start justify-between gap-6 lg:flex-row lg:items-center">
            <div className="max-w-2xl">
              <span className="badge bg-white/15 text-brand-100">Faqat haqiqiy O‘zbek imo-ishora tili</span>
              <h2 className="mt-3 font-display text-2xl font-bold sm:text-3xl">
                Yangi imo-ishoralarni qo‘shish va AI aniqligini oshirish studiyasi
              </h2>
              <p className="mt-2 text-slate-200">
                Tizim ASL yoki boshqa xorijiy imo-ishora tillarini o‘zbek tili sifatida ko‘rsatmaydi. Mutaxassislar va
                foydalanuvchilar kamera orqali yangi o‘zbek imo-ishoralarini yozib qo‘shishi, modelni bir tugma bilan
                qayta o‘qitishi va 3D avatar lug‘atini boyitishi mumkin.
              </p>
            </div>
            <Link to="/lugat" className="btn bg-white text-brand-900 hover:bg-brand-50 shrink-0">
              <BookOpen className="h-5 w-5" aria-hidden="true" />
              Lug‘at va o‘qitish studiyasi
            </Link>
          </div>
        </div>
      </section>
    </div>
  )
}
