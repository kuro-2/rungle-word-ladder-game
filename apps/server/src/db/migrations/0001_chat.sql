CREATE TABLE "messages" (
	"id" uuid PRIMARY KEY NOT NULL,
	"sender" uuid NOT NULL,
	"recipient" uuid NOT NULL,
	"text" text NOT NULL,
	"seen" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone NOT NULL
);
--> statement-breakpoint
ALTER TABLE "reports" ADD COLUMN "messages" jsonb;--> statement-breakpoint
ALTER TABLE "messages" ADD CONSTRAINT "messages_sender_players_id_fk" FOREIGN KEY ("sender") REFERENCES "public"."players"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "messages" ADD CONSTRAINT "messages_recipient_players_id_fk" FOREIGN KEY ("recipient") REFERENCES "public"."players"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "messages_pair" ON "messages" USING btree ("recipient","sender","created_at");--> statement-breakpoint
CREATE INDEX "messages_sender" ON "messages" USING btree ("sender");--> statement-breakpoint
CREATE INDEX "messages_created" ON "messages" USING btree ("created_at");