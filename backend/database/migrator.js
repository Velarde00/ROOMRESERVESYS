/**
 * RoomReserve Database Migration Runner & Schema Verifier
 * 
 * Usage:
 *   node database/migrator.js status    # Show applied/pending migrations & checksums
 *   node database/migrator.js up        # Apply all pending migrations in transactions
 *   node database/migrator.js baseline  # Mark existing schema as up-to-date in schema_migrations
 *   node database/migrator.js verify    # Deeply inspect and verify database schema integrity
 */

const fs = require("fs");
const path = require("path");
const crypto = require("crypto");
const { Pool } = require("pg");

require("dotenv").config({
  path: path.resolve(__dirname, "../.env"),
});

const migrationConnectionString = process.env.DB_MIGRATION_URL || process.env.DATABASE_URL;
const useMigrationSsl =
  process.env.DB_SSL === "true" ||
  (Boolean(migrationConnectionString) && process.env.DB_SSL !== "false");
const migrationSslConfig = useMigrationSsl ? { rejectUnauthorized: false } : undefined;

const pool = migrationConnectionString
  ? new Pool({
      connectionString: migrationConnectionString,
      ssl: migrationSslConfig,
    })
  : new Pool({
      host: process.env.DB_MIGRATION_HOST || process.env.PGHOST || process.env.DB_HOST || "localhost",
      port: Number(process.env.DB_MIGRATION_PORT || process.env.PGPORT || process.env.DB_PORT) || 5432,
      database: process.env.DB_MIGRATION_NAME || process.env.PGDATABASE || process.env.DB_NAME || "roomreserve",
      user: process.env.DB_MIGRATION_USER || process.env.PGUSER || process.env.DB_USER || "roomreserve_user",
      password: process.env.DB_MIGRATION_PASSWORD || process.env.PGPASSWORD || process.env.DB_PASSWORD,
      ...(migrationSslConfig ? { ssl: migrationSslConfig } : {}),
    });

const MIGRATIONS_DIR = path.resolve(__dirname, "migrations");

async function ensureMigrationTable(client) {
  try {
    await client.query(`
      CREATE TABLE IF NOT EXISTS public.schema_migrations (
        version VARCHAR(255) PRIMARY KEY,
        name VARCHAR(255) NOT NULL,
        applied_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
        checksum VARCHAR(64) NOT NULL,
        execution_time_ms INTEGER NOT NULL DEFAULT 0
      );
    `);
  } catch (err) {
    if (err.code === "42501") {
      throw new Error(
        `Permission denied: User "${process.env.DB_USER || "current"}" cannot CREATE tables in schema "public".\n` +
        `To grant migration privileges, execute as PostgreSQL administrator (postgres):\n\n` +
        `  sudo -u postgres psql -d ${process.env.DB_NAME || "roomreserve"} -c "GRANT ALL ON SCHEMA public TO ${process.env.DB_USER || "roomreserve_user"}; GRANT ALL ON ALL TABLES IN SCHEMA public TO ${process.env.DB_USER || "roomreserve_user"};"\n\n` +
        `Or configure DB_USER with superuser/owner credentials when running migrations.`
      );
    }
    throw err;
  }
}

function getMigrationFiles() {
  if (!fs.existsSync(MIGRATIONS_DIR)) {
    return [];
  }

  return fs
    .readdirSync(MIGRATIONS_DIR)
    .filter((f) => f.endsWith(".sql") && /^\d+_.+\.sql$/.test(f))
    .sort((a, b) => a.localeCompare(b));
}

function computeChecksum(content) {
  return crypto.createHash("sha256").update(content, "utf8").digest("hex");
}

