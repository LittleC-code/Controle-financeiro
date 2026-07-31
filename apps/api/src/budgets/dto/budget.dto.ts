import { IsInt, IsOptional, IsUUID, Max, Min } from 'class-validator';

export class CreateBudgetDto {
  @IsUUID()
  categoryId: string;

  @IsInt()
  @Min(1)
  @Max(12)
  referenceMonth: number;

  @IsInt()
  @Min(2000)
  @Max(2200)
  referenceYear: number;

  @IsInt()
  @Min(1)
  limitAmountCents: number;

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(100)
  alertPercentage?: number;
}

export class UpdateBudgetDto {
  @IsOptional()
  @IsInt()
  @Min(1)
  limitAmountCents?: number;

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(100)
  alertPercentage?: number;
}
