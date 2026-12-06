/** No-op stubs for @wailsio/runtime under VITE_MOCK=1. */

export const Events = {
  On: () => () => undefined,
  Off: () => undefined,
  Once: () => undefined,
  Emit: async () => undefined,
};

export const Dialogs = {
  Info: async () => undefined,
  Warning: async () => undefined,
  Error: async () => undefined,
  Question: async () => true,
  OpenFile: async () => null,
  SaveFile: async () => null,
};

export const Window = {
  Minimise: async () => undefined,
  Maximise: async () => undefined,
  UnMaximise: async () => undefined,
  SetTitle: async () => undefined,
  Center: async () => undefined,
  Close: async () => undefined,
  Hide: async () => undefined,
  Show: async () => undefined,
};

export const Call = {
  ByID: async () => undefined,
};

export const Create = {
  Create: () => undefined,
};

export const WML = {
  Reload: () => undefined,
};

export class CancellablePromise extends Promise<unknown> {}

export default {
  Events,
  Dialogs,
  Window,
  Call,
  Create,
  WML,
  CancellablePromise,
};
