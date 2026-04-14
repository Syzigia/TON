/* eslint-disable */
/**
 * Generated `api` utility.
 *
 * THIS CODE IS AUTOMATICALLY GENERATED.
 *
 * To regenerate, run `npx convex dev`.
 * @module
 */

import type * as db_approvals from "../db/approvals.js";
import type * as db_bugReports from "../db/bugReports.js";
import type * as db_chats from "../db/chats.js";
import type * as db_executionState from "../db/executionState.js";
import type * as db_logs from "../db/logs.js";
import type * as db_projects from "../db/projects.js";
import type * as db_workspaceEvents from "../db/workspaceEvents.js";
import type * as mastra_storage from "../mastra/storage.js";

import type {
  ApiFromModules,
  FilterApi,
  FunctionReference,
} from "convex/server";

declare const fullApi: ApiFromModules<{
  "db/approvals": typeof db_approvals;
  "db/bugReports": typeof db_bugReports;
  "db/chats": typeof db_chats;
  "db/executionState": typeof db_executionState;
  "db/logs": typeof db_logs;
  "db/projects": typeof db_projects;
  "db/workspaceEvents": typeof db_workspaceEvents;
  "mastra/storage": typeof mastra_storage;
}>;

/**
 * A utility for referencing Convex functions in your app's public API.
 *
 * Usage:
 * ```js
 * const myFunctionReference = api.myModule.myFunction;
 * ```
 */
export declare const api: FilterApi<
  typeof fullApi,
  FunctionReference<any, "public">
>;

/**
 * A utility for referencing Convex functions in your app's internal API.
 *
 * Usage:
 * ```js
 * const myFunctionReference = internal.myModule.myFunction;
 * ```
 */
export declare const internal: FilterApi<
  typeof fullApi,
  FunctionReference<any, "internal">
>;

export declare const components: {};
