import { useEffect, useState, type FormEvent } from "react";
import { useLocation } from "wouter";
import { ArrowRight, FileText, Gavel, RefreshCw } from "lucide-react";

type SearchDestination = "activities" | "documents";

type OptionCatalog = {
  activities: { types: string[]; exercises: string[] };
  documents: { types: string[]; exercises: string[] };
};

const ActivityDocumentSearchSection = () => {
  const [, setLocation] = useLocation();
  const [destination, setDestination] = useState<SearchDestination>("activities");
  const [selectedType, setSelectedType] = useState("");
  const [selectedExercise, setSelectedExercise] = useState("");
  const [catalog, setCatalog] = useState<OptionCatalog | null>(null);
  const [catalogStatus, setCatalogStatus] = useState<"loading" | "ready" | "error">("loading");
  const [retryCount, setRetryCount] = useState(0);

  useEffect(() => {
    let isCurrent = true;

    const loadOptions = async () => {
      setCatalogStatus("loading");
      try {
        const response = await fetch("/api/public/activity-document-options");
        if (!response.ok) throw new Error("Não foi possível carregar as opções.");
        const data = (await response.json()) as OptionCatalog;
        if (!Array.isArray(data?.activities?.types) ||
            !Array.isArray(data?.activities?.exercises) ||
            !Array.isArray(data?.documents?.types) ||
            !Array.isArray(data?.documents?.exercises)) {
          throw new Error("As opções recebidas estão indisponíveis.");
        }
        if (isCurrent) {
          setCatalog(data);
          setCatalogStatus("ready");
        }
      } catch {
        if (isCurrent) setCatalogStatus("error");
      }
    };

    void loadOptions();
    return () => {
      isCurrent = false;
    };
  }, [retryCount]);

  const availableOptions = catalog?.[destination];

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const route = destination === "activities" ? "/atividades" : "/documentos";
    const params = new URLSearchParams();
    if (selectedType) params.set("tipo", selectedType);
    if (selectedExercise) params.set("exercicio", selectedExercise);
    const query = params.toString();
    setLocation(query ? `${route}?${query}` : route);
  };

  const handleDestinationChange = (nextDestination: SearchDestination) => {
    setDestination(nextDestination);
    setSelectedType("");
    setSelectedExercise("");
  };

  const optionsPlaceholder = (kind: "type" | "exercise") => {
    if (catalogStatus === "loading") return "Carregando opções...";
    if (catalogStatus === "error") return "Opções indisponíveis";
    const options = kind === "type" ? availableOptions?.types : availableOptions?.exercises;
    if (!options?.length) return kind === "type" ? "Nenhum tipo cadastrado" : "Nenhum exercício cadastrado";
    return kind === "type" ? "Todos os tipos" : "Todos os exercícios";
  };

  const optionsDisabled = catalogStatus !== "ready";

  return (
    <section
      aria-labelledby="public-search-title"
      className="relative isolate overflow-hidden border-y border-[#dce8dd] bg-[#f3f7f1] py-12 sm:py-16"
    >
      <div
        aria-hidden="true"
        className="absolute -right-24 -top-32 -z-10 h-80 w-80 rounded-full border-[1px] border-[#dce8dd] sm:h-[26rem] sm:w-[26rem]"
      />
      <div
        aria-hidden="true"
        className="absolute -right-10 -top-16 -z-10 h-52 w-52 rounded-full border-[1px] border-[#e3ece2] sm:h-72 sm:w-72"
      />

      <div className="mx-auto grid max-w-7xl gap-8 px-4 sm:px-6 lg:grid-cols-[minmax(0,0.85fr)_minmax(420px,1.15fr)] lg:items-center lg:gap-14">
        <div className="max-w-xl">
          <p className="mb-3 flex items-center gap-2 text-[11px] font-bold uppercase tracking-[0.18em] text-[#59745e]">
            <span className="h-px w-7 bg-[#98b59a]" />
            Consulta pública
          </p>
          <h2
            id="public-search-title"
            className="max-w-lg text-3xl font-bold leading-tight tracking-[-0.035em] text-[#183b29] sm:text-[2.65rem]"
          >
            Encontre o que acontece na Câmara.
          </h2>
          <p className="mt-3 max-w-md text-sm leading-6 text-[#5c6d60] sm:text-base">
            Pesquise atividades legislativas e documentos oficiais em um só lugar.
          </p>
        </div>

        <form
          onSubmit={handleSubmit}
          className="rounded-[1.4rem] border border-[#dce7dc] bg-[#fffefa] p-4 shadow-[0_16px_44px_-32px_rgba(24,59,41,0.38)] sm:p-6"
        >
          <fieldset>
            <legend className="mb-3 text-sm font-semibold text-[#334b38]">
              Escolha onde pesquisar
            </legend>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              <label
                className={`flex min-h-12 cursor-pointer items-center gap-3 rounded-xl border px-3.5 py-3 text-sm font-semibold transition-colors focus-within:ring-2 focus-within:ring-[#16814b] focus-within:ring-offset-2 ${
                  destination === "activities"
                    ? "border-[#8eb79a] bg-[#edf5ee] text-[#155b36]"
                    : "border-[#e5e9e2] bg-white text-[#59665b] hover:border-[#c1d4c3]"
                }`}
              >
                <input
                  type="radio"
                  name="search-destination"
                  value="activities"
                  checked={destination === "activities"}
                  onChange={() => handleDestinationChange("activities")}
                  className="sr-only"
                />
                <Gavel aria-hidden="true" className="h-[18px] w-[18px] shrink-0" />
                <span>Atividades legislativas</span>
                <span
                  aria-hidden="true"
                  className={`ml-auto h-4 w-4 rounded-full border ${
                    destination === "activities"
                      ? "border-[5px] border-[#16814b] bg-white"
                      : "border-[#bbc6bb] bg-white"
                  }`}
                />
              </label>
              <label
                className={`flex min-h-12 cursor-pointer items-center gap-3 rounded-xl border px-3.5 py-3 text-sm font-semibold transition-colors focus-within:ring-2 focus-within:ring-[#16814b] focus-within:ring-offset-2 ${
                  destination === "documents"
                    ? "border-[#8eb79a] bg-[#edf5ee] text-[#155b36]"
                    : "border-[#e5e9e2] bg-white text-[#59665b] hover:border-[#c1d4c3]"
                }`}
              >
                <input
                  type="radio"
                  name="search-destination"
                  value="documents"
                  checked={destination === "documents"}
                  onChange={() => handleDestinationChange("documents")}
                  className="sr-only"
                />
                <FileText aria-hidden="true" className="h-[18px] w-[18px] shrink-0" />
                <span>Documentos públicos</span>
                <span
                  aria-hidden="true"
                  className={`ml-auto h-4 w-4 rounded-full border ${
                    destination === "documents"
                      ? "border-[5px] border-[#16814b] bg-white"
                      : "border-[#bbc6bb] bg-white"
                  }`}
                />
              </label>
            </div>
          </fieldset>

          <div className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="space-y-2">
              <label htmlFor="public-record-type" className="block text-sm font-semibold text-[#334b38]">
                Tipo de registro
              </label>
              <select
                id="public-record-type"
                name="tipo"
                value={selectedType}
                onChange={(event) => setSelectedType(event.target.value)}
                disabled={optionsDisabled || !availableOptions?.types.length}
                className="h-12 w-full rounded-xl border border-[#d8e1d7] bg-white px-3 text-sm text-[#263b2d] outline-none transition focus:border-[#4d8d61] focus:ring-2 focus:ring-[#4d8d61]/20 disabled:cursor-not-allowed disabled:bg-[#f3f5f1] disabled:text-[#899389]"
              >
                <option value="">{optionsPlaceholder("type")}</option>
                {availableOptions?.types.map((type) => (
                  <option key={type} value={type}>{type}</option>
                ))}
              </select>
            </div>
            <div className="space-y-2">
              <label htmlFor="public-record-exercise" className="block text-sm font-semibold text-[#334b38]">
                Exercício
              </label>
              <select
                id="public-record-exercise"
                name="exercicio"
                value={selectedExercise}
                onChange={(event) => setSelectedExercise(event.target.value)}
                disabled={optionsDisabled || !availableOptions?.exercises.length}
                className="h-12 w-full rounded-xl border border-[#d8e1d7] bg-white px-3 text-sm text-[#263b2d] outline-none transition focus:border-[#4d8d61] focus:ring-2 focus:ring-[#4d8d61]/20 disabled:cursor-not-allowed disabled:bg-[#f3f5f1] disabled:text-[#899389]"
              >
                <option value="">{optionsPlaceholder("exercise")}</option>
                {availableOptions?.exercises.map((exercise) => (
                  <option key={exercise} value={exercise}>{exercise}</option>
                ))}
              </select>
            </div>
          </div>

          {catalogStatus === "error" && (
            <div role="alert" className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#eadfd4] bg-[#fffaf5] px-3.5 py-3">
              <p className="text-sm text-[#765b45]">Não foi possível carregar os filtros disponíveis.</p>
              <button
                type="button"
                onClick={() => setRetryCount((count) => count + 1)}
                className="inline-flex min-h-9 items-center gap-2 rounded-lg px-3 text-sm font-semibold text-[#155b36] transition hover:bg-[#edf5ee] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#16814b] focus-visible:ring-offset-2"
              >
                <RefreshCw aria-hidden="true" className="h-4 w-4" />
                Tentar novamente
              </button>
            </div>
          )}

          <div className="mt-5 flex flex-col gap-2 sm:flex-row sm:justify-end">
            <button
              type="submit"
              className="inline-flex h-12 shrink-0 items-center justify-center gap-2 rounded-xl bg-[#0B663C] px-5 text-sm font-bold text-white transition-colors hover:bg-[#084e2f] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#16814b] focus-visible:ring-offset-2"
            >
              Pesquisar
              <ArrowRight aria-hidden="true" className="h-4 w-4" />
            </button>
          </div>
        </form>
      </div>
    </section>
  );
};

export default ActivityDocumentSearchSection;
