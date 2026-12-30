// Home slice entry point (Shahd). Pure logic, no renderer dependency:
// Three.js scene code imports this; tests run it headless in Node.
export * from "./economy.ts";
export * from "./elevator.ts";
export * from "./interactions.ts";

export * from "./family.ts";
export * from "./neighbors.ts";
export * from "./dialogue.ts";
export * from "./phone-host.ts";
