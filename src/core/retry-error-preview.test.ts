import { describe, expect, it } from "vitest";
import { retryErrorPreview } from "./retry-error-preview";

describe("retry error preview", () => {
  it.each([
    ['429 {"detail":{"error":"ConcurrencyLimitModel","message":"Model concurrency limit reached"}}', 'Model concurrency limit reached, 429'],
    ['HTTP 503: {"error":{"message":"Service unavailable"}}', 'Service unavailable, 503'],
    ['500 Internal server error', 'Internal server error, 500'],
    ['429', 'HTTP error, 429'],
    ['{"message":"Connection closed"}', 'Connection closed'],
    ['{"detail":"Rate limited"}', 'Rate limited'],
    ['429 {bad json', '{bad json, 429'],
    ['Socket\n timed out', 'Socket timed out'],
    ['File 429 missing', 'File 429 missing'],
    ['200 unexpected response', '200 unexpected response'],
    ['4294967296 tokens', '4294967296 tokens'],
    ['   ', 'Provider error'],
  ])('formats %s as %s', (raw, expected) => {
    expect(retryErrorPreview(raw)).toBe(expected);
  });
});
