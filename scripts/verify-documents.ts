import assert from "node:assert/strict";
import { BRAND, SITE_CONFIG } from "../src/config/site-config";
import {
  buildPrivateDocumentStoragePath,
  detectDocumentMimeFromBytes,
  formatMaskedAadhaar,
  hashDocumentToken,
  validateAadhaarLast4Input,
} from "../src/lib/services/document-vault";
import {
  normalizeDocumentStatus,
  REQUIRED_DOCS_BY_DEAL_TYPE,
} from "../src/lib/constants/documents";

function run() {
  console.log("Running Document Vault security & brand tests...");

  // 1. Single BRAND constant
  assert.equal(BRAND, "Real Estate CRM");
  assert.equal(SITE_CONFIG.brandName.length > 0, true);

  // 2. Magic byte MIME verification
  const pdfBuf = Buffer.from([0x25, 0x50, 0x44, 0x46, 0x2d, 0x31, 0x2e, 0x37]); // %PDF-1.7
  assert.deepEqual(detectDocumentMimeFromBytes(pdfBuf), {
    mime: "application/pdf",
    ext: "pdf",
  });

  const pngBuf = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  assert.deepEqual(detectDocumentMimeFromBytes(pngBuf), {
    mime: "image/png",
    ext: "png",
  });

  const jpgBuf = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46]);
  assert.deepEqual(detectDocumentMimeFromBytes(jpgBuf), {
    mime: "image/jpeg",
    ext: "jpg",
  });

  const fakeHtmlBuf = Buffer.from("<html><script>alert(1)</script></html>");
  assert.equal(detectDocumentMimeFromBytes(fakeHtmlBuf), null);

  // 3. Aadhaar safety (reject full 12-digit numbers, accept last 4 only)
  const fullAadhaar = validateAadhaarLast4Input("1234 5678 9012");
  assert.equal(fullAadhaar.valid, false);
  const last4Ok = validateAadhaarLast4Input("9012");
  assert.equal(last4Ok.valid, true);
  assert.equal(last4Ok.last4, "9012");
  assert.equal(formatMaskedAadhaar(last4Ok.last4), "XXXX-XXXX-9012");

  // 4. Storage path contains zero PII
  const path = buildPrivateDocumentStoragePath("comp_123", "lead_456", "pdf");
  assert.match(path, /^comp_123\/lead_456\/[0-9a-f-]+\.pdf$/i);

  // 5. Token hashing produces 64-char SHA-256 hex digest never matching raw token
  const raw = "sample-secret-upload-token-value";
  const digest = hashDocumentToken(raw);
  assert.notEqual(digest, raw);
  assert.equal(digest.length, 64);

  // 6. Deal type templates & workflow normalization
  assert.ok(REQUIRED_DOCS_BY_DEAL_TYPE["Primary Developer"].length >= 4);
  assert.equal(normalizeDocumentStatus("Missing"), "Requested");
  assert.equal(normalizeDocumentStatus("Received"), "Uploaded");
  assert.equal(normalizeDocumentStatus("Signed"), "Verified");

  console.log("All Document Vault tests passed!");
}

run();
