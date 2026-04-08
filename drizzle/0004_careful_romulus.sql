CREATE TABLE `chat_execution_state` (
	`chat_id` text PRIMARY KEY NOT NULL,
	`project_id` text NOT NULL,
	`line_id` text NOT NULL,
	`original_input_paths_json` text NOT NULL,
	`active_base_paths_json` text NOT NULL,
	`last_final_output_paths_json` text NOT NULL,
	`last_operation_kind` text,
	`last_agent_id` text,
	`last_tool_ids_json` text,
	`last_mode` text,
	`created_at` text DEFAULT (datetime('now')) NOT NULL,
	`updated_at` text DEFAULT (datetime('now')) NOT NULL,
	FOREIGN KEY (`chat_id`) REFERENCES `chats`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`project_id`) REFERENCES `projects`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `idx_chat_execution_state_project_id` ON `chat_execution_state` (`project_id`);--> statement-breakpoint
CREATE INDEX `idx_chat_execution_state_line_id` ON `chat_execution_state` (`line_id`);