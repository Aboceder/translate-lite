import {
  closeMainWindow,
  launchCommand,
  LaunchType,
  showHUD,
} from "@raycast/api";

import { recognizeScreenText } from "./lib/ocr";

export default async function Command() {
  await closeMainWindow();

  let text: string;
  try {
    text = await recognizeScreenText();
  } catch (error) {
    await showHUD(`❌ 截图识别失败：${(error as Error).message}`);
    return;
  }

  if (!text) {
    await showHUD("❌ 没有识别到文字");
    return;
  }

  await launchCommand({
    name: "translate",
    type: LaunchType.UserInitiated,
    arguments: { queryText: text },
  });
}
