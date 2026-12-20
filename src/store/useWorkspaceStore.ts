import { useSyncExternalStore } from "react";
import type { WorkspaceState } from "../types";
import { getState, subscribe, workspaceActions } from "./workspaceStore";

export { workspaceActions };

export function useWorkspaceState(): WorkspaceState {
  return useSyncExternalStore(subscribe, getState, getState);
}
