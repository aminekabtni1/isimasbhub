import readline from "node:readline";

import { createClient } from "@supabase/supabase-js";

const POSITIONS = Object.freeze({
  admin: Object.freeze({
    email: "admin@officers.isima-sbhub.internal",
    label: "Web Manager",
    role: "ADMIN",
    unitCode: "SB",
    username: "admin",
    workspaceType: "ADMIN",
  }),
  sb_hr: Object.freeze({
    email: "sb_hr@officers.isima-sbhub.internal",
    label: "SB HR",
    role: "HR",
    unitCode: "SB",
    username: "sb_hr",
    workspaceType: "HR",
  }),
  sb_executive: Object.freeze({
    email: "sb_executive@officers.isima-sbhub.internal",
    label: "Chair and Vice Chair",
    role: "EXECUTIVE",
    unitCode: "SB",
    username: "sb_executive",
    workspaceType: "EXECUTIVE",
  }),
  sb_secretary: Object.freeze({
    email: "sb_secretary@officers.isima-sbhub.internal",
    label: "SB Secretary",
    role: "SECRETARY",
    unitCode: "SB",
    username: "sb_secretary",
    workspaceType: "SECRETARY",
  }),
  cs_secretary: Object.freeze({
    email: "cs_secretary@officers.isima-sbhub.internal",
    label: "CS Secretary",
    role: "SECRETARY",
    unitCode: "CS",
    username: "cs_secretary",
    workspaceType: "SECRETARY",
  }),
  cis_secretary: Object.freeze({
    email: "cis_secretary@officers.isima-sbhub.internal",
    label: "CIS Secretary",
    role: "SECRETARY",
    unitCode: "CIS",
    username: "cis_secretary",
    workspaceType: "SECRETARY",
  }),
  ras_secretary: Object.freeze({
    email: "ras_secretary@officers.isima-sbhub.internal",
    label: "RAS Secretary",
    role: "SECRETARY",
    unitCode: "RAS",
    username: "ras_secretary",
    workspaceType: "SECRETARY",
  }),
  wie_secretary: Object.freeze({
    email: "wie_secretary@officers.isima-sbhub.internal",
    label: "WIE Secretary",
    role: "SECRETARY",
    unitCode: "WIE",
    username: "wie_secretary",
    workspaceType: "SECRETARY",
  }),
  sb_treasurer: Object.freeze({
    email: "sb_treasurer@officers.isima-sbhub.internal", label: "SB Treasurer", role: "TREASURER", unitCode: "SB", username: "sb_treasurer", workspaceType: "TREASURER",
  }),
  cs_treasurer: Object.freeze({
    email: "cs_treasurer@officers.isima-sbhub.internal", label: "CS Treasurer", role: "TREASURER", unitCode: "CS", username: "cs_treasurer", workspaceType: "TREASURER",
  }),
  cis_treasurer: Object.freeze({
    email: "cis_treasurer@officers.isima-sbhub.internal", label: "CIS Treasurer", role: "TREASURER", unitCode: "CIS", username: "cis_treasurer", workspaceType: "TREASURER",
  }),
  ras_treasurer: Object.freeze({
    email: "ras_treasurer@officers.isima-sbhub.internal", label: "RAS Treasurer", role: "TREASURER", unitCode: "RAS", username: "ras_treasurer", workspaceType: "TREASURER",
  }),
  wie_treasurer: Object.freeze({
    email: "wie_treasurer@officers.isima-sbhub.internal", label: "WIE Treasurer", role: "TREASURER", unitCode: "WIE", username: "wie_treasurer", workspaceType: "TREASURER",
  }),
});

const positionName = process.argv[2] ?? "admin";
const POSITION = POSITIONS[positionName];
const PROJECT_REF = "ohljecebybnsrxneaban";
const API_KEYS_URL = `https://supabase.com/dashboard/project/${PROJECT_REF}/settings/api-keys`;

if (!POSITION) {
  throw new Error(`Unsupported position. Allowed values: ${Object.keys(POSITIONS).join(", ")}.`);
}

function hasExpectedAuthIdentity(user) {
  return (
    user.email?.toLowerCase() === POSITION.email &&
    user.app_metadata?.account_type === "officer" &&
    user.app_metadata?.position_username === POSITION.username &&
    user.app_metadata?.role === POSITION.role &&
    user.app_metadata?.unit_code === POSITION.unitCode
  );
}

function decodeLegacyKeyPayload(value) {
  const parts = value.split(".");

  if (parts.length !== 3) return null;

  try {
    return JSON.parse(Buffer.from(parts[1], "base64url").toString("utf8"));
  } catch {
    return null;
  }
}

function validateServerKey(value) {
  if (value.startsWith("sb_secret_")) return;

  const legacyPayload = decodeLegacyKeyPayload(value);

  if (
    legacyPayload?.role === "service_role" &&
    (!legacyPayload.ref || legacyPayload.ref === PROJECT_REF)
  ) {
    return;
  }

  throw new Error(
    `Use this project's sb_secret_ key or legacy service_role key from ${API_KEYS_URL}. ` +
      "Do not enter the publishable key, database password, or personal access token.",
  );
}

