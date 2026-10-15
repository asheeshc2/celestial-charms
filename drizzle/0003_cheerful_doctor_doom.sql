ALTER TABLE `category` ADD `parent_id` varchar(36) CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_bin;--> statement-breakpoint
ALTER TABLE `category` ADD `version` int DEFAULT 1 NOT NULL;--> statement-breakpoint
ALTER TABLE `collection` ADD `version` int DEFAULT 1 NOT NULL;--> statement-breakpoint
ALTER TABLE `product_variant` ADD `mode` enum('READY_STOCK','MADE_TO_ORDER','SOURCED_ON_REQUEST') DEFAULT 'READY_STOCK' NOT NULL;--> statement-breakpoint
ALTER TABLE `product_variant` ADD `lead_time` varchar(500);