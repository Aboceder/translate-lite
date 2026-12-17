import { execFile } from "node:child_process";
import { chmod } from "node:fs/promises";
import { join } from "node:path";
import { promisify } from "node:util";

import { environment } from "@raycast/api";

const run = promisify(execFile);

/**
 * assets/recognizeText 是 macOS Vision 的封装（universal binary），
 * 运行时框选屏幕区域，把识别到的文字打到 stdout。
 */
export async function recognizeScreenText(): Promise<string> {
  const binary = join(environment.assetsPath, "recognizeText");
  await chmod(binary, 0o755);
  const { stdout } = await run(binary, [], {
    timeout: 120_000,
    maxBuffer: 4 * 1024 * 1024,
  });
  return stdout.trim();
}
