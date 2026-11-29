import { Building, Building2, Clock3, DollarSign, MapPin, MessageCircle, Phone, TrendingUp, Users2 } from "lucide-react";
import { Link } from "wouter";
import WeatherWidget from "@/components/WeatherWidget";
import { officialLinks } from "@shared/municipality";

const municipalStatistics = [
  {
    icon: Users2,
    label: "População — Censo 2022",
    value: "8.833",
    iconClass: "text-[#0B663C]",
    iconBackground: "bg-[#e6efe7]",
  },
  {
    icon: MapPin,
    label: "Área — 2025",
    value: "209,262 km²",
    iconClass: "text-[#0B663C]",
    iconBackground: "bg-[#e6efe7]",
  },
  {
    icon: Building2,
    label: "Densidade Demográfica — 2022",
    value: "42,21 hab/km²",
    iconClass: "text-[#b8482c]",
    iconBackground: "bg-[#f8ece5]",
  },
  {
    icon: DollarSign,
    label: "PIB per capita — 2023",
    value: "R$ 41.505,75",
    iconClass: "text-[#9b7414]",
    iconBackground: "bg-[#f7f0dc]",
  },
  {
    icon: TrendingUp,
    label: "IDHM — 2010",
    value: "0,746",
    iconClass: "text-[#397568]",
    iconBackground: "bg-[#e7f0ed]",
  },
];

export default function MunicipalHighlightsSection() {
  return (
    <section className="bg-[#f3f6f1] px-4 py-10 sm:py-12">
      <div className="mx-auto max-w-7xl">
        <div className="grid grid-cols-1 items-stretch gap-5 lg:grid-cols-3">
          <WeatherWidget
            variant="detailed"
            className="h-full min-h-[450px] rounded-2xl border border-[#dce7da] bg-[#edf4eb] p-5 shadow-sm lg:order-2"
          />

          <section
            aria-labelledby="urania-stats-title"
            className="order-3 flex h-full min-h-[450px] flex-col rounded-2xl border border-[#e6e8df] bg-[#fffefa] p-5 shadow-sm sm:p-6"
          >
            <h2
              id="urania-stats-title"
              className="mb-4 flex items-center gap-2 border-b border-[#e8e9e0] pb-3 text-lg font-semibold text-[#0B663C]"
            >
              <Building aria-hidden="true" size={20} className="text-[#0B663C]" />
              Urânia em Números
            </h2>

            <div className="flex flex-1 flex-col justify-between gap-2.5">
              {municipalStatistics.map(({ icon: Icon, label, value, iconClass, iconBackground }) => (
                <div key={label} className="flex items-center gap-3 rounded-xl bg-[#f4f6f0] px-3 py-2.5">
                  <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full ${iconBackground}`}>
                    <Icon aria-hidden="true" size={17} className={iconClass} />
                  </span>
                  <div className="min-w-0">
                    <p className="text-xs leading-snug text-[#657168]">{label}</p>
                    <p className="mt-0.5 text-sm font-semibold text-[#284b39]">{value}</p>
                  </div>
                </div>
              ))}
            </div>

            <p className="mt-4 border-t border-[#e8e9e0] pt-3 text-center text-xs text-[#657168]">
              <a
                href={officialLinks.ibge}
                target="_blank"
                rel="noopener noreferrer"
                className="underline decoration-[#b49a4d] underline-offset-2 transition-colors hover:text-[#0B663C] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0B663C]"
              >
                Fonte: IBGE — Urânia/SP
              </a>
            </p>
          </section>

          <section
            aria-labelledby="contact-title"
            className="order-1 flex h-full min-h-[450px] flex-col rounded-2xl bg-[#0B663C] p-5 text-[#f8f7ee] shadow-sm sm:p-6"
          >
            <div className="mb-5 border-b border-white/20 pb-4">
              <p className="mb-2 text-[11px] font-semibold uppercase tracking-[0.16em] text-[#f2c94c]">
                Estamos à disposição
              </p>
              <h2 id="contact-title" className="text-xl font-semibold tracking-tight">
                Contato e atendimento
              </h2>
            </div>

            <div className="flex flex-1 flex-col gap-5">
              <a
                href="tel:+551736341177"
                className="group flex items-start gap-3 rounded-xl border border-white/15 bg-white/5 p-3 transition-colors hover:bg-white/10 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#f2c94c]"
              >
                <Phone aria-hidden="true" size={18} className="mt-0.5 shrink-0 text-[#f2c94c]" />
                <span>
                  <span className="block text-xs text-[#d2e0d3]">Telefone</span>
                  <span className="mt-1 block text-sm font-semibold tracking-wide text-white">17 3634-1177</span>
                </span>
              </a>

              <div className="flex items-start gap-3">
                <MapPin aria-hidden="true" size={18} className="mt-0.5 shrink-0 text-[#f2c94c]" />
                <div>
                  <p className="text-xs text-[#d2e0d3]">Endereço</p>
                  <p className="mt-1 text-sm leading-relaxed text-white">
                    Avenida Presidente Kennedy, 1474
                    <br />
                    Urânia — SP
                  </p>
                </div>
              </div>

              <div className="flex items-start gap-3">
                <Clock3 aria-hidden="true" size={18} className="mt-0.5 shrink-0 text-[#f2c94c]" />
                <div>
                  <p className="text-xs text-[#d2e0d3]">Horário de atendimento</p>
                  <p className="mt-1 text-sm leading-relaxed text-white">Segunda à Sexta<br />das 08:30 até as 16h</p>
                </div>
              </div>
            </div>

            <div className="mt-5 flex flex-col gap-2.5 border-t border-white/20 pt-4">
              <a
                href={officialLinks.whatsapp}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex min-h-11 items-center justify-center gap-2 rounded-full bg-[#f2c94c] px-4 py-2 text-sm font-semibold text-[#203a2c] transition-colors hover:bg-[#f7d96f] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
              >
                <MessageCircle aria-hidden="true" size={17} />
                Fale pelo WhatsApp
              </a>
              <Link
                href="/contato"
                className="inline-flex min-h-10 items-center justify-center rounded-full border border-white/35 px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-white/10 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#f2c94c]"
              >
                Acesse a página de contato
              </Link>
            </div>
          </section>
        </div>
      </div>
    </section>
  );
}
