ALTER TABLE `chat_tool_approvals` ADD `tool_name` text DEFAULT 'unknown' NOT NULL;--> statement-breakpoint
ALTER TABLE `chat_tool_approvals` ADD `risk_level` text DEFAULT 'moderate' NOT NULL;--> statement-breakpoint
ALTER TABLE `chat_tool_approvals` ADD `policy_action` text DEFAULT 'ask' NOT NULL;--> statement-breakpoint
ALTER TABLE `chat_tool_approvals` ADD `suspend_payload` text;--> statement-breakpoint
CREATE UNIQUE INDEX `uq_chat_tool_approvals_run_tool` ON `chat_tool_approvals` (`run_id`,`tool_call_id`);