export const accountRegistrationSuccessMessage =
  "Cadastro recebido. Se aplicável, as instruções de verificação serão enviadas ao canal cadastrado.";

export function accountRegistrationResponse() {
  return { success: true as const, message: accountRegistrationSuccessMessage };
}

export async function deliverRegistrationVerification(
  send: (token: string, url: string) => Promise<boolean>,
  token: string,
  url: string,
) {
  const delivered = await send(token, url);
  return { delivered, response: accountRegistrationResponse() };
}
