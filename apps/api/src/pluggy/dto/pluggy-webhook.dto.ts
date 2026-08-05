import { IsIn, IsObject, IsOptional, IsString, IsUUID, MaxLength } from 'class-validator';

const PLUGGY_ITEM_EVENTS = ['item/created', 'item/updated', 'item/error'] as const;
const PLUGGY_TRIGGER_SOURCES = ['USER', 'CLIENT', 'SYNC', 'INTERNAL'] as const;

export type PluggyItemEvent = (typeof PLUGGY_ITEM_EVENTS)[number];

export class PluggyWebhookDto {
  @IsIn(PLUGGY_ITEM_EVENTS)
  event: PluggyItemEvent;

  @IsUUID()
  eventId: string;

  @IsUUID()
  itemId: string;

  @IsOptional()
  @IsIn(PLUGGY_TRIGGER_SOURCES)
  triggeredBy?: (typeof PLUGGY_TRIGGER_SOURCES)[number];

  @IsOptional()
  @IsString()
  @MaxLength(255)
  clientUserId?: string;

  @IsOptional()
  @IsObject()
  error?: { code?: string; message?: string; parameter?: string };
}
