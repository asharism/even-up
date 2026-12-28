// The parts of Google's browser libraries that Even Up uses.
type TokenResponse = { access_token?: string; expires_in?: number | string; error?: string };

interface PickerBuilder {
  addView(view: DocsView): PickerBuilder;
  enableFeature(feature: string): PickerBuilder;
  setAppId(id: string): PickerBuilder;
  setCallback(callback: (data: { action: string; docs?: { id: string }[] }) => void): PickerBuilder;
  setDeveloperKey(key: string): PickerBuilder;
  setOAuthToken(token: string): PickerBuilder;
  setTitle(title: string): PickerBuilder;
  build(): { setVisible(visible: boolean): void };
}

interface DocsView {
  setFileIds(ids: string): DocsView;
  setMode(mode: string): DocsView;
}

interface Window {
  google?: {
    accounts?: {
      oauth2: {
        initTokenClient(config: {
          client_id: string;
          scope: string;
          callback: (response: TokenResponse) => void;
          error_callback: (error: { type: string }) => void;
        }): { requestAccessToken(options: { prompt: string }): void };
        hasGrantedAllScopes(response: TokenResponse, scope: string): boolean;
      };
    };
    picker?: {
      Action: { PICKED: string; CANCEL: string; ERROR: string };
      DocsView: new (viewId: string) => DocsView;
      DocsViewMode: { LIST: string };
      Feature: { NAV_HIDDEN: string };
      PickerBuilder: new () => PickerBuilder;
      ViewId: { SPREADSHEETS: string };
    };
  };
  gapi?: { load(library: string, options: { callback: () => void; onerror: () => void }): void };
}
