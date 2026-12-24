import { sql } from "drizzle-orm";
import {
  boolean,
  foreignKey,
  integer,
  jsonb,
  pgEnum,
  pgTable,
  primaryKey,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";

export const membershipRole = pgEnum("membership_role", ["owner", "admin", "teacher"]);
export const subscriptionKind = pgEnum("subscription_kind", ["school_plan", "teacher_donation"]);
export const connectionCustody = pgEnum("connection_custody", ["personal", "school"]);
export const messagePartKind = pgEnum("message_part_kind", ["text", "image", "audio"]);

export const users = pgTable("users", {
  id: uuid("id").primaryKey().defaultRandom(),
  displayName: text("display_name"),
  privilege: text("privilege").notNull().default("teacher"),
  keyChoice: text("key_choice").notNull().default("organizational"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const identities = pgTable(
  "identities",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id),
    provider: text("provider").notNull(),
    providerAccountId: text("provider_account_id").notNull(),
    passwordHash: text("password_hash"),
    loginSalt: text("login_salt"),
    vaultSalt: text("vault_salt"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [uniqueIndex("identities_provider_account").on(table.provider, table.providerAccountId)],
);

export const sessions = pgTable("sessions", {
  id: uuid("id").primaryKey().defaultRandom(),
  userId: uuid("user_id")
    .notNull()
    .references(() => users.id),
  tokenHash: text("token_hash").notNull(),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const organizations = pgTable(
  "organizations",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    name: text("name").notNull(),
    emailDomain: text("email_domain"),
    setupComplete: boolean("setup_complete").notNull().default(true),
    orgKeyFailStreak: integer("org_key_fail_streak").notNull().default(0),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [uniqueIndex("organizations_email_domain").on(table.emailDomain)],
);

export const memberships = pgTable(
  "memberships",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    organizationId: uuid("organization_id")
      .notNull()
      .references(() => organizations.id),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id),
    role: membershipRole("role").notNull(),
    subject: text("subject"),
    grade: text("grade"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex("memberships_org_user").on(table.organizationId, table.userId),
    uniqueIndex("memberships_user").on(table.userId),
  ],
);

export const subscriptions = pgTable("subscriptions", {
  id: uuid("id").primaryKey().defaultRandom(),
  organizationId: uuid("organization_id").references(() => organizations.id),
  userId: uuid("user_id").references(() => users.id),
  kind: subscriptionKind("kind").notNull(),
  status: text("status").notNull(),
  monthlyAmountCents: integer("monthly_amount_cents"),
  stripeCustomerId: text("stripe_customer_id"),
  stripeSubscriptionId: text("stripe_subscription_id"),
  currentPeriodEnd: timestamp("current_period_end", { withTimezone: true }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const connections = pgTable("connections", {
  id: uuid("id").primaryKey().defaultRandom(),
  ownerType: text("owner_type").notNull(),
  ownerId: uuid("owner_id").notNull(),
  provider: text("provider").notNull(),
  label: text("label").notNull(),
  custody: connectionCustody("custody").notNull(),
  ciphertext: text("ciphertext").notNull(),
  nonce: text("nonce").notNull(),
  wrappedDek: text("wrapped_dek"),
  kdfSalt: text("kdf_salt"),
  kdfParams: jsonb("kdf_params"),
  keyVersion: integer("key_version").notNull().default(1),
  modelIds: jsonb("model_ids").$type<string[] | null>(),
  modelsCheckedAt: timestamp("models_checked_at", { withTimezone: true }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const egressNodes = pgTable("egress_nodes", {
  id: uuid("id").primaryKey().defaultRandom(),
  label: text("label").notNull(),
  hostname: text("hostname").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const organizationEgress = pgTable("organization_egress", {
  organizationId: uuid("organization_id")
    .primaryKey()
    .references(() => organizations.id),
  egressNodeId: uuid("egress_node_id")
    .notNull()
    .references(() => egressNodes.id),
});

export const agents = pgTable("agents", {
  id: uuid("id").primaryKey().defaultRandom(),
  ownerUserId: uuid("owner_user_id")
    .notNull()
    .references(() => users.id),
  organizationId: uuid("organization_id").references(() => organizations.id),
  name: text("name").notNull(),
  systemPrompt: text("system_prompt").notNull(),
  provider: text("provider"),
  model: text("model"),
  reasoningLevel: text("reasoning_level"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const conversations = pgTable("conversations", {
  id: uuid("id").primaryKey().defaultRandom(),
  ownerUserId: uuid("owner_user_id")
    .notNull()
    .references(() => users.id),
  organizationId: uuid("organization_id").references(() => organizations.id),
  title: text("title").notNull(),
  kind: text("kind").notNull(),
  provider: text("provider"),
  model: text("model"),
  reasoningLevel: text("reasoning_level"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const conversationParticipants = pgTable("conversation_participants", {
  id: uuid("id").primaryKey().defaultRandom(),
  conversationId: uuid("conversation_id")
    .notNull()
    .references(() => conversations.id),
  participantType: text("participant_type").notNull(),
  participantId: uuid("participant_id").notNull(),
});

export const messages = pgTable("messages", {
  id: uuid("id").primaryKey().defaultRandom(),
  conversationId: uuid("conversation_id")
    .notNull()
    .references(() => conversations.id),
  authorType: text("author_type").notNull(),
  authorId: uuid("author_id"),
  model: text("model"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const messageParts = pgTable("message_parts", {
  id: uuid("id").primaryKey().defaultRandom(),
  messageId: uuid("message_id")
    .notNull()
    .references(() => messages.id),
  position: integer("position").notNull(),
  kind: messagePartKind("kind").notNull(),
  textContent: text("text_content"),
  mimeType: text("mime_type"),
  storageKey: text("storage_key"),
  fileLabel: text("file_label"),
  fileReading: text("file_reading"),
});

export const savedResults = pgTable("saved_results", {
  id: uuid("id").primaryKey().defaultRandom(),
  userId: uuid("user_id")
    .notNull()
    .references(() => users.id),
  toolId: text("tool_id").notNull(),
  title: text("title").notNull(),
  inputSnapshot: jsonb("input_snapshot").notNull(),
  outputSnapshot: jsonb("output_snapshot").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const adminActions = pgTable("admin_actions", {
  id: uuid("id").primaryKey().defaultRandom(),
  actorUserId: uuid("actor_user_id")
    .notNull()
    .references(() => users.id),
  action: text("action").notNull(),
  targetLabel: text("target_label").notNull(),
  beforeValue: text("before_value"),
  afterValue: text("after_value"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const schoolTags = pgTable(
  "school_tags",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    organizationId: uuid("organization_id")
      .notNull()
      .references(() => organizations.id),
    name: text("name").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [uniqueIndex("school_tags_org_name").on(table.organizationId, sql`lower(${table.name})`)],
);

export const memberTags = pgTable(
  "member_tags",
  {
    tagId: uuid("tag_id")
      .notNull()
      .references(() => schoolTags.id, { onDelete: "cascade" }),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    organizationId: uuid("organization_id")
      .notNull()
      .references(() => organizations.id, { onDelete: "cascade" }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [primaryKey({ columns: [table.tagId, table.userId] })],
);

export const toolTagGrants = pgTable(
  "tool_tag_grants",
  {
    organizationId: uuid("organization_id")
      .notNull()
      .references(() => organizations.id, { onDelete: "cascade" }),
    toolId: text("tool_id").notNull(),
    tagId: uuid("tag_id")
      .notNull()
      .references(() => schoolTags.id, { onDelete: "cascade" }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [primaryKey({ columns: [table.organizationId, table.toolId, table.tagId] })],
);

export const toolAccess = pgTable(
  "tool_access",
  {
    organizationId: uuid("organization_id")
      .notNull()
      .references(() => organizations.id, { onDelete: "cascade" }),
    toolId: text("tool_id").notNull(),
    blocked: boolean("blocked").notNull().default(false),
  },
  (table) => [primaryKey({ columns: [table.organizationId, table.toolId] })],
);

export const organizationalTools = pgTable("organizational_tools", {
  id: uuid("id").primaryKey().defaultRandom(),
  organizationId: uuid("organization_id")
    .notNull()
    .references(() => organizations.id),
  name: text("name").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const toolAssignments = pgTable("tool_assignments", {
  id: uuid("id").primaryKey().defaultRandom(),
  toolId: uuid("tool_id")
    .notNull()
    .references(() => organizationalTools.id),
  organizationId: uuid("organization_id")
    .notNull()
    .references(() => organizations.id),
  subject: text("subject"),
  grade: text("grade"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const customTools = pgTable("custom_tools", {
  id: uuid("id").primaryKey().defaultRandom(),
  ownerUserId: uuid("owner_user_id")
    .notNull()
    .references(() => users.id, { onDelete: "cascade" }),
  name: text("name").notNull(),
  buttonLabel: text("button_label").notNull(),
  explanation: text("explanation").notNull(),
  instructions: text("instructions").notNull(),
  color: text("color"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

export const customToolFields = pgTable("custom_tool_fields", {
  id: uuid("id").primaryKey().defaultRandom(),
  toolId: uuid("tool_id")
    .notNull()
    .references(() => customTools.id, { onDelete: "cascade" }),
  position: integer("position").notNull(),
  label: text("label").notNull(),
  required: boolean("required").notNull().default(true),
});

export const usageEvents = pgTable("usage_events", {
  id: uuid("id").primaryKey().defaultRandom(),
  userId: uuid("user_id")
    .notNull()
    .references(() => users.id),
  organizationId: uuid("organization_id").references(() => organizations.id),
  connectionId: uuid("connection_id").references(() => connections.id, { onDelete: "set null" }),
  toolId: text("tool_id"),
  provider: text("provider").notNull(),
  model: text("model"),
  inputTokens: integer("input_tokens"),
  outputTokens: integer("output_tokens"),
  status: text("status").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const gradingSchemes = pgTable(
  "grading_schemes",
  {
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id),
    schemeHash: text("scheme_hash").notNull(),
    sheet: jsonb("sheet").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [primaryKey({ columns: [table.userId, table.schemeHash] })],
);

export const gradingRuns = pgTable(
  "grading_runs",
  {
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id),
    schemeHash: text("scheme_hash").notNull(),
    workHash: text("work_hash").notNull(),
    passes: jsonb("passes").notNull(),
    choices: jsonb("choices").notNull(),
    passCount: integer("pass_count").notNull().default(3),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    primaryKey({ columns: [table.userId, table.schemeHash, table.workHash] }),
    foreignKey({
      columns: [table.userId, table.schemeHash],
      foreignColumns: [gradingSchemes.userId, gradingSchemes.schemeHash],
    }),
  ],
);

export const publishedChannelVersions = pgTable("published_channel_versions", {
  channel: text("channel").primaryKey(),
  gitSha: text("git_sha").notNull(),
  imageDigest: text("image_digest").notNull(),
  imageRef: text("image_ref").notNull(),
  publishedAt: timestamp("published_at", { withTimezone: true }).notNull().defaultNow(),
});

export const localInstallations = pgTable("local_installations", {
  id: uuid("id").primaryKey().defaultRandom(),
  label: text("label").notNull(),
  credentialHash: text("credential_hash").notNull(),
  publicName: text("public_name"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  revokedAt: timestamp("revoked_at", { withTimezone: true }),
});

export const localInstallationReports = pgTable("local_installation_reports", {
  installationId: uuid("installation_id")
    .primaryKey()
    .references(() => localInstallations.id),
  reportedAt: timestamp("reported_at", { withTimezone: true }).notNull(),
  receivedAt: timestamp("received_at", { withTimezone: true }).notNull().defaultNow(),
  deploymentMode: text("deployment_mode").notNull(),
  appVersion: text("app_version").notNull(),
  imageDigest: text("image_digest").notNull(),
  appHealth: text("app_health").notNull(),
  updaterHealth: text("updater_health").notNull(),
  updateAvailable: boolean("update_available").notNull(),
  updateInProgress: boolean("update_in_progress").notNull(),
  lastSuccessfulUpdateAt: timestamp("last_successful_update_at", { withTimezone: true }),
  lastFailedUpdateAt: timestamp("last_failed_update_at", { withTimezone: true }),
  lastFailedUpdateError: text("last_failed_update_error"),
  lastSuccessfulHeartbeatAt: timestamp("last_successful_heartbeat_at", { withTimezone: true }),
});

