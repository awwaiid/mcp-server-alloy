declare module 'alloy-lang' {
  export interface AlloyResult {
    duration?: number;
    incremental?: boolean;
    instances?: Array<{
      messages: any[];
      skolems: Record<string, any>;
      state: number;
      values: Record<string, any>;
    }>;
    localtime?: string;
    loopstate?: number;
    sigs?: Record<string, any>;
    timezone?: string;
    utctime?: number;
    error?: string;
  }

  export function evalRaw(alloyProgram: string): string;
  export function eval(alloyProgram: string): AlloyResult;

  const alloy: {
    evalRaw: typeof evalRaw;
    eval: typeof eval;
  };

  export default alloy;
}
