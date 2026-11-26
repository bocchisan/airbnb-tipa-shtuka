import "server-only";
import { cloudflareVideoProvider } from "./cloudflare";
import { testVideoProvider } from "./test-provider";
import type { VideoProvider } from "./types";

/** VIDEO_PROVIDER: cloudflare | test. По умолчанию cloudflare, если есть ключи, иначе test. */
export function videoProvider(): VideoProvider {
  const name = process.env.VIDEO_PROVIDER ?? (process.env.CF_STREAM_TOKEN ? "cloudflare" : "test");
  return name === "cloudflare" ? cloudflareVideoProvider : testVideoProvider;
}
