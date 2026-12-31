/// <reference types="vite/client" />

declare module "*.glb?url" {
  const src: string;
  export default src;
}

declare module "*.glb.gz?url" {
  const src: string;
  export default src;
}
/// <reference types="vite/client" />
declare module "*.webm" {
  const src: string;
  export default src;
}
