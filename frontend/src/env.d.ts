// Mobile environment declarations — public, non-secret EXPO_PUBLIC_* values only.
declare namespace NodeJS {
  interface ProcessEnv {
    EXPO_PUBLIC_API_URL?: string;
  }
}

declare const process: {
  env: NodeJS.ProcessEnv;
};
