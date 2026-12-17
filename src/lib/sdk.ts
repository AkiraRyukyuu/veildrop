"use client";
// Lazy, client-only loader for @anomaorg/anoma-app-sdk@2.0.1.
// The SDK ships a wasm-bindgen module that arm-bindings loads with
// new URL("…/index_bg.wasm", import.meta.url); importing it only in the browser
// keeps it out of the server bundle and out of prerendering.
import type * as AnomaSdk from "@anomaorg/anoma-app-sdk";

export type Sdk = typeof AnomaSdk;

let sdkPromise: Promise<Sdk> | null = null;

export function loadSdk(): Promise<Sdk> {
  if (typeof window === "undefined") {
    return Promise.reject(new Error("The AnomaPay SDK only runs in the browser"));
  }
  if (!sdkPromise) {
    sdkPromise = (async () => {
      const sdk = await import("@anomaorg/anoma-app-sdk");
      await sdk.initSdk();
      return sdk;
    })().catch((err) => {
      sdkPromise = null;
      throw err;
    });
  }
  return sdkPromise;
}
