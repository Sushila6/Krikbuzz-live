import { EventEmitter } from "events";

// Every committed ball is published here. The WebSocket hub (Step 5) listens.
export const ballBus = new EventEmitter();
ballBus.setMaxListeners(0);