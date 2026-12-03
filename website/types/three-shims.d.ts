declare module "three" {
  // Minimal ambient types for locally bundled Three.js 0.172
  const THREE: any;
  export default THREE;
  export const ACESFilmicToneMapping: any;
  export const AmbientLight: any;
  export const Box3: any;
  export const CanvasTexture: any;
  export const CircleGeometry: any;
  export const Color: any;
  export const DirectionalLight: any;
  export const DoubleSide: any;
  export const Group: any;
  export const HemisphereLight: any;
  export const Mesh: any;
  export const MeshBasicMaterial: any;
  export const NormalBlending: any;
  export const PerspectiveCamera: any;
  export const PMREMGenerator: any;
  export const Raycaster: any;
  export const Scene: any;
  export const SRGBColorSpace: any;
  export const Vector2: any;
  export const Vector3: any;
  export const WebGLRenderer: any;
  export const WebGLRenderTarget: any;
  export const HalfFloatType: any;
}

declare module "three/examples/jsm/controls/OrbitControls.js" {
  export const OrbitControls: any;
}

declare module "three/examples/jsm/loaders/GLTFLoader.js" {
  export const GLTFLoader: any;
}

declare module "three/examples/jsm/environments/RoomEnvironment.js" {
  export const RoomEnvironment: any;
}

declare module "three/examples/jsm/postprocessing/EffectComposer.js" {
  export const EffectComposer: any;
}

declare module "three/examples/jsm/postprocessing/RenderPass.js" {
  export const RenderPass: any;
}

declare module "three/examples/jsm/postprocessing/OutlinePass.js" {
  export const OutlinePass: any;
}

declare module "three/examples/jsm/postprocessing/OutputPass.js" {
  export const OutputPass: any;
}
