CREATE TABLE `demo_workspaces` (
	`workspace_id` text PRIMARY KEY NOT NULL,
	`content` text NOT NULL,
	`revision` integer NOT NULL,
	`updated_at` text NOT NULL,
	`mutation_id` text NOT NULL,
	`mutation_hash` text NOT NULL
);
