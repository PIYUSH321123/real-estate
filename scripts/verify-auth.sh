#!/usr/bin/env bash
set -euo pipefail

BASE_URL="${BASE_URL:-http://localhost:3000}"
COMPANY_A_SLUG="${COMPANY_A_SLUG:-}"
COMPANY_A_ADMIN_EMAIL="${COMPANY_A_ADMIN_EMAIL:-}"
COMPANY_A_ADMIN_PASSWORD="${COMPANY_A_ADMIN_PASSWORD:-}"
COMPANY_A_STAFF_EMAIL="${COMPANY_A_STAFF_EMAIL:-}"
COMPANY_A_STAFF_PASSWORD="${COMPANY_A_STAFF_PASSWORD:-}"
COMPANY_B_SLUG="${COMPANY_B_SLUG:-}"
COMPANY_B_PATIENT_ID="${COMPANY_B_PATIENT_ID:-}"
SUPER_ADMIN_EMAIL="${SUPER_ADMIN_EMAIL:-}"
SUPER_ADMIN_PASSWORD="${SUPER_ADMIN_PASSWORD:-}"

PASS=0
FAIL=0

assert_status() {
  local label="$1"
  local expected="$2"
  local method="$3"
  local url="$4"
  local cookie_file="${5:-}"
  local body="${6:-}"

  local args=(-s -o /tmp/verify_auth_body -w "%{http_code}" -X "$method")
  if [[ -n "$cookie_file" ]]; then
    args+=(-b "$cookie_file")
  fi
  if [[ -n "$body" ]]; then
    args+=(-H "Content-Type: application/json" -d "$body")
  fi

  local status
  status=$(curl "${args[@]}" "$BASE_URL$url")
  if [[ "$status" == "$expected" ]]; then
    echo "PASS [$status] $label"
    PASS=$((PASS + 1))
  else
    echo "FAIL [$status != $expected] $label -> $(cat /tmp/verify_auth_body)"
    FAIL=$((FAIL + 1))
  fi
}

echo "=== 1. Static check: signUpSuperAdmin / adminRegisterSchema / AdminRegisterInput removed ==="
if grep -rn "signUpSuperAdmin\|adminRegisterSchema\|AdminRegisterInput" src/; then
  echo "FAIL: Found forbidden registration references in src/"
  FAIL=$((FAIL + 1))
else
  echo "PASS: Zero references to signUpSuperAdmin / adminRegisterSchema / AdminRegisterInput"
  PASS=$((PASS + 1))
fi

echo "=== 2. Unauthenticated requests must return 401 (or 307 redirect for /admin/* pages, 403 for unsigned webhooks) ==="
assert_status "GET /api/staff (no cookie)" 401 GET "/api/staff?companySlug=test"
assert_status "POST /api/staff (no cookie)" 401 POST "/api/staff" "" '{"companySlug":"test","name":"X","email":"x@y.com","password":"Password123!"}'
assert_status "GET /api/patients (no cookie)" 401 GET "/api/patients?companySlug=test"
assert_status "POST /api/patients (no cookie)" 401 POST "/api/patients" "" '{"name":"X","dob":"1990-01-01","mobile":"9999999999"}'
assert_status "PUT /api/patients (no cookie)" 401 PUT "/api/patients" "" '{"id":"p1","name":"X"}'
assert_status "POST /api/companies (no cookie)" 401 POST "/api/companies" "" '{"name":"Evil","slug":"evil"}'
assert_status "GET /api/branches (no cookie)" 401 GET "/api/branches?companySlug=test"
assert_status "POST /api/branches (no cookie)" 401 POST "/api/branches" "" '{"name":"Branch"}'
assert_status "POST /api/auth/company/register (no cookie)" 401 POST "/api/auth/company/register" "" '{}'
assert_status "POST /api/auth/staff/assign-role (no cookie)" 401 POST "/api/auth/staff/assign-role" "" '{"targetUserId":"u1","newRole":"COMPANY_ADMIN"}'
assert_status "POST /api/telephony/call (no cookie)" 401 POST "/api/telephony/call" "" '{}'
assert_status "POST /api/telephony/whatsapp (no cookie)" 401 POST "/api/telephony/whatsapp" "" '{}'
assert_status "GET /api/telephony/token (no cookie)" 401 GET "/api/telephony/token"
assert_status "POST /api/ai-voice/simulate (no cookie)" 401 POST "/api/ai-voice/simulate" "" '{"userMessage":"hello"}'
assert_status "GET /api/integrations/meta/auth (no cookie)" 401 GET "/api/integrations/meta/auth"
assert_status "GET /admin/dashboard (no cookie)" 307 GET "/admin/dashboard"
assert_status "GET /admin/projects (no cookie)" 307 GET "/admin/projects"
assert_status "POST /api/telephony/callbacks/voice (no Twilio signature)" 403 POST "/api/telephony/callbacks/voice"
assert_status "POST /api/telephony/voice-webhook (no Twilio signature)" 403 POST "/api/telephony/voice-webhook"
assert_status "GET /api/integrations/meta/callback (invalid state)" 403 GET "/api/integrations/meta/callback?code=mock_x&state=tampered"

