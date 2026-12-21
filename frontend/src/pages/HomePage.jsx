import { ArrowRight, Camera, GraduationCap, MessageSquareText } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { api } from '../api/client'

const CAPABILITIES = [
  {
    to: '/tarjima',
    icon: MessageSquareText,
    iconStyle: 'glass-icon-brand',
    title: 'Matndan imo-ishoraga',
    desc: 'O‘zbek tilida gap yozing — 3D avatar uni qo‘l va barmoq harakatlari bilan ravon ko‘rsatib beradi.',
    cta: 'Tarjima qilish',
  },
  {
    to: '/kamera',
    icon: Camera,
    iconStyle: 'glass-icon-accent',
    title: 'Kameradan matnga',
    desc: 'Kamera oldida imo-ishora ko‘rsating — tizim uni o‘zbekcha matnga aylantiradi va ovozda o‘qiydi.',
    cta: 'Kamerani ochish',
  },
  {
    to: '/organish',
    icon: GraduationCap,
    iconStyle: 'glass-icon-brand',
    title: 'Noldan o‘rganish',
    desc: 'Alifbo, kundalik so‘zlar va hayotiy suhbatlarni 3D avatarda sekinlashtirib, bosqichma-bosqich o‘rganing.',
    cta: 'Darslarni boshlash',
  },
]

export default function HomePage() {
  const [model, setModel] = useState(() => api.peekModelStatus())

  useEffect(() => {
    if (model) return
    api.modelStatus().then(setModel).catch(() => {})
  }, [model])

  return (
    <div className="bg-grid">
      {/* Asosiy qism: bir necha soniyada tushunarli maqsad va 2 ta bosh tugma */}
      <section className="container-page pt-12 pb-12 sm:pt-20 sm:pb-16 lg:pt-24 lg:pb-20">
        <div className="mx-auto max-w-3xl text-center animate-fade-up">
          <p className="glass-pill inline-flex items-center rounded-full px-4 py-1.5 text-xs font-semibold text-brand-800 sm:text-sm">
            O‘zbek imo-ishora tili AI tarjimoni
          </p>

          <h1 className="mt-6 font-display text-3xl font-extrabold leading-[1.12] tracking-tight text-ink sm:text-5xl lg:text-[56px]">
            O‘zbek tili va{' '}
            <span className="gradient-text whitespace-nowrap">imo-ishora</span>{' '}
            o‘rtasida oson muloqot
          </h1>

          <p className="mx-auto mt-5 max-w-2xl text-base leading-relaxed text-ink-soft sm:mt-6 sm:text-lg lg:text-xl">
            O‘zbekcha matnni 3D avatar orqali imo-ishoraga aylantiring, kamera orqali imo-ishorani matnga
            o‘giring yoki bu tilni noldan o‘rganing.
          </p>

          <div className="mt-8 flex flex-col items-stretch justify-center gap-3 sm:mt-10 sm:flex-row sm:items-center sm:gap-4">
            <Link to="/tarjima" className="btn-primary btn-lg w-full sm:w-auto">
              <MessageSquareText className="h-5 w-5" aria-hidden="true" />
              Matnni imo-ishoraga tarjima qilish
            </Link>
            <Link to="/organish" className="btn-secondary btn-lg w-full sm:w-auto">
              <GraduationCap className="h-5 w-5 text-brand-600" aria-hidden="true" />
              Imo-ishora tilini o‘rganish
            </Link>
          </div>

          <div className="mt-7 flex flex-wrap items-center justify-center gap-x-4 gap-y-2 text-xs font-medium text-ink-muted sm:text-sm">
            {model?.trained && (
              <span>{model.num_signs} ta haqiqiy o‘zbek imo-ishorasi tayyor</span>
            )}
            {model?.trained && <span aria-hidden="true" className="hidden opacity-40 sm:inline">·</span>}
            <Link
              to="/kamera"
              className="inline-flex items-center gap-1 font-semibold text-brand-700 transition hover:text-brand-800"
            >
              Kamera orqali tarjima qilish
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </Link>
          </div>
        </div>
      </section>

      {/* 3 ta asosiy imkoniyat — ortiqcha tavsiflarsiz, sokin va tartibli */}
      <section className="container-page pb-8 sm:pb-14" aria-label="Asosiy imkoniyatlar">
        <div className="mx-auto grid max-w-6xl gap-5 sm:gap-6 md:grid-cols-3">
          {CAPABILITIES.map(({ to, icon: Icon, iconStyle, title, desc, cta }) => (
            <Link
              key={to}
              to={to}
              className="card group flex flex-col justify-between p-6 transition-all duration-300 hover:-translate-y-1 hover:shadow-glass sm:p-7"
            >
              <div>
                <span className={`${iconStyle} flex h-12 w-12 items-center justify-center rounded-2xl text-white`}>
                  <Icon className="h-6 w-6" aria-hidden="true" />
                </span>
                <h2 className="mt-5 font-display text-lg font-bold text-ink sm:text-xl">
                  {title}
                </h2>
                <p className="mt-2 text-sm leading-relaxed text-ink-soft">
                  {desc}
                </p>
              </div>
              <span className="mt-6 inline-flex items-center gap-1.5 text-sm font-semibold text-brand-700">
                {cta}
                <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-1" aria-hidden="true" />
              </span>
            </Link>
          ))}
        </div>
      </section>
    </div>
  )
}
