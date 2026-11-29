// One bounded pass for an external scheduler. Uses the same database locks,
// persistent queue and provider idempotency as the web-process worker.
import { neonSql } from "../server/db";
import { ContractNotices, ResendContractDelivery } from "../server/procurement/notices";
import { PROCUREMENT_WRITE_LOCK } from "../server/procurement/store";

const notices = new ContractNotices({
  query: (text, params = []) => neonSql(text, params),
  async lockedWrite(text, params) {
    return (await neonSql.transaction(tx => [tx(PROCUREMENT_WRITE_LOCK), tx(text, params)]))[1];
  },
}, new ResendContractDelivery());

try {
  await notices.run();
  console.log("Verificação de avisos de contratos concluída.");
} catch {
  console.error("Falha na verificação de avisos de contratos. Consulte a conexão de banco e Resend.");
  process.exitCode = 1;
}