if [[ -n "$COMPANY_A_STAFF_EMAIL" && -n "$COMPANY_A_STAFF_PASSWORD" && -n "$COMPANY_A_SLUG" ]]; then
  echo "=== 3. STAFF session gets 403 on admin-only routes & cannot access /admin ==="
  STAFF_COOKIES=$(mktemp)
  curl -sf -c "$STAFF_COOKIES" -H "Content-Type: application/json" \
    -d "{\"email\":\"$COMPANY_A_STAFF_EMAIL\",\"password\":\"$COMPANY_A_STAFF_PASSWORD\",\"companySlug\":\"$COMPANY_A_SLUG\"}" \
    "$BASE_URL/api/auth/staff/login" > /dev/null

  assert_status "STAFF POST /api/staff -> 403" 403 POST "/api/staff" "$STAFF_COOKIES" '{"name":"S","email":"s@test.com","password":"Password123!","role":"STAFF"}'
  assert_status "STAFF POST /api/branches -> 403" 403 POST "/api/branches" "$STAFF_COOKIES" '{"name":"Hack Branch"}'
  assert_status "STAFF POST /api/auth/staff/assign-role -> 403" 403 POST "/api/auth/staff/assign-role" "$STAFF_COOKIES" '{"targetUserId":"u1","newRole":"COMPANY_ADMIN"}'
  assert_status "STAFF POST /api/companies -> 401 (no admin_session)" 401 POST "/api/companies" "$STAFF_COOKIES" '{"name":"Evil","slug":"evil"}'
  assert_status "STAFF GET /admin/dashboard -> 307 redirect" 307 GET "/admin/dashboard" "$STAFF_COOKIES"
  rm -f "$STAFF_COOKIES"
fi

if [[ -n "$COMPANY_A_ADMIN_EMAIL" && -n "$COMPANY_A_ADMIN_PASSWORD" && -n "$COMPANY_A_SLUG" ]]; then
  echo "=== 4. COMPANY_ADMIN cannot escalate to SUPER_ADMIN/COMPANY_ADMIN or touch Company B ==="
  ADMIN_A_COOKIES=$(mktemp)
  curl -sf -c "$ADMIN_A_COOKIES" -H "Content-Type: application/json" \
    -d "{\"email\":\"$COMPANY_A_ADMIN_EMAIL\",\"password\":\"$COMPANY_A_ADMIN_PASSWORD\",\"companySlug\":\"$COMPANY_A_SLUG\"}" \
    "$BASE_URL/api/auth/company/login" > /dev/null

  assert_status "COMPANY_ADMIN creating SUPER_ADMIN via /api/staff -> 403" 403 POST "/api/staff" "$ADMIN_A_COOKIES" '{"name":"SA","email":"sa-hack@test.com","password":"Password123!","role":"SUPER_ADMIN"}'
  assert_status "COMPANY_ADMIN creating COMPANY_ADMIN via /api/staff -> 403" 403 POST "/api/staff" "$ADMIN_A_COOKIES" '{"name":"CA","email":"ca-hack@test.com","password":"Password123!","role":"COMPANY_ADMIN"}'
  assert_status "Company session calling /api/companies -> 401" 401 POST "/api/companies" "$ADMIN_A_COOKIES" '{"name":"Evil","slug":"evil"}'
  assert_status "Company session calling /api/auth/company/register -> 401" 401 POST "/api/auth/company/register" "$ADMIN_A_COOKIES" '{}'

  if [[ -n "$COMPANY_B_PATIENT_ID" ]]; then
    assert_status "Company A editing Company B patient by ID -> 404" 404 PUT "/api/patients" "$ADMIN_A_COOKIES" "{\"id\":\"$COMPANY_B_PATIENT_ID\",\"companySlug\":\"$COMPANY_B_SLUG\",\"name\":\"Tampered\"}"
  fi
  rm -f "$ADMIN_A_COOKIES"
fi

if [[ -n "$SUPER_ADMIN_EMAIL" && -n "$SUPER_ADMIN_PASSWORD" && -n "$COMPANY_A_SLUG" ]]; then
  echo "=== 5. SUPER_ADMIN cannot create SUPER_ADMIN via /api/staff ==="
  SA_COOKIES=$(mktemp)
  curl -sf -c "$SA_COOKIES" -H "Content-Type: application/json" \
    -d "{\"email\":\"$SUPER_ADMIN_EMAIL\",\"password\":\"$SUPER_ADMIN_PASSWORD\"}" \
    "$BASE_URL/api/auth/super-admin/login" > /dev/null

  assert_status "SUPER_ADMIN creating SUPER_ADMIN via /api/staff -> 403" 403 POST "/api/staff" "$SA_COOKIES" "{\"companySlug\":\"$COMPANY_A_SLUG\",\"name\":\"SA\",\"email\":\"sa2@test.com\",\"password\":\"Password123!\",\"role\":\"SUPER_ADMIN\"}"
  rm -f "$SA_COOKIES"
fi

rm -f /tmp/verify_auth_body
echo "=== Summary: $PASS passed, $FAIL failed ==="
[[ "$FAIL" -eq 0 ]]
