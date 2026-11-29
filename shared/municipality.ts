// Verified against https://cmurania.sp.gov.br/ on 2026-10-22.
// The Chamber's navigation publishes the transparency service over HTTP.
// Keep it as an external link, never an embedded resource or a guessed HTTPS URL.
export const officialLinks = {
  chamber: "https://cmurania.sp.gov.br/",
  transparency: "http://45.175.170.61:8079/transparenciacamara/",
  contracts: "http://45.175.170.61:8079/transparenciacamara/?AcessoIndividual=lnkContratos",
  accounts: "http://45.175.170.61:8079/transparenciacamara/Default.aspx?AcessoIndividual=LnkRelExecucao",
  procurement: "https://cmurania.sp.gov.br/licitacoes/",
  organization: "https://cmurania.sp.gov.br/organograma/",
  staff: "https://cmurania.sp.gov.br/servidores/",
  faq: "https://cmurania.sp.gov.br/perguntas-frequentes/",
  facebook: "https://www.facebook.com/camaraurania",
  instagram: "https://www.instagram.com/camaraurania/",
  youtube: "https://www.youtube.com/@camaraurania/streams",
  whatsapp: "https://wa.me/551736341177",
  ibge: "https://www.ibge.gov.br/cidades-e-estados/sp/urania.html",
  weather: "https://open-meteo.com/",
} as const;

// Open-Meteo geocoding: Urânia, São Paulo, BR (GeoNames ID 3445727).
// https://geocoding-api.open-meteo.com/v1/search?name=Urania&count=5&language=pt&format=json
export const municipality = {
  name: "Urânia/SP",
  latitude: -20.24611,
  longitude: -50.64306,
  timezone: "America/Sao_Paulo",
} as const;
