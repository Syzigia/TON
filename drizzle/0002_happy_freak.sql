CREATE TABLE `error_logs` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`user_id` text,
	`project_id` text,
	`chat_id` text,
	`run_id` text,
	`agent_name` text,
	`tool_name` text,
	`error_type` text NOT NULL,
	`error_message` text NOT NULL,
	`error_stack` text,
	`timestamp` text DEFAULT (datetime('now')) NOT NULL
);
--> statement-breakpoint
CREATE INDEX `idx_error_logs_error_type` ON `error_logs` (`error_type`);--> statement-breakpoint
CREATE INDEX `idx_error_logs_timestamp` ON `error_logs` (`timestamp`);--> statement-breakpoint
CREATE INDEX `idx_error_logs_user_id` ON `error_logs` (`user_id`);--> statement-breakpoint
CREATE TABLE `file_operation_logs` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`user_id` text NOT NULL,
	`project_id` text,
	`chat_id` text,
	`run_id` text,
	`agent_name` text NOT NULL,
	`operation_type` text NOT NULL,
	`file_count` integer DEFAULT 0 NOT NULL,
	`total_file_size_mb` text DEFAULT '0' NOT NULL,
	`duration_ms` integer DEFAULT 0 NOT NULL,
	`timestamp` text DEFAULT (datetime('now')) NOT NULL
);
--> statement-breakpoint
CREATE INDEX `idx_file_op_logs_user_id` ON `file_operation_logs` (`user_id`);--> statement-breakpoint
CREATE INDEX `idx_file_op_logs_operation_type` ON `file_operation_logs` (`operation_type`);--> statement-breakpoint
CREATE INDEX `idx_file_op_logs_timestamp` ON `file_operation_logs` (`timestamp`);--> statement-breakpoint
CREATE INDEX `idx_file_op_logs_user_timestamp` ON `file_operation_logs` (`user_id`,`timestamp`);--> statement-breakpoint
CREATE TABLE `session_logs` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`user_id` text NOT NULL,
	`project_id` text,
	`chat_id` text NOT NULL,
	`run_id` text NOT NULL,
	`agents_used` text,
	`total_operations` integer DEFAULT 0 NOT NULL,
	`total_input_tokens` integer DEFAULT 0 NOT NULL,
	`total_output_tokens` integer DEFAULT 0 NOT NULL,
	`session_duration_minutes` text DEFAULT '0' NOT NULL,
	`timestamp` text DEFAULT (datetime('now')) NOT NULL
);
--> statement-breakpoint
CREATE INDEX `idx_session_logs_user_id` ON `session_logs` (`user_id`);--> statement-breakpoint
CREATE INDEX `idx_session_logs_timestamp` ON `session_logs` (`timestamp`);--> statement-breakpoint
CREATE INDEX `idx_session_logs_user_timestamp` ON `session_logs` (`user_id`,`timestamp`);--> statement-breakpoint
CREATE TABLE `usage_logs` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`user_id` text NOT NULL,
	`project_id` text,
	`chat_id` text,
	`run_id` text,
	`agent_name` text NOT NULL,
	`tool_name` text,
	`model_used` text NOT NULL,
	`input_tokens` integer DEFAULT 0 NOT NULL,
	`output_tokens` integer DEFAULT 0 NOT NULL,
	`cached_tokens` integer DEFAULT 0 NOT NULL,
	`duration_ms` integer DEFAULT 0 NOT NULL,
	`timestamp` text DEFAULT (datetime('now')) NOT NULL
);
--> statement-breakpoint
CREATE INDEX `idx_usage_logs_user_id` ON `usage_logs` (`user_id`);--> statement-breakpoint
CREATE INDEX `idx_usage_logs_agent_name` ON `usage_logs` (`agent_name`);--> statement-breakpoint
CREATE INDEX `idx_usage_logs_project_id` ON `usage_logs` (`project_id`);--> statement-breakpoint
CREATE INDEX `idx_usage_logs_timestamp` ON `usage_logs` (`timestamp`);--> statement-breakpoint
CREATE INDEX `idx_usage_logs_user_timestamp` ON `usage_logs` (`user_id`,`timestamp`);--> statement-breakpoint
CREATE TABLE `workspace_events` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`project_id` text NOT NULL,
	`event_type` text NOT NULL,
	`payload` text,
	`created_at` text DEFAULT (datetime('now')) NOT NULL,
	FOREIGN KEY (`project_id`) REFERENCES `projects`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `idx_workspace_events_project_id` ON `workspace_events` (`project_id`);--> statement-breakpoint
CREATE INDEX `idx_workspace_events_project_id_id` ON `workspace_events` (`project_id`,`id`);