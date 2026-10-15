CREATE TABLE `policy_publication` (
	`id` varchar(36) CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_bin NOT NULL,
	`slug` varchar(128) CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_bin NOT NULL,
	`version` varchar(64) CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_bin NOT NULL,
	`title` varchar(255) NOT NULL,
	`body` text NOT NULL,
	`provenance` enum('CAPTURED','LEGACY_CURRENT_UNVERIFIED') NOT NULL,
	`published_at` timestamp(3) NOT NULL DEFAULT (now()),
	CONSTRAINT `policy_publication_id` PRIMARY KEY(`id`),
	CONSTRAINT `policy_publication_slug_version_unique` UNIQUE(`slug`,`version`)
);
--> statement-breakpoint
-- Only preserve the current legacy row, tagged unverified; never infer old request text.
-- Historical requests keep NULL policy_snapshot_id even when their version matches.
INSERT INTO `policy_publication` (`id`,`slug`,`version`,`title`,`body`,`provenance`)
SELECT UUID(),`slug`,`version`,`title`,`body`,'LEGACY_CURRENT_UNVERIFIED'
FROM `content_page` WHERE `slug` IN ('privacy','terms','shipping','damage-returns') AND `status` = 'PUBLISHED';
--> statement-breakpoint
ALTER TABLE `order_request` ADD `policy_snapshot_id` varchar(36) CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_bin;--> statement-breakpoint
ALTER TABLE `order_request` ADD CONSTRAINT `order_request_policy_snapshot_id_policy_publication_id_fk` FOREIGN KEY (`policy_snapshot_id`) REFERENCES `policy_publication`(`id`) ON DELETE no action ON UPDATE no action;