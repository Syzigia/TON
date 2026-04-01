CREATE TABLE `chat_tool_approvals` (
	`id` text PRIMARY KEY NOT NULL,
	`chat_id` text NOT NULL,
	`project_id` text NOT NULL,
	`user_id` text NOT NULL,
	`run_id` text NOT NULL,
	`tool_call_id` text DEFAULT '' NOT NULL,
	`agent_id` text NOT NULL,
	`status` text DEFAULT 'pending' NOT NULL,
	`require_approval` integer DEFAULT true NOT NULL,
	`expires_at` text NOT NULL,
	`resolved_at` text,
	`created_at` text DEFAULT (datetime('now')) NOT NULL,
	`updated_at` text DEFAULT (datetime('now')) NOT NULL,
	FOREIGN KEY (`chat_id`) REFERENCES `chats`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`project_id`) REFERENCES `projects`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `idx_chat_tool_approvals_chat_status` ON `chat_tool_approvals` (`chat_id`,`status`);--> statement-breakpoint
CREATE INDEX `idx_chat_tool_approvals_user_status` ON `chat_tool_approvals` (`user_id`,`status`);--> statement-breakpoint
CREATE INDEX `idx_chat_tool_approvals_run_tool` ON `chat_tool_approvals` (`run_id`,`tool_call_id`);--> statement-breakpoint
CREATE TABLE `chats` (
	`id` text PRIMARY KEY NOT NULL,
	`project_id` text NOT NULL,
	`title` text NOT NULL,
	`thread_id` text NOT NULL,
	`created_at` text DEFAULT (datetime('now')) NOT NULL,
	`updated_at` text DEFAULT (datetime('now')) NOT NULL,
	FOREIGN KEY (`project_id`) REFERENCES `projects`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `chats_thread_id_unique` ON `chats` (`thread_id`);--> statement-breakpoint
CREATE INDEX `idx_chats_project_id` ON `chats` (`project_id`);--> statement-breakpoint
CREATE TABLE `projects` (
	`id` text PRIMARY KEY NOT NULL,
	`user_id` text NOT NULL,
	`name` text NOT NULL,
	`s3_prefix` text NOT NULL,
	`created_at` text DEFAULT (datetime('now')) NOT NULL,
	`updated_at` text DEFAULT (datetime('now')) NOT NULL
);
--> statement-breakpoint
CREATE INDEX `idx_projects_user_id` ON `projects` (`user_id`);