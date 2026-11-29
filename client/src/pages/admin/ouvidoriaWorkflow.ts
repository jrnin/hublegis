export type WorkflowState = {
  domain: "OUVIDORIA" | "ESIC";
  code: string;
  label: string;
  sortOrder: number;
};

// Use the configured catalog, not states represented in the current queue.
export function workflowStateOptions(states: WorkflowState[]) {
  return [...new Map(states.map((state) => [state.code, state])).values()]
    .sort((a, b) => a.sortOrder - b.sortOrder)
    .map((state) => ({
      value: state.code,
      label: state.label,
    }));
}
