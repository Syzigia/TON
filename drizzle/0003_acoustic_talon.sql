CREATE TABLE `bug_reports` (
	`id` text PRIMARY KEY NOT NULL,
	`user_id` text NOT NULL,
	`project_id` text NOT NULL,
	`chat_id` text,
	`description` text NOT NULL,
	`category` text DEFAULT 'other' NOT NULL,
	`severity` text DEFAULT 'medium' NOT NULL,
	`context` text,
	`browser_info` text,
	`status` text DEFAULT 'open' NOT NULL,
	`created_at` text DEFAULT (datetime('now')) NOT NULL,
	`updated_at` text DEFAULT (datetime('now')) NOT NULL,
	FOREIGN KEY (`project_id`) REFERENCES `projects`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `idx_bug_reports_user_id` ON `bug_reports` (`user_id`);--> statement-breakpoint
CREATE INDEX `idx_bug_reports_project_id` ON `bug_reports` (`project_id`);--> statement-breakpoint
CREATE INDEX `idx_bug_reports_status` ON `bug_reports` (`status`);--> statement-breakpoint
CREATE INDEX `idx_bug_reports_timestamp` ON `bug_reports` (`created_at`);