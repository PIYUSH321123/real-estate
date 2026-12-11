import { execSync } from "node:child_process";

const BASE_URL = process.env.BASE_URL || "http://localhost:3000";

interface TestResult {
  name: string;
  passed: boolean;
  detail: string;
}

const results: TestResult[] = [];

function record(name: string, passed: boolean, detail: string) {
  results.push({ name, passed, detail });
  console.log(`${passed ? "PASS" : "FAIL"} | ${name} | ${detail}`);
}

async function assertHttpStatus(
  label: string,
  expectedStatuses: number[],
  method: string,
  path: string,
  options?: { cookie?: string; body?: unknown }
) {
  const headers: Record<string, string> = {};
  if (options?.cookie) headers["Cookie"] = options.cookie;
  if (options?.body !== undefined) headers["Content-Type"] = "application/json";

  const res = await fetch(`${BASE_URL}${path}`, {
    method,
    headers,
    body: options?.body !== undefined ? JSON.stringify(options.body) : undefined,
    redirect: "manual",
  });

  const ok = expectedStatuses.includes(res.status);
  record(label, ok, `HTTP ${res.status} (expected ${expectedStatuses.join(" or ")})`);
}

async function loginAndGetCookie(path: string, body: Record<string, string>): Promise<string> {
  const res = await fetch(`${BASE_URL}${path}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  if (!res.ok) {
    throw new Error(`Login failed at ${path}: HTTP ${res.status}`);
  }
  const setCookie = res.headers.get("set-cookie");
  if (!setCookie) {
    throw new Error(`No Set-Cookie returned from ${path}`);
  }
  return setCookie.split(";")[0];
}

async function main() {
  // 1. Static check: ensure signUpSuperAdmin / adminRegisterSchema / AdminRegisterInput do not exist
  try {
    const output = execSync(
      'git grep -n -E "signUpSuperAdmin|adminRegisterSchema|AdminRegisterInput" -- src/',
      { encoding: "utf8" }
    );
    record("No signUpSuperAdmin in src/", false, `Found matches:\n${output}`);
  } catch {
    record("No signUpSuperAdmin in src/", true, "0 matches in src/");
  }

  // 2. Live HTTP tests against running Next.js server
  let serverReachable = true;
  try {
    await fetch(`${BASE_URL}/api/health`);
  } catch {
    serverReachable = false;
  }

  if (!serverReachable) {
    console.log(
      `\nServer not reachable at ${BASE_URL}. Start the app (\`npm run start\` or \`npm run dev\`) and re-run \`npx tsx scripts/verify-auth.ts\`.`
    );
    process.exit(results.some((r) => !r.passed) ? 1 : 0);
  }

  // Unauthenticated checks
  await assertHttpStatus("GET /api/staff (no cookie)", [401], "GET", "/api/staff?companySlug=test");
  await assertHttpStatus("POST /api/staff (no cookie)", [401], "POST", "/api/staff", {
    body: { companySlug: "test", name: "X", email: "x@y.com", password: "Password123!" },
  });
  await assertHttpStatus("GET /api/patients (no cookie)", [401], "GET", "/api/patients?companySlug=test");
  await assertHttpStatus("POST /api/patients (no cookie)", [401], "POST", "/api/patients", {
    body: { name: "X", dob: "1990-01-01", mobile: "9999999999" },
  });
  await assertHttpStatus("PUT /api/patients (no cookie)", [401], "PUT", "/api/patients", {
    body: { id: "p1", name: "X" },
  });
  await assertHttpStatus("POST /api/companies (no cookie)", [401], "POST", "/api/companies", {
    body: { name: "Evil", slug: "evil" },
  });
  await assertHttpStatus("GET /api/branches (no cookie)", [401], "GET", "/api/branches?companySlug=test");
  await assertHttpStatus("POST /api/branches (no cookie)", [401], "POST", "/api/branches", {
    body: { name: "Evil Branch" },
  });
  await assertHttpStatus(
    "POST /api/auth/company/register (no cookie)",
    [401],
    "POST",
    "/api/auth/company/register",
    { body: {} }
  );
  await assertHttpStatus(
    "POST /api/auth/staff/assign-role (no cookie)",
    [401],
    "POST",
    "/api/auth/staff/assign-role",
    { body: { targetUserId: "u1", newRole: "COMPANY_ADMIN" } }
  );
  await assertHttpStatus("POST /api/telephony/call (no cookie)", [401], "POST", "/api/telephony/call", {
    body: {},
  });
  await assertHttpStatus(
    "POST /api/telephony/whatsapp (no cookie)",
    [401],
    "POST",
    "/api/telephony/whatsapp",
    { body: {} }
  );
  await assertHttpStatus("GET /api/telephony/token (no cookie)", [401], "GET", "/api/telephony/token");
  await assertHttpStatus("POST /api/ai-voice/simulate (no cookie)", [401], "POST", "/api/ai-voice/simulate", {
    body: { userMessage: "hi" },
  });
  await assertHttpStatus("GET /api/integrations/meta/auth (no cookie)", [401], "GET", "/api/integrations/meta/auth");
  await assertHttpStatus("GET /admin/dashboard (no cookie)", [307], "GET", "/admin/dashboard");
  await assertHttpStatus("GET /admin/projects (no cookie)", [307], "GET", "/admin/projects");
  await assertHttpStatus(
    "POST /api/telephony/callbacks/voice (unsigned)",
    [403],
    "POST",
    "/api/telephony/callbacks/voice"
  );
  await assertHttpStatus(
    "POST /api/telephony/voice-webhook (unsigned)",
    [403],
    "POST",
    "/api/telephony/voice-webhook"
  );
  await assertHttpStatus(
    "GET /api/integrations/meta/callback (invalid state)",
    [403],
    "GET",
    "/api/integrations/meta/callback?code=mock_x&state=tampered"
  );

  // Optional credentialed checks when env vars are supplied
  const companyASlug = process.env.COMPANY_A_SLUG;
  const staffEmail = process.env.COMPANY_A_STAFF_EMAIL;
  const staffPassword = process.env.COMPANY_A_STAFF_PASSWORD;
  if (companyASlug && staffEmail && staffPassword) {
    const staffCookie = await loginAndGetCookie("/api/auth/staff/login", {
      email: staffEmail,
      password: staffPassword,
      companySlug: companyASlug,
    });
    await assertHttpStatus("STAFF POST /api/staff -> 403", [403], "POST", "/api/staff", {
      cookie: staffCookie,
      body: { name: "S", email: "s@test.com", password: "Password123!", role: "STAFF" },
    });
    await assertHttpStatus("STAFF POST /api/branches -> 403", [403], "POST", "/api/branches", {
      cookie: staffCookie,
      body: { name: "Unauthorized Branch" },
    });
    await assertHttpStatus(
      "STAFF POST /api/auth/staff/assign-role -> 403",
      [403],
      "POST",
      "/api/auth/staff/assign-role",
      { cookie: staffCookie, body: { targetUserId: "u1", newRole: "COMPANY_ADMIN" } }
    );
    await assertHttpStatus("STAFF POST /api/companies -> 401", [401], "POST", "/api/companies", {
      cookie: staffCookie,
      body: { name: "Evil", slug: "evil" },
    });
    await assertHttpStatus("STAFF GET /admin/dashboard -> 307", [307], "GET", "/admin/dashboard", {
      cookie: staffCookie,
    });
  }

  const adminAEmail = process.env.COMPANY_A_ADMIN_EMAIL;
  const adminAPassword = process.env.COMPANY_A_ADMIN_PASSWORD;
  const companyBSlug = process.env.COMPANY_B_SLUG;
  const companyBPatientId = process.env.COMPANY_B_PATIENT_ID;
  if (companyASlug && adminAEmail && adminAPassword) {
    const adminACookie = await loginAndGetCookie("/api/auth/company/login", {
      email: adminAEmail,
      password: adminAPassword,
      companySlug: companyASlug,
    });
    await assertHttpStatus(
      "COMPANY_ADMIN creating SUPER_ADMIN via /api/staff -> 403",
      [403],
      "POST",
      "/api/staff",
      {
        cookie: adminACookie,
        body: { name: "SA", email: "sa-hack@test.com", password: "Password123!", role: "SUPER_ADMIN" },
      }
    );
    await assertHttpStatus(
      "COMPANY_ADMIN creating COMPANY_ADMIN via /api/staff -> 403",
      [403],
      "POST",
      "/api/staff",
      {
        cookie: adminACookie,
        body: { name: "CA", email: "ca-hack@test.com", password: "Password123!", role: "COMPANY_ADMIN" },
      }
    );
    if (companyBPatientId) {
      await assertHttpStatus(
        "Company A editing Company B patient by ID -> 404",
        [404],
        "PUT",
        "/api/patients",
        {
          cookie: adminACookie,
          body: { id: companyBPatientId, companySlug: companyBSlug, name: "Tampered" },
        }
      );
    }
  }

  const saEmail = process.env.SUPER_ADMIN_EMAIL;
  const saPassword = process.env.SUPER_ADMIN_PASSWORD;
  if (saEmail && saPassword && companyASlug) {
    const saCookie = await loginAndGetCookie("/api/auth/super-admin/login", {
      email: saEmail,
      password: saPassword,
    });
    await assertHttpStatus(
      "SUPER_ADMIN creating SUPER_ADMIN via /api/staff -> 403",
      [403],
      "POST",
      "/api/staff",
      {
        cookie: saCookie,
        body: {
          companySlug: companyASlug,
          name: "SA",
          email: "sa2@test.com",
          password: "Password123!",
          role: "SUPER_ADMIN",
        },
      }
    );
  }

  const failed = results.filter((r) => !r.passed).length;
  console.log(`\nSummary: ${results.length - failed} passed, ${failed} failed.`);
  process.exit(failed > 0 ? 1 : 0);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
