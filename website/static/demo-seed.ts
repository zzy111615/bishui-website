import { parseStoredState, type DemoState } from "../lib/demo.ts";
import seed from "./demo-state.json" with { type: "json" };

export function createStaticDemoState(): DemoState {
  return parseStoredState(JSON.stringify(seed));
}
