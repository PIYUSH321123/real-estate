import assert from "node:assert/strict";
import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import {
  isDownloadAllowedForDocument,
  resolvePostUploadStatus,
  scanDocumentBuffer,
} from "../src/lib/services/document-vault";
import { isDownloadAllowedForStatus } from "../src/lib/constants/documents";

let passed = 0;
let failed = 0;

async function runTest(name: string, fn: () => Promise<void> | void) {
  try {
    await fn();
    console.log(`PASS: ${name}`);
    passed++;
  } catch (err) {
    console.error(`FAIL: ${name}`, err);
    failed++;
  }
}

async function main() {
  const prevHost = process.env.CLAMAV_HOST;
  const prevWebhook = process.env.DOCUMENT_VIRUS_SCAN_WEBHOOK_URL;

  await runTest("1. Unconfigured scanner places new uploads into 'Pending scan' and blocks download", async () => {
    delete process.env.CLAMAV_HOST;
    delete process.env.DOCUMENT_VIRUS_SCAN_WEBHOOK_URL;

    const scanResult = await scanDocumentBuffer(Buffer.from("%PDF-1.4\n%clean-test"), "application/pdf");
    assert.equal(scanResult.scanned, false);
    assert.equal(scanResult.clean, false);

    const status = resolvePostUploadStatus(scanResult);
    assert.equal(status, "Pending scan");
    assert.equal(isDownloadAllowedForDocument(status), false);
    assert.equal(isDownloadAllowedForStatus("Pending scan"), false);
    assert.equal(isDownloadAllowedForStatus("Scan Failed"), false);
    assert.equal(isDownloadAllowedForStatus("Uploaded"), true);
    assert.equal(isDownloadAllowedForStatus("Verified"), true);
  });

  await runTest("2. Webhook scanner allows clean file -> 'Uploaded' and blocks infected file", async () => {
    let mode: "clean" | "infected" = "clean";
    const server = http.createServer((req, res) => {
      req.resume();
      req.on("end", () => {
        res.writeHead(200, { "Content-Type": "application/json" });
        if (mode === "clean") {
          res.end(JSON.stringify({ clean: true, status: "clean" }));
        } else {
          res.end(JSON.stringify({ clean: false, status: "infected", reason: "Eicar-Test-Signature" }));
        }
      });
    });

    await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", () => resolve()));
    const addr = server.address();
    if (!addr || typeof addr === "string") {
      throw new Error("Failed to bind local mock scanner");
    }

    try {
      process.env.DOCUMENT_VIRUS_SCAN_WEBHOOK_URL = `http://127.0.0.1:${addr.port}/scan`;

      mode = "clean";
      const cleanRes = await scanDocumentBuffer(Buffer.from("%PDF-1.4\n%ok"), "application/pdf");
      assert.equal(cleanRes.scanned, true);
      assert.equal(cleanRes.clean, true);
      assert.equal(resolvePostUploadStatus(cleanRes), "Uploaded");
      assert.equal(isDownloadAllowedForDocument("Uploaded"), true);

      mode = "infected";
      const infectedRes = await scanDocumentBuffer(Buffer.from("X5O!P%@AP"), "application/pdf");
      assert.equal(infectedRes.scanned, true);
      assert.equal(infectedRes.clean, false);
    } finally {
      server.close();
      if (prevWebhook === undefined) delete process.env.DOCUMENT_VIRUS_SCAN_WEBHOOK_URL;
      else process.env.DOCUMENT_VIRUS_SCAN_WEBHOOK_URL = prevWebhook;
      if (prevHost === undefined) delete process.env.CLAMAV_HOST;
      else process.env.CLAMAV_HOST = prevHost;
    }
  });

  await runTest("3. Upload & download routes enforce Pending scan status gating", () => {
    const uploadRoute = fs.readFileSync(
      path.join(process.cwd(), "src/app/api/documents/upload/route.ts"),
      "utf8"
    );
    const downloadRoute = fs.readFileSync(
      path.join(process.cwd(), "src/app/api/documents/[id]/download/route.ts"),
      "utf8"
    );
    assert.ok(uploadRoute.includes("resolvePostUploadStatus"), "upload route must derive status via resolvePostUploadStatus");
    assert.ok(downloadRoute.includes("isDownloadAllowedForDocument"), "download route must gate downloads via isDownloadAllowedForDocument");
    assert.ok(downloadRoute.includes("DOCUMENT_SCAN_BLOCKED"), "download route must return DOCUMENT_SCAN_BLOCKED on blocked docs");
  });

  console.log(`\nSummary: ${passed} passed, ${failed} failed.`);
  if (failed > 0) process.exit(1);
}

main();
