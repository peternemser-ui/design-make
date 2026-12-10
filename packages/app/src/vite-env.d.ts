/// <reference types="vite/client" />

/**
 * The committed example designs live outside the package (repo /examples) and
 * are produced by the demo pipeline. They are typed as unknown and validated
 * with validateDesign at load time, so the app compiles independently of them.
 */
declare module '@examples/*' {
  const data: unknown;
  export default data;
}
