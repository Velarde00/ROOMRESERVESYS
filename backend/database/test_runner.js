/**
 * RoomReserve SQL Test Suite Runner
 * Runs database tests inside safe transactions that automatically rollback.
 */

const { spawn } = require("child_process");
const path = require("path");

require("dotenv").config({
  path: path.resolve(__dirname, "../.env"),
});

const TEST_FILES = [
  "roomreserve_tests.sql",
  "roomreserve_behavioral_tests.sql",
  "roomreserve_crud_tests.sql",
];

async function runTestFile(fileName) {
  const filePath = path.resolve(__dirname, fileName);

  return new Promise((resolve, reject) => {
    console.log(`\n-------------------------------------------------------`);
    console.log(`RUNNING SUITE: ${fileName}`);
    console.log(`-------------------------------------------------------`);

    const env = {
      ...process.env,
      PGPASSWORD: process.env.DB_PASSWORD,
    };

    const psql = spawn(
      "psql",
      [
        "-h", process.env.DB_HOST || "localhost",
        "-p", process.env.DB_PORT || "5432",
        "-U", process.env.DB_USER || "roomreserve_user",
        "-d", process.env.DB_NAME || "roomreserve",
        "-f", filePath,
      ],
      { env }
    );

    let output = "";

    psql.stdout.on("data", (data) => {
      const text = data.toString();
      output += text;
      process.stdout.write(text);
    });

    psql.stderr.on("data", (data) => {
      const text = data.toString();
      output += text;
      process.stderr.write(text);
    });

    psql.on("close", (code) => {
      if (code === 0) {
        resolve({ fileName, success: true });
      } else {
        resolve({ fileName, success: false, code });
      }
    });

    psql.on("error", (err) => {
      reject(err);
    });
  });
}

async function main() {
  console.log("=======================================================");
  console.log("          ROOMRESERVE DATABASE TEST SUITES             ");
  console.log("=======================================================");

  let passed = 0;
  let failed = 0;

  for (const file of TEST_FILES) {
    try {
      const res = await runTestFile(file);
      if (res.success) {
        passed++;
      } else {
        failed++;
      }
    } catch (err) {
      console.error(`Error running ${file}:`, err.message);
      failed++;
    }
  }

  console.log("\n=======================================================");
  console.log(`TEST SUMMARY: ${passed} Suite(s) Passed | ${failed} Suite(s) Failed`);
  console.log("=======================================================\n");

  if (failed > 0) {
    process.exit(1);
  }
}

main();
