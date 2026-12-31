import { parentPort, workerData } from "node:worker_threads";
import { extract } from "./extract.ts";

parentPort?.postMessage(await extract(workerData));
