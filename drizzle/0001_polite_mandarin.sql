CREATE TABLE `category` (
	`id` varchar(36) CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_bin NOT NULL,
	`name` varchar(255) NOT NULL,
	`slug` varchar(128) CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_bin NOT NULL,
	`description` text,
	`status` enum('DRAFT','PUBLISHED','ARCHIVED') NOT NULL DEFAULT 'DRAFT',
	CONSTRAINT `category_id` PRIMARY KEY(`id`),
	CONSTRAINT `category_slug_unique` UNIQUE(`slug`),
	CONSTRAINT `category_slug_valid` CHECK(`category`.`slug` REGEXP '^[a-z0-9]+(-[a-z0-9]+)*$')
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_as_cs;
--> statement-breakpoint
CREATE TABLE `collection` (
	`id` varchar(36) CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_bin NOT NULL,
	`name` varchar(255) NOT NULL,
	`slug` varchar(128) CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_bin NOT NULL,
	`description` text,
	`status` enum('DRAFT','PUBLISHED','ARCHIVED') NOT NULL DEFAULT 'DRAFT',
	CONSTRAINT `collection_id` PRIMARY KEY(`id`),
	CONSTRAINT `collection_slug_unique` UNIQUE(`slug`),
	CONSTRAINT `collection_slug_valid` CHECK(`collection`.`slug` REGEXP '^[a-z0-9]+(-[a-z0-9]+)*$')
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_as_cs;
--> statement-breakpoint
CREATE TABLE `media_asset` (
	`id` varchar(36) CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_bin NOT NULL,
	`state` enum('STAGED','PROCESSED','ATTACHED','PUBLISHED') NOT NULL DEFAULT 'STAGED',
	`staging_key` varchar(255) CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_bin,
	`processed_key` varchar(255) CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_bin,
	`mime_type` varchar(64),
	`byte_size` int,
	`width` int,
	`height` int,
	`created_at` timestamp(3) NOT NULL DEFAULT (now()),
	CONSTRAINT `media_asset_id` PRIMARY KEY(`id`),
	CONSTRAINT `media_asset_processed_key_unique` UNIQUE(`processed_key`),
	CONSTRAINT `media_size_bound` CHECK((`media_asset`.`byte_size` IS NULL OR `media_asset`.`byte_size` BETWEEN 1 AND 10485760) AND (`media_asset`.`width` IS NULL OR `media_asset`.`width` > 0) AND (`media_asset`.`height` IS NULL OR `media_asset`.`height` > 0) AND (`media_asset`.`width` IS NULL OR `media_asset`.`height` IS NULL OR CAST(`media_asset`.`width` AS SIGNED) * CAST(`media_asset`.`height` AS SIGNED) <= 24000000)),
	CONSTRAINT `media_processed_requires_key` CHECK(`media_asset`.`state` = 'STAGED' OR (`media_asset`.`processed_key` IS NOT NULL AND `media_asset`.`mime_type` IS NOT NULL AND `media_asset`.`width` IS NOT NULL AND `media_asset`.`height` IS NOT NULL))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_as_cs;
--> statement-breakpoint
CREATE TABLE `product` (
	`id` varchar(36) CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_bin NOT NULL,
	`name` varchar(255) NOT NULL,
	`slug` varchar(128) CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_bin NOT NULL,
	`description` text,
	`materials` text,
	`care` text,
	`safety` text,
	`status` enum('DRAFT','PUBLISHED','ARCHIVED') NOT NULL DEFAULT 'DRAFT',
	`fulfillment_mode` enum('READY_STOCK','MADE_TO_ORDER','SOURCED_ON_REQUEST') NOT NULL,
	`lead_time` varchar(500),
	`version` int NOT NULL DEFAULT 1,
	`created_at` timestamp(3) NOT NULL DEFAULT (now()),
	`updated_at` timestamp(3) NOT NULL DEFAULT (now()),
	CONSTRAINT `product_id` PRIMARY KEY(`id`),
	CONSTRAINT `product_slug_unique` UNIQUE(`slug`),
	CONSTRAINT `product_slug_valid` CHECK(`product`.`slug` REGEXP '^[a-z0-9]+(-[a-z0-9]+)*$'),
	CONSTRAINT `product_version_positive` CHECK(`product`.`version` >= 1)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_as_cs;
--> statement-breakpoint
CREATE TABLE `product_category` (
	`product_id` varchar(36) CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_bin NOT NULL,
	`category_id` varchar(36) CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_bin NOT NULL,
	CONSTRAINT `product_category_product_id_category_id_pk` PRIMARY KEY(`product_id`,`category_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_as_cs;
--> statement-breakpoint
CREATE TABLE `product_collection` (
	`product_id` varchar(36) CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_bin NOT NULL,
	`collection_id` varchar(36) CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_bin NOT NULL,
	CONSTRAINT `product_collection_product_id_collection_id_pk` PRIMARY KEY(`product_id`,`collection_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_as_cs;
--> statement-breakpoint
CREATE TABLE `product_media` (
	`product_id` varchar(36) CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_bin NOT NULL,
	`media_id` varchar(36) CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_bin NOT NULL,
	`alt_text` varchar(500) NOT NULL,
	`position` int NOT NULL,
	CONSTRAINT `product_media_product_id_media_id_pk` PRIMARY KEY(`product_id`,`media_id`),
	CONSTRAINT `product_media_position_unique` UNIQUE(`product_id`,`position`),
	CONSTRAINT `media_position_bound` CHECK(`product_media`.`position` >= 0)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_as_cs;
--> statement-breakpoint
CREATE TABLE `product_variant` (
	`id` varchar(36) CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_bin NOT NULL,
	`product_id` varchar(36) CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_bin NOT NULL,
	`name` varchar(255) NOT NULL,
	`sku` varchar(64) CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_bin NOT NULL,
	`currency` enum('INR') NOT NULL DEFAULT 'INR',
	`price_minor` bigint,
	`weight_grams` int,
	`length_mm` int,
	`width_mm` int,
	`height_mm` int,
	`tax_classification` varchar(64),
	`version` int NOT NULL DEFAULT 1,
	`created_at` timestamp(3) NOT NULL DEFAULT (now()),
	`updated_at` timestamp(3) NOT NULL DEFAULT (now()),
	CONSTRAINT `product_variant_id` PRIMARY KEY(`id`),
	CONSTRAINT `product_variant_sku_unique` UNIQUE(`sku`),
	CONSTRAINT `variant_product_id_unique` UNIQUE(`product_id`,`id`),
	CONSTRAINT `variant_sku_valid` CHECK(`product_variant`.`sku` REGEXP '^[A-Za-z0-9._-]{1,64}$'),
	CONSTRAINT `variant_price_bound` CHECK(`product_variant`.`price_minor` IS NULL OR `product_variant`.`price_minor` BETWEEN 0 AND 1000000000),
	CONSTRAINT `variant_version_positive` CHECK(`product_variant`.`version` >= 1),
	CONSTRAINT `variant_dimensions_bound` CHECK((`product_variant`.`weight_grams` IS NULL OR `product_variant`.`weight_grams` >= 0) AND (`product_variant`.`length_mm` IS NULL OR `product_variant`.`length_mm` >= 0) AND (`product_variant`.`width_mm` IS NULL OR `product_variant`.`width_mm` >= 0) AND (`product_variant`.`height_mm` IS NULL OR `product_variant`.`height_mm` >= 0))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_as_cs;
--> statement-breakpoint
CREATE TABLE `capacity_balance` (
	`variant_id` varchar(36) CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_bin NOT NULL,
	`quantity` int NOT NULL,
	`version` int NOT NULL DEFAULT 1,
	`updated_at` timestamp(3) NOT NULL DEFAULT (now()),
	CONSTRAINT `capacity_balance_variant_id` PRIMARY KEY(`variant_id`),
	CONSTRAINT `capacity_quantity_bound` CHECK(`capacity_balance`.`quantity` BETWEEN 0 AND 1000000),
	CONSTRAINT `capacity_version_positive` CHECK(`capacity_balance`.`version` >= 1)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_as_cs;
--> statement-breakpoint
CREATE TABLE `inventory_adjustment` (
	`id` varchar(36) CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_bin NOT NULL,
	`variant_id` varchar(36) CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_bin NOT NULL,
	`kind` enum('STOCK','CAPACITY') NOT NULL,
	`actor_id` varchar(36) NOT NULL,
	`before_quantity` int NOT NULL,
	`after_quantity` int NOT NULL,
	`delta` int NOT NULL,
	`balance_version` int NOT NULL,
	`reason` text NOT NULL,
	`created_at` timestamp(3) NOT NULL DEFAULT (now()),
	CONSTRAINT `inventory_adjustment_id` PRIMARY KEY(`id`),
	CONSTRAINT `adjustment_balances_bound` CHECK(`inventory_adjustment`.`before_quantity` BETWEEN 0 AND 1000000 AND `inventory_adjustment`.`after_quantity` BETWEEN 0 AND 1000000 AND `inventory_adjustment`.`delta` = `inventory_adjustment`.`after_quantity` - `inventory_adjustment`.`before_quantity` AND `inventory_adjustment`.`balance_version` >= 1),
	CONSTRAINT `adjustment_reason_bound` CHECK(OCTET_LENGTH(`inventory_adjustment`.`reason`) BETWEEN 1 AND 2000)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_as_cs;
--> statement-breakpoint
CREATE TABLE `inventory_balance` (
	`variant_id` varchar(36) CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_bin NOT NULL,
	`quantity` int NOT NULL,
	`version` int NOT NULL DEFAULT 1,
	`updated_at` timestamp(3) NOT NULL DEFAULT (now()),
	CONSTRAINT `inventory_balance_variant_id` PRIMARY KEY(`variant_id`),
	CONSTRAINT `inventory_quantity_bound` CHECK(`inventory_balance`.`quantity` BETWEEN 0 AND 1000000),
	CONSTRAINT `inventory_version_positive` CHECK(`inventory_balance`.`version` >= 1)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_as_cs;
--> statement-breakpoint
CREATE TABLE `order_request` (
	`id` varchar(36) CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_bin NOT NULL,
	`reference` varchar(64) CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_bin NOT NULL,
	`submission_key` varchar(128) CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_bin NOT NULL,
	`fingerprint` varchar(128) CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_bin NOT NULL,
	`contact_name` varchar(255) NOT NULL,
	`email` varchar(255) NOT NULL,
	`phone` varchar(32) NOT NULL,
	`state` varchar(64) NOT NULL,
	`pin_code` varchar(6) NOT NULL,
	`note` text,
	`status` enum('AWAITING_REVIEW','IN_REVIEW','QUOTED','DECLINED','CANCELLED') NOT NULL DEFAULT 'AWAITING_REVIEW',
	`version` int NOT NULL DEFAULT 1,
	`currency` enum('INR') NOT NULL DEFAULT 'INR',
	`merchandise_minor` bigint,
	`policy_version` varchar(64) CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_bin NOT NULL,
	`policy_acknowledged_at` timestamp(3) NOT NULL DEFAULT (now()),
	`created_at` timestamp(3) NOT NULL DEFAULT (now()),
	`updated_at` timestamp(3) NOT NULL DEFAULT (now()),
	CONSTRAINT `order_request_id` PRIMARY KEY(`id`),
	CONSTRAINT `order_request_reference_unique` UNIQUE(`reference`),
	CONSTRAINT `order_request_submission_key_unique` UNIQUE(`submission_key`),
	CONSTRAINT `request_version_positive` CHECK(`order_request`.`version` >= 1),
	CONSTRAINT `request_note_bound` CHECK(`order_request`.`note` IS NULL OR OCTET_LENGTH(`order_request`.`note`) <= 2000),
	CONSTRAINT `request_subtotal_safe` CHECK(`order_request`.`merchandise_minor` IS NULL OR `order_request`.`merchandise_minor` BETWEEN 0 AND 9007199254740991)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_as_cs;
--> statement-breakpoint
CREATE TABLE `quote_item` (
	`id` varchar(36) CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_bin NOT NULL,
	`quote_id` varchar(36) CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_bin NOT NULL,
	`request_item_id` varchar(36) CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_bin NOT NULL,
	`quantity` int NOT NULL,
	`unit_price_minor` bigint NOT NULL,
	CONSTRAINT `quote_item_id` PRIMARY KEY(`id`),
	CONSTRAINT `quote_request_item_unique` UNIQUE(`quote_id`,`request_item_id`),
	CONSTRAINT `quote_item_quantity_bound` CHECK(`quote_item`.`quantity` BETWEEN 1 AND 99),
	CONSTRAINT `quote_item_price_bound` CHECK(`quote_item`.`unit_price_minor` BETWEEN 0 AND 1000000000)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_as_cs;
--> statement-breakpoint
CREATE TABLE `request_event` (
	`id` varchar(36) CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_bin NOT NULL,
	`request_id` varchar(36) CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_bin NOT NULL,
	`actor_id` varchar(36),
	`from_status` enum('AWAITING_REVIEW','IN_REVIEW','QUOTED','DECLINED','CANCELLED'),
	`to_status` enum('AWAITING_REVIEW','IN_REVIEW','QUOTED','DECLINED','CANCELLED') NOT NULL,
	`request_version` int NOT NULL,
	`notes` text,
	`created_at` timestamp(3) NOT NULL DEFAULT (now()),
	CONSTRAINT `request_event_id` PRIMARY KEY(`id`),
	CONSTRAINT `event_note_bound` CHECK(`request_event`.`notes` IS NULL OR OCTET_LENGTH(`request_event`.`notes`) <= 2000),
	CONSTRAINT `event_version_positive` CHECK(`request_event`.`request_version` >= 1)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_as_cs;
--> statement-breakpoint
CREATE TABLE `request_item` (
	`id` varchar(36) CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_bin NOT NULL,
	`request_id` varchar(36) CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_bin NOT NULL,
	`product_id` varchar(36) CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_bin NOT NULL,
	`variant_id` varchar(36) CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_bin NOT NULL,
	`product_name` varchar(255) NOT NULL,
	`variant_name` varchar(255) NOT NULL,
	`sku` varchar(64) CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_bin NOT NULL,
	`quantity` int NOT NULL,
	`unit_price_minor` bigint,
	`currency` enum('INR') NOT NULL DEFAULT 'INR',
	`fulfillment_mode` enum('READY_STOCK','MADE_TO_ORDER','SOURCED_ON_REQUEST') NOT NULL,
	`lead_time` varchar(500),
	CONSTRAINT `request_item_id` PRIMARY KEY(`id`),
	CONSTRAINT `request_item_quantity_bound` CHECK(`request_item`.`quantity` BETWEEN 1 AND 99),
	CONSTRAINT `request_item_price_bound` CHECK(`request_item`.`unit_price_minor` IS NULL OR `request_item`.`unit_price_minor` BETWEEN 0 AND 1000000000)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_as_cs;
--> statement-breakpoint
CREATE TABLE `request_quote` (
	`id` varchar(36) CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_bin NOT NULL,
	`request_id` varchar(36) CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_bin NOT NULL,
	`version` int NOT NULL,
	`actor_id` varchar(36),
	`currency` enum('INR') NOT NULL DEFAULT 'INR',
	`merchandise_minor` bigint NOT NULL,
	`shipping_minor` bigint,
	`tax_minor` bigint,
	`total_minor` bigint,
	`notes` text,
	`created_at` timestamp(3) NOT NULL DEFAULT (now()),
	CONSTRAINT `request_quote_id` PRIMARY KEY(`id`),
	CONSTRAINT `request_quote_version_unique` UNIQUE(`request_id`,`version`),
	CONSTRAINT `quote_version_positive` CHECK(`request_quote`.`version` >= 1),
	CONSTRAINT `quote_money_safe` CHECK(`request_quote`.`merchandise_minor` BETWEEN 0 AND 9007199254740991 AND (`request_quote`.`shipping_minor` IS NULL OR `request_quote`.`shipping_minor` BETWEEN 0 AND 9007199254740991) AND (`request_quote`.`tax_minor` IS NULL OR `request_quote`.`tax_minor` BETWEEN 0 AND 9007199254740991) AND (`request_quote`.`total_minor` IS NULL OR `request_quote`.`total_minor` BETWEEN 0 AND 9007199254740991)),
	CONSTRAINT `quote_total_known` CHECK((`request_quote`.`total_minor` IS NULL AND (`request_quote`.`shipping_minor` IS NULL OR `request_quote`.`tax_minor` IS NULL)) OR (`request_quote`.`shipping_minor` IS NOT NULL AND `request_quote`.`tax_minor` IS NOT NULL AND `request_quote`.`total_minor` = `request_quote`.`merchandise_minor` + `request_quote`.`shipping_minor` + `request_quote`.`tax_minor`)),
	CONSTRAINT `quote_note_bound` CHECK(`request_quote`.`notes` IS NULL OR OCTET_LENGTH(`request_quote`.`notes`) <= 2000)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_as_cs;
--> statement-breakpoint
CREATE TABLE `business_setting` (
	`key` varchar(64) CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_bin NOT NULL,
	`value` json NOT NULL,
	`version` int NOT NULL DEFAULT 1,
	`updated_at` timestamp(3) NOT NULL DEFAULT (now()),
	CONSTRAINT `business_setting_key` PRIMARY KEY(`key`),
	CONSTRAINT `setting_version_positive` CHECK(`business_setting`.`version` >= 1)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_as_cs;
--> statement-breakpoint
CREATE TABLE `content_page` (
	`id` varchar(36) CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_bin NOT NULL,
	`slug` varchar(128) CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_bin NOT NULL,
	`title` varchar(255) NOT NULL,
	`body` text NOT NULL,
	`version` varchar(64) CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_bin NOT NULL,
	`status` enum('DRAFT','PUBLISHED','ARCHIVED') NOT NULL DEFAULT 'DRAFT',
	`updated_at` timestamp(3) NOT NULL DEFAULT (now()),
	CONSTRAINT `content_page_id` PRIMARY KEY(`id`),
	CONSTRAINT `content_page_slug_unique` UNIQUE(`slug`),
	CONSTRAINT `content_slug_valid` CHECK(`content_page`.`slug` REGEXP '^[a-z0-9]+(-[a-z0-9]+)*$')
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_as_cs;
--> statement-breakpoint
CREATE TABLE `audit_event` (
	`id` varchar(36) CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_bin NOT NULL,
	`actor_id` varchar(36) NOT NULL,
	`action` varchar(64) CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_bin NOT NULL,
	`entity_type` varchar(64) CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_bin NOT NULL,
	`entity_id` varchar(128) CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_bin NOT NULL,
	`metadata` json,
	`created_at` timestamp(3) NOT NULL DEFAULT (now()),
	CONSTRAINT `audit_event_id` PRIMARY KEY(`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_as_cs;
--> statement-breakpoint
CREATE TABLE `rate_limit_record` (
	`key` varchar(128) CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_bin NOT NULL,
	`count` int NOT NULL,
	`window_start` timestamp(3) NOT NULL,
	`expires_at` timestamp(3) NOT NULL,
	CONSTRAINT `rate_limit_record_key` PRIMARY KEY(`key`),
	CONSTRAINT `rate_limit_count_bound` CHECK(`rate_limit_record`.`count` BETWEEN 0 AND 1000000)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_as_cs;
--> statement-breakpoint
CREATE TABLE `role` (
	`name` enum('OWNER','CATALOG_MANAGER','REQUEST_MANAGER') NOT NULL,
	CONSTRAINT `role_name` PRIMARY KEY(`name`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_as_cs;
--> statement-breakpoint
CREATE TABLE `user_role` (
	`user_id` varchar(36) NOT NULL,
	`role_name` enum('OWNER','CATALOG_MANAGER','REQUEST_MANAGER') NOT NULL,
	CONSTRAINT `user_role_user_id_role_name_pk` PRIMARY KEY(`user_id`,`role_name`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_as_cs;
--> statement-breakpoint
ALTER TABLE `product_category` ADD CONSTRAINT `product_category_product_id_product_id_fk` FOREIGN KEY (`product_id`) REFERENCES `product`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `product_category` ADD CONSTRAINT `product_category_category_id_category_id_fk` FOREIGN KEY (`category_id`) REFERENCES `category`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `product_collection` ADD CONSTRAINT `product_collection_product_id_product_id_fk` FOREIGN KEY (`product_id`) REFERENCES `product`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `product_collection` ADD CONSTRAINT `product_collection_collection_id_collection_id_fk` FOREIGN KEY (`collection_id`) REFERENCES `collection`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `product_media` ADD CONSTRAINT `product_media_product_id_product_id_fk` FOREIGN KEY (`product_id`) REFERENCES `product`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `product_media` ADD CONSTRAINT `product_media_media_id_media_asset_id_fk` FOREIGN KEY (`media_id`) REFERENCES `media_asset`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `product_variant` ADD CONSTRAINT `product_variant_product_id_product_id_fk` FOREIGN KEY (`product_id`) REFERENCES `product`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `capacity_balance` ADD CONSTRAINT `capacity_balance_variant_id_product_variant_id_fk` FOREIGN KEY (`variant_id`) REFERENCES `product_variant`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `inventory_adjustment` ADD CONSTRAINT `inventory_adjustment_variant_id_product_variant_id_fk` FOREIGN KEY (`variant_id`) REFERENCES `product_variant`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `inventory_adjustment` ADD CONSTRAINT `inventory_adjustment_actor_id_user_id_fk` FOREIGN KEY (`actor_id`) REFERENCES `user`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `inventory_balance` ADD CONSTRAINT `inventory_balance_variant_id_product_variant_id_fk` FOREIGN KEY (`variant_id`) REFERENCES `product_variant`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `quote_item` ADD CONSTRAINT `quote_item_quote_id_request_quote_id_fk` FOREIGN KEY (`quote_id`) REFERENCES `request_quote`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `quote_item` ADD CONSTRAINT `quote_item_request_item_id_request_item_id_fk` FOREIGN KEY (`request_item_id`) REFERENCES `request_item`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `request_event` ADD CONSTRAINT `request_event_request_id_order_request_id_fk` FOREIGN KEY (`request_id`) REFERENCES `order_request`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `request_event` ADD CONSTRAINT `request_event_actor_id_user_id_fk` FOREIGN KEY (`actor_id`) REFERENCES `user`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `request_item` ADD CONSTRAINT `request_item_request_id_order_request_id_fk` FOREIGN KEY (`request_id`) REFERENCES `order_request`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `request_item` ADD CONSTRAINT `request_item_product_id_product_id_fk` FOREIGN KEY (`product_id`) REFERENCES `product`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `request_item` ADD CONSTRAINT `request_item_variant_fk` FOREIGN KEY (`product_id`,`variant_id`) REFERENCES `product_variant`(`product_id`,`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `request_quote` ADD CONSTRAINT `request_quote_request_id_order_request_id_fk` FOREIGN KEY (`request_id`) REFERENCES `order_request`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `request_quote` ADD CONSTRAINT `request_quote_actor_id_user_id_fk` FOREIGN KEY (`actor_id`) REFERENCES `user`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `audit_event` ADD CONSTRAINT `audit_event_actor_id_user_id_fk` FOREIGN KEY (`actor_id`) REFERENCES `user`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `user_role` ADD CONSTRAINT `user_role_user_id_user_id_fk` FOREIGN KEY (`user_id`) REFERENCES `user`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `user_role` ADD CONSTRAINT `user_role_role_name_role_name_fk` FOREIGN KEY (`role_name`) REFERENCES `role`(`name`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX `product_publication_idx` ON `product` (`status`,`fulfillment_mode`);--> statement-breakpoint
CREATE INDEX `adjustment_variant_idx` ON `inventory_adjustment` (`variant_id`,`created_at`);--> statement-breakpoint
CREATE INDEX `request_queue_idx` ON `order_request` (`status`,`created_at`);--> statement-breakpoint
CREATE INDEX `request_event_history_idx` ON `request_event` (`request_id`,`created_at`);--> statement-breakpoint
CREATE INDEX `request_item_request_idx` ON `request_item` (`request_id`);--> statement-breakpoint
CREATE INDEX `audit_entity_idx` ON `audit_event` (`entity_type`,`entity_id`,`created_at`);--> statement-breakpoint
CREATE INDEX `rate_limit_expiry_idx` ON `rate_limit_record` (`expires_at`);