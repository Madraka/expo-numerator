#!/usr/bin/env node

const assert = require("node:assert/strict");
const path = require("node:path");

const repoRoot = path.resolve(__dirname, "..");
const numerator = require(path.join(repoRoot, "build", "cjs", "index.cjs"));

const CURRENT_RELEASE = 102;
const CURRENT_PUBLISHED_MONTH = "2026-06";
const EXPECTED_COUNTRY_COUNT = 89;
const VALID_EXAMPLES = Object.freeze([
  "TR330006100519786457841326",
  "DE89370400440532013000",
  "GB82WEST12345698765432",
  "NL91ABNA0417164300",
  "SA0380000000608010167519",
  "BR1500000000000010932840814P2",
  "BY13NBRB3600900000002Z00AB00",
  "GE29NB0000000101904917",
  "IE29AIBK93115212345678",
  "PK36SCBL0000001123456702",
  "PS92PALS000000000400123456702",
  "VG96VPVG0000012345678901",
]);

function main() {
  const info = numerator.getIbanRegistryInfo();
  const countries = numerator.getIbanCountries();
  const countryCodes = countries.map((country) => country.countryCode);

  assert.equal(numerator.IBAN_REGISTRY_RELEASE, CURRENT_RELEASE);
  assert.equal(info.release, CURRENT_RELEASE);
  assert.equal(info.published, CURRENT_PUBLISHED_MONTH);
  assert.equal(info.countryCount, EXPECTED_COUNTRY_COUNT);
  assert.equal(countries.length, EXPECTED_COUNTRY_COUNT);
  assert.deepEqual(countryCodes, [...countryCodes].sort());
  assert.equal(new Set(countryCodes).size, EXPECTED_COUNTRY_COUNT);
  assert.ok(info.sourceUrl.startsWith("https://www.swift.com/"));

  for (const country of countries) {
    assert.match(country.countryCode, /^[A-Z]{2}$/);
    assert.equal(country.bbanLength, country.ibanLength - 4);
    assert.ok(country.ibanLength >= 15 && country.ibanLength <= 34);
    assert.deepEqual(
      numerator.getIbanCountryMeta(country.countryCode.toLowerCase()),
      country,
    );
  }

  for (const iban of VALID_EXAMPLES) {
    assert.equal(numerator.isValidIban(iban), true, iban);
    assert.equal(numerator.passesIbanChecksum(iban), true, iban);
  }

  assert.equal(
    numerator.validateIban("TR340006100519786457841326").status,
    "invalid-checksum",
  );
  assert.equal(numerator.validateIban("ZZ12").status, "invalid-country");

  console.log(
    `IBAN registry passed (release ${info.release}, ${countries.length} countries).`,
  );
}

main();
