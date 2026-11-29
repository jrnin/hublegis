export const sessionTurnTypes = ["Único", "Dois Turnos", "Suplementar"] as const;

export type SessionTurnType = (typeof sessionTurnTypes)[number];

export function isSessionTurnType(value: string): value is SessionTurnType {
  return (sessionTurnTypes as readonly string[]).includes(value);
}
