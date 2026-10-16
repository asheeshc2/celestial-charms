CREATE TABLE `customer_account` (
	`id` varchar(36) CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_bin NOT NULL,
	`account_id` text NOT NULL,
	`provider_id` text NOT NULL,
	`user_id` varchar(36) CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_bin NOT NULL,
	`access_token` text,
	`refresh_token` text,
	`id_token` text,
	`access_token_expires_at` timestamp(3),
	`refresh_token_expires_at` timestamp(3),
	`scope` text,
	`password` text,
	`created_at` timestamp(3) NOT NULL DEFAULT (now()),
	`updated_at` timestamp(3) NOT NULL DEFAULT (now()),
	CONSTRAINT `customer_account_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `customer_profile` (
	`customer_id` varchar(36) CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_bin NOT NULL,
	`name` varchar(255),
	`phone` varchar(32),
	`state` varchar(64),
	`pin_code` varchar(6),
	`created_at` timestamp(3) NOT NULL DEFAULT (now()),
	`updated_at` timestamp(3) NOT NULL DEFAULT (now()),
	CONSTRAINT `customer_profile_customer_id` PRIMARY KEY(`customer_id`)
);
--> statement-breakpoint
CREATE TABLE `customer_session` (
	`id` varchar(36) CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_bin NOT NULL,
	`expires_at` timestamp(3) NOT NULL,
	`token` varchar(255) NOT NULL,
	`created_at` timestamp(3) NOT NULL DEFAULT (now()),
	`updated_at` timestamp(3) NOT NULL DEFAULT (now()),
	`ip_address` text,
	`user_agent` text,
	`user_id` varchar(36) CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_bin NOT NULL,
	CONSTRAINT `customer_session_id` PRIMARY KEY(`id`),
	CONSTRAINT `customer_session_token_unique` UNIQUE(`token`)
);
--> statement-breakpoint
CREATE TABLE `customer_user` (
	`id` varchar(36) CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_bin NOT NULL,
	`name` varchar(255) NOT NULL,
	`email` varchar(255) NOT NULL,
	`email_verified` boolean NOT NULL DEFAULT false,
	`active` boolean NOT NULL DEFAULT true,
	`image` text,
	`created_at` timestamp(3) NOT NULL DEFAULT (now()),
	`updated_at` timestamp(3) NOT NULL DEFAULT (now()),
	CONSTRAINT `customer_user_id` PRIMARY KEY(`id`),
	CONSTRAINT `customer_user_email_unique` UNIQUE(`email`)
);
--> statement-breakpoint
CREATE TABLE `customer_verification` (
	`id` varchar(36) CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_bin NOT NULL,
	`identifier` varchar(255) NOT NULL,
	`value` text NOT NULL,
	`expires_at` timestamp(3) NOT NULL,
	`created_at` timestamp(3) NOT NULL DEFAULT (now()),
	`updated_at` timestamp(3) NOT NULL DEFAULT (now()),
	CONSTRAINT `customer_verification_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `smtp_config` (
	`id` varchar(32) CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_bin NOT NULL,
	`host` varchar(255),
	`port` int,
	`tls_mode` varchar(16),
	`username` varchar(255),
	`sender_address` varchar(255),
	`sender_name` varchar(255),
	`password_ciphertext` text,
	`version` int NOT NULL DEFAULT 1,
	`delivery_confirmed_at` timestamp(3),
	`created_at` timestamp(3) NOT NULL DEFAULT (now()),
	`updated_at` timestamp(3) NOT NULL DEFAULT (now()),
	CONSTRAINT `smtp_config_id` PRIMARY KEY(`id`),
	CONSTRAINT `smtp_config_version_positive` CHECK(`smtp_config`.`version` >= 1),
	CONSTRAINT `smtp_config_port_allowed` CHECK(`smtp_config`.`port` IS NULL OR `smtp_config`.`port` IN (465, 587)),
	CONSTRAINT `smtp_config_tls_allowed` CHECK(`smtp_config`.`tls_mode` IS NULL OR `smtp_config`.`tls_mode` IN ('implicit', 'starttls'))
);
--> statement-breakpoint
CREATE TABLE `smtp_test_challenge` (
	`id` varchar(36) CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_bin NOT NULL,
	`config_id` varchar(32) CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_bin NOT NULL,
	`actor_id` varchar(36) NOT NULL,
	`config_version` int NOT NULL,
	`challenge_hash` varchar(128) NOT NULL,
	`expires_at` timestamp(3) NOT NULL,
	`consumed_at` timestamp(3),
	`created_at` timestamp(3) NOT NULL DEFAULT (now()),
	CONSTRAINT `smtp_test_challenge_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
ALTER TABLE `order_request` ADD `customer_id` varchar(36) CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_bin;--> statement-breakpoint
ALTER TABLE `customer_account` ADD CONSTRAINT `customer_account_user_id_customer_user_id_fk` FOREIGN KEY (`user_id`) REFERENCES `customer_user`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `customer_profile` ADD CONSTRAINT `customer_profile_customer_id_customer_user_id_fk` FOREIGN KEY (`customer_id`) REFERENCES `customer_user`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `customer_session` ADD CONSTRAINT `customer_session_user_id_customer_user_id_fk` FOREIGN KEY (`user_id`) REFERENCES `customer_user`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `smtp_test_challenge` ADD CONSTRAINT `smtp_test_challenge_config_id_smtp_config_id_fk` FOREIGN KEY (`config_id`) REFERENCES `smtp_config`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `smtp_test_challenge` ADD CONSTRAINT `smtp_test_challenge_actor_id_user_id_fk` FOREIGN KEY (`actor_id`) REFERENCES `user`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX `customer_account_user_idx` ON `customer_account` (`user_id`);--> statement-breakpoint
CREATE INDEX `customer_session_user_idx` ON `customer_session` (`user_id`);--> statement-breakpoint
CREATE INDEX `customer_verification_identifier_idx` ON `customer_verification` (`identifier`);--> statement-breakpoint
CREATE INDEX `smtp_test_challenge_config_idx` ON `smtp_test_challenge` (`config_id`,`expires_at`);--> statement-breakpoint
ALTER TABLE `order_request` ADD CONSTRAINT `order_request_customer_id_customer_user_id_fk` FOREIGN KEY (`customer_id`) REFERENCES `customer_user`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX `request_customer_history_idx` ON `order_request` (`customer_id`,`created_at`,`id`);