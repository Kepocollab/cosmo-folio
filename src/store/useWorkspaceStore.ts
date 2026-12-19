import { useSyncExternalStore } from "react";
import { getState, subscribe, workspaceActions } from "./workspaceStore";

export function useWorkspaceStore() {
  const state = useSyncExternalStore(subscribe, getState, getState);
  return {
    state,
    ...workspaceActions,
  };
}
