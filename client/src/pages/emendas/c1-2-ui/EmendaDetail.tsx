import { useEffect, useState } from "react";
import { useParams } from "wouter";
import { defaultDraftService, DraftServiceUnavailableError } from "./service";
import type { DraftDetail as DraftDetailData, DraftReferences, DraftService } from "./types";
import { BackLink, BlockedNotice, ErrorNotice, LoadingRows, PageFrame, PageHeader } from "./shared";
import { EmendaDetailView } from "./EmendaDetailView";

export function EmendaDetail({
  service = defaultDraftService,
  recordId,
}: {
  service?: DraftService;
  recordId?: string;
}) {
  const params = useParams<{ id?: string }>();
  const id = recordId ?? params.id;
  const [detail, setDetail] = useState<DraftDetailData | null>(null);
  const [references, setReferences] = useState<DraftReferences | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [blocked, setBlocked] = useState(false);

  useEffect(() => {
    let active = true;
    async function load() {
      setLoading(true);
      setError("");
      setBlocked(false);
      try {
        if (!id) throw new Error("Identificador da emenda indisponível.");
        const [response, refs] = await Promise.all([service.detail(id), service.references()]);
        if (active) {
          setDetail(response);
          setReferences(refs);
        }
      } catch (caught) {
        if (active) {
          setDetail(null);
          setReferences(null);
          setError(caught instanceof Error ? caught.message : "Não foi possível carregar o detalhe.");
          setBlocked(caught instanceof DraftServiceUnavailableError);
        }
      } finally {
        if (active) setLoading(false);
      }
    }
    void load();
    return () => { active = false; };
  }, [service, id]);

  if (loading) {
    return <PageFrame>
      <div className="mb-5"><BackLink /></div>
      <PageHeader title="Detalhe da emenda" description="Registro da proposta, escopo institucional e revisões imutáveis." />
      <LoadingRows />
    </PageFrame>;
  }

  if (error) {
    return <PageFrame>
      <div className="mb-5"><BackLink /></div>
      <PageHeader title="Detalhe da emenda" description="Registro da proposta, escopo institucional e revisões imutáveis." />
      {blocked ? <BlockedNotice message={error} /> : <ErrorNotice message={error} />}
    </PageFrame>;
  }

  if (!detail || !references) {
    return <PageFrame>
      <div className="mb-5"><BackLink /></div>
      <PageHeader title="Detalhe da emenda" description="Registro da proposta, escopo institucional e revisões imutáveis." />
      <ErrorNotice message="O serviço não retornou um registro e referências válidos para este identificador." />
    </PageFrame>;
  }

  return <EmendaDetailView detail={detail} references={references} />;
}

export default EmendaDetail;
