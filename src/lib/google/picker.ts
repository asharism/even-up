import { AppError } from "../errors";
import { getToken } from "./auth";
import { config, missingConfig } from "./config";
import { loadScript } from "./load-script";

async function loadPicker() {
  try {
    await loadScript("https://apis.google.com/js/api.js");
    await new Promise<void>((resolve, reject) =>
      window.gapi!.load("picker", { callback: resolve, onerror: () => reject(new Error("picker")) }),
    );
  } catch {
    throw new AppError("Google's file picker didn't load. Check your connection and any content blocker.");
  }
}

/**
 * Asks the user to choose one shared file. Under the drive.file scope this is what lets the app
 * open a file that someone else created. Resolves to false when they cancel.
 */
export async function pickFile(fileId: string): Promise<boolean> {
  if (missingConfig.length > 0) {
    throw new AppError("This site isn't set up to open shared groups yet. Ask whoever runs it.");
  }
  await loadPicker();
  const picker = window.google!.picker!;
  const token = getToken();
  return new Promise((resolve, reject) => {
    const view = new picker.DocsView(picker.ViewId.SPREADSHEETS)
      .setFileIds(fileId)
      .setMode(picker.DocsViewMode.LIST);
    new picker.PickerBuilder()
      .setTitle("Choose this group's file")
      .addView(view)
      .enableFeature(picker.Feature.NAV_HIDDEN)
      .setAppId(config.appId)
      .setDeveloperKey(config.apiKey)
      .setOAuthToken(token)
      .setCallback((data) => {
        if (data.action === picker.Action.PICKED) resolve(data.docs?.[0]?.id === fileId);
        if (data.action === picker.Action.CANCEL) resolve(false);
        if (data.action === picker.Action.ERROR) {
          reject(new AppError("Google's file picker ran into a problem. Try again."));
        }
      })
      .build()
      .setVisible(true);
  });
}
