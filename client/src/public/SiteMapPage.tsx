import { Helmet } from 'react-helmet';
import { Link } from 'wouter';

const siteMapSections = [
  {
    title: 'Início',
    links: [{ label: 'Página inicial', href: '/' }],
  },
  {
    title: 'A Câmara',
    links: [
      { label: 'Vereadores', href: '/vereadores' },
      { label: 'Mesa Diretora', href: '/mesa-diretora' },
      { label: 'Comissões', href: '/comissoes' },
      { label: 'Contato', href: '/contato' },
    ],
  },
  {
    title: 'Atividades Legislativas',
    links: [
      { label: 'Atividades legislativas', href: '/atividades' },
      { label: 'Documentos', href: '/documentos' },
      { label: 'Sessões legislativas', href: '/sessoes' },
      { label: 'Pesquisa', href: '/pesquisa' },
    ],
  },
  {
    title: 'Notícias e serviços',
    links: [
      { label: 'Notícias', href: '/noticias' },
      { label: 'Formulários', href: '/public/formularios' },
      { label: 'Manifestações', href: '/manifestacoes' },
      { label: 'Ouvidoria e e-SIC', href: '/ouvidoria' },
      { label: 'Registrar manifestação', href: '/ouvidoria/nova/OUVIDORIA' },
      { label: 'Solicitar informação (e-SIC)', href: '/ouvidoria/nova/ESIC' },
      { label: 'Consultar protocolo', href: '/ouvidoria/consultar' },
    ],
  },
  {
    title: 'Transparência e compras públicas',
    links: [
      { label: 'Emendas impositivas', href: '/emendas-publicas' },
      { label: 'Licitações', href: '/licitacoes' },
      { label: 'Contratos', href: '/contratos' },
    ],
  },
];

export default function SiteMapPage() {
  return (
    <div className="min-h-[50vh] px-4 py-10 text-slate-900 dark:text-slate-100 sm:py-14">
      <Helmet>
        <title>Mapa do Site | Câmara Municipal de Urânia</title>
        <meta
          name="description"
          content="Encontre as páginas e os serviços do portal da Câmara Municipal de Urânia."
        />
      </Helmet>

      <div className="mx-auto max-w-7xl">
        <div className="mb-8 rounded-2xl px-6 py-8 text-white shadow-sm sm:px-8" style={{ background: 'var(--public-hero-gradient)' }}>
          <p className="mb-2 text-sm font-semibold uppercase tracking-wide text-white/80">
            Navegação
          </p>
          <h1 className="text-3xl font-bold tracking-tight sm:text-4xl">Mapa do Site</h1>
          <p className="mt-3 text-base text-white/90">
            Acesse rapidamente as principais páginas e serviços do portal.
          </p>
        </div>

        <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4">
          {siteMapSections.map((section, index) => (
            <section
              key={section.title}
              aria-labelledby={`site-map-section-${index}`}
              className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-700 dark:bg-slate-800"
            >
              <h2
                id={`site-map-section-${index}`}
                className="mb-4 text-lg font-semibold text-[#0B663C] dark:text-white"
              >
                {section.title}
              </h2>
              <ul className="space-y-3">
                {section.links.map((link) => (
                  <li key={link.href}>
                    <Link
                      href={link.href}
                      className="inline-flex rounded-sm text-sm text-slate-700 underline-offset-4 hover:text-[#0B663C] hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0B663C] dark:text-slate-200 dark:hover:text-[#169E58]"
                    >
                      {link.label}
                    </Link>
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </div>
      </div>
    </div>
  );
}