function readHidden(prompt) {
  if (!process.stdin.isTTY || !process.stdout.isTTY || !process.stdin.setRawMode) {
    throw new Error("Secure input requires an interactive terminal.");
  }

  return new Promise((resolve, reject) => {
    let value = "";
    const wasRaw = process.stdin.isRaw;

    function cleanup() {
      process.stdin.off("keypress", onKeypress);
      process.stdin.setRawMode(Boolean(wasRaw));
      process.stdin.pause();
    }

    function onKeypress(character, key) {
      if (key?.ctrl && key.name === "c") {
        cleanup();
        process.stdout.write("\n");
        reject(new Error("Provisioning cancelled."));
        return;
      }

      if (key?.name === "return" || key?.name === "enter") {
        cleanup();
        process.stdout.write("\n");
        resolve(value);
        return;
      }

      if (key?.name === "backspace") {
        value = value.slice(0, -1);
        return;
      }

      if (character && !key?.ctrl && !key?.meta) {
        value += character;
      }
    }

    readline.emitKeypressEvents(process.stdin);
    process.stdin.setRawMode(true);
    process.stdin.resume();
    process.stdin.on("keypress", onKeypress);
    process.stdout.write(prompt);
  });
}

async function provision() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;

  if (!url) {
    throw new Error("NEXT_PUBLIC_SUPABASE_URL is missing from .env.local.");
  }

  console.log(`Provisioning the ISIMA SBHub ${POSITION.label} account.`);
  console.log("Secrets are read without terminal echo and are never printed.");

  const secretKey = (await readHidden(
    "Project API secret key (sb_secret_...) or legacy service_role key: ",
  )).trim();

  validateServerKey(secretKey);

  const supabase = createClient(url, secretKey, {
    auth: {
      autoRefreshToken: false,
      detectSessionInUrl: false,
      persistSession: false,
    },
  });

  const { error: keyError } = await supabase.auth.admin.listUsers({
    page: 1,
    perPage: 1,
  });

  if (keyError) {
    throw new Error(
      `The server key was rejected by project ${PROJECT_REF}. Copy an active secret key from ${API_KEYS_URL}.`,
    );
  }

  console.log("Server key verified for the configured Supabase project.");

  const password = await readHidden("Officer password (minimum 12 characters): ");
  const passwordConfirmation = await readHidden("Confirm officer password: ");

  if (password.length < 12 || password.length > 256) {
    throw new Error("The password must contain between 12 and 256 characters.");
  }

  if (password !== passwordConfirmation) {
    throw new Error("The passwords do not match.");
  }

  const { data: existingAccount, error: existingAccountError } = await supabase
    .from("officer_accounts")
    .select("id")
    .eq("username", POSITION.username)
    .maybeSingle();

  if (existingAccountError) {
    throw new Error(`Could not check the officer account: ${existingAccountError.message}`);
  }

  if (existingAccount) {
    throw new Error(`The ${POSITION.username} officer account has already been provisioned.`);
  }

  const { data: unit, error: unitError } = await supabase
    .from("organizational_units")
    .select("id")
    .eq("code", POSITION.unitCode)
    .single();

  if (unitError || !unit) {
    throw new Error(
      `Could not resolve the ${POSITION.unitCode} unit: ${unitError?.message ?? "not found"}`,
    );
  }

  const { data: workspace, error: workspaceError } = await supabase
    .from("workspaces")
    .select("id, name")
    .eq("unit_id", unit.id)
    .eq("type", POSITION.workspaceType)
    .single();

  if (workspaceError || !workspace) {
    throw new Error(
      `Could not resolve the ${POSITION.label} workspace: ${workspaceError?.message ?? "not found"}`,
    );
  }

  const { data: created, error: createError } = await supabase.auth.admin.createUser({
    email: POSITION.email,
    password,
    email_confirm: true,
    app_metadata: {
      account_type: "officer",
      position_username: POSITION.username,
      role: POSITION.role,
      unit_code: POSITION.unitCode,
    },
  });

  if (createError || !created.user) {
    throw new Error(`Could not create the Auth user: ${createError?.message ?? "unknown error"}`);
  }

  if (!hasExpectedAuthIdentity(created.user)) {
    const { error: cleanupError } = await supabase.auth.admin.deleteUser(created.user.id);

    if (cleanupError) {
      throw new Error("The Auth identity was invalid and cleanup also failed.");
    }

    throw new Error("Supabase returned an Auth identity that does not match the officer mapping.");
  }

  const { data: officerAccount, error: accountError } = await supabase
    .from("officer_accounts")
    .insert({
      id: created.user.id,
      username: POSITION.username,
      role: POSITION.role,
      unit_id: unit.id,
      is_active: true,
    })
    .select("id, username, role, unit_id, is_active")
    .single();

  if (
    accountError ||
    !officerAccount ||
    officerAccount.id !== created.user.id ||
    officerAccount.username !== POSITION.username ||
    officerAccount.role !== POSITION.role ||
    officerAccount.unit_id !== unit.id ||
    officerAccount.is_active !== true
  ) {
    if (officerAccount?.id === created.user.id) {
      await supabase.from("officer_accounts").delete().eq("id", created.user.id);
    }

    const { error: cleanupError } = await supabase.auth.admin.deleteUser(created.user.id);

    if (cleanupError) {
      throw new Error(
        `Officer identity validation failed and Auth cleanup also failed: ${accountError?.message ?? "invalid officer account"}`,
      );
    }

    throw new Error(
      `Officer identity validation failed: ${accountError?.message ?? "invalid officer account"}`,
    );
  }

  console.log(`${POSITION.label} provisioned successfully.`);
  console.log(`Username: ${POSITION.username}`);
  console.log(`Internal identity: ${POSITION.email}`);
  console.log(`Assigned workspace: ${workspace.name}`);
}

provision().catch((error) => {
  console.error(error instanceof Error ? error.message : "Provisioning failed.");
  process.exitCode = 1;
});