async function cmdStatus() {
  const client = await pool.connect();
  try {
    await ensureMigrationTable(client);

    const appliedResult = await client.query(`
      SELECT version, name, applied_at, checksum, execution_time_ms
      FROM public.schema_migrations
      ORDER BY version ASC;
    `);

    const appliedMap = new Map();
    appliedResult.rows.forEach((row) => appliedMap.set(row.version, row));

    const files = getMigrationFiles();

    console.log("\n=======================================================");
    console.log("            ROOMRESERVE MIGRATION STATUS              ");
    console.log("=======================================================\n");

    if (files.length === 0) {
      console.log("No versioned migration files found in database/migrations/.");
      return;
    }

    let pendingCount = 0;
    let mismatchCount = 0;

    for (const file of files) {
      const version = file.replace(/\.sql$/, "");
      const filePath = path.join(MIGRATIONS_DIR, file);
      const content = fs.readFileSync(filePath, "utf8");
      const currentChecksum = computeChecksum(content);

      const applied = appliedMap.get(version);

      if (!applied) {
        pendingCount++;
        console.log(`[ PENDING ]  ${file}`);
        console.log(`             Checksum: ${currentChecksum.slice(0, 12)}... (not applied)\n`);
      } else if (applied.checksum !== currentChecksum) {
        mismatchCount++;
        console.log(`[ MODIFIED ] ${file}`);
        console.log(`             WARNING: Applied checksum does not match file on disk!`);
        console.log(`             Applied: ${applied.checksum.slice(0, 12)}... on ${applied.applied_at.toISOString()}`);
        console.log(`             Current: ${currentChecksum.slice(0, 12)}...\n`);
      } else {
        console.log(`[ APPLIED ]  ${file}`);
        console.log(`             Applied at: ${applied.applied_at.toISOString()} (${applied.execution_time_ms} ms)`);
        console.log(`             Checksum:   ${applied.checksum.slice(0, 12)}...\n`);
      }
    }

    console.log("-------------------------------------------------------");
    console.log(`Total migrations: ${files.length} | Applied: ${appliedResult.rows.length} | Pending: ${pendingCount}`);
    if (mismatchCount > 0) {
      console.log(`WARNING: ${mismatchCount} migration(s) have checksum mismatches!`);
    }
    console.log("-------------------------------------------------------\n");
  } finally {
    client.release();
  }
}

async function cmdUp() {
  const client = await pool.connect();
  try {
    await ensureMigrationTable(client);

    const appliedResult = await client.query(`
      SELECT version, checksum FROM public.schema_migrations;
    `);
    const appliedMap = new Map();
    appliedResult.rows.forEach((r) => appliedMap.set(r.version, r.checksum));

    const files = getMigrationFiles();
    const pendingFiles = files.filter((f) => !appliedMap.has(f.replace(/\.sql$/, "")));

    if (pendingFiles.length === 0) {
      console.log("\nDatabase is up to date. No pending migrations.");
      return;
    }

    console.log(`\nFound ${pendingFiles.length} pending migration(s) to apply:\n`);

    for (const file of pendingFiles) {
      const version = file.replace(/\.sql$/, "");
      const filePath = path.join(MIGRATIONS_DIR, file);
      const sql = fs.readFileSync(filePath, "utf8");
      const checksum = computeChecksum(sql);

      process.stdout.write(`Applying ${file} ... `);
      const startTime = Date.now();

      await client.query("BEGIN");
      try {
        await client.query(sql);

        const executionTime = Date.now() - startTime;

        await client.query(
          `INSERT INTO public.schema_migrations
             (version, name, checksum, execution_time_ms, applied_at)
           VALUES ($1, $2, $3, $4, CURRENT_TIMESTAMP)`,
          [version, file, checksum, executionTime]
        );

        await client.query("COMMIT");
        console.log(`DONE (${executionTime} ms)`);
      } catch (err) {
        await client.query("ROLLBACK");
        console.log("FAILED!");
        console.error(`\nError in migration ${file}:`, err.message);
        if (err.detail) console.error("Detail:", err.detail);
        if (err.position) console.error("Position:", err.position);
        process.exit(1);
      }
    }

    console.log("\nAll pending migrations applied successfully!\n");
  } finally {
    client.release();
  }
}

async function cmdBaseline() {
  const client = await pool.connect();
  try {
    await ensureMigrationTable(client);

    const files = getMigrationFiles();
    console.log(`\nBaselining ${files.length} migration(s) into schema_migrations...`);

    for (const file of files) {
      const version = file.replace(/\.sql$/, "");
      const filePath = path.join(MIGRATIONS_DIR, file);
      const sql = fs.readFileSync(filePath, "utf8");
      const checksum = computeChecksum(sql);

      await client.query(
        `INSERT INTO public.schema_migrations
           (version, name, checksum, execution_time_ms, applied_at)
         VALUES ($1, $2, $3, 0, CURRENT_TIMESTAMP)
         ON CONFLICT (version) DO UPDATE
           SET checksum = EXCLUDED.checksum,
               name = EXCLUDED.name;`,
        [version, file, checksum]
      );
      console.log(`  ✓ Marked ${version} as baseline`);
    }

    console.log("\nBaseline completed successfully.\n");
  } finally {
    client.release();
  }
}

