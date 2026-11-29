import { Landmark } from "lucide-react";

export function EditorialSeal() {
  return (
    <section className="relative min-h-[420px] overflow-hidden bg-[#F3F1E7] text-[#153C2D]">
      <div className="grid min-h-[420px] md:grid-cols-[1fr_370px]">
        <div className="relative z-10 flex flex-col justify-center px-7 py-12 sm:px-12 lg:px-[72px]">
          <h1 className="font-sans text-4xl font-bold leading-tight tracking-tight sm:text-[48px]">
            Vereadores
          </h1>
          <p className="mt-5 max-w-[610px] text-[16px] leading-[1.75] text-[#52665B] sm:text-[17px]">
            Conheça os representantes eleitos que trabalham em prol do
            desenvolvimento de nossa cidade. Acompanhe o trabalho dos
            vereadores e fiscalize o processo legislativo.
          </p>

          <div className="mt-8 flex items-center gap-3">
            <span className="h-2 w-2 rounded-full bg-[#F2C94C]" />
            <span className="text-[10px] font-bold uppercase tracking-[0.2em] text-[#0B663C]">
              Vozes da comunidade
            </span>
          </div>
        </div>

        <div
          className="relative flex min-h-[230px] items-center justify-center overflow-hidden md:min-h-0 md:rounded-l-[88px]"
          style={{
            background:
              "radial-gradient(circle at 76% 18%, rgba(22,158,88,.42), transparent 42%), linear-gradient(145deg, #0B663C 0%, #075133 55%, #063A29 100%)",
          }}
        >
          <div className="pointer-events-none absolute -right-24 -top-28 h-[350px] w-[350px] rounded-full border border-[#F2C94C]/25" />
          <div className="pointer-events-none absolute -right-8 -top-12 h-[255px] w-[255px] rounded-full border border-[#F2C94C]/20" />
          <div className="pointer-events-none absolute bottom-0 left-0 h-px w-full bg-gradient-to-r from-transparent via-[#F2C94C]/70 to-transparent md:hidden" />

          <div className="relative flex h-[184px] w-[184px] items-center justify-center rounded-full border border-[#F2C94C]/80 bg-[#0B663C]/70 shadow-[0_18px_55px_rgba(3,35,24,.28)]">
            <div className="absolute inset-[10px] rounded-full border border-[#F2C94C]/35" />
            <div className="flex h-[112px] w-[112px] items-center justify-center rounded-full bg-[#F3F1E7] text-[#0B663C]">
              <Landmark aria-hidden="true" size={48} strokeWidth={1.45} />
            </div>
            <span className="absolute -bottom-3 rounded-full border border-[#F2C94C]/70 bg-[#0B663C] px-4 py-1.5 text-[9px] font-bold uppercase tracking-[0.2em] text-[#F3F1E7]">
              Urânia · SP
            </span>
          </div>

          <div className="absolute bottom-7 right-8 hidden text-right md:block">
            <p className="text-[9px] font-semibold uppercase tracking-[0.24em] text-[#E9D991]/80">
              Câmara Municipal
            </p>
            <div className="ml-auto mt-2 h-px w-10 bg-[#F2C94C]/75" />
          </div>
        </div>
      </div>
      <div className="absolute bottom-0 left-0 hidden h-[4px] w-[62%] bg-gradient-to-r from-[#F2C94C] to-transparent md:block" />
    </section>
  );
}
