import { useCallback, useEffect, useState } from "react";
import { defaultDraftService, DraftServiceUnavailableError } from "./service";
import type { DraftListQuery, DraftListResult, DraftReferences, DraftService, DraftSummary } from "./types";
import { BlockedNotice, ErrorNotice, LoadingRows, PageFrame, PageHeader } from "./shared";
import { patchListQuery } from "./viewModel";
import { EmendasListView } from "./EmendasListView";

const pageSize = 10;

export function EmendasList({ service = defaultDraftService }: { service?: DraftService }) {
  const [query, setQuery] = useState<DraftListQuery>({ q: "", page: 1, pageSize });
  const [result, setResult] = useState<DraftListResult | null>(null);
  const [references, setReferences] = useState<DraftReferences | null>(null);
  const [summary, setSummary] = useState<DraftSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [blocked, setBlocked] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    setBlocked(false);
    try {
      const [items, refs] = await Promise.all([service.list(query), service.references()]);
      setResult(items);
      setReferences(refs);
      try {
        setSummary(await service.summary());
      } catch {
        setSummary(null);
      }
    } catch (caught) {
      setResult(null);
      setReferences(null);
      setSummary(null);
      const message = caught instanceof Error
        ? caught.message
        : "O serviço institucional não está disponível.";
      setBlocked(caught instanceof DraftServiceUnavailableError);
      setError(message);
    } finally {
      setLoading(false);
    }
  }, [service, query]);

  useEffect(() => { void load(); }, [load]);

  const setFilter = (patch: Partial<DraftListQuery>) =>
    setQuery((current) => patchListQuery(current, patch));

  if (loading) {
    return <PageFrame>
      <PageHeader title="Emendas impositivas" description="Consulta e acompanhamento de propostas dentro do escopo institucional autorizado." />
      <LoadingRows />
    </PageFrame>;
  }

  if (error) {
    return <PageFrame>
      <PageHeader title="Emendas impositivas" description="Consulta e acompanhamento de propostas dentro do escopo institucional autorizado." />
      {blocked ? <BlockedNotice message={error} /> : <ErrorNotice message={error} onRetry={() => void load()} />}
    </PageFrame>;
  }

  if (!result || !references) {
    return <PageFrame>
      <PageHeader title="Emendas impositivas" description="Consulta e acompanhamento de propostas dentro do escopo institucional autorizado." />
      <BlockedNotice />
    </PageFrame>;
  }

  return <EmendasListView
    result={result}
    references={references}
    summary={summary}
    query={query}
    onFilterChange={setFilter}
    onPageChange={(page) => setQuery((current) => patchListQuery(current, { page }))}
  />;
}

export default EmendasList;