async function cmdVerify() {
  const client = await pool.connect();
  console.log("\n=======================================================");
  console.log("         ROOMRESERVE LIVE SCHEMA VERIFICATION         ");
  console.log("=======================================================\n");

  let passes = 0;
  let failures = 0;

  function report(name, ok, details = "") {
    if (ok) {
      passes++;
      console.log(`  [PASS] ${name}${details ? " - " + details : ""}`);
    } else {
      failures++;
      console.log(`  [FAIL] ${name}${details ? " - " + details : ""}`);
    }
  }

  try {
    // 1. Extensions
    const extRes = await client.query(
      `SELECT extname FROM pg_extension WHERE extname = 'btree_gist';`
    );
    report("Extension btree_gist", extRes.rowCount > 0, extRes.rowCount ? "installed" : "MISSING");

    // 2. Expected tables
    const expectedTables = [
      "roles",
      "users",
      "rooms",
      "reservations",
      "email_verifications",
      "notifications",
      "semesters",
      "institutional_verifications",
      "verification_documents",
      "reservation_suggestions",
      "password_resets",
      "reservation_status_history",
      "session",
      "admin_audit_logs",
      "room_blackouts",
      "semester_archives",
      "colleges",
      "departments",
      "super_admins",
      "college_admins",
      "user_colleges",
      "room_details",
      "institutional_verification_colleges",
      "entity_change_logs",
      "reservation_lifecycle",
      "room_keys",
      "qr_scan_logs",
    ];

    const tablesRes = await client.query(`
      SELECT table_name
      FROM information_schema.tables
      WHERE table_schema = 'public' AND table_type = 'BASE TABLE';
    `);
    const liveTables = new Set(tablesRes.rows.map((r) => r.table_name));

    for (const t of expectedTables) {
      report(`Table public.${t}`, liveTables.has(t), liveTables.has(t) ? "present" : "MISSING");
    }

    // 3. Key Columns
    const colsRes = await client.query(`
      SELECT table_name, column_name, data_type
      FROM information_schema.columns
      WHERE table_schema = 'public';
    `);
    const colSet = new Set(colsRes.rows.map((r) => `${r.table_name}.${r.column_name}`));

    report("Column rooms.room_type", colSet.has("rooms.room_type"));
    report("Column reservations.rejected_by", colSet.has("reservations.rejected_by"));
    report("Column reservations.rejected_at", colSet.has("reservations.rejected_at"));
    report("Column reservations.rejection_reason", colSet.has("reservations.rejection_reason"));
    report("Column reservations.attendee_count", colSet.has("reservations.attendee_count"));
    report("Column admin_audit_logs.action_type", colSet.has("admin_audit_logs.action_type"));
    report("Column admin_audit_logs.details", colSet.has("admin_audit_logs.details"));
    report("Column room_blackouts.reason", colSet.has("room_blackouts.reason"));
    report("Column reservation_status_history.actor_role", colSet.has("reservation_status_history.actor_role"));
    report("Column reservation_status_history.metadata", colSet.has("reservation_status_history.metadata"));
    report("Column room_details.occupancy_status", colSet.has("room_details.occupancy_status"));
    report("Column room_keys.status", colSet.has("room_keys.status"));
    report("Column reservation_lifecycle.reservation_status", colSet.has("reservation_lifecycle.reservation_status"));
    report(
      "Semester archive support (semesters.is_archived or semester_archives)",
      colSet.has("semesters.is_archived") || liveTables.has("semester_archives")
    );

    // 4. Critical Constraints
    const constraintsRes = await client.query(`
      SELECT conname, contype, pg_get_constraintdef(oid) AS def
      FROM pg_constraint
      WHERE connamespace = 'public'::regnamespace;
    `);
    const constraints = new Map();
    constraintsRes.rows.forEach((c) => constraints.set(c.conname, c));

    // Exclusion: no_overlapping_reservations
    report(
      "Constraint no_overlapping_reservations (GiST exclusion)",
      constraints.has("no_overlapping_reservations") && constraints.get("no_overlapping_reservations").contype === "x"
    );

    // Exclusion: no_overlapping_semesters
    report(
      "Constraint no_overlapping_semesters (GiST exclusion)",
      constraints.has("no_overlapping_semesters") && constraints.get("no_overlapping_semesters").contype === "x"
    );

    // Exclusion: no_overlapping_room_blackouts
    report(
      "Constraint no_overlapping_room_blackouts (GiST exclusion)",
      constraints.has("no_overlapping_room_blackouts") && constraints.get("no_overlapping_room_blackouts").contype === "x"
    );

    // Check: chk_blackout_chronology
    report(
      "Constraint chk_blackout_chronology",
      constraints.has("chk_blackout_chronology")
    );

    // Check: chk_reservation_status contains DONE
    const statusCheck = constraints.get("chk_reservation_status");
    const hasDoneStatus = statusCheck && statusCheck.def.includes("'DONE'");
    report("Constraint chk_reservation_status (includes DONE)", !!hasDoneStatus);

    // Check: chk_reservation_review_consistency
    report(
      "Constraint chk_reservation_review_consistency",
      constraints.has("chk_reservation_review_consistency")
    );

    // Check: chk_verification_review_consistency
    report(
      "Constraint chk_verification_review_consistency",
      constraints.has("chk_verification_review_consistency")
    );

    // 5. Triggers
    const triggersRes = await client.query(`
      SELECT event_object_table, trigger_name
      FROM information_schema.triggers
      WHERE trigger_schema = 'public';
    `);
    const triggerSet = new Set(triggersRes.rows.map((t) => `${t.event_object_table}.${t.trigger_name}`));

    report("Trigger reservations.trg_check_reservation_eligibility", triggerSet.has("reservations.trg_check_reservation_eligibility"));
    report("Trigger reservations.trg_check_reservation_admin_actions", triggerSet.has("reservations.trg_check_reservation_admin_actions"));
    report("Trigger reservations.trg_update_reservation_timestamp", triggerSet.has("reservations.trg_update_reservation_timestamp"));
    report("Trigger reservations.trg_reservation_status_audit_log", triggerSet.has("reservations.trg_reservation_status_audit_log"));
    report("Trigger rooms.trg_prevent_invalid_room_capacity_update", triggerSet.has("rooms.trg_prevent_invalid_room_capacity_update"));
    report("Trigger institutional_verifications.trg_check_institutional_verification_reviewer", triggerSet.has("institutional_verifications.trg_check_institutional_verification_reviewer"));
    report("Trigger semester_archives.trg_check_semester_archive_not_current", triggerSet.has("semester_archives.trg_check_semester_archive_not_current"));
    report("Trigger semesters.trg_check_current_semester_not_archived", triggerSet.has("semesters.trg_check_current_semester_not_archived"));

    // 6. Critical Performance & Audit Indexes
    const indexesRes = await client.query(`
      SELECT indexname
      FROM pg_indexes
      WHERE schemaname = 'public';
    `);
    const indexSet = new Set(indexesRes.rows.map((r) => r.indexname));

    report("Index idx_admin_audit_action", indexSet.has("idx_admin_audit_action"));
    report("Index idx_room_blackouts_dates", indexSet.has("idx_room_blackouts_dates"));
    report("Index reservation_status_history_res_idx", indexSet.has("reservation_status_history_res_idx"));
    report("Index idx_change_logs_table_record", indexSet.has("idx_change_logs_table_record"));
    report("Index idx_change_logs_actor", indexSet.has("idx_change_logs_actor"));

    // 7. Schema migrations table
    const hasMigrationsTable = liveTables.has("schema_migrations");
    if (hasMigrationsTable) {
      report("Tracking table schema_migrations", true, "initialized");
    } else {
      console.log(`  [INFO] Tracking table schema_migrations - not yet created (run "npm run migrate:baseline" once DDL privileges are granted)`);
    }

    console.log("\n-------------------------------------------------------");
    console.log(`Verification Summary: ${passes} Passed, ${failures} Failed`);
    console.log("-------------------------------------------------------\n");

    if (failures > 0) {
      process.exit(1);
    }
    console.log("All required application schema definitions are healthy and verified.\n");
  } finally {
    client.release();
  }
}

async function main() {
  const command = process.argv[2] || "status";

  try {
    switch (command) {
      case "status":
        await cmdStatus();
        break;
      case "up":
        await cmdUp();
        break;
      case "baseline":
        await cmdBaseline();
        break;
      case "verify":
        await cmdVerify();
        break;
      default:
        console.error(`Unknown command: "${command}". Available commands: status, up, baseline, verify`);
        process.exit(1);
    }
  } catch (err) {
    console.error("Migration runner error:", err);
    process.exit(1);
  } finally {
    await pool.end();
  }
}

main();
