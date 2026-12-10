// The few extension APIs Lateshow's extension uses, typed by hand (Chrome and Firefox both offer them as `chrome.*`).
// ponytail: hand-written, swap for @types/chrome once it uses more than these.

type Tab = { id?: number; url?: string };

declare namespace chrome {
  namespace runtime {
    const onMessage: {
      addListener(
        fn: (
          message: { type?: string },
          sender: { tab?: Tab },
          sendResponse: (response: unknown) => void,
        ) => boolean | void,
      ): void;
    };
  }
  namespace tabs {
    function query(q: { active: boolean; currentWindow: boolean }): Promise<Tab[]>;
    function sendMessage<T>(tabId: number, message: { type: string }): Promise<T>;
    function create(p: { url: string; active?: boolean }): Promise<Tab>;
    function remove(tabId: number): Promise<void>;
    const onUpdated: {
      addListener(fn: (tabId: number, info: { status?: string; url?: string }, tab: Tab) => void): void;
    };
    const onRemoved: { addListener(fn: (tabId: number) => void): void };
    function update(tabId: number, p: { url: string }): Promise<Tab>;
  }
  namespace storage {
    const local: {
      get(key: string): Promise<Record<string, unknown>>;
      set(items: Record<string, unknown>): Promise<void>;
      remove(key: string): Promise<void>;
    };
    const onChanged: {
      addListener(fn: (changes: Record<string, { newValue?: unknown }>, area: string) => void): void;
    };
  }
  namespace alarms {
    function create(name: string, info: { periodInMinutes: number }): void;
    const onAlarm: { addListener(fn: (alarm: { name: string }) => void): void };
  }
  namespace runtime {
    type Port = {
      name: string;
      postMessage(message: unknown): void;
      disconnect(): void;
      onMessage: { addListener(fn: (message: unknown) => void): void };
      onDisconnect: { addListener(fn: () => void): void };
    };
    function connect(info: { name: string }): Port;
    const onConnect: { addListener(fn: (port: Port) => void): void };
    function sendMessage<T>(message: { type: string; [key: string]: unknown }): Promise<T>;
    function getManifest(): { version: string };
    /** Chrome (Firefox has none): asks the store now instead of within hours */
    const requestUpdateCheck:
      | (() => Promise<{ status: "update_available" | "no_update" | "throttled"; version?: string }>)
      | undefined;
    const onUpdateAvailable: { addListener(fn: () => void): void };
    function reload(): void;
  }
  namespace permissions {
    function contains(p: { origins: string[] }): Promise<boolean>;
    function request(p: { origins: string[] }): Promise<boolean>;
  }
}

/** How much must really be watched to mark it (0.5, a test build 0.02: `pnpm ext:test`) */
declare const __MARK_SHARE__: number;

/** The logo's SVG source, built in by esbuild (loader text) */
declare module "@/app/icon.svg" {
  const svg: string;
  export default svg;
}

/** Lateshow's address, set at build time (production, or http://localhost:3000 for `pnpm ext:dev`) */
declare const __LATESHOW__: string;
/** The same without a port, for site patterns (they can't hold one) */
declare const __LATESHOW_MATCH__: string;
