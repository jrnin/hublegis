import { Landmark } from "lucide-react";

interface PublicPageHeroProps {
  title: string;
  description: string;
  eyebrow: string;
}

export default function PublicPageHero({ title, description, eyebrow }: PublicPageHeroProps) {
  return (
    <div className="mx-auto max-w-7xl px-4 py-4">
      <section
        className="relative min-h-[300px] overflow-hidden rounded-2xl text-white"
        style={{ background: 'var(--public-hero-gradient)' }}
      >
        <div className="grid min-h-[300px] md:grid-cols-[1fr_370px]">
          <div className="relative z-10 flex flex-col justify-center px-7 py-8 sm:px-12 sm:py-10 lg:px-[72px]">
            <h1 className="font-sans text-4xl font-bold leading-tight tracking-tight sm:text-[48px]">
              {title}
            </h1>
            <p className="mt-5 max-w-[610px] text-[16px] leading-[1.75] text-white/90 sm:text-[17px]">
              {description}
            </p>

            <div className="mt-8 flex items-center gap-3">
              <span className="h-2 w-2 rounded-full bg-[#F2C94C]" aria-hidden="true" />
              <span className="text-[10px] font-bold uppercase tracking-[0.2em] text-white/90">
                {eyebrow}
              </span>
            </div>
          </div>

          <div
            className="relative flex min-h-[190px] items-center justify-center overflow-hidden md:min-h-0 md:rounded-l-[72px]"
            style={{
              background: "rgb(0 0 0 / 10%)",
            }}
          >
            <div className="pointer-events-none absolute -right-24 -top-28 h-[350px] w-[350px] rounded-full border border-[#F2C94C]/25" aria-hidden="true" />
            <div className="pointer-events-none absolute -right-8 -top-12 h-[255px] w-[255px] rounded-full border border-[#F2C94C]/20" aria-hidden="true" />
            <div className="pointer-events-none absolute bottom-0 left-0 h-px w-full bg-gradient-to-r from-transparent via-[#F2C94C]/70 to-transparent md:hidden" aria-hidden="true" />

            <div className="relative flex h-[160px] w-[160px] items-center justify-center rounded-full border border-white/50 bg-white/15 shadow-[0_18px_55px_rgba(3,35,24,.28)]">
              <div className="absolute inset-[10px] rounded-full border border-[#F2C94C]/35" aria-hidden="true" />
              <div className="flex h-[100px] w-[100px] items-center justify-center rounded-full bg-white/90 text-[#0B663C]">
                <Landmark aria-hidden="true" size={42} strokeWidth={1.45} />
              </div>
              <span className="absolute -bottom-3 rounded-full border border-white/60 bg-[#252525]/75 px-4 py-1.5 text-[9px] font-bold uppercase tracking-[0.2em] text-white">
                Urânia · SP
              </span>
            </div>

            <div className="absolute bottom-7 right-8 hidden text-right md:block">
              <p className="text-[9px] font-semibold uppercase tracking-[0.24em] text-white/70">
                Câmara Municipal
              </p>
              <div className="ml-auto mt-2 h-px w-10 bg-white/60" />
            </div>
          </div>
        </div>
        <div className="absolute bottom-0 left-0 hidden h-[4px] w-[62%] bg-gradient-to-r from-[#F2C94C] to-transparent md:block" aria-hidden="true" />
      </section>
    </div>
  );
}
