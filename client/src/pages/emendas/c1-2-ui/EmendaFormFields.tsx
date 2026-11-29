import type { DraftFormState, DraftReferences } from "./types";
import { FieldLabel, inputClass } from "./shared";

export type DraftFormUpdater = <K extends keyof DraftFormState>(
  key: K,
  value: DraftFormState[K],
) => void;

export function EmendaFormFields({
  form,
  references,
  onChange,
}: {
  form: DraftFormState;
  references: DraftReferences;
  onChange: DraftFormUpdater;
}) {
  const selectUnit = (value: string) => {
    const unit = references.units.find((candidate) =>
      (candidate.externalReference ?? candidate.id) === value,
    );
    if (!unit) return;
    onChange("recipient", {
      kind: unit.recipientKind,
      displayName: unit.displayName,
      externalReference: unit.externalReference ?? unit.id,
    });
  };

  return <>
    <section className="rounded-lg border border-[#d8e2da] bg-[#fbfcfa] p-4 sm:p-6">
      <h2 className="mb-4 border-b border-[#e3e9e4] pb-3 text-base font-semibold text-[#244a37]">Identificação e autoria</h2>
      <div className="grid gap-4 md:grid-cols-2">
        <div>
          <FieldLabel htmlFor="exercise" required>Exercício</FieldLabel>
          <select id="exercise" required value={form.exerciseYear || ""} onChange={(event) => onChange("exerciseYear", Number(event.target.value))} className={inputClass}>
            <option value="" disabled>Selecione uma referência</option>
            {references.exercises.map((exercise) => <option key={exercise.year} value={exercise.year}>{exercise.label ?? exercise.year}</option>)}
          </select>
        </div>
        <div><FieldLabel htmlFor="number" required>Número</FieldLabel><input id="number" required maxLength={100} value={form.number} onChange={(event) => onChange("number", event.target.value)} className={inputClass} /></div>
        <div className="md:col-span-2">
          <FieldLabel htmlFor="authors" required>Autoria parlamentar</FieldLabel>
          <select id="authors" multiple required value={form.authorIds} onChange={(event) => onChange("authorIds", Array.from(event.target.selectedOptions, (option) => option.value))} className={`${inputClass} min-h-28`} aria-describedby="authors-help">
            {references.authors.map((author) => <option key={author.id} value={author.id}>{author.displayName}</option>)}
          </select>
          <p id="authors-help" className="mt-1 text-xs text-[#728178]">Use Ctrl ou Command para selecionar mais de uma autoria. Opções fornecidas pela referência institucional validada.</p>
        </div>
      </div>
    </section>

    <section className="rounded-lg border border-[#d8e2da] bg-[#fbfcfa] p-4 sm:p-6">
      <h2 className="mb-4 border-b border-[#e3e9e4] pb-3 text-base font-semibold text-[#244a37]">Proposta e destinação</h2>
      <div className="grid gap-4 md:grid-cols-2">
        <div className="md:col-span-2"><FieldLabel htmlFor="description" required>Descrição</FieldLabel><textarea id="description" required maxLength={5000} rows={3} value={form.description} onChange={(event) => onChange("description", event.target.value)} className={inputClass} /></div>
        <div className="md:col-span-2"><FieldLabel htmlFor="justification" required>Justificativa</FieldLabel><textarea id="justification" required maxLength={10000} rows={4} value={form.justification} onChange={(event) => onChange("justification", event.target.value)} className={inputClass} /></div>
        <div>
          <FieldLabel htmlFor="amount" required>Valor proposto</FieldLabel>
          <input id="amount" inputMode="decimal" required value={form.proposedAmount} onChange={(event) => onChange("proposedAmount", event.target.value)} placeholder="Valor decimal" className={`${inputClass} font-mono tabular-nums`} aria-describedby="amount-help" />
          <p id="amount-help" className="mt-1 text-xs text-[#728178]">Texto decimal exato, sem separador de milhar. Não há limite presumido.</p>
        </div>
        <div>
          <FieldLabel htmlFor="currency" required>Moeda e casas decimais</FieldLabel>
          <select id="currency" required value={form.currency ? `${form.currency}|${form.fractionDigits}` : ""} onChange={(event) => {
            const [currency, digits] = event.target.value.split("|");
            onChange("currency", currency);
            onChange("fractionDigits", Number(digits));
          }} className={inputClass}>
            <option value="" disabled>Selecione uma configuração</option>
            {references.currencies.map((currency) => <option key={`${currency.code}-${currency.fractionDigits}`} value={`${currency.code}|${currency.fractionDigits}`}>{currency.code} · {currency.fractionDigits} casa(s)</option>)}
          </select>
        </div>
        <div className="md:col-span-2">
          <FieldLabel htmlFor="recipient-unit" required>Órgão ou unidade destinatária</FieldLabel>
          <select id="recipient-unit" required value={form.recipient.externalReference ?? ""} onChange={(event) => selectUnit(event.target.value)} className={inputClass}>
            <option value="" disabled>Selecione uma unidade oficial</option>
            {form.recipient.externalReference && !references.units.some((unit) => (unit.externalReference ?? unit.id) === form.recipient.externalReference) && <option value={form.recipient.externalReference}>{form.recipient.displayName} · referência atual</option>}
            {references.units.map((unit) => <option key={unit.id} value={unit.externalReference ?? unit.id}>{unit.displayName}</option>)}
          </select>
        </div>
        <div><FieldLabel htmlFor="area" required>Área de aplicação</FieldLabel><input id="area" required maxLength={500} value={form.applicationArea} onChange={(event) => onChange("applicationArea", event.target.value)} className={inputClass} /></div>
        <div className="md:col-span-2"><FieldLabel htmlFor="destination" required>Objeto de destinação</FieldLabel><textarea id="destination" required maxLength={5000} rows={3} value={form.destinationObject} onChange={(event) => onChange("destinationObject", event.target.value)} className={inputClass} /></div>
      </div>
    </section>
  </>;
}
