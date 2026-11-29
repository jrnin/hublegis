export const sessionVotingRuleTypes = [
  "Votação ostensiva (ou aberta)",
  "Votação secreta",
] as const;

export type SessionVotingRuleType = (typeof sessionVotingRuleTypes)[number];
export const secretSessionVotingRule: SessionVotingRuleType = "Votação secreta";

export function isSessionVotingRuleType(value: string): value is SessionVotingRuleType {
  return (sessionVotingRuleTypes as readonly string[]).includes(value);
}
