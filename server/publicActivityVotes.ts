type VoteRecord = {
  vote: boolean;
  user?: { name?: unknown } | null;
};

export function getPublicActivityVoteNames(votes: readonly VoteRecord[]) {
  const approveVoters: string[] = [];
  const rejectVoters: string[] = [];

  for (const vote of votes) {
    const name = typeof vote.user?.name === "string" ? vote.user.name.trim() : "";
    if (!name) continue;

    (vote.vote ? approveVoters : rejectVoters).push(name);
  }

  return { approveVoters, rejectVoters };
}
