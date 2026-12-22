declare module 'three/examples/jsm/loaders/KTX2Loader.js' {
  export class KTX2Loader {
    setTranscoderPath(path: string): this;
    detectSupport(renderer: unknown): this;
    loadAsync(url: string): Promise<Record<string, unknown>>;
    dispose(): void;
  }
}
